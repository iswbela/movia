package br.com.movia.importacao.internal;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.importacao.Celula;
import br.com.movia.importacao.ImportadorDePlanilha;
import br.com.movia.importacao.ImportadorDePlanilha.Campo;
import br.com.movia.importacao.ImportadorDePlanilha.Cadastrado;
import br.com.movia.importacao.ImportadorDePlanilha.Conferencia;
import br.com.movia.importacao.ImportadorDePlanilha.LinhaConferida;
import br.com.movia.importacao.ImportadorDePlanilha.LinhaLigada;
import br.com.movia.importacao.ImportadorDePlanilha.Padrao;
import br.com.movia.importacao.ImportadorDePlanilha.Situacao;
import br.com.movia.importacao.ValoresDaPlanilha;

/**
 * Os passos da importação (demanda 012): ler, conferir e importar, sempre a partir do arquivo enviado
 * de novo em cada chamada (nada fica guardado, RN-7), e consultar as importações. A tela nunca é a
 * única barreira: o importar lê, liga e confere tudo outra vez e só grava se a conferência for igual
 * à que a tela mostrou (RN-19).
 */
@Service
class ServicoDeImportacao {

	static final int ULTIMAS = 5;

	/** A ligação escolhida no passo 2. */
	record Ligacao(String aba, List<String> colunas, Map<String, String> padroes, String assinatura) {
	}

	record Coluna(int indice, String titulo, List<String> exemplos, String sugestao) {
	}

	record Leitura(String arquivo, List<String> abas, String aba, int linhas, List<Coluna> colunas, List<Campo> campos,
			List<Padrao> padroes) {
	}

	/**
	 * @param marcas quantos novos têm cada aviso (ex.: {@code sem_data}, {@code parado})
	 * @param linhas as com erro primeiro, depois os novos e depois os já cadastrados, cada grupo pela ordem
	 *        da planilha
	 * @param assinatura resumo da conferência: o importar só grava se a conferência dele der a mesma
	 */
	record ResultadoDaConferencia(String arquivo, String aba, int linhasLidas, int novos, int jaCadastrados,
			int comErro, Map<String, Integer> marcas, List<String> identificacao, List<LinhaConferida> linhas,
			String assinatura) {
	}

	record Importada(UUID id, String arquivo, int cadastrados, int jaCadastrados, int comErro) {
	}

	record Modelo(String nome, byte[] conteudo) {
	}

	private final Map<String, ImportadorDePlanilha> importadores;
	private final TransactionTemplate transacao;
	private final RegistroDasImportacoes registro;
	private final JdbcClient jdbc;
	private final Clock relogio;

	ServicoDeImportacao(List<ImportadorDePlanilha> importadores, TransactionTemplate transacao,
			RegistroDasImportacoes registro, JdbcClient jdbc, Optional<Clock> relogio) {
		this.importadores = importadores.stream()
			.collect(Collectors.toMap(ImportadorDePlanilha::oQue, Function.identity()));
		this.transacao = transacao;
		this.registro = registro;
		this.jdbc = jdbc;
		this.relogio = relogio.orElse(Clock.systemUTC());
	}

	/** 404 se não existe importação desse tipo; 403 se o perfil da sessão não pode importar (RN-2). */
	ImportadorDePlanilha importador(String oQue) {
		ImportadorDePlanilha importador = importadores.get(oQue);
		if (importador == null) {
			throw ProblemaDaImportacao.naoEncontrada();
		}
		boolean pode = UsuarioLogado.atual().map(u -> importador.podeImportar(u.acesso()))
			.orElse(false);
		if (!pode) {
			throw new AccessDeniedException("Perfil sem permissão para importar " + oQue);
		}
		return importador;
	}

	Leitura ler(String oQue, String nome, byte[] conteudo, String aba) {
		ImportadorDePlanilha importador = importador(oQue);
		LeitorDePlanilha.Planilha planilha = LeitorDePlanilha.ler(nome, conteudo, aba, importador.textos());
		List<Campo> campos = transacao.execute(s -> importador.campos());
		List<String> sugestoes = sugerir(planilha.titulos(), campos);
		List<Coluna> colunas = new ArrayList<>();
		for (int i = 0; i < planilha.titulos().size(); i++) {
			final int coluna = i;
			List<String> exemplos = planilha.linhas()
				.stream()
				.map(l -> l.celulas().get(coluna).texto().strip())
				.filter(t -> !t.isEmpty())
				.limit(3)
				.map(importador::amostra)
				.toList();
			colunas.add(new Coluna(i, planilha.titulos().get(i), exemplos, sugestoes.get(i)));
		}
		return new Leitura(nomeLimpo(nome), planilha.abas(), planilha.aba(), planilha.linhas().size(), colunas, campos,
				importador.padroes());
	}

	ResultadoDaConferencia conferir(String oQue, String nome, byte[] conteudo, Ligacao ligacao) {
		ImportadorDePlanilha importador = importador(oQue);
		Preparada p = preparar(importador, nome, conteudo, ligacao);
		return transacao.execute(s -> resultado(importador, p, importador.conferir(p.linhas(), p.padroes())));
	}

	/**
	 * Confere de novo, numa transação com a trava da empresa para este tipo de importação (dois
	 * "Importar" ao mesmo tempo esperam um pelo outro), e grava os novos e o registro juntos, ou nada.
	 */
	Importada importar(String oQue, String nome, byte[] conteudo, Ligacao ligacao) {
		ImportadorDePlanilha importador = importador(oQue);
		Preparada p = preparar(importador, nome, conteudo, ligacao);
		UsuarioLogado autor = UsuarioLogado.atual().orElseThrow();
		try {
			return transacao.execute(s -> {
				UUID empresa = EmpresaContexto.atual().orElseThrow();
				jdbc.sql("select pg_advisory_xact_lock(hashtextextended(?, 0))")
					.param("importacao:" + empresa + ":" + importador.oQue())
					.query()
					.listOfRows();
				Conferencia conferencia = importador.conferir(p.linhas(), p.padroes());
				ResultadoDaConferencia r = resultado(importador, p, conferencia);
				if (!r.assinatura().equals(ligacao.assinatura())) {
					throw ProblemaDaImportacao.mudou(importador.textos().mudou(), r);
				}
				if (r.novos() == 0) {
					throw ProblemaDaImportacao.invalido(importador.textos().nenhumNovo());
				}
				List<Cadastrado> cadastrados = conferencia.gravacao().gravar(p.arquivo());
				List<RegistroDasImportacoes.LinhaComErro> comErro = r.linhas()
					.stream()
					.filter(l -> l.situacao() == Situacao.COM_ERRO)
					.map(l -> new RegistroDasImportacoes.LinhaComErro(l.linha(),
							importador.registraIdentificacaoDosErros() ? l.identificacao() : List.of(), l.mensagens()))
					.toList();
				UUID id = registro.registrar(new RegistroDasImportacoes.Novo(empresa, importador.oQue(),
						Instant.now(relogio), autor.usuarioId(), autor.nome(), p.arquivo(), p.aba(), r.linhasLidas(),
						r.jaCadastrados(), cadastrados, comErro));
				return new Importada(id, p.arquivo(), cadastrados.size(), r.jaCadastrados(), r.comErro());
			});
		}
		catch (DataIntegrityViolationException corrida) {
			// Outra pessoa cadastrou um dos novos pelo painel enquanto a importação gravava: nada foi
			// gravado; a tela recebe a conferência de agora.
			ResultadoDaConferencia agora = transacao
				.execute(s -> resultado(importador, p, importador.conferir(p.linhas(), p.padroes())));
			throw ProblemaDaImportacao.mudou(importador.textos().mudou(), agora);
		}
	}

	/** O modelo da planilha (060a), com os campos da empresa da sessão (ex.: os documentos do catálogo dela). */
	Modelo modelo(String oQue) {
		ImportadorDePlanilha importador = importador(oQue);
		List<Campo> campos = transacao.execute(s -> importador.campos());
		return new Modelo(importador.nomeDoModelo(), ModeloDaPlanilha.escrever(campos, importador::preenchimento));
	}

	List<RegistroDasImportacoes.Resumo> ultimas(String oQue) {
		ImportadorDePlanilha importador = importador(oQue);
		return transacao.execute(s -> registro.ultimas(importador.oQue(), ULTIMAS));
	}

	RegistroDasImportacoes.Detalhe detalhe(String oQue, UUID id) {
		ImportadorDePlanilha importador = importador(oQue);
		return transacao
			.execute(s -> registro.detalhe(importador.oQue(), id)
				.map(d -> new RegistroDasImportacoes.Detalhe(d.resumo(), importador.noDetalhe(d.cadastrados()),
						d.linhasComErro())))
			.orElseThrow(ProblemaDaImportacao::naoEncontrada);
	}

	// ===== Ligação e conferência =====

	private record Preparada(String arquivo, String aba, List<LinhaLigada> linhas, Map<String, String> padroes) {
	}

	/** Lê o arquivo de novo e aplica a ligação, conferida contra os campos do sistema (CA-19). */
	private Preparada preparar(ImportadorDePlanilha importador, String nome, byte[] conteudo, Ligacao ligacao) {
		if (ligacao == null) {
			throw ProblemaDaImportacao.invalido("Escolha as colunas da planilha.");
		}
		LeitorDePlanilha.Planilha planilha = LeitorDePlanilha.ler(nome, conteudo, ligacao.aba(), importador.textos());
		List<Campo> campos = transacao.execute(s -> importador.campos());
		Map<String, Campo> porChave = campos.stream()
			.collect(Collectors.toMap(Campo::chave, Function.identity(), (a, b) -> a, LinkedHashMap::new));
		List<String> escolhidas = ligacao.colunas() == null ? List.of() : ligacao.colunas();
		Map<String, Integer> colunaDoCampo = new LinkedHashMap<>();
		for (int i = 0; i < Math.min(escolhidas.size(), planilha.titulos().size()); i++) {
			String chave = escolhidas.get(i);
			if (chave == null || chave.isBlank()) {
				continue;
			}
			if (!porChave.containsKey(chave)) {
				throw ProblemaDaImportacao.invalido("Escolha um campo do sistema para cada coluna.");
			}
			if (colunaDoCampo.putIfAbsent(chave, i) != null) {
				throw ProblemaDaImportacao.invalido("Cada campo do sistema só pode ser escolhido para uma coluna.");
			}
		}
		List<String> faltando = campos.stream()
			.filter(c -> c.obrigatorio() && !colunaDoCampo.containsKey(c.chave()))
			.map(Campo::rotulo)
			.toList();
		if (!faltando.isEmpty()) {
			throw ProblemaDaImportacao.invalido("Escolha a coluna de: " + emLista(faltando) + ".");
		}
		Map<String, String> padroes = new LinkedHashMap<>();
		Map<String, String> pedidos = ligacao.padroes() == null ? Map.of() : ligacao.padroes();
		for (Padrao padrao : importador.padroes()) {
			String pedido = pedidos.get(padrao.campo());
			boolean valido = padrao.opcoes().stream().anyMatch(o -> o.valor().equals(pedido));
			padroes.put(padrao.campo(), valido ? pedido : padrao.valor());
		}
		List<LinhaLigada> linhas = planilha.linhas().stream().map(l -> {
			Map<String, Celula> valores = new LinkedHashMap<>();
			colunaDoCampo.forEach((campo, coluna) -> valores.put(campo, l.celulas().get(coluna)));
			return new LinhaLigada(l.numero(), valores);
		}).toList();
		return new Preparada(nomeLimpo(nome), planilha.aba(), linhas, padroes);
	}

	private static ResultadoDaConferencia resultado(ImportadorDePlanilha importador, Preparada p,
			Conferencia conferencia) {
		List<LinhaConferida> linhas = new ArrayList<>(conferencia.linhas());
		linhas.sort(Comparator.comparingInt((LinhaConferida l) -> switch (l.situacao()) {
			case COM_ERRO -> 0;
			case NOVO -> 1;
			case JA_CADASTRADO -> 2;
		}).thenComparingInt(LinhaConferida::linha));
		Map<String, Integer> marcas = new TreeMap<>();
		int novos = 0;
		int ja = 0;
		int erro = 0;
		for (LinhaConferida l : linhas) {
			switch (l.situacao()) {
				case NOVO -> {
					novos++;
					l.marcas().forEach(m -> marcas.merge(m, 1, Integer::sum));
				}
				case JA_CADASTRADO -> ja++;
				case COM_ERRO -> erro++;
			}
		}
		return new ResultadoDaConferencia(p.arquivo(), p.aba(), p.linhas().size(), novos, ja, erro, marcas,
				importador.textos().identificacao(), List.copyOf(linhas), assinatura(linhas));
	}

	/** SHA-256 de tudo o que a conferência mostra, linha a linha. */
	static String assinatura(List<LinhaConferida> linhas) {
		StringBuilder texto = new StringBuilder();
		for (LinhaConferida l : linhas) {
			texto.append(l.linha())
				.append('\u0001')
				.append(l.situacao())
				.append('\u0001')
				.append(String.join("\u0002", l.identificacao().stream().map(Objects::toString).toList()))
				.append('\u0001')
				.append(String.join("\u0002", l.mensagens()))
				.append('\u0001')
				.append(String.join("\u0002", l.marcas().stream().sorted().toList()))
				.append('\n');
		}
		try {
			return HexFormat.of()
				.formatHex(MessageDigest.getInstance("SHA-256").digest(texto.toString().getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException impossivel) {
			throw new IllegalStateException(impossivel);
		}
	}

	/**
	 * O campo sugerido para cada coluna (RN-10): o título, sem diferenciar maiúsculas, acentos e espaços
	 * nas pontas, é um dos títulos reconhecidos do campo ou o rótulo dele, como no modelo da planilha (060a,
	 * RN-4). Um campo só vai para a primeira coluna.
	 */
	static List<String> sugerir(List<String> titulos, List<Campo> campos) {
		Set<String> usados = new HashSet<>();
		List<String> sugestoes = new ArrayList<>();
		for (String titulo : titulos) {
			String normalizado = ValoresDaPlanilha.normalizar(titulo);
			String sugestao = campos.stream()
				.filter(c -> !usados.contains(c.chave()))
				.filter(c -> ValoresDaPlanilha.normalizar(c.rotulo()).equals(normalizado)
						|| c.titulos().stream().map(ValoresDaPlanilha::normalizar).anyMatch(normalizado::equals))
				.map(Campo::chave)
				.findFirst()
				.orElse(null);
			if (sugestao != null) {
				usados.add(sugestao);
			}
			sugestoes.add(sugestao);
		}
		return sugestoes;
	}

	/** O nome do arquivo sem caminho nem caracteres de controle, até 120 caracteres (RN-20). */
	static String nomeLimpo(String nome) {
		String base = nome == null ? "" : nome.substring(Math.max(nome.lastIndexOf('/'), nome.lastIndexOf('\\')) + 1);
		String limpo = base.replaceAll("\\p{Cntrl}", "").strip();
		if (limpo.isEmpty()) {
			return "planilha";
		}
		return limpo.length() > 120 ? limpo.substring(0, 120) : limpo;
	}

	/** "a, b e c". */
	private static String emLista(List<String> itens) {
		if (itens.size() <= 1) {
			return String.join("", itens);
		}
		return String.join(", ", itens.subList(0, itens.size() - 1)) + " e " + itens.getLast();
	}

}
