package br.com.movia.plataforma.internal;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.Funcionalidade;
import br.com.movia.empresas.PlanosDoMovia;
import br.com.movia.empresas.PlanosDoMovia.FuncionalidadeDoCatalogo;
import br.com.movia.empresas.PlanosDoMovia.Mudanca;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Plataforma › Planos (demanda 050e): o admin Movia cadastra os planos (preço de referência, mínimo de ônibus,
 * funcionalidades e observações comerciais) e edita o nome exibido e a descrição das funcionalidades. Preços e regras
 * comerciais são só registrados: nada é cobrado. Sem exclusão: o plano só fica inativo (RN-5).
 */
@Service
class ServicoDePlanos {

	static final String INFORME_O_NOME = "Informe o nome";
	static final String NOME_CURTO_OU_LONGO = "Use de 2 a 40 caracteres";
	static final String NOME_REPETIDO = "Já existe um plano com este nome.";
	static final String PRECO_INVALIDO = "Informe um preço maior que zero.";
	static final String MINIMO_INVALIDO = "Use um número inteiro de 1 a 999.";
	static final String ESCOLHA_UMA_FUNCIONALIDADE = "Escolha pelo menos uma funcionalidade além do Início.";
	static final String OBSERVACOES_LONGAS = "Use até 1.000 caracteres.";
	static final String PRINCIPAL_INATIVO = "O plano principal precisa estar ativo.";
	static final String PLANO_MUDOU = "Este plano mudou enquanto você editava. Abra de novo para ver a versão atual.";
	static final String FUNCIONALIDADE_MUDOU = "Esta funcionalidade mudou enquanto você editava. Abra de novo para ver a versão atual.";
	static final String NOME_DA_FUNCIONALIDADE = "Use de 2 a 60 caracteres";
	static final String DESCRICAO_LONGA = "Use até 200 caracteres";
	static final BigDecimal PRECO_MAXIMO = new BigDecimal("999999999999.99");
	static final int MAXIMO_DAS_OBSERVACOES = 1000;

	/** O que a tela manda ao salvar o plano. */
	record Pedido(String nome, BigDecimal precoPorOnibus, Integer minimoDeOnibus, Boolean principal,
			List<String> funcionalidades, String observacoes, Boolean ativo, Integer versao) {
	}

	/** O que a tela manda ao salvar a funcionalidade (RN-1). */
	record PedidoDaFuncionalidade(String nome, String descricao, Integer versao) {
	}

	/**
	 * Uma linha da lista e o painel (RN-4 e RN-5).
	 *
	 * @param clientes quantos clientes, ativos e inativos, estão no plano
	 */
	record Plano(UUID id, String nome, BigDecimal precoPorOnibus, Integer minimoDeOnibus, boolean principal,
			boolean ativo, String observacoes, List<String> funcionalidades, long clientes, int versao) {
	}

	/**
	 * Uma funcionalidade do catálogo (RN-1).
	 *
	 * @param fixa o Início: sempre incluída, não se desmarca
	 */
	record FuncionalidadeDoPlano(String codigo, String nome, String descricao, boolean fixa, int versao) {
	}

	private final PlanosDoMovia planos;
	private final TransactionTemplate transacao;

	ServicoDePlanos(PlanosDoMovia planos, TransactionTemplate transacao) {
		this.planos = planos;
		this.transacao = transacao;
	}

	List<Plano> listar() {
		return transacao.execute(s -> {
			Map<UUID, Long> clientes = planos.clientesPorPlano();
			return planos.planos().stream().map(p -> plano(p, clientes.getOrDefault(p.id(), 0L))).toList();
		});
	}

	Plano buscar(UUID id) {
		return listar().stream()
			.filter(p -> p.id().equals(id))
			.findFirst()
			.orElseThrow(ProblemaDosClientes::planoNaoEncontrado);
	}

	List<FuncionalidadeDoPlano> funcionalidades() {
		return transacao.execute(s -> planos.funcionalidades().stream().map(ServicoDePlanos::funcionalidade).toList());
	}

	Plano criar(Pedido pedido) {
		UUID id = UUID.randomUUID();
		transacao.executeWithoutResult(s -> {
			List<PlanosDoMovia.Plano> atuais = planos.planos();
			PlanosDoMovia.Plano novo = conferir(id, pedido, atuais, 0);
			Map<String, String> nomes = nomesDasFuncionalidades();
			List<Mudanca> mudancas = new ArrayList<>();
			mudancas.add(new Mudanca("nome", null, novo.nome()));
			mudancas.add(new Mudanca("preco", null, preco(novo.precoPorOnibus())));
			mudancas.add(new Mudanca("minimo", null, minimo(novo.minimoDeOnibus())));
			mudancas.add(new Mudanca("principal", null, simOuNao(novo.principal())));
			mudancas.add(new Mudanca("funcionalidades", null, nomes(novo.funcionalidades(), nomes)));
			mudancas.add(new Mudanca("observacoes", null, novo.observacoes()));
			mudancas.add(new Mudanca("situacao", null, situacao(novo.ativo())));
			gravar(novo, true, mudancas);
		});
		return buscar(id);
	}

	Plano alterar(UUID id, Pedido pedido) {
		transacao.executeWithoutResult(s -> {
			List<PlanosDoMovia.Plano> atuais = planos.planos();
			PlanosDoMovia.Plano atual = atuais.stream()
				.filter(p -> p.id().equals(id))
				.findFirst()
				.orElseThrow(ProblemaDosClientes::planoNaoEncontrado);
			if (pedido.versao() == null || pedido.versao() != atual.versao()) {
				throw ProblemaDosClientes.conflitoCom(PLANO_MUDOU);
			}
			PlanosDoMovia.Plano novo = conferir(id, pedido, atuais, atual.versao());
			Map<String, String> nomes = nomesDasFuncionalidades();
			List<Mudanca> mudancas = new ArrayList<>();
			comparar(mudancas, "nome", atual.nome(), novo.nome());
			comparar(mudancas, "preco", preco(atual.precoPorOnibus()), preco(novo.precoPorOnibus()));
			comparar(mudancas, "minimo", minimo(atual.minimoDeOnibus()), minimo(novo.minimoDeOnibus()));
			comparar(mudancas, "principal", simOuNao(atual.principal()), simOuNao(novo.principal()));
			comparar(mudancas, "funcionalidades", nomes(atual.funcionalidades(), nomes),
					nomes(novo.funcionalidades(), nomes));
			comparar(mudancas, "observacoes", atual.observacoes(), novo.observacoes());
			comparar(mudancas, "situacao", situacao(atual.ativo()), situacao(novo.ativo()));
			if (mudancas.isEmpty()) {
				return;
			}
			gravar(novo, false, mudancas);
		});
		return buscar(id);
	}

	FuncionalidadeDoPlano alterarFuncionalidade(String codigo, PedidoDaFuncionalidade pedido) {
		transacao.executeWithoutResult(s -> {
			FuncionalidadeDoCatalogo atual = planos.funcionalidades()
				.stream()
				.filter(f -> f.codigo().equals(codigo))
				.findFirst()
				.orElseThrow(ProblemaDosClientes::funcionalidadeNaoEncontrada);
			if (pedido.versao() == null || pedido.versao() != atual.versao()) {
				throw ProblemaDosClientes.conflitoCom(FUNCIONALIDADE_MUDOU);
			}
			Map<String, String> erros = new LinkedHashMap<>();
			String nome = pedido.nome() == null ? "" : pedido.nome().strip();
			if (nome.isEmpty()) {
				erros.put("nome", INFORME_O_NOME);
			}
			else if (nome.length() < 2 || nome.length() > 60) {
				erros.put("nome", NOME_DA_FUNCIONALIDADE);
			}
			String descricao = vazioENulo(pedido.descricao());
			if (descricao != null && descricao.length() > 200) {
				erros.put("descricao", DESCRICAO_LONGA);
			}
			if (!erros.isEmpty()) {
				throw ProblemaDosClientes.camposInvalidos(erros);
			}
			List<Mudanca> mudancas = new ArrayList<>();
			comparar(mudancas, "nome", atual.nome(), nome);
			comparar(mudancas, "descricao", atual.descricao(), descricao);
			if (mudancas.isEmpty()) {
				return;
			}
			if (!planos.gravarFuncionalidade(codigo, nome, descricao, atual.versao(), autor(), mudancas)) {
				throw ProblemaDosClientes.conflitoCom(FUNCIONALIDADE_MUDOU);
			}
		});
		return funcionalidades().stream().filter(f -> f.codigo().equals(codigo)).findFirst().orElseThrow();
	}

	// --- validações (RN-5) ---

	private PlanosDoMovia.Plano conferir(UUID id, Pedido pedido, List<PlanosDoMovia.Plano> atuais, int versao) {
		Map<String, String> erros = new LinkedHashMap<>();
		String nome = pedido.nome() == null ? "" : pedido.nome().strip();
		if (nome.isEmpty()) {
			erros.put("nome", INFORME_O_NOME);
		}
		else if (nome.length() < 2 || nome.length() > 40) {
			erros.put("nome", NOME_CURTO_OU_LONGO);
		}
		else if (atuais.stream()
			.anyMatch(p -> !p.id().equals(id) && ServicoDePerfis.semAcento(p.nome()).equals(ServicoDePerfis.semAcento(nome)))) {
			erros.put("nome", NOME_REPETIDO);
		}
		BigDecimal preco = pedido.precoPorOnibus();
		if (preco != null && (preco.signum() <= 0 || preco.compareTo(PRECO_MAXIMO) > 0
				|| preco.stripTrailingZeros().scale() > 2)) {
			erros.put("precoPorOnibus", PRECO_INVALIDO);
		}
		Integer minimo = pedido.minimoDeOnibus();
		if (minimo != null && (minimo < 1 || minimo > 999)) {
			erros.put("minimoDeOnibus", MINIMO_INVALIDO);
		}
		List<String> funcionalidades = funcionalidadesDo(pedido, erros);
		String observacoes = vazioENulo(pedido.observacoes());
		if (observacoes != null && observacoes.length() > MAXIMO_DAS_OBSERVACOES) {
			erros.put("observacoes", OBSERVACOES_LONGAS);
		}
		boolean principal = Boolean.TRUE.equals(pedido.principal());
		boolean ativo = pedido.ativo() == null || pedido.ativo();
		if (principal && !ativo) {
			erros.put("principal", PRINCIPAL_INATIVO);
		}
		if (!erros.isEmpty()) {
			throw ProblemaDosClientes.camposInvalidos(erros);
		}
		return new PlanosDoMovia.Plano(id, nome, preco == null ? null : preco.setScale(2, java.math.RoundingMode.UNNECESSARY),
				minimo, principal, ativo, observacoes, funcionalidades, versao);
	}

	/** As funcionalidades marcadas, na ordem do catálogo, sempre com o Início; pelo menos uma além dele (RN-5). */
	private static List<String> funcionalidadesDo(Pedido pedido, Map<String, String> erros) {
		Set<String> pedidas = pedido.funcionalidades() == null ? new LinkedHashSet<>()
				: new LinkedHashSet<>(pedido.funcionalidades());
		List<String> validas = new ArrayList<>();
		for (Funcionalidade f : Funcionalidade.values()) {
			if (pedidas.remove(f.codigo()) || f == Funcionalidade.INICIO) {
				validas.add(f.codigo());
			}
		}
		if (!pedidas.isEmpty()) {
			erros.put("funcionalidades", "Funcionalidade desconhecida: " + pedidas.iterator().next());
		}
		else if (validas.size() < 2) {
			erros.put("funcionalidades", ESCOLHA_UMA_FUNCIONALIDADE);
		}
		return validas;
	}

	private void gravar(PlanosDoMovia.Plano plano, boolean criar, List<Mudanca> mudancas) {
		try {
			if (!planos.gravarPlano(plano, criar, autor(), mudancas)) {
				throw ProblemaDosClientes.conflitoCom(PLANO_MUDOU);
			}
		}
		catch (DuplicateKeyException corrida) {
			// Outro plano ficou com o nome entre a conferência e a gravação.
			throw ProblemaDosClientes.camposInvalidos(Map.of("nome", NOME_REPETIDO));
		}
	}

	private static UUID autor() {
		return UsuarioLogado.atual().orElseThrow().usuarioId();
	}

	private Map<String, String> nomesDasFuncionalidades() {
		Map<String, String> nomes = new LinkedHashMap<>();
		planos.funcionalidades().forEach(f -> nomes.put(f.codigo(), f.nome()));
		return nomes;
	}

	private static Plano plano(PlanosDoMovia.Plano p, long clientes) {
		return new Plano(p.id(), p.nome(), p.precoPorOnibus(), p.minimoDeOnibus(), p.principal(), p.ativo(),
				p.observacoes(), p.funcionalidades(), clientes, p.versao());
	}

	private static FuncionalidadeDoPlano funcionalidade(FuncionalidadeDoCatalogo f) {
		return new FuncionalidadeDoPlano(f.codigo(), f.nome(), f.descricao(), Funcionalidade.INICIO.codigo().equals(f.codigo()),
				f.versao());
	}

	// --- textos do registro (RN-17) ---

	private static void comparar(List<Mudanca> mudancas, String campo, String antes, String depois) {
		if (!Objects.equals(antes, depois)) {
			mudancas.add(new Mudanca(campo, antes, depois));
		}
	}

	/** "R$ 45,00 por ônibus/mês" ou "Sob consulta" (RN-4). */
	static String preco(BigDecimal preco) {
		if (preco == null) {
			return "Sob consulta";
		}
		NumberFormat formato = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("pt-BR"));
		return formato.format(preco).replace(' ', ' ') + " por ônibus/mês";
	}

	private static String minimo(Integer minimo) {
		return minimo == null ? "—" : minimo + " ônibus";
	}

	private static String simOuNao(boolean valor) {
		return valor ? "sim" : "não";
	}

	private static String situacao(boolean ativo) {
		return ativo ? "Ativo" : "Inativo";
	}

	private static String nomes(List<String> codigos, Map<String, String> nomes) {
		return String.join(", ", codigos.stream().map(c -> nomes.getOrDefault(c, c)).toList());
	}

	private static String vazioENulo(String texto) {
		String limpo = texto == null ? null : texto.strip();
		return limpo == null || limpo.isEmpty() ? null : limpo;
	}

}
