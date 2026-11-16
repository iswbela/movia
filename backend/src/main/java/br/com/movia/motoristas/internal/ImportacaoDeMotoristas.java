package br.com.movia.motoristas.internal;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DocumentosDosDonos.LinhaDoCadastro;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.documentos.TextosDosDocumentos;
import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.Permissao;
import br.com.movia.importacao.Celula;
import br.com.movia.importacao.ImportadorDePlanilha;
import br.com.movia.importacao.ValoresDaPlanilha;

/**
 * A planilha dos motoristas (demanda 012b), sobre o módulo de importação da 012: os campos do
 * motorista e as validades dos tipos de documento ativos da empresa; a conferência de cada linha pelo
 * CPF, com as regras e mensagens do cadastro (013b); e a gravação dos novos com os documentos. Já
 * cadastrado nunca muda. CPF, número da CNH e telefone completos nunca saem: nem nas amostras do passo
 * 2, nem na conferência, nem nas mensagens, nem no registro (RN-6, RN-10 e RN-12). Tudo na empresa da
 * sessão (RLS): nenhuma mensagem cita motorista de outra empresa.
 */
@Component
class ImportacaoDeMotoristas implements ImportadorDePlanilha {

	static final String SEM_DATA = "sem_data";
	static final String NAO_PODE_DIRIGIR = "nao_pode_dirigir";
	static final String VALIDADE = "validade:";
	private static final LocalDate PRIMEIRA_VALIDADE = LocalDate.of(2000, 1, 1);
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	/** Amostra com só números e pontuação, e 9 dígitos ou mais (RN-6). */
	private static final Pattern SO_NUMEROS_E_PONTUACAO = Pattern.compile("^[\\d\\s.,\\-/()+]+$");
	private static final String CATEGORIA_INVALIDA = "Categoria da CNH: use D ou E";

	private static final Textos TEXTOS = new Textos("A planilha não tem nenhuma linha de motorista.",
			"A planilha passa de 5 MB. Apague as colunas que não são dos motoristas ou envie um CSV.",
			"Nenhum motorista novo para importar.",
			"O cadastro de motoristas mudou desde a conferência. Confira de novo antes de importar.",
			List.of("Nome", "CPF"));

	/** Os campos do motorista, na ordem da tela (RN-4), com os títulos reconhecidos (RN-5). */
	private static final List<Campo> CAMPOS_DO_MOTORISTA = List.of(
			new Campo("nome", "Nome completo", "Motorista", true, List.of("nome", "nome completo", "motorista")),
			new Campo("cpf", "CPF", "Motorista", true, List.of("cpf")),
			new Campo("telefone", "Telefone", "Motorista", true, List.of("telefone", "celular", "fone", "whatsapp")),
			new Campo("cnhNumero", "Número da CNH", "Motorista", true,
					List.of("cnh", "nº da cnh", "número da cnh", "registro da cnh")),
			new Campo("cnhCategoria", "Categoria da CNH", "Motorista", true,
					List.of("categoria", "cat", "cat.", "categoria da cnh")),
			new Campo("admissao", "Admissão", "Motorista", false, List.of("admissão", "data de admissão")));

	/** Ordem das mensagens de uma linha: a dos campos. */
	private static final List<String> ORDEM = List.of("nome", "cpf", "telefone", "cnhNumero", "cnhCategoria",
			"admissao");

	private final Motoristas motoristas;
	private final ServicoDeMotoristas servico;
	private final DocumentosDosDonos documentos;
	private final Auditoria auditoria;

	ImportacaoDeMotoristas(Motoristas motoristas, ServicoDeMotoristas servico, DocumentosDosDonos documentos,
			Auditoria auditoria) {
		this.motoristas = motoristas;
		this.servico = servico;
		this.documentos = documentos;
		this.auditoria = auditoria;
	}

	@Override
	public String oQue() {
		return "motoristas";
	}

	/** Quem tem {@code importar_planilhas} (050a; antes, só o administrador, 013b RN-23). */
	@Override
	public boolean podeImportar(Acesso acesso) {
		return acesso.pode(Permissao.IMPORTAR_PLANILHAS);
	}

	@Override
	public Textos textos() {
		return TEXTOS;
	}

	@Override
	public List<Campo> campos() {
		List<Campo> campos = new ArrayList<>(CAMPOS_DO_MOTORISTA);
		for (DocumentosDosDonos.Linha tipo : documentos.modelo(DonoTipo.MOTORISTA)) {
			String nome = tipo.tipo();
			campos.add(new Campo(VALIDADE + tipo.tipoId(), "Validade: " + nome, "Documentos", false,
					List.of(nome, "vencimento " + nome, "validade " + nome, "venc. " + nome)));
		}
		return List.copyOf(campos);
	}

	/** Sem bloco "Para as linhas sem essa informação": a categoria não tem valor padrão (RN-4). */
	/** As instruções do modelo da planilha (060a); os exemplos são fictícios e a conferência os aceita (RN-5). */
	@Override
	public Preenchimento preenchimento(Campo campo) {
		if (campo.chave().startsWith(VALIDADE)) {
			return new Preenchimento("Data de vencimento no formato dd/mm/aaaa. Em branco, o documento fica sem data "
					+ "para completar depois.", "31/12/2027");
		}
		return switch (campo.chave()) {
			case "nome" -> new Preenchimento("Nome completo, até 120 caracteres.", "João Exemplo da Silva");
			case "cpf" -> new Preenchimento("Os 11 números do CPF, com ou sem pontos e traço.", "123.456.789-09");
			case "telefone" -> new Preenchimento("Celular ou fixo com DDD.", "(31) 91234-5678");
			case "cnhNumero" -> new Preenchimento("O número de registro da CNH, com 11 números.", "04512398761");
			case "cnhCategoria" -> new Preenchimento("D ou E.", "D");
			case "admissao" -> new Preenchimento("Data de admissão no formato dd/mm/aaaa, até hoje.", "01/03/2024");
			default -> Preenchimento.NENHUM;
		};
	}

	@Override
	public List<Padrao> padroes() {
		return List.of();
	}

	/**
	 * Só números e pontuação, com 9 dígitos ou mais (CPF, CNH, telefone), sai como {@code *******8900},
	 * qualquer que seja a coluna (RN-6).
	 */
	@Override
	public String amostra(String texto) {
		return mascararAmostra(texto);
	}

	static String mascararAmostra(String texto) {
		if (texto == null || !SO_NUMEROS_E_PONTUACAO.matcher(texto).matches()) {
			return texto;
		}
		String digitos = texto.replaceAll("\\D", "");
		if (digitos.length() < 9) {
			return texto;
		}
		return "*******" + digitos.substring(digitos.length() - 4);
	}

	/** As linhas com erro ficam no registro só com o nº e as mensagens (RN-12). */
	@Override
	public boolean registraIdentificacaoDosErros() {
		return false;
	}

	/** O registro guarda só o id; o nome é lido do cadastro, na empresa da sessão (RN-12). */
	@Override
	public List<Cadastrado> noDetalhe(List<Cadastrado> cadastrados) {
		Map<UUID, String> nomes = motoristas.findAllById(cadastrados.stream().map(Cadastrado::id).toList())
			.stream()
			.collect(Collectors.toMap(Motorista::getId, Motorista::getNome));
		return cadastrados.stream().map(c -> new Cadastrado(c.id(), nomes.getOrDefault(c.id(), "—"))).toList();
	}

	// ===== Conferência =====

	/** O que se sabe de uma linha depois de lida e conferida. */
	private static final class Analise {

		final LinhaLigada linha;
		final String nome;
		final String cpf;
		final Motorista existente;
		final Map<String, String> erros = new LinkedHashMap<>();
		ServicoDeMotoristas.Normalizados dados;
		String cnh;
		final Map<UUID, LocalDate> validades = new LinkedHashMap<>();

		Analise(LinhaLigada linha, String nome, String cpf, Motorista existente) {
			this.linha = linha;
			this.nome = nome;
			this.cpf = cpf;
			this.existente = existente;
		}

	}

	@Override
	public Conferencia conferir(List<LinhaLigada> linhas, Map<String, String> padroes) {
		LocalDate hoje = documentos.hoje();
		List<DocumentosDosDonos.Linha> tipos = documentos.modelo(DonoTipo.MOTORISTA);
		List<Motorista> cadastro = motoristas.findAll();
		Map<String, Motorista> porCpf = indice(cadastro, Motorista::getCpf);
		Map<String, Motorista> porCnh = indice(cadastro, Motorista::getCnhNumero);

		List<Analise> analises = linhas.stream().map(l -> {
			String cpf = numeroDoDocumento(l.valor("cpf"));
			return new Analise(l, nomeLimpo(l.valor("nome").texto()), cpf, cpf.isEmpty() ? null : porCpf.get(cpf));
		}).toList();

		// A chave é o CPF: repetido na planilha, todas as linhas ficam com erro, sem o número (RN-8).
		Map<String, List<Analise>> mesmoCpf = analises.stream()
			.filter(a -> !a.cpf.isEmpty())
			.collect(Collectors.groupingBy(a -> a.cpf, LinkedHashMap::new, Collectors.toList()));
		List<Analise> candidatos = new ArrayList<>();
		for (Analise a : analises) {
			List<Analise> grupo = a.cpf.isEmpty() ? List.of(a) : mesmoCpf.get(a.cpf);
			if (grupo.size() > 1) {
				a.erros.put("cpf", "CPF repetido na planilha (" + linhasDe(grupo) + ").");
			}
			if (a.existente == null || grupo.size() > 1) {
				ler(a, tipos, hoje);
			}
			if (a.existente == null) {
				candidatos.add(a);
			}
		}

		// CNH de outro motorista da empresa, ou repetida entre os novos da planilha (RN-8).
		for (Analise a : candidatos) {
			if (a.cnh != null && !a.erros.containsKey("cnhNumero") && porCnh.containsKey(a.cnh)) {
				Motorista dono = porCnh.get(a.cnh);
				a.erros.put("cnhNumero", "Esta CNH já é de " + dono.getNome() + (dono.isAtivo() ? "" : " (desativado)") + ".");
			}
		}
		Map<String, List<Analise>> mesmaCnh = candidatos.stream()
			.filter(a -> a.cnh != null)
			.collect(Collectors.groupingBy(a -> a.cnh, LinkedHashMap::new, Collectors.toList()));
		mesmaCnh.values().forEach(grupo -> {
			if (grupo.size() > 1) {
				grupo.forEach(a -> a.erros.putIfAbsent("cnhNumero", "CNH repetida na planilha (" + linhasDe(grupo) + ")."));
			}
		});

		List<LinhaConferida> conferidas = new ArrayList<>();
		List<Analise> novos = new ArrayList<>();
		for (Analise a : analises) {
			List<String> identificacao = List.of(a.nome,
					ServicoDeMotoristas.cpfValido(a.cpf) ? Motorista.mascararCpf(a.cpf) : "");
			if (!a.erros.isEmpty()) {
				conferidas.add(new LinhaConferida(a.linha.numero(), identificacao, Situacao.COM_ERRO,
						List.of(mensagensDeErro(a, tipos)), Set.of()));
			}
			else if (a.existente != null) {
				conferidas.add(new LinhaConferida(a.linha.numero(), identificacao, Situacao.JA_CADASTRADO,
						List.of(jaCadastrado(a, tipos)), Set.of()));
			}
			else {
				novos.add(a);
				conferidas.add(novo(a, identificacao, tipos, hoje));
			}
		}
		return new Conferencia(List.copyOf(conferidas), planilha -> gravar(novos, tipos, planilha));
	}

	/** Lê e valida os valores de uma linha que pode virar um motorista novo (RN-7 e RN-8). */
	private void ler(Analise a, List<DocumentosDosDonos.Linha> tipos, LocalDate hoje) {
		LinhaLigada l = a.linha;
		Map<String, String> leitura = new LinkedHashMap<>();
		String categoria = null;
		if (!l.valor("cnhCategoria").vazia()) {
			categoria = categoria(l.valor("cnhCategoria").texto());
			if (categoria == null) {
				leitura.put("cnhCategoria", CATEGORIA_INVALIDA);
			}
		}
		String admissao = null;
		Celula celulaDaAdmissao = l.valor("admissao");
		if (!celulaDaAdmissao.vazia()) {
			Optional<LocalDate> data = ValoresDaPlanilha.data(celulaDaAdmissao);
			if (data.isEmpty()) {
				leitura.put("admissao", "Admissão: informe uma data válida (dd/mm/aaaa)");
			}
			else {
				admissao = data.get().toString();
			}
		}
		LocalDate maxima = hoje.plusYears(10);
		for (DocumentosDosDonos.Linha t : tipos) {
			String chave = VALIDADE + t.tipoId();
			Celula c = l.valor(chave);
			if (c.vazia()) {
				continue;
			}
			Optional<LocalDate> data = ValoresDaPlanilha.data(c);
			if (data.isEmpty()) {
				leitura.put(chave, t.tipo() + ": informe uma data válida (dd/mm/aaaa)");
			}
			else if (data.get().isBefore(PRIMEIRA_VALIDADE)) {
				leitura.put(chave, t.tipo() + ": a validade precisa ser a partir de 01/01/2000.");
			}
			else if (data.get().isAfter(maxima)) {
				leitura.put(chave, t.tipo() + ": a validade pode ser no máximo " + DATA.format(maxima) + ".");
			}
			else {
				a.validades.put(t.tipoId(), data.get());
			}
		}
		String cnh = numeroDoDocumento(l.valor("cnhNumero"));
		Map<String, String> regras = new LinkedHashMap<>();
		a.dados = servico.regras(new ServicoDeMotoristas.Dados(a.nome, a.cpf, ValoresDaPlanilha.codigo(l.valor("telefone")),
				cnh, categoria, admissao), regras, true);
		if (!regras.containsKey("cnhNumero")) {
			a.cnh = a.dados.cnhNumero();
		}
		for (String campo : ORDEM) {
			String mensagem = leitura.containsKey(campo) ? leitura.get(campo) : comCampo(campo, regras.get(campo));
			if (mensagem != null && !a.erros.containsKey(campo)) {
				a.erros.put(campo, mensagem);
			}
		}
		leitura.forEach((campo, mensagem) -> {
			if (campo.startsWith(VALIDADE)) {
				a.erros.put(campo, mensagem);
			}
		});
	}

	/** Mensagem do cadastro que não diz o campo ganha o nome dele na frente (RN-8). */
	private static String comCampo(String campo, String mensagem) {
		if (mensagem == null) {
			return null;
		}
		return switch (campo) {
			case "cnhCategoria" -> CATEGORIA_INVALIDA;
			case "admissao" -> "Admissão: " + Character.toLowerCase(mensagem.charAt(0)) + mensagem.substring(1);
			case "nome" -> mensagem.startsWith("Use ") ? "Nome: u" + mensagem.substring(1) : mensagem;
			default -> mensagem;
		};
	}

	/** D e E, e também AD → D e AE → E, sem diferenciar maiúsculas (RN-7, P-1); outra, nula. */
	static String categoria(String texto) {
		return switch (texto.strip().toUpperCase(Locale.ROOT)) {
			case "D", "AD" -> "D";
			case "E", "AE" -> "E";
			default -> null;
		};
	}

	/**
	 * CPF ou número da CNH: só os dígitos, do texto ou do número da célula; com 9 ou 10 dígitos, os
	 * zeros à esquerda que o Excel tirou voltam até 11 (RN-7).
	 */
	static String numeroDoDocumento(Celula c) {
		String digitos = ValoresDaPlanilha.codigo(c).replaceAll("\\D", "");
		if (digitos.length() == 9 || digitos.length() == 10) {
			return "0".repeat(11 - digitos.length()) + digitos;
		}
		return digitos;
	}

	private static String nomeLimpo(String texto) {
		return texto == null ? "" : texto.strip().replaceAll("\\s+", " ");
	}

	/** Todos os erros da linha, na ordem dos campos, separados por "; ". */
	private static String mensagensDeErro(Analise a, List<DocumentosDosDonos.Linha> tipos) {
		List<String> ordem = new ArrayList<>(ORDEM);
		tipos.forEach(t -> ordem.add(VALIDADE + t.tipoId()));
		return ordem.stream().map(a.erros::get).filter(Objects::nonNull).collect(Collectors.joining("; "));
	}

	/**
	 * Novo: "Sem data: …" para os obrigatórios sem validade e "Vai entrar como “Não pode dirigir”: …"
	 * para os obrigatórios já vencidos (011b; RN-9).
	 */
	private static LinhaConferida novo(Analise a, List<String> identificacao, List<DocumentosDosDonos.Linha> tipos,
			LocalDate hoje) {
		List<String> semData = tipos.stream()
			.filter(t -> t.obrigatorio() && !a.validades.containsKey(t.tipoId()))
			.map(t -> TextosDosDocumentos.naFrase(t.tipo()))
			.toList();
		List<DocumentosDosDonos.Vencido> vencidos = tipos.stream()
			.filter(t -> t.obrigatorio() && a.validades.containsKey(t.tipoId())
					&& a.validades.get(t.tipoId()).isBefore(hoje))
			.map(t -> new DocumentosDosDonos.Vencido(t.tipo(), a.validades.get(t.tipoId())))
			.sorted(Comparator.comparing(DocumentosDosDonos.Vencido::validade))
			.toList();
		List<String> mensagens = new ArrayList<>();
		Set<String> marcas = new TreeSet<>();
		if (!semData.isEmpty()) {
			mensagens.add("Sem data: " + TextosDosDocumentos.emLista(semData));
			marcas.add(SEM_DATA);
		}
		if (!vencidos.isEmpty()) {
			mensagens.add("Vai entrar como “Não pode dirigir”: " + TextosDosDocumentos.vencidos(vencidos) + ".");
			marcas.add(NAO_PODE_DIRIGIR);
		}
		if (mensagens.isEmpty()) {
			mensagens.add("Vai ser cadastrado.");
		}
		return new LinhaConferida(a.linha.numero(), identificacao, Situacao.NOVO, List.copyOf(mensagens),
				Set.copyOf(marcas));
	}

	/**
	 * Só os campos ligados a uma coluna e com valor na planilha são comparados. Nome, telefone e número
	 * da CNH entram só pelo nome do campo, sem os valores de nenhum dos lados (RN-8 e RN-10).
	 */
	private String jaCadastrado(Analise a, List<DocumentosDosDonos.Linha> tipos) {
		Motorista m = a.existente;
		if (!m.isAtivo()) {
			return "Já cadastrado (desativado). Nada muda.";
		}
		LinhaLigada l = a.linha;
		List<String> diferencas = new ArrayList<>();
		if (!l.valor("nome").vazia() && !a.nome.equals(m.getNome())) {
			diferencas.add("Nome");
		}
		if (!l.valor("telefone").vazia()
				&& !ValoresDaPlanilha.codigo(l.valor("telefone")).replaceAll("\\D", "").equals(m.getTelefone())) {
			diferencas.add("Telefone");
		}
		if (!l.valor("cnhNumero").vazia() && !numeroDoDocumento(l.valor("cnhNumero")).equals(m.getCnhNumero())) {
			diferencas.add("Número da CNH");
		}
		comparar(diferencas, l, "cnhCategoria", "Categoria da CNH", c -> {
			String categoria = categoria(c.texto());
			return categoria == null ? c.texto().strip() : categoria;
		}, m.getCnhCategoria());
		comparar(diferencas, l, "admissao", "Admissão",
				c -> ValoresDaPlanilha.data(c).map(DATA::format).orElse(c.texto().strip()),
				m.getAdmissao() == null ? "não informada" : DATA.format(m.getAdmissao()));
		if (tipos.stream().anyMatch(t -> !l.valor(VALIDADE + t.tipoId()).vazia())) {
			Map<UUID, LocalDate> atuais = new LinkedHashMap<>();
			documentos.listar(DonoTipo.MOTORISTA, m.getId())
				.stream()
				.filter(d -> d.validade() != null)
				.forEach(d -> atuais.put(d.tipoId(), d.validade()));
			for (DocumentosDosDonos.Linha t : tipos) {
				LocalDate atual = atuais.get(t.tipoId());
				comparar(diferencas, l, VALIDADE + t.tipoId(), validadeDe(t.tipo()),
						c -> ValoresDaPlanilha.data(c).map(DATA::format).orElse(c.texto().strip()),
						atual == null ? "sem data" : DATA.format(atual));
			}
		}
		if (diferencas.isEmpty()) {
			return "Já cadastrado, sem mudança.";
		}
		return "Já cadastrado. A planilha tem outro valor em: " + TextosDosDocumentos.emLista(diferencas)
				+ ". Nada muda: para corrigir, use “Editar” na ficha.";
	}

	/**
	 * "Validade da CNH", "Validade do curso de transporte coletivo": o artigo sai da primeira palavra do
	 * tipo (feminino quando termina em "a", "ção" ou "dade", e a CNH), porque o nome é configurável.
	 */
	static String validadeDe(String tipo) {
		String primeira = ValoresDaPlanilha.normalizar(tipo.split(" ")[0]);
		boolean feminino = primeira.equals("cnh") || primeira.endsWith("a") || primeira.endsWith("cao")
				|| primeira.endsWith("dade");
		return "Validade " + (feminino ? "da " : "do ") + TextosDosDocumentos.naFrase(tipo);
	}

	private static void comparar(List<String> diferencas, LinhaLigada l, String campo, String rotulo,
			Function<Celula, String> naPlanilha, String noSistema) {
		Celula c = l.valor(campo);
		if (c.vazia()) {
			return;
		}
		String valor = naPlanilha.apply(c);
		if (!valor.equals(noSistema)) {
			diferencas.add(rotulo + " (planilha " + valor + "; sistema " + noSistema + ")");
		}
	}

	/** "linhas 3 e 7", "linhas 3, 7 e 9". */
	private static String linhasDe(List<Analise> grupo) {
		return "linhas "
				+ TextosDosDocumentos.emLista(grupo.stream().map(a -> String.valueOf(a.linha.numero())).toList());
	}

	private static Map<String, Motorista> indice(List<Motorista> cadastro, Function<Motorista, String> chave) {
		Map<String, Motorista> indice = new LinkedHashMap<>();
		for (Motorista m : cadastro) {
			String valor = chave.apply(m);
			if (valor != null) {
				indice.put(valor, m);
			}
		}
		return indice;
	}

	// ===== Gravação =====

	/**
	 * Os novos, na ordem da planilha, cada um com as validades informadas, na transação da importação:
	 * qualquer falha desfaz todos. O histórico diz de qual planilha ele veio (RN-13). O registro guarda
	 * só o id (RN-12).
	 */
	private List<Cadastrado> gravar(List<Analise> novos, List<DocumentosDosDonos.Linha> tipos, String planilha) {
		List<Cadastrado> cadastrados = new ArrayList<>();
		for (Analise a : novos) {
			List<LinhaDoCadastro> linhas = tipos.stream()
				.filter(t -> a.validades.containsKey(t.tipoId()))
				.map(t -> new LinhaDoCadastro(t.tipoId(), null, null, a.validades.get(t.tipoId()).toString(), null))
				.toList();
			Motorista m = auditoria.comDetalhe(Map.of("planilha", planilha), () -> servico.gravarNovo(a.dados, linhas));
			cadastrados.add(new Cadastrado(m.getId(), null));
		}
		return cadastrados;
	}

}
