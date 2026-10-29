package br.com.movia.usuarios.internal;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.AcessoDasContas;
import br.com.movia.empresas.EmpresaResumo;
import br.com.movia.empresas.ListagemPrivilegiadaDeEmpresas;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Lista de quem acessa a empresa e cadastro de um usuário em uma ou mais empresas (demanda 008).
 * A lista é sempre da empresa da sessão; o cadastro grava a conta e todos os vínculos numa
 * transação só, cada vínculo no contexto da própria empresa (RN-13; ADR-029). A nova senha
 * provisória (demanda 009) também vale só para quem tem acesso à empresa da sessão.
 */
@Service
class ServicoDeUsuarios {

	static final String ENTIDADE = "usuario";
	/** Os perfis da gestão do cliente da sessão, na ordem da lista (050b, RN-9): o conjunto é o mesmo em todos. */
	List<UsuariosController.PerfilDoCadastro> perfisDoCadastro() {
		return transacao.execute(s -> perfisDaEmpresa.listar()
			.stream()
			.filter(br.com.movia.empresas.PerfisDaEmpresa.PerfilDaEmpresa::acessaGestao)
			.map(p -> new UsuariosController.PerfilDoCadastro(p.codigo(), p.nome(), p.administrador()))
			.toList());
	}

	/** Os códigos dos perfis que os painéis oferecem: o conjunto, igual em todos os clientes (050b, RN-2). */
	Set<String> codigosDoConjunto() {
		return perfisDoCadastro().stream()
			.map(UsuariosController.PerfilDoCadastro::codigo)
			.collect(java.util.stream.Collectors.toSet());
	}

	/** Perfis que o cadastro não oferece (RN-10): Motorista e Cliente entram com os cadastros deles. */
	static final Set<String> FORA_DO_CADASTRO = Set.of("motorista", "cliente");
	/** Cada cliente marcado precisa de pelo menos um perfil (050b, RN-9). */
	static final String ESCOLHA_UM_PERFIL = "Escolha pelo menos um perfil";
	/** A mesma regra da tela e do login (002): algo@algo.algo, sem espaços. */
	private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

	static final String CADASTROU = "cadastrou o usuário";
	static final String DEU_ACESSO = "deu acesso a um usuário que já tinha conta";
	static final String CRIOU_A_PROPRIA_SENHA = "criou a própria senha";
	static final String GEROU_NOVA_SENHA = "gerou nova senha provisória";

	/**
	 * Um cliente e os perfis nele (050b, RN-9). {@code perfil} é o de um perfil só, de antes da 050b; com
	 * {@code perfis}, vale a lista.
	 */
	record Acesso(UUID empresaId, String perfil, List<String> perfis) {

		Acesso(UUID empresaId, String perfil) {
			this(empresaId, perfil, null);
		}

		List<String> codigos() {
			return perfisPedidos(perfil, perfis);
		}

	}

	/**
	 * Os perfis pedidos, sem repetição; com o Administrador, só ele (050b, RN-10: ele já tem acesso a tudo).
	 */
	static List<String> perfisPedidos(String perfil, List<String> perfis) {
		List<String> pedidos = perfis != null && !perfis.isEmpty() ? perfis : perfil == null ? List.of() : List.of(perfil);
		List<String> limpos = pedidos.stream()
			.filter(java.util.Objects::nonNull)
			.map(String::strip)
			.filter(c -> !c.isEmpty())
			.distinct()
			.toList();
		return limpos.contains("administrador") ? List.of("administrador") : limpos;
	}

	/** Pelo menos um perfil, e nenhum de fora do cadastro (os que não existem no cliente, o banco recusa). */
	static boolean perfisValidos(List<String> codigos) {
		return !codigos.isEmpty() && codigos.stream().noneMatch(FORA_DO_CADASTRO::contains);
	}

	/**
	 * Dados digitados no painel "Novo usuário". Outros campos do corpo são ignorados (007, RN-8).
	 *
	 * @param adminMovia a caixa "Admin Movia" (050c, RN-6): vale só para o admin Movia; para os outros, é ignorada
	 */
	record Pedido(String nome, String email, List<Acesso> acessos, Boolean adminMovia) {

		Pedido(String nome, String email, List<Acesso> acessos) {
			this(nome, email, acessos, null);
		}

	}

	record AcessoCadastrado(UUID empresaId, String codigo, String nome, String perfil) {
	}

	/**
	 * @param acessos só as empresas marcadas no cadastro, que quem cadastra administra (RN-2)
	 * @param senhaProvisoria só para conta nova, e só nesta resposta (RN-15)
	 * @param adminMovia a pessoa recebeu a marca de admin Movia, sem vínculo (050c, RN-6)
	 */
	record Resultado(boolean contaNova, String nome, String email, List<AcessoCadastrado> acessos,
			String senhaProvisoria, boolean adminMovia) {

		Resultado(boolean contaNova, String nome, String email, List<AcessoCadastrado> acessos, String senhaProvisoria) {
			this(contaNova, nome, email, acessos, senhaProvisoria, false);
		}

	}

	/** Uma pessoa com acesso a um cliente, na lista do admin Movia (050c, RN-3). */
	record PessoaNoCliente(EmpresaResumo cliente, ContasJdbc.Pessoa pessoa) {
	}

	/** O que o admin Movia vê na lista (050c, RN-4): os acessos de todos os clientes e os admins Movia. */
	record ListaDeTodos(List<PessoaNoCliente> acessos, List<ContasJdbc.Admin> admins) {
	}

	/** @param senhaProvisoria só nesta resposta (RN-10 da 009, como a RN-16 da 008) */
	record NovaSenhaProvisoria(String nome, String senhaProvisoria) {
	}

	private final ContasJdbc contas;
	private final Vinculos vinculos;
	private final PerfisDosVinculos perfisDosVinculos;
	private final br.com.movia.empresas.PerfisDaEmpresa perfisDaEmpresa;
	private final TrocaDeEmpresa outraEmpresa;
	private final ListagemPrivilegiadaDeEmpresas empresas;
	private final RegistroDeHistorico historico;
	private final PasswordEncoder senhas;
	private final TransactionTemplate transacao;
	private final AcessoDasContas acessoDasContas;
	private final ServicoDeAdmins admins;

	ServicoDeUsuarios(ContasJdbc contas, Vinculos vinculos, TrocaDeEmpresa outraEmpresa,
			ListagemPrivilegiadaDeEmpresas empresas, RegistroDeHistorico historico, PasswordEncoder senhas,
			TransactionTemplate transacao, AcessoDasContas acessoDasContas, PerfisDosVinculos perfisDosVinculos,
			br.com.movia.empresas.PerfisDaEmpresa perfisDaEmpresa, ServicoDeAdmins admins) {
		this.admins = admins;
		this.perfisDaEmpresa = perfisDaEmpresa;
		this.perfisDosVinculos = perfisDosVinculos;
		this.acessoDasContas = acessoDasContas;
		this.contas = contas;
		this.vinculos = vinculos;
		this.outraEmpresa = outraEmpresa;
		this.empresas = empresas;
		this.historico = historico;
		this.senhas = senhas;
		this.transacao = transacao;
	}

	/**
	 * Pessoas com vínculo na empresa da sessão (RN-4), em ordem de nome, inclusive as de acesso
	 * desativado (010, RN-1). Quem tem a conta inteira desativada fica de fora, como na 008.
	 */
	List<ContasJdbc.Pessoa> listar() {
		return transacao.execute(s -> contas.daEmpresa().stream().filter(ContasJdbc.Pessoa::contaAtiva).toList());
	}

	/**
	 * A lista do admin Movia (050c, RN-3 e RN-4): quem tem vínculo, ativo ou não, com cada cliente, ativo ou
	 * inativo, lido no contexto daquele cliente (ADR-029), e os admins Movia de conta ativa. Contas desativadas
	 * ficam de fora, como na 008. Só o admin Movia chama.
	 */
	ListaDeTodos listarTodos() {
		if (!UsuarioLogado.atual().orElseThrow().adminDoSistema()) {
			throw ProblemaDeUsuarios.empresaSemAcesso();
		}
		return transacao.execute(s -> {
			List<PessoaNoCliente> acessos = new ArrayList<>();
			for (EmpresaResumo cliente : empresas.listarTodas()) {
				outraEmpresa.lerNa(cliente.id(), contas::daEmpresa)
					.stream()
					.filter(ContasJdbc.Pessoa::contaAtiva)
					.forEach(p -> acessos.add(new PessoaNoCliente(cliente, p)));
			}
			List<ContasJdbc.Admin> ativos = contas.admins().stream().filter(ContasJdbc.Admin::ativo).toList();
			return new ListaDeTodos(List.copyOf(acessos), ativos);
		});
	}

	/**
	 * Nova senha provisória para quem tem vínculo ativo na empresa da sessão (RN-7 a RN-10 da 009): a
	 * senha anterior deixa de valer, todas as sessões da pessoa terminam, o bloqueio de login do
	 * e-mail é encerrado (021-b, RN-13) e o histórico da empresa da sessão registra quem gerou. Tudo
	 * numa transação só.
	 */
	NovaSenhaProvisoria gerarSenhaProvisoria(UUID id) {
		return gerarSenhaProvisoria(id, null);
	}

	/** A nova senha no cliente da linha (050c, RN-8): sem cliente, o da sessão; outro, só para o admin Movia. */
	NovaSenhaProvisoria gerarSenhaProvisoria(UUID id, UUID empresa) {
		UsuarioLogado quem = UsuarioLogado.atual().orElseThrow();
		return transacao.execute(s -> outraEmpresa.naEmpresaDaLinha(empresa, () -> {
			ContasJdbc.Pessoa pessoa = contas.daEmpresa(id)
				.filter(ContasJdbc.Pessoa::ativa)
				.orElseThrow(ProblemaDeUsuarios::usuarioNaoEncontrado);
			switch (QuemGeraSenhaProvisoria.para(quem, pessoa.id(), pessoa.soPeloSuporte())) {
				case PROPRIA_CONTA -> throw ProblemaDeUsuarios.propriaConta();
				case SO_PELO_SUPORTE -> throw ProblemaDeUsuarios.soPeloSuporte();
				case PODE -> {
				}
			}
			String senha = SenhaProvisoria.gerar();
			if (!contas.definirSenhaProvisoria(pessoa.id(), senhas.encode(senha))) {
				throw ProblemaDeUsuarios.usuarioNaoEncontrado();
			}
			acessoDasContas.encerrarSessoes(pessoa.id());
			acessoDasContas.encerrarBloqueioDeLogin(pessoa.email());
			// RN-12: na empresa da sessão, com quem gerou como autor; sem a senha.
			historico.registrar(ENTIDADE, pessoa.id(), Operacao.ALTERACAO, List.of(),
					Map.of("evento", GEROU_NOVA_SENHA));
			return new NovaSenhaProvisoria(pessoa.nome(), senha);
		}));
	}

	/** Se quem está logado pode gerar a nova senha desta pessoa da lista (RN-7 e RN-8 da 009). */
	static QuemGeraSenhaProvisoria.Resposta quemGera(UsuarioLogado quem, ContasJdbc.Pessoa pessoa) {
		return QuemGeraSenhaProvisoria.para(quem, pessoa.id(), pessoa.soPeloSuporte());
	}

	/** O admin do sistema escolhe entre as empresas ativas; o admin da empresa, só a dele (RN-9). */
	boolean escolheEmpresas() {
		return UsuarioLogado.atual().orElseThrow().adminDoSistema();
	}

	/**
	 * Empresas em que quem está logado pode cadastrar (RN-2 e RN-9): a da sessão, para o admin da
	 * empresa; todas as ativas, em ordem alfabética, para o admin do sistema.
	 */
	List<EmpresaResumo> empresasParaCadastro() {
		UsuarioLogado usuario = UsuarioLogado.atual().orElseThrow();
		if (!usuario.adminDoSistema()) {
			UsuarioLogado.EmpresaDaSessao e = usuario.empresa();
			return List.of(new EmpresaResumo(e.id(), e.codigo(), e.nome(), true));
		}
		return empresas.listarAtivas().stream().sorted(Comparator.comparing(EmpresaResumo::nome)).toList();
	}

	Resultado cadastrar(Pedido pedido) {
		// 050c, RN-6: o admin Movia cadastra outro admin Movia, sem vínculo; para os outros, o campo é ignorado.
		if (Boolean.TRUE.equals(pedido.adminMovia()) && UsuarioLogado.atual().orElseThrow().adminDoSistema()) {
			ServicoDeAdmins.Resultado r = admins.cadastrar(pedido.nome(), pedido.email());
			return new Resultado(r.contaNova(), r.nome(), r.email(), List.of(), r.senhaProvisoria(), true);
		}
		Map<UUID, EmpresaResumo> permitidas = new LinkedHashMap<>();
		empresasParaCadastro().forEach(e -> permitidas.put(e.id(), e));
		List<Acesso> acessos = acessosSemRepeticao(pedido.acessos());
		// RN-12: outra empresa (admin da empresa), empresa inativa ou inexistente.
		if (acessos.stream().anyMatch(a -> a.empresaId() == null || !permitidas.containsKey(a.empresaId()))) {
			throw ProblemaDeUsuarios.empresaSemAcesso();
		}

		String nome = pedido.nome() == null ? "" : pedido.nome().strip();
		String email = pedido.email() == null ? "" : pedido.email().strip().toLowerCase(Locale.ROOT);
		Map<String, String> erros = validar(nome, email, acessos);
		Set<String> doConjunto = codigosDoConjunto();
		for (Acesso acesso : acessos) {
			if (!doConjunto.containsAll(acesso.codigos())) {
				erros.put(chave(acesso), ESCOLHA_UM_PERFIL);
			}
		}
		if (!erros.isEmpty()) {
			throw ProblemaDeUsuarios.camposInvalidos(erros);
		}

		try {
			return transacao.execute(s -> gravar(nome, email, acessos, permitidas));
		}
		catch (DataIntegrityViolationException corrida) {
			// Outro cadastro com o mesmo e-mail terminou primeiro: nada deste ficou gravado.
			throw ProblemaDeUsuarios.camposInvalidos(
					Map.of("email", "Este e-mail acabou de ser cadastrado. Confira a lista e tente de novo."));
		}
	}

	private Resultado gravar(String nomeDigitado, String email, List<Acesso> acessos,
			Map<UUID, EmpresaResumo> permitidas) {
		ContasJdbc.Conta existente = contas.porEmail(email).orElse(null);
		if (existente != null && !existente.ativo()) {
			throw ProblemaDeUsuarios
				.camposInvalidos(Map.of("email", "Este e-mail é de uma conta desativada. Fale com o suporte Movia."));
		}
		if (existente != null) {
			contas.exigirContaSemMarca(existente.id());
			// Só olha as empresas marcadas, que quem cadastra administra: nada revela as outras (RN-14).
			Map<String, String> erros = new LinkedHashMap<>();
			for (Acesso acesso : acessos) {
				boolean jaTem = outraEmpresa.executarNa(acesso.empresaId(),
						() -> vinculos.existsByUsuarioId(existente.id()));
				if (jaTem) {
					erros.put(chave(acesso),
							"Este e-mail já tem acesso à " + permitidas.get(acesso.empresaId()).nome() + ".");
				}
			}
			if (!erros.isEmpty()) {
				throw ProblemaDeUsuarios.camposInvalidos(erros);
			}
		}

		boolean contaNova = existente == null;
		UUID usuarioId = contaNova ? UUID.randomUUID() : existente.id();
		// Conta existente: o nome e a senha não mudam, e o nome digitado é ignorado (RN-14).
		String nome = contaNova ? nomeDigitado : existente.nome();
		String senha = null;
		if (contaNova) {
			senha = SenhaProvisoria.gerar();
			contas.criar(usuarioId, nome, email, senhas.encode(senha));
		}

		List<AcessoCadastrado> cadastrados = new ArrayList<>();
		for (Acesso acesso : acessos) {
			outraEmpresa.executarNa(acesso.empresaId(), () -> {
				Vinculo vinculo = vinculos.saveAndFlush(new Vinculo(acesso.empresaId(), usuarioId));
				perfisDosVinculos.definir(vinculo, acesso.codigos());
				// RN-19: no histórico da própria empresa, sem a senha.
				historico.registrar(ENTIDADE, usuarioId, Operacao.CRIACAO,
						List.of(new Alteracao("nome", null, nome, false), new Alteracao("email", null, email, false),
								new Alteracao("perfil", null, String.join(",", acesso.codigos()), false)),
						Map.of("conta", contaNova ? "nova" : "existente", "evento", contaNova ? CADASTROU : DEU_ACESSO,
								"perfil", String.join(",", acesso.codigos())));
				return null;
			});
			EmpresaResumo empresa = permitidas.get(acesso.empresaId());
			cadastrados.add(new AcessoCadastrado(empresa.id(), empresa.codigo(), empresa.nome(),
					String.join(",", acesso.codigos())));
		}
		cadastrados.sort(Comparator.comparing(AcessoCadastrado::nome));
		return new Resultado(contaNova, nome, email, List.copyOf(cadastrados), senha);
	}

	private static List<Acesso> acessosSemRepeticao(List<Acesso> acessos) {
		if (acessos == null) {
			return List.of();
		}
		Map<UUID, Acesso> unicos = new LinkedHashMap<>();
		for (Acesso acesso : acessos) {
			if (acesso != null) {
				unicos.putIfAbsent(acesso.empresaId(), acesso);
			}
		}
		return new ArrayList<>(unicos.values());
	}

	/** Mensagens da RN-11, as mesmas da tela. */
	private static Map<String, String> validar(String nome, String email, List<Acesso> acessos) {
		Map<String, String> erros = errosDoNomeEDoEmail(nome, email);
		if (acessos.isEmpty()) {
			erros.put("acessos", "Escolha pelo menos uma empresa");
		}
		for (Acesso acesso : acessos) {
			if (!perfisValidos(acesso.codigos())) {
				erros.put(chave(acesso), ESCOLHA_UM_PERFIL);
			}
		}
		return erros;
	}

	/** Nome e e-mail já limpos (sem espaços nas pontas; e-mail em minúsculas), com as mensagens da RN-11. */
	static Map<String, String> errosDoNomeEDoEmail(String nome, String email) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (nome.isEmpty()) {
			erros.put("nome", "Informe o nome");
		}
		else if (nome.length() > 120) {
			erros.put("nome", "Use até 120 caracteres");
		}
		if (email.isEmpty()) {
			erros.put("email", "Informe o e-mail");
		}
		else if (email.length() > 254 || !EMAIL.matcher(email).matches()) {
			erros.put("email", "Informe um e-mail válido.");
		}
		return erros;
	}

	/** Erro na linha de uma empresa: {@code acesso.<id da empresa>}. */
	static String chave(Acesso acesso) {
		return "acesso." + acesso.empresaId();
	}

}
