package br.com.movia.frota.internal;

import java.text.NumberFormat;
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
 * A planilha da frota (demanda 012): os campos do ônibus, do CRLV e as validades dos tipos de documento
 * ativos da empresa; a conferência de cada linha com as regras e mensagens do cadastro (006 e 011c); e a
 * gravação dos novos com os documentos. Já cadastrado nunca muda (RN-16). Tudo na empresa da sessão
 * (RLS): nenhuma mensagem cita ônibus de outra empresa.
 */
@Component
class ImportacaoDeOnibus implements ImportadorDePlanilha {

	static final String SEM_DATA = "sem_data";
	static final String PARADO = "parado";
	static final String VALIDADE = "validade:";
	private static final LocalDate PRIMEIRA_VALIDADE = LocalDate.of(2000, 1, 1);
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");
	private static final Map<String, String> ROTULO_DO_TIPO = Map.of("onibus", "Ônibus", "micro", "Micro", "van",
			"Van");

	private static final Textos TEXTOS = new Textos("A planilha não tem nenhuma linha de ônibus.",
			"A planilha passa de 5 MB. Apague as colunas que não são da frota ou envie um CSV.",
			"Nenhum ônibus novo para importar.",
			"A frota mudou desde a conferência. Confira de novo antes de importar.", List.of("Prefixo", "Placa"));

	/** Os campos do ônibus e do CRLV, na ordem da tela (RN-8), com os títulos reconhecidos (RN-10). */
	private static final List<Campo> CAMPOS_DO_ONIBUS = List.of(
			new Campo("prefixo", "Prefixo", "Ônibus", true,
					List.of("prefixo", "nº do carro", "número do carro", "carro")),
			new Campo("placa", "Placa", "Ônibus", true, List.of("placa")),
			new Campo("modelo", "Modelo", "Ônibus", true, List.of("modelo")),
			new Campo("ano", "Ano", "Ônibus", true, List.of("ano", "ano de fabricação", "ano fab")),
			new Campo("lugares", "Lugares", "Ônibus", true, List.of("lugares", "capacidade", "assentos")),
			new Campo("tipo", "Tipo", "Ônibus", false, List.of("tipo")),
			new Campo("carroceria", "Carroceria", "Ônibus", false, List.of("carroceria")),
			new Campo("kmAtual", "Km atual", "Ônibus", false, List.of("km", "km atual", "quilometragem", "hodômetro")),
			new Campo("arCondicionado", "Ar-condicionado", "Ônibus", false,
					List.of("ar", "ar-condicionado", "ar condicionado")),
			new Campo("acessibilidade", "Acessibilidade (elevador)", "Ônibus", false,
					List.of("acessibilidade", "elevador")),
			new Campo("renavam", "RENAVAM", "Do CRLV", false, List.of("renavam")),
			new Campo("chassi", "Chassi", "Do CRLV", false, List.of("chassi", "nº do chassi")));

	/** Ordem das mensagens de uma linha: a dos campos. */
	private static final List<String> ORDEM = List.of("prefixo", "placa", "tipo", "modelo", "carroceria", "ano",
			"lugares", "kmAtual", "arCondicionado", "acessibilidade", "renavam", "chassi");

	private static final Map<String, String> ROTULO_NA_MENSAGEM = Map.of("prefixo", "Prefixo", "placa", "Placa",
			"modelo", "Modelo", "carroceria", "Carroceria", "ano", "Ano", "lugares", "Lugares", "kmAtual", "Km atual");

	private final Veiculos veiculos;
	private final ServicoDeOnibus servico;
	private final DocumentosDosDonos documentos;
	private final Auditoria auditoria;

	ImportacaoDeOnibus(Veiculos veiculos, ServicoDeOnibus servico, DocumentosDosDonos documentos,
			Auditoria auditoria) {
		this.veiculos = veiculos;
		this.servico = servico;
		this.documentos = documentos;
		this.auditoria = auditoria;
	}

	@Override
	public String oQue() {
		return "onibus";
	}

	/** Quem tem {@code importar_planilhas} (050a; antes, só o administrador, RN-2). */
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
		List<Campo> campos = new ArrayList<>(CAMPOS_DO_ONIBUS);
		for (DocumentosDosDonos.Linha tipo : documentos.modelo(DonoTipo.VEICULO)) {
			String nome = tipo.tipo();
			campos.add(new Campo(VALIDADE + tipo.tipoId(), "Validade: " + nome, "Documentos", false,
					List.of(nome, "vencimento " + nome, "validade " + nome, "venc. " + nome)));
		}
		return List.copyOf(campos);
	}

	@Override
	public List<Padrao> padroes() {
		List<Opcao> comOuSem = List.of(new Opcao("com", "Com"), new Opcao("sem", "Sem"));
		return List.of(
				new Padrao("tipo", "Tipo",
						List.of(new Opcao("onibus", "Ônibus"), new Opcao("micro", "Micro"), new Opcao("van", "Van")),
						"onibus"),
				new Padrao("arCondicionado", "Ar-condicionado", comOuSem, "com"),
				new Padrao("acessibilidade", "Acessibilidade", comOuSem, "sem"));
	}

	/** As instruções do modelo da planilha (060a); os exemplos são fictícios e a conferência os aceita (RN-5). */
	@Override
	public Preenchimento preenchimento(Campo campo) {
		if (campo.chave().startsWith(VALIDADE)) {
			return new Preenchimento("Data de vencimento no formato dd/mm/aaaa. Em branco, o documento fica sem data "
					+ "para completar depois.", "31/12/2027");
		}
		return switch (campo.chave()) {
			case "prefixo" -> new Preenchimento("O número do carro na empresa: letras, números ou hífen, até 10.",
					"1019");
			case "placa" -> new Preenchimento("No formato antigo (ABC1234) ou Mercosul (ABC1D23).", "ABC1D23");
			case "modelo" -> new Preenchimento("Marca e modelo do chassi, até 80 caracteres.", "Volkswagen 17.230 OD");
			case "ano" -> new Preenchimento("Ano de fabricação, com 4 dígitos, a partir de 1995.", "2019");
			case "lugares" -> new Preenchimento("Quantidade de lugares para passageiros, entre 8 e 60.", "44");
			case "tipo" -> new Preenchimento("Ônibus, Micro ou Van. Em branco, vale o padrão escolhido na importação.",
					"Ônibus");
			case "carroceria" -> new Preenchimento("Fabricante e modelo da carroceria, até 80 caracteres.",
					"Marcopolo Torino");
			case "kmAtual" -> new Preenchimento("Quilometragem do hodômetro, só números.", "152340");
			case "arCondicionado", "acessibilidade" -> new Preenchimento(
					"Sim ou Não. Em branco, vale o padrão escolhido na importação.", "Sim");
			case "renavam" -> new Preenchimento("O RENAVAM do CRLV, com 9 a 11 números.", "01234567897");
			case "chassi" -> new Preenchimento("O chassi do CRLV: 17 letras e números, sem I, O e Q.",
					"9BWZZZ377VT004251");
			default -> Preenchimento.NENHUM;
		};
	}

	// ===== Conferência =====

	/** O que se sabe de uma linha depois de lida e conferida. */
	private static final class Analise {

		final LinhaLigada linha;
		final String prefixo;
		final String placa;
		final Veiculo existente;
		final Map<String, String> erros = new LinkedHashMap<>();
		ServicoDeOnibus.Dados dados;
		String renavam;
		String chassi;
		final Map<UUID, LocalDate> validades = new LinkedHashMap<>();

		Analise(LinhaLigada linha, String prefixo, String placa, Veiculo existente) {
			this.linha = linha;
			this.prefixo = prefixo;
			this.placa = placa;
			this.existente = existente;
		}

	}

	@Override
	public Conferencia conferir(List<LinhaLigada> linhas, Map<String, String> padroes) {
		LocalDate hoje = documentos.hoje();
		List<DocumentosDosDonos.Linha> tipos = documentos.modelo(DonoTipo.VEICULO);
		List<Veiculo> frota = veiculos.findAll();
		Map<String, Veiculo> porPrefixo = indice(frota, Veiculo::getPrefixo);
		Map<String, Veiculo> porPlaca = indice(frota, Veiculo::getPlaca);
		Map<String, Veiculo> porRenavam = indice(frota, Veiculo::getRenavam);
		Map<String, Veiculo> porChassi = indice(frota, Veiculo::getChassi);

		List<Analise> analises = linhas.stream().map(l -> {
			String prefixo = ServicoDeOnibus.normalizarPrefixo(ValoresDaPlanilha.codigo(l.valor("prefixo")));
			String placa = ServicoDeOnibus.normalizarPlaca(l.valor("placa").texto());
			return new Analise(l, prefixo, placa, prefixo.isEmpty() ? null : porPrefixo.get(prefixo));
		}).toList();

		Map<String, List<Analise>> mesmoPrefixo = analises.stream()
			.filter(a -> !a.prefixo.isEmpty())
			.collect(Collectors.groupingBy(a -> a.prefixo, LinkedHashMap::new, Collectors.toList()));
		List<Analise> candidatos = new ArrayList<>();
		for (Analise a : analises) {
			List<Analise> grupo = a.prefixo.isEmpty() ? List.of(a) : mesmoPrefixo.get(a.prefixo);
			if (grupo.size() > 1) {
				a.erros.put("prefixo", "Prefixo " + a.prefixo + " repetido na planilha (" + linhasDe(grupo) + ").");
			}
			if (a.existente == null || grupo.size() > 1) {
				ler(a, padroes, tipos, hoje);
			}
			if (a.existente == null) {
				candidatos.add(a);
			}
		}

		// Placa, RENAVAM e chassi de outro ônibus da empresa, ou repetidos entre os novos da planilha.
		for (Analise a : candidatos) {
			if (!a.erros.containsKey("placa") && porPlaca.containsKey(a.placa)) {
				a.erros.put("placa", "Essa placa já é do ônibus " + rotulo(porPlaca.get(a.placa)) + ".");
			}
			if (a.renavam != null && !a.erros.containsKey("renavam") && porRenavam.containsKey(a.renavam)) {
				a.erros.put("renavam", "Este RENAVAM já é do ônibus " + rotulo(porRenavam.get(a.renavam)) + ".");
			}
			if (a.chassi != null && !a.erros.containsKey("chassi") && porChassi.containsKey(a.chassi)) {
				a.erros.put("chassi", "Este chassi já é do ônibus " + rotulo(porChassi.get(a.chassi)) + ".");
			}
		}
		repetidos(candidatos, "placa", a -> a.placa.isEmpty() ? null : a.placa,
				(valor, grupo) -> "Placa " + valor + " repetida na planilha (" + linhasDe(grupo) + ").");
		repetidos(candidatos, "renavam", a -> a.renavam,
				(valor, grupo) -> "RENAVAM repetido na planilha (" + linhasDe(grupo) + ").");
		repetidos(candidatos, "chassi", a -> a.chassi,
				(valor, grupo) -> "Chassi repetido na planilha (" + linhasDe(grupo) + ").");

		List<LinhaConferida> conferidas = new ArrayList<>();
		List<Analise> novos = new ArrayList<>();
		for (Analise a : analises) {
			List<String> identificacao = List.of(a.prefixo, a.placa);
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

	/** Lê e valida os valores de uma linha que pode virar um ônibus novo (RN-12 e RN-14). */
	private void ler(Analise a, Map<String, String> padroes, List<DocumentosDosDonos.Linha> tipos, LocalDate hoje) {
		LinhaLigada l = a.linha;
		Map<String, String> leitura = new LinkedHashMap<>();
		String tipo = padroes.get("tipo");
		if (!l.valor("tipo").vazia()) {
			tipo = tipo(l.valor("tipo").texto());
			if (tipo == null) {
				leitura.put("tipo", "Tipo: use Ônibus, Micro ou Van");
			}
		}
		Integer ano = inteiro(l.valor("ano"), ValoresDaPlanilha.inteiro(l.valor("ano")), "ano", "Ano", leitura);
		Integer lugares = inteiro(l.valor("lugares"), ValoresDaPlanilha.inteiro(l.valor("lugares")), "lugares",
				"Lugares", leitura);
		Integer km = inteiro(l.valor("kmAtual"), ValoresDaPlanilha.inteiroComMilhar(l.valor("kmAtual")), "kmAtual",
				"Km atual", leitura);
		Boolean ar = simOuNao(l.valor("arCondicionado"), padroes.get("arCondicionado"), "arCondicionado",
				"Ar-condicionado", leitura);
		Boolean elevador = simOuNao(l.valor("acessibilidade"), padroes.get("acessibilidade"), "acessibilidade",
				"Acessibilidade", leitura);
		Celula renavam = l.valor("renavam");
		if (!renavam.vazia()) {
			a.renavam = RegrasDoCrlv.renavam(ValoresDaPlanilha.codigo(renavam));
			if (a.renavam == null) {
				leitura.put("renavam", RegrasDoCrlv.RENAVAM_INVALIDO);
			}
		}
		Celula chassi = l.valor("chassi");
		if (!chassi.vazia()) {
			a.chassi = RegrasDoCrlv.chassi(chassi.texto());
			if (a.chassi == null) {
				leitura.put("chassi", RegrasDoCrlv.CHASSI_INVALIDO);
			}
		}
		LocalDate maxima = hoje.plusYears(10);
		for (DocumentosDosDonos.Linha t : tipos) {
			Celula c = l.valor(VALIDADE + t.tipoId());
			if (c.vazia()) {
				continue;
			}
			Optional<LocalDate> data = ValoresDaPlanilha.data(c);
			String chave = VALIDADE + t.tipoId();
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
		String modelo = l.valor("modelo").texto().strip();
		String carroceria = l.valor("carroceria").texto().strip();
		a.dados = new ServicoDeOnibus.Dados(a.prefixo, a.placa, tipo, modelo.isEmpty() ? null : modelo,
				carroceria.isEmpty() ? null : carroceria, ano, lugares, km, ar, elevador);
		Map<String, String> regras = servico.validar(a.dados, a.prefixo, a.placa, true);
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

	/** Mensagem do cadastro que não diz o campo ganha o nome dele na frente (RN-14). */
	private static String comCampo(String campo, String mensagem) {
		if (mensagem == null || !mensagem.startsWith("Use ")) {
			return mensagem;
		}
		return ROTULO_NA_MENSAGEM.getOrDefault(campo, campo) + ": u" + mensagem.substring(1);
	}

	private static Integer inteiro(Celula c, Optional<Long> lido, String campo, String rotulo,
			Map<String, String> erros) {
		if (c.vazia()) {
			return null;
		}
		if (lido.isEmpty()) {
			erros.put(campo, rotulo + ": use um número inteiro");
			return null;
		}
		return (int) Math.min(lido.get(), Integer.MAX_VALUE);
	}

	private static Boolean simOuNao(Celula c, String padrao, String campo, String rotulo, Map<String, String> erros) {
		if (c.vazia()) {
			return "com".equals(padrao);
		}
		Optional<Boolean> lido = ValoresDaPlanilha.simOuNao(c);
		if (lido.isEmpty()) {
			erros.put(campo, rotulo + ": use Sim ou Não");
			return "com".equals(padrao);
		}
		return lido.get();
	}

	/** ônibus, onibus, micro, micro-ônibus, microônibus, van (sem diferenciar maiúsculas e acentos). */
	static String tipo(String texto) {
		return switch (ValoresDaPlanilha.normalizar(texto)) {
			case "onibus" -> "onibus";
			case "micro", "micro-onibus", "microonibus", "micro onibus" -> "micro";
			case "van" -> "van";
			default -> null;
		};
	}

	private static void repetidos(List<Analise> candidatos, String campo, Function<Analise, String> valor,
			java.util.function.BiFunction<String, List<Analise>, String> mensagem) {
		Map<String, List<Analise>> grupos = candidatos.stream()
			.filter(a -> valor.apply(a) != null)
			.collect(Collectors.groupingBy(valor, LinkedHashMap::new, Collectors.toList()));
		grupos.forEach((v, grupo) -> {
			if (grupo.size() > 1) {
				for (Analise a : grupo) {
					a.erros.putIfAbsent(campo, mensagem.apply(v, grupo));
				}
			}
		});
	}

	/** Todos os erros da linha, na ordem dos campos, separados por "; " (RN-14). */
	private static String mensagensDeErro(Analise a, List<DocumentosDosDonos.Linha> tipos) {
		List<String> ordem = new ArrayList<>(ORDEM);
		tipos.forEach(t -> ordem.add(VALIDADE + t.tipoId()));
		return ordem.stream().map(a.erros::get).filter(Objects::nonNull).collect(Collectors.joining("; "));
	}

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
			mensagens.add("Vai entrar parado: " + TextosDosDocumentos.vencidos(vencidos) + ".");
			marcas.add(PARADO);
		}
		if (mensagens.isEmpty()) {
			mensagens.add("Vai ser cadastrado.");
		}
		return new LinhaConferida(a.linha.numero(), identificacao, Situacao.NOVO, List.copyOf(mensagens),
				Set.copyOf(marcas));
	}

	/**
	 * Só os campos ligados a uma coluna e com valor na planilha são comparados; RENAVAM e chassi entram
	 * só pelo nome, sem os valores (RN-16).
	 */
	private String jaCadastrado(Analise a, List<DocumentosDosDonos.Linha> tipos) {
		Veiculo v = a.existente;
		if (!v.isAtivo()) {
			return "Já cadastrado (desativado). Nada muda.";
		}
		LinhaLigada l = a.linha;
		List<String> diferencas = new ArrayList<>();
		comparar(diferencas, l, "placa", "Placa", c -> ServicoDeOnibus.normalizarPlaca(c.texto()), v.getPlaca());
		comparar(diferencas, l, "tipo", "Tipo", c -> {
			String t = tipo(c.texto());
			return t == null ? c.texto().strip() : ROTULO_DO_TIPO.get(t);
		}, ROTULO_DO_TIPO.get(v.getTipo()));
		comparar(diferencas, l, "modelo", "Modelo", c -> c.texto().strip(), v.getModelo());
		comparar(diferencas, l, "carroceria", "Carroceria", c -> c.texto().strip(),
				v.getCarroceria() == null ? "—" : v.getCarroceria());
		comparar(diferencas, l, "ano", "Ano", c -> numeroOuTexto(c, ValoresDaPlanilha.inteiro(c)),
				String.valueOf(v.getAno()));
		comparar(diferencas, l, "lugares", "Lugares", c -> numeroOuTexto(c, ValoresDaPlanilha.inteiro(c)),
				String.valueOf(v.getLugares()));
		comparar(diferencas, l, "kmAtual", "Km atual",
				c -> ValoresDaPlanilha.inteiroComMilhar(c).map(ImportacaoDeOnibus::milhar).orElse(c.texto().strip()),
				v.getKmAtual() == null ? "não informado" : milhar(v.getKmAtual()));
		comparar(diferencas, l, "arCondicionado", "Ar-condicionado", ImportacaoDeOnibus::comOuSem,
				v.isArCondicionado() ? "Com" : "Sem");
		comparar(diferencas, l, "acessibilidade", "Acessibilidade", ImportacaoDeOnibus::comOuSem,
				v.isAcessibilidade() ? "Com" : "Sem");
		if (!l.valor("renavam").vazia()
				&& !Objects.equals(RegrasDoCrlv.renavam(ValoresDaPlanilha.codigo(l.valor("renavam"))), v.getRenavam())) {
			diferencas.add("RENAVAM");
		}
		if (!l.valor("chassi").vazia() && !Objects.equals(RegrasDoCrlv.chassi(l.valor("chassi").texto()), v.getChassi())) {
			diferencas.add("Chassi");
		}
		if (tipos.stream().anyMatch(t -> !l.valor(VALIDADE + t.tipoId()).vazia())) {
			Map<UUID, LocalDate> atuais = new LinkedHashMap<>();
			documentos.listar(DonoTipo.VEICULO, v.getId())
				.stream()
				.filter(d -> d.validade() != null)
				.forEach(d -> atuais.put(d.tipoId(), d.validade()));
			for (DocumentosDosDonos.Linha t : tipos) {
				LocalDate atual = atuais.get(t.tipoId());
				comparar(diferencas, l, VALIDADE + t.tipoId(), t.tipo(),
						c -> ValoresDaPlanilha.data(c).map(DATA::format).orElse(c.texto().strip()),
						atual == null ? "sem data" : DATA.format(atual));
			}
		}
		if (diferencas.isEmpty()) {
			return "Já cadastrado, sem mudança.";
		}
		return "Já cadastrado. A planilha tem outro valor em: " + String.join(", ", diferencas)
				+ ". Nada muda: para corrigir, use “Editar” na ficha.";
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

	private static String numeroOuTexto(Celula c, Optional<Long> lido) {
		return lido.map(String::valueOf).orElse(c.texto().strip());
	}

	private static String comOuSem(Celula c) {
		return ValoresDaPlanilha.simOuNao(c).map(s -> s ? "Com" : "Sem").orElse(c.texto().strip());
	}

	private static String milhar(long n) {
		return NumberFormat.getIntegerInstance(PT_BR).format(n);
	}

	private static String rotulo(Veiculo v) {
		return v.getPrefixo() + (v.isAtivo() ? "" : " (desativado)");
	}

	/** "linhas 21 e 22", "linhas 8, 12 e 30". */
	private static String linhasDe(List<Analise> grupo) {
		return "linhas " + TextosDosDocumentos.emLista(grupo.stream().map(a -> String.valueOf(a.linha.numero())).toList());
	}

	private static Map<String, Veiculo> indice(List<Veiculo> frota, Function<Veiculo, String> chave) {
		Map<String, Veiculo> indice = new LinkedHashMap<>();
		for (Veiculo v : frota) {
			String valor = chave.apply(v);
			if (valor != null) {
				indice.put(valor, v);
			}
		}
		return indice;
	}

	// ===== Gravação =====

	/**
	 * Os novos, na ordem da planilha, cada um com os documentos informados, na transação da importação:
	 * qualquer falha desfaz todos (RN-18). O histórico do ônibus diz de qual planilha ele veio (RN-22).
	 */
	private List<Cadastrado> gravar(List<Analise> novos, List<DocumentosDosDonos.Linha> tipos, String planilha) {
		List<Cadastrado> cadastrados = new ArrayList<>();
		for (Analise a : novos) {
			List<LinhaDoCadastro> linhas = tipos.stream()
				.filter(t -> a.validades.containsKey(t.tipoId()))
				.map(t -> new LinhaDoCadastro(t.tipoId(), null, null, a.validades.get(t.tipoId()).toString(), null))
				.toList();
			Veiculo v = auditoria.comDetalhe(Map.of("planilha", planilha),
					() -> servico.gravarNovo(a.dados, a.prefixo, a.placa, a.renavam, a.chassi, linhas));
			cadastrados.add(new Cadastrado(v.getId(), v.getPrefixo()));
		}
		return cadastrados;
	}

}
