package br.com.movia.plataforma.internal;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Consumer;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.EmpresaResumo;
import br.com.movia.empresas.ListagemPrivilegiadaDeEmpresas;
import br.com.movia.empresas.Permissao;
import br.com.movia.empresas.PerfisDaEmpresa;
import br.com.movia.empresas.PerfisDaEmpresa.PerfilDaEmpresa;
import br.com.movia.empresas.PlanosDoMovia;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Plataforma › Perfis (demanda 050b): o admin Movia cria, edita e exclui os perfis do conjunto padrão, igual em todos
 * os clientes (RN-2). Cada gravação vale para todos os clientes, ativos e inativos, numa transação só (tudo ou nada),
 * cada cliente no próprio contexto (o RLS continua valendo), com a entrada no histórico de cada um (RN-14).
 */
@Service
class ServicoDePerfis {

	static final String ENTIDADE = "perfil";
	static final String INFORME_O_NOME = "Informe o nome";
	static final String NOME_CURTO_OU_LONGO = "Use de 2 a 40 caracteres";
	static final String NOME_REPETIDO = "Já existe um perfil com este nome.";
	static final String DESCRICAO_LONGA = "Use até 200 caracteres";
	static final String ESCOLHA_UMA_PERMISSAO = "Escolha pelo menos uma permissão.";
	static final String ADMINISTRADOR_FIXO = "O Administrador tem todas as permissões e não muda.";
	static final String PADRAO_SEM_NOME_NOVO = "O nome dos perfis padrão não muda.";
	static final String PADRAO_NAO_SAI = "Os perfis padrão não são excluídos.";
	/** Ordem dos perfis criados pela equipe Movia: depois dos padrão, por nome (RN-3). */
	static final int ORDEM_DOS_CRIADOS = 100;

	/** O que a tela manda ao salvar. */
	record Pedido(String nome, String descricao, List<String> permissoes, Integer versao) {
	}

	/**
	 * Uma linha da lista e o painel (RN-3 e RN-4).
	 *
	 * @param usuarios vínculos ativos com o perfil, somando todos os clientes
	 * @param vinculos vínculos com o perfil, ativos e desativados (o que impede excluir, RN-6)
	 */
	record Perfil(String codigo, String nome, String descricao, boolean administrador, boolean padrao,
			List<String> permissoes, long usuarios, long vinculos, int versao) {
	}

	/** Uma permissão do catálogo, para o painel (RN-4). */
	record PermissaoDoCatalogo(String codigo, String rotulo, String descricao, boolean acesso, String exige) {
	}

	/** Uma funcionalidade com as permissões dela, na ordem do catálogo. */
	record Funcionalidade(String codigo, String rotulo, List<PermissaoDoCatalogo> permissoes) {
	}

	private final PerfisDaEmpresa perfis;
	private final ListagemPrivilegiadaDeEmpresas empresas;
	private final RegistroDeHistorico historico;
	private final TransactionTemplate transacao;
	private final JdbcClient jdbc;
	private final PlanosDoMovia planos;

	ServicoDePerfis(PerfisDaEmpresa perfis, ListagemPrivilegiadaDeEmpresas empresas, RegistroDeHistorico historico,
			TransactionTemplate transacao, JdbcClient jdbc, PlanosDoMovia planos) {
		this.planos = planos;
		this.perfis = perfis;
		this.empresas = empresas;
		this.historico = historico;
		this.transacao = transacao;
		this.jdbc = jdbc;
	}

	/** Os perfis do conjunto, lidos no cliente da sessão (o conjunto é igual em todos), sem Motorista e Cliente. */
	List<Perfil> listar() {
		return transacao.execute(s -> {
			Map<String, PerfisDaEmpresa.Uso> uso = perfis.uso();
			return perfis.listar()
				.stream()
				.filter(PerfilDaEmpresa::acessaGestao)
				.map(p -> perfil(p, uso.getOrDefault(p.codigo(), new PerfisDaEmpresa.Uso(0, 0))))
				.toList();
		});
	}

	Perfil buscar(String codigo) {
		return listar().stream()
			.filter(p -> p.codigo().equals(codigo))
			.findFirst()
			.orElseThrow(ProblemaDosClientes::perfilNaoEncontrado);
	}

	/**
	 * O catálogo da 050a, por funcionalidade (RN-4), com o nome exibido de cada funcionalidade, que o admin Movia edita
	 * em Plataforma › Planos (050e, RN-1 e CA-12).
	 */
	List<Funcionalidade> catalogo() {
		Map<String, String> nomes = new LinkedHashMap<>();
		transacao.executeWithoutResult(s -> planos.funcionalidades().forEach(f -> nomes.put(f.codigo(), f.nome())));
		Map<br.com.movia.empresas.Funcionalidade, List<PermissaoDoCatalogo>> porFuncionalidade = new LinkedHashMap<>();
		for (Permissao p : Permissao.values()) {
			porFuncionalidade.computeIfAbsent(p.funcionalidade(), f -> new ArrayList<>())
				.add(new PermissaoDoCatalogo(p.codigo(), p.rotulo(), p.descricao(), p.acesso(),
						p.exige().map(Permissao::codigo).orElse(null)));
		}
		List<Funcionalidade> lista = new ArrayList<>();
		porFuncionalidade.forEach((f, ps) -> lista.add(new Funcionalidade(f.codigo(),
				nomes.getOrDefault(f.codigo(), f.rotulo()), List.copyOf(ps))));
		return lista;
	}

	Perfil criar(Pedido pedido) {
		String nome = nome(pedido);
		Set<String> permissoes = permissoes(pedido);
		String criado = transacao.execute(s -> {
			List<PerfilDaEmpresa> atuais = perfis.listar();
			exigirNomeUnico(nome, atuais, null);
			String codigo = codigoLivre(nome, atuais);
			String descricao = descricao(pedido);
			emCadaCliente(empresa -> {
				UUID id = perfis.criar(codigo, nome, descricao, ORDEM_DOS_CRIADOS, permissoes);
				historico.registrar(ENTIDADE, id, Operacao.CRIACAO,
						List.of(new Alteracao("nome", null, nome, false),
								new Alteracao("permissoes", null, String.join(", ", permissoes), false)),
						Map.of("perfil", codigo));
			});
			return codigo;
		});
		return buscar(criado);
	}

	Perfil alterar(String codigo, Pedido pedido) {
		Set<String> permissoes = permissoes(pedido);
		transacao.executeWithoutResult(s -> {
			List<PerfilDaEmpresa> atuais = perfis.listar();
			PerfilDaEmpresa atual = atuais.stream()
				.filter(p -> p.codigo().equals(codigo) && p.acessaGestao())
				.findFirst()
				.orElseThrow(ProblemaDosClientes::perfilNaoEncontrado);
			if (atual.administrador()) {
				throw ProblemaDosClientes.recusado(ADMINISTRADOR_FIXO);
			}
			String nome = atual.padrao() ? atual.nome() : nome(pedido);
			if (atual.padrao() && pedido.nome() != null && !pedido.nome().strip().equals(atual.nome())) {
				throw ProblemaDosClientes.recusado(PADRAO_SEM_NOME_NOVO);
			}
			if (pedido.versao() == null || pedido.versao() != atual.versao()) {
				throw ProblemaDosClientes.perfilMudou();
			}
			exigirNomeUnico(nome, atuais, codigo);
			String descricao = descricao(pedido);
			Set<String> antes = new LinkedHashSet<>(atual.permissoes());
			boolean mudou = !nome.equals(atual.nome()) || !java.util.Objects.equals(descricao, atual.descricao())
					|| !antes.equals(permissoes);
			if (!mudou) {
				return;
			}
			List<Alteracao> alteracoes = new ArrayList<>();
			if (!nome.equals(atual.nome())) {
				alteracoes.add(new Alteracao("nome", atual.nome(), nome, false));
			}
			if (!antes.equals(permissoes)) {
				alteracoes.add(new Alteracao("permissoes", String.join(", ", antes), String.join(", ", permissoes),
						false));
			}
			if (!java.util.Objects.equals(descricao, atual.descricao())) {
				alteracoes.add(new Alteracao("descricao", atual.descricao(), descricao, false));
			}
			emCadaCliente(empresa -> {
				perfis.alterar(codigo, nome, descricao, permissoes);
				PerfilDaEmpresa doCliente = perfis.doCodigo(codigo).orElseThrow();
				historico.registrar(ENTIDADE, doCliente.id(), Operacao.ALTERACAO, alteracoes, Map.of("perfil", codigo));
			});
		});
		return buscar(codigo);
	}

	void excluir(String codigo) {
		transacao.executeWithoutResult(s -> {
			PerfilDaEmpresa atual = perfis.doCodigo(codigo)
				.filter(PerfilDaEmpresa::acessaGestao)
				.orElseThrow(ProblemaDosClientes::perfilNaoEncontrado);
			if (atual.administrador()) {
				throw ProblemaDosClientes.recusado(ADMINISTRADOR_FIXO);
			}
			if (atual.padrao()) {
				throw ProblemaDosClientes.recusado(PADRAO_NAO_SAI);
			}
			long vinculos = perfis.uso().getOrDefault(codigo, new PerfisDaEmpresa.Uso(0, 0)).todos();
			if (vinculos > 0) {
				throw ProblemaDosClientes.recusado(comVinculos(vinculos));
			}
			emCadaCliente(empresa -> {
				PerfilDaEmpresa doCliente = perfis.doCodigo(codigo).orElseThrow();
				historico.registrar(ENTIDADE, doCliente.id(), Operacao.EXCLUSAO,
						List.of(new Alteracao("nome", doCliente.nome(), null, false)), Map.of("perfil", codigo));
				perfis.excluir(codigo);
			});
		});
	}

	/** "1 usuário tem este perfil. …" ou "N usuários têm este perfil. …" (RN-6). */
	static String comVinculos(long n) {
		return n == 1 ? "1 usuário tem este perfil. Troque o perfil deles antes de excluir."
				: n + " usuários têm este perfil. Troque o perfil deles antes de excluir.";
	}

	// --- validações (RN-4 e RN-5) ---

	private static String nome(Pedido pedido) {
		String nome = pedido.nome() == null ? "" : pedido.nome().strip();
		if (nome.isEmpty()) {
			throw ProblemaDosClientes.camposInvalidos(Map.of("nome", INFORME_O_NOME));
		}
		if (nome.length() < 2 || nome.length() > 40) {
			throw ProblemaDosClientes.camposInvalidos(Map.of("nome", NOME_CURTO_OU_LONGO));
		}
		return nome;
	}

	private static String descricao(Pedido pedido) {
		String descricao = pedido.descricao() == null ? null : pedido.descricao().strip();
		if (descricao != null && descricao.length() > 200) {
			throw ProblemaDosClientes.camposInvalidos(Map.of("descricao", DESCRICAO_LONGA));
		}
		return descricao == null || descricao.isEmpty() ? null : descricao;
	}

	/** As permissões do pedido, na ordem do catálogo; recusa as que não existem e a ação sem o acesso (RN-5). */
	private static Set<String> permissoes(Pedido pedido) {
		Set<String> pedidas = pedido.permissoes() == null ? Set.of() : new LinkedHashSet<>(pedido.permissoes());
		if (pedidas.isEmpty()) {
			throw ProblemaDosClientes.camposInvalidos(Map.of("permissoes", ESCOLHA_UMA_PERMISSAO));
		}
		Set<String> validas = new LinkedHashSet<>();
		for (Permissao p : Permissao.values()) {
			if (pedidas.remove(p.codigo())) {
				validas.add(p.codigo());
			}
		}
		if (!pedidas.isEmpty()) {
			throw ProblemaDosClientes.camposInvalidos(Map.of("permissoes", "Permissão desconhecida: " + pedidas.iterator().next()));
		}
		for (String codigo : validas) {
			Permissao p = Permissao.doCodigo(codigo).orElseThrow();
			p.exige().filter(acesso -> !validas.contains(acesso.codigo())).ifPresent(acesso -> {
				throw ProblemaDosClientes.camposInvalidos(Map.of("permissoes",
						"Marque também o acesso a " + p.funcionalidade().rotulo() + "."));
			});
		}
		return validas;
	}

	private static void exigirNomeUnico(String nome, List<PerfilDaEmpresa> atuais, String exceto) {
		String chave = semAcento(nome);
		boolean repetido = atuais.stream()
			.filter(p -> !p.codigo().equals(exceto))
			.anyMatch(p -> semAcento(p.nome()).equals(chave));
		if (repetido) {
			throw ProblemaDosClientes.camposInvalidos(Map.of("nome", NOME_REPETIDO));
		}
	}

	static String semAcento(String texto) {
		return Normalizer.normalize(texto, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT).strip();
	}

	/** "Encarregado de garagem" vira {@code encarregado_de_garagem}; se já existir, ganha um número. */
	private static String codigoLivre(String nome, List<PerfilDaEmpresa> atuais) {
		String base = semAcento(nome).replaceAll("[^a-z0-9]+", "_").replaceAll("^_+|_+$", "");
		if (base.isEmpty() || !Character.isLetter(base.charAt(0))) {
			base = "perfil_" + base;
		}
		base = base.length() > 36 ? base.substring(0, 36) : base;
		Set<String> usados = new LinkedHashSet<>();
		atuais.forEach(p -> usados.add(p.codigo()));
		String codigo = base;
		for (int n = 2; usados.contains(codigo); n++) {
			codigo = base + "_" + n;
		}
		return codigo;
	}

	private static Perfil perfil(PerfilDaEmpresa p, PerfisDaEmpresa.Uso uso) {
		List<String> permissoes = p.administrador() ? Permissao.catalogo() : p.permissoes();
		return new Perfil(p.codigo(), p.nome(), p.descricao(), p.administrador(), p.padrao(), permissoes, uso.ativos(),
				uso.todos(), p.versao());
	}

	// --- todos os clientes numa transação só (RN-2) ---

	/**
	 * Roda a ação em cada cliente, ativo ou inativo, na transação aberta: troca o {@code app.empresa_id} da
	 * transação e o {@link EmpresaContexto} e, no fim, volta para o cliente da sessão. Se a ação falhar num
	 * cliente, a transação inteira é desfeita.
	 */
	private void emCadaCliente(Consumer<EmpresaResumo> acao) {
		UUID daSessao = UsuarioLogado.atual().filter(UsuarioLogado::temEmpresa).map(u -> u.empresa().id())
			.orElseThrow(() -> new IllegalStateException("Perfis sem sessão numa empresa"));
		List<EmpresaResumo> todas = new ArrayList<>(empresas.listarTodas());
		todas.sort(Comparator.comparing(EmpresaResumo::nome));
		for (EmpresaResumo empresa : todas) {
			definir(empresa.id());
			EmpresaContexto.executarComo(empresa.id(), () -> acao.accept(empresa));
		}
		definir(daSessao);
	}

	private void definir(UUID empresa) {
		jdbc.sql("select set_config('app.empresa_id', ?, true)").param(empresa.toString()).query(String.class).single();
	}

}
