package br.com.movia.empresas.internal;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.empresas.AcessoNaEmpresa;
import br.com.movia.empresas.DadosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.AcessosDaEmpresa;
import br.com.movia.empresas.SenhaPropriaCriada;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.empresas.UsuarioLogado.EmpresaDaSessao;

/**
 * Entrada, escolha da empresa, dados da sessão e saída (demanda 002), a troca da senha provisória
 * no primeiro acesso (demanda 009) e a verificação em duas etapas (SCRUM-7).
 */
@RestController
@RequestMapping("/api/sessao")
class SessaoController {

	private static final Logger log = LoggerFactory.getLogger(SessaoController.class);

	/** Atributo da sessão que lembra que o usuário marcou "Lembrar de mim". */
	private static final String SESSAO_LEMBRAR = SessaoController.class.getName() + ".LEMBRAR";

	/** E-mail com que a pessoa entrou: conta as falhas do código (SCRUM-7) e rotula a conta no aplicativo. */
	private static final String SESSAO_EMAIL = SessaoController.class.getName() + ".EMAIL";

	/** Segredo gerado no cadastro da verificação, até o primeiro código confirmá-lo (SCRUM-7). */
	private static final String SESSAO_SEGREDO_PENDENTE = SessaoController.class.getName() + ".SEGREDO_PENDENTE";

	record Entrada(@NotBlank String email, @NotBlank String senha, boolean lembrar) {
	}

	record EscolhaDeEmpresa(@NotNull UUID empresaId) {
	}

	/** Campos da tela "Crie sua senha" (RN-2 da 009). */
	record NovaSenha(String novaSenha, String repeticao) {
	}

	/** O código de 6 dígitos do aplicativo autenticador (SCRUM-7). */
	record Codigo(String codigo) {
	}

	/**
	 * Cadastro da verificação em andamento (SCRUM-7): a chave para digitar no aplicativo, o endereço
	 * {@code otpauth://} e o QR code dele como imagem.
	 */
	record CadastroDeDoisFatores(String chave, String endereco, String qrCode) {
	}

	record Opcao(UUID id, String codigo, String nome) {
	}

	/**
	 * O perfil da sessão, como antes da 050a: o código do primeiro perfil (o do admin Movia é "administrador"), o
	 * rótulo do topo (os perfis separados por " · ", RN-11) e se entra na gestão.
	 */
	record PerfilDaSessao(String codigo, String rotulo, boolean acessaGestao) {
	}

	/** Um dos perfis da pessoa na empresa (050a, RN-9). */
	record PerfilDaPessoa(String codigo, String rotulo) {
	}

	record UsuarioDaSessao(String nome) {
	}

	/**
	 * Estado da sessão. Antes de escolher a empresa, {@code empresa} e {@code perfil} vêm nulos e
	 * {@code empresas} traz as opções. Com {@code criarSenha}, a sessão só pode criar a senha e sair
	 * (RN-4 da 009), sem empresa e sem opções.
	 *
	 * @param logo id do logo atual da empresa, para o menu (demanda 035, RN-6); nulo sem logo
	 * @param adminDoSistema mostra no menu os clientes e os admins do sistema (demanda 046)
	 * @param perfis os perfis da pessoa na empresa (050a, RN-9); vazio para o admin Movia sem vínculo
	 * @param permissoes as permissões efetivas na empresa (050a, RN-9): o menu e os botões seguem elas
	 * @param administrador tem o perfil Administrador, ou é admin Movia: vê Usuários e Configurações (050a, RN-3)
	 * @param funcionalidades as funcionalidades do plano do cliente (050e, RN-14): a tela de uma funcionalidade de
	 * fora do plano diz que ela não faz parte do plano
	 * @param trocarCliente há outro cliente disponível além do atual: o menu do nome mostra "Trocar de cliente" (050f,
	 * RN-3 e RN-8)
	 * @param informarCodigo a senha conferiu e falta o código do aplicativo (SCRUM-7): a sessão só informa o
	 * código e sai, sem empresa e sem opções
	 * @param sugerirDoisFatores só na resposta da entrada: a conta não cadastrou a verificação em duas etapas, e a
	 * tela sugere o cadastro antes de seguir (SCRUM-7)
	 */
	record Sessao(UsuarioDaSessao usuario, Opcao empresa, PerfilDaSessao perfil, List<Opcao> empresas,
			boolean criarSenha, UUID logo, boolean adminDoSistema, List<PerfilDaPessoa> perfis, List<String> permissoes,
			boolean administrador, List<String> funcionalidades, boolean trocarCliente, boolean informarCodigo,
			boolean sugerirDoisFatores) {

		Sessao(UsuarioDaSessao usuario, Opcao empresa, PerfilDaSessao perfil, List<Opcao> empresas,
				boolean criarSenha) {
			this(usuario, empresa, perfil, empresas, criarSenha, null, false, List.of(), List.of(), false, List.of(),
					false, false, false);
		}

		static Sessao deInformarCodigo(String nome) {
			return new Sessao(new UsuarioDaSessao(nome), null, null, List.of(), false, null, false, List.of(),
					List.of(), false, List.of(), false, true, false);
		}

		Sessao comSugestaoDeDoisFatores() {
			return new Sessao(usuario, empresa, perfil, empresas, criarSenha, logo, adminDoSistema, perfis, permissoes,
					administrador, funcionalidades, trocarCliente, informarCodigo, true);
		}

	}

	private final AcessoJdbc acesso;
	private final PasswordEncoder senhas;
	private final SecurityContextRepository contextos;
	private final ConfiguracaoDeSessao config;
	private final String hashDeComparacao;
	private final ApplicationEventPublisher eventos;
	private final TentativasDeLogin tentativas;
	private final TransactionTemplate transacao;
	private final DadosDaEmpresa dadosDaEmpresa;
	private final AcessosDaEmpresa acessos;
	private final VerificacaoEmDuasEtapas duasEtapas;

	SessaoController(AcessoJdbc acesso, PasswordEncoder senhas, SecurityContextRepository contextos,
			ConfiguracaoDeSessao config, ApplicationEventPublisher eventos, TentativasDeLogin tentativas,
			TransactionTemplate transacao, DadosDaEmpresa dadosDaEmpresa, AcessosDaEmpresa acessos,
			VerificacaoEmDuasEtapas duasEtapas) {
		this.duasEtapas = duasEtapas;
		this.dadosDaEmpresa = dadosDaEmpresa;
		this.acessos = acessos;
		this.eventos = eventos;
		this.transacao = transacao;
		this.tentativas = tentativas;
		this.acesso = acesso;
		this.senhas = senhas;
		this.contextos = contextos;
		this.config = config;
		this.hashDeComparacao = senhas.encode(UUID.randomUUID().toString());
	}

	@PostMapping("/entrar")
	Sessao entrar(@Valid @RequestBody Entrada entrada, HttpServletRequest request, HttpServletResponse response) {
		// Durante o bloqueio, a senha nem é conferida (RN-6 da 021).
		Instant agora = tentativas.agora();
		Optional<Instant> bloqueio = tentativas.fimDoBloqueio(entrada.email(), agora);
		if (bloqueio.isPresent()) {
			log.warn("Tentativa de entrada durante bloqueio para {}", mascarar(entrada.email()));
			throw ErroDeAcesso.bloqueado(bloqueio.get(), agora);
		}

		AcessoJdbc.Credencial credencial = acesso.credencialPorEmail(entrada.email()).orElse(null);
		boolean senhaConfere = senhas.matches(entrada.senha(),
				credencial != null ? credencial.senhaHash() : hashDeComparacao);
		if (credencial == null || !credencial.ativo() || !senhaConfere) {
			TentativasDeLogin.Falha falha = tentativas.registrarFalha(entrada.email(), agora);
			if (falha.fimDoBloqueio() != null && !falha.bloqueou()) {
				// Tentativas em paralelo completaram o limite enquanto esta senha era conferida.
				log.warn("Tentativa de entrada durante bloqueio para {}", mascarar(entrada.email()));
				throw ErroDeAcesso.bloqueado(falha.fimDoBloqueio(), agora);
			}
			log.warn("Tentativa de entrada recusada para {}", mascarar(entrada.email()));
			if (falha.bloqueou()) {
				log.warn("Login bloqueado por tentativas para {}", mascarar(entrada.email()));
				throw ErroDeAcesso.bloqueado(falha.fimDoBloqueio(), agora);
			}
			throw ErroDeAcesso.credenciaisInvalidas();
		}
		// A senha certa prova que é o dono, mesmo numa conta sem empresa (RN-4 da 021), mas não vence
		// um bloqueio completado por tentativas em paralelo, nem o apaga (RN-6).
		Optional<Instant> bloqueioEmParalelo = tentativas.confirmarSenhaCerta(entrada.email(), agora);
		if (bloqueioEmParalelo.isPresent()) {
			log.warn("Tentativa de entrada durante bloqueio para {}", mascarar(entrada.email()));
			throw ErroDeAcesso.bloqueado(bloqueioEmParalelo.get(), agora);
		}

		List<AcessoJdbc.EmpresaDoUsuario> empresas = acesso.empresasDoUsuario(credencial.id());
		if (empresas.isEmpty()) {
			throw ErroDeAcesso.semEmpresa();
		}

		HttpSession anterior = request.getSession(false);
		if (anterior != null) {
			anterior.invalidate();
		}
		HttpSession sessao = request.getSession(true);
		var prazo = entrada.lembrar() ? config.lembrar() : config.inatividade();
		sessao.setMaxInactiveInterval((int) prazo.toSeconds());
		if (entrada.lembrar()) {
			sessao.setAttribute(SESSAO_LEMBRAR, Boolean.TRUE);
			request.setAttribute(CookieDeSessao.LEMBRAR, Boolean.TRUE);
		}
		sessao.setAttribute(SESSAO_EMAIL, entrada.email().trim().toLowerCase());

		UsuarioLogado usuario = new UsuarioLogado(credencial.id(), credencial.nome(), null, credencial.adminSistema(),
				Acesso.NENHUM);
		if (duasEtapas.segredo(credencial.id()).isPresent()) {
			// SCRUM-7: com a verificação cadastrada, a senha só abre a sessão que informa o código e sai.
			guardar(usuario, List.of(new SimpleGrantedAuthority(SegurancaConfig.PAPEL_CODIGO_PENDENTE)), request,
					response);
			return Sessao.deInformarCodigo(usuario.nome());
		}
		if (credencial.senhaProvisoria()) {
			return comSenhaProvisoria(usuario, request, response);
		}
		return entrarNaEmpresa(usuario, empresas, request, response).comSugestaoDeDoisFatores();
	}

	/** RN-1 e RN-4 da 009: antes da empresa, só criar a senha e sair. */
	private Sessao comSenhaProvisoria(UsuarioLogado usuario, HttpServletRequest request, HttpServletResponse response) {
		guardar(usuario, List.of(new SimpleGrantedAuthority(SegurancaConfig.PAPEL_SENHA_PROVISORIA)), request,
				response);
		return new Sessao(new UsuarioDaSessao(usuario.nome()), null, null, List.of(), true);
	}

	/**
	 * O código do aplicativo depois da senha (SCRUM-7). Código errado conta como tentativa errada de login no
	 * e-mail (021): no limite, a entrada fica bloqueada e a sessão termina. Um código já usado não vale de novo.
	 * Certo, segue como a senha seguiria: senha provisória, empresa única ou seleção. Só a sessão que espera o
	 * código chega aqui (SegurancaConfig).
	 */
	@PostMapping("/codigo")
	Sessao informarCodigo(@RequestBody Codigo pedido, HttpServletRequest request, HttpServletResponse response) {
		UsuarioLogado usuario = UsuarioLogado.atual().orElseThrow();
		HttpSession sessao = request.getSession(false);
		String email = sessao == null ? null : (String) sessao.getAttribute(SESSAO_EMAIL);
		String segredo = duasEtapas.segredo(usuario.usuarioId()).orElse(null);
		if (email == null || segredo == null) {
			// A conta foi desativada ou o suporte removeu a verificação: entra de novo, com a senha.
			encerrar(request);
			throw ErroDeAcesso.sessaoTerminou();
		}
		Instant agora = tentativas.agora();
		Optional<Instant> bloqueio = tentativas.fimDoBloqueio(email, agora);
		if (bloqueio.isPresent()) {
			encerrar(request);
			throw ErroDeAcesso.bloqueado(bloqueio.get(), agora);
		}
		OptionalLong passo = VerificacaoEmDuasEtapas.conferir(segredo, pedido.codigo(), agora);
		if (passo.isEmpty() || !duasEtapas.usarPasso(usuario.usuarioId(), passo.getAsLong())) {
			TentativasDeLogin.Falha falha = tentativas.registrarFalha(email, agora);
			log.warn("Código da verificação em duas etapas recusado para {}", mascarar(email));
			if (falha.fimDoBloqueio() != null) {
				log.warn("Login bloqueado por tentativas para {}", mascarar(email));
				encerrar(request);
				throw ErroDeAcesso.bloqueado(falha.fimDoBloqueio(), agora);
			}
			throw ErroDeAcesso.codigoIncorreto();
		}
		Optional<Instant> bloqueioEmParalelo = tentativas.confirmarSenhaCerta(email, agora);
		if (bloqueioEmParalelo.isPresent()) {
			encerrar(request);
			throw ErroDeAcesso.bloqueado(bloqueioEmParalelo.get(), agora);
		}

		List<AcessoJdbc.EmpresaDoUsuario> empresas = acesso.empresasDoUsuario(usuario.usuarioId());
		if (empresas.isEmpty()) {
			encerrar(request);
			throw ErroDeAcesso.semEmpresa();
		}
		renovarId(request);
		if (acesso.hashDaSenhaProvisoria(usuario.usuarioId()).isPresent()) {
			return comSenhaProvisoria(usuario, request, response);
		}
		return entrarNaEmpresa(usuario, empresas, request, response);
	}

	/**
	 * Começa o cadastro da verificação (SCRUM-7): gera o segredo, que fica só nesta sessão até o primeiro código
	 * confirmá-lo. Pedir de novo troca o segredo pendente.
	 */
	@PostMapping("/dois-fatores/inicio")
	CadastroDeDoisFatores iniciarDoisFatores(HttpServletRequest request) {
		UsuarioLogado usuario = UsuarioLogado.atual().orElseThrow();
		if (duasEtapas.segredo(usuario.usuarioId()).isPresent()) {
			throw ErroDeAcesso.doisFatoresJaAtivos();
		}
		HttpSession sessao = request.getSession(false);
		String segredo = duasEtapas.novoSegredo();
		sessao.setAttribute(SESSAO_SEGREDO_PENDENTE, segredo);
		Object email = sessao.getAttribute(SESSAO_EMAIL);
		String endereco = VerificacaoEmDuasEtapas.endereco(segredo, email != null ? email.toString() : usuario.nome());
		return new CadastroDeDoisFatores(segredo, endereco, VerificacaoEmDuasEtapas.qrCode(endereco));
	}

	/** Confirma o cadastro com o primeiro código do aplicativo e grava (SCRUM-7). */
	@PostMapping("/dois-fatores")
	ResponseEntity<Void> confirmarDoisFatores(@RequestBody Codigo pedido, HttpServletRequest request) {
		UsuarioLogado usuario = UsuarioLogado.atual().orElseThrow();
		HttpSession sessao = request.getSession(false);
		String segredo = (String) sessao.getAttribute(SESSAO_SEGREDO_PENDENTE);
		if (segredo == null) {
			throw ErroDeAcesso.doisFatoresSemCadastro();
		}
		OptionalLong passo = VerificacaoEmDuasEtapas.conferir(segredo, pedido.codigo(), tentativas.agora());
		if (passo.isEmpty()) {
			throw ErroDeAcesso.codigoIncorreto();
		}
		if (!duasEtapas.cadastrar(usuario.usuarioId(), segredo, passo.getAsLong())) {
			throw ErroDeAcesso.doisFatoresJaAtivos();
		}
		sessao.removeAttribute(SESSAO_SEGREDO_PENDENTE);
		log.info("Verificação em duas etapas cadastrada pela conta {}", usuario.usuarioId());
		return ResponseEntity.noContent().build();
	}

	/**
	 * Troca a senha provisória pela senha da pessoa (RN-3 e RN-5 da 009) e segue o fluxo da 002: uma
	 * empresa, entra direto; várias, a seleção. Só a sessão restrita chega aqui (SegurancaConfig).
	 */
	@PostMapping("/senha")
	Sessao criarSenha(@RequestBody NovaSenha pedido, HttpServletRequest request, HttpServletResponse response) {
		UsuarioLogado usuario = UsuarioLogado.atual().orElseThrow();
		String nova = pedido.novaSenha();
		RegrasDaSenha.recusa(nova, pedido.repeticao()).ifPresent(mensagem -> {
			throw ErroDeAcesso.senhaRecusada(mensagem);
		});
		Boolean trocou = transacao.execute(status -> {
			String provisoria = acesso.hashDaSenhaProvisoria(usuario.usuarioId()).orElse(null);
			if (provisoria == null) {
				return false;
			}
			if (senhas.matches(nova, provisoria)) {
				throw ErroDeAcesso.senhaRecusada(RegrasDaSenha.IGUAL_A_PROVISORIA);
			}
			if (!acesso.criarSenhaPropria(usuario.usuarioId(), provisoria, senhas.encode(nova))) {
				return false;
			}
			// O histórico de cada empresa é gravado nesta transação (RN-12 da 009).
			eventos.publishEvent(new SenhaPropriaCriada(usuario.usuarioId()));
			return true;
		});
		if (!Boolean.TRUE.equals(trocou)) {
			// A senha provisória mudou ou já foi trocada: esta sessão não vale mais.
			encerrar(request);
			throw ErroDeAcesso.sessaoTerminou();
		}

		List<AcessoJdbc.EmpresaDoUsuario> empresas = acesso.empresasDoUsuario(usuario.usuarioId());
		if (empresas.isEmpty()) {
			encerrar(request);
			throw ErroDeAcesso.semEmpresa();
		}
		renovarId(request);
		Sessao seguinte = entrarNaEmpresa(usuario, empresas, request, response);
		// Quem já tem a verificação informou o código antes de criar a senha (SCRUM-7).
		return duasEtapas.segredo(usuario.usuarioId()).isPresent() ? seguinte : seguinte.comSugestaoDeDoisFatores();
	}

	/** Novo id de sessão a cada degrau da entrada, mantendo o "Lembrar de mim". */
	private static void renovarId(HttpServletRequest request) {
		request.changeSessionId();
		HttpSession sessao = request.getSession(false);
		if (sessao != null && sessao.getAttribute(SESSAO_LEMBRAR) != null) {
			request.setAttribute(CookieDeSessao.LEMBRAR, Boolean.TRUE);
		}
	}

	private Sessao entrarNaEmpresa(UsuarioLogado usuario, List<AcessoJdbc.EmpresaDoUsuario> empresas,
			HttpServletRequest request, HttpServletResponse response) {
		UsuarioLogado naSessao = usuario;
		if (empresas.size() == 1) {
			AcessoJdbc.EmpresaDoUsuario unica = empresas.getFirst();
			naSessao = naEmpresa(usuario, new EmpresaDaSessao(unica.id(), unica.codigo(), unica.nome()));
		}
		guardar(naSessao, request, response);
		if (naSessao.temEmpresa()) {
			publicar(AcessoNaEmpresa.Tipo.ENTRADA, naSessao);
		}
		return descrever(naSessao);
	}

	private static void encerrar(HttpServletRequest request) {
		HttpSession sessao = request.getSession(false);
		if (sessao != null) {
			sessao.invalidate();
		}
		SecurityContextHolder.clearContext();
	}

	/**
	 * Escolhe o cliente no modal do login (002) ou troca de cliente pelo menu do nome (050f, RN-5): a sessão passa ao
	 * novo cliente com outro identificador, e a troca grava a saída no histórico do cliente anterior e a escolha no do
	 * novo (RN-9). Um cliente inativo ou um vínculo desativado no meio do caminho recusam, e a sessão continua onde
	 * estava (RN-6).
	 */
	@PostMapping("/empresa")
	Sessao escolherEmpresa(@Valid @RequestBody EscolhaDeEmpresa escolha, HttpServletRequest request,
			HttpServletResponse response) {
		UsuarioLogado usuario = UsuarioLogado.atual().orElseThrow();
		AcessoJdbc.EmpresaDoUsuario empresa = acesso.empresasDoUsuario(usuario.usuarioId())
			.stream()
			.filter(e -> e.id().equals(escolha.empresaId()))
			.findFirst()
			.orElseThrow(ErroDeAcesso::empresaSemVinculo);
		if (usuario.temEmpresa() && usuario.empresa().id().equals(empresa.id())) {
			// Já está neste cliente (outra aba trocou antes): nada muda.
			return descrever(usuario);
		}

		if (usuario.temEmpresa()) {
			publicar(AcessoNaEmpresa.Tipo.SAIDA, usuario);
		}
		renovarId(request);
		UsuarioLogado naEmpresa = naEmpresa(usuario, new EmpresaDaSessao(empresa.id(), empresa.codigo(), empresa.nome()));
		guardar(naEmpresa, request, response);
		publicar(AcessoNaEmpresa.Tipo.ESCOLHA_DE_EMPRESA, naEmpresa);
		return descrever(naEmpresa);
	}

	/** Os clientes que a pessoa pode escolher, para o modal de troca (050f, RN-4 e RN-8), na ordem do login. */
	@GetMapping("/empresas")
	List<Opcao> empresas() {
		UsuarioLogado usuario = UsuarioLogado.atual().orElseThrow();
		return acesso.empresasDoUsuario(usuario.usuarioId())
			.stream()
			.map(e -> new Opcao(e.id(), e.codigo(), e.nome()))
			.toList();
	}

	@GetMapping
	Sessao atual() {
		return descrever(UsuarioLogado.atual().orElseThrow());
	}

	@PostMapping("/sair")
	ResponseEntity<Void> sair(HttpServletRequest request) {
		UsuarioLogado.atual().filter(UsuarioLogado::temEmpresa).ifPresent(u -> publicar(AcessoNaEmpresa.Tipo.SAIDA, u));
		HttpSession sessao = request.getSession(false);
		if (sessao != null) {
			sessao.invalidate();
		}
		SecurityContextHolder.clearContext();
		return ResponseEntity.noContent().build();
	}

	/** A pessoa na empresa escolhida, com os perfis e as permissões dela ali (050a, RN-9). */
	private UsuarioLogado naEmpresa(UsuarioLogado usuario, EmpresaDaSessao empresa) {
		Acesso acesso = EmpresaContexto.executarComo(empresa.id(),
				() -> acessos.daPessoa(usuario.usuarioId(), usuario.adminDoSistema()));
		return usuario.naEmpresa(empresa, acesso);
	}

	private void publicar(AcessoNaEmpresa.Tipo tipo, UsuarioLogado usuario) {
		List<String> perfis = usuario.adminDoSistema() ? List.of("administrador")
				: usuario.acesso().perfis().stream().map(Acesso.PerfilDoAcesso::codigo).toList();
		eventos.publishEvent(new AcessoNaEmpresa(tipo, usuario.empresa().id(), usuario.usuarioId(), usuario.nome(),
				perfis, usuario.adminDoSistema(), Instant.now()));
	}

	/** As funcionalidades do plano, na ordem do catálogo (050e). */
	private static List<String> funcionalidadesNaOrdem(Acesso acesso) {
		return java.util.Arrays.stream(br.com.movia.empresas.Funcionalidade.values())
			.map(br.com.movia.empresas.Funcionalidade::codigo)
			.filter(acesso.funcionalidades()::contains)
			.toList();
	}

	/** "diretor.lessa@exemplo.com.br" vira "di***@exemplo.com.br": o log não guarda o e-mail inteiro. */
	static String mascarar(String email) {
		String limpo = email == null ? "" : email.trim().toLowerCase();
		int arroba = limpo.indexOf('@');
		if (arroba < 0) {
			return "***";
		}
		return limpo.substring(0, Math.min(2, arroba)) + "***" + limpo.substring(arroba);
	}

	private void guardar(UsuarioLogado usuario, HttpServletRequest request, HttpServletResponse response) {
		guardar(usuario, Autoridades.de(usuario), request, response);
	}

	private void guardar(UsuarioLogado usuario, List<SimpleGrantedAuthority> papeis, HttpServletRequest request,
			HttpServletResponse response) {
		SecurityContext contexto = SecurityContextHolder.createEmptyContext();
		contexto.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(usuario, null, papeis));
		SecurityContextHolder.setContext(contexto);
		contextos.saveContext(contexto, request, response);
	}

	private Sessao descrever(UsuarioLogado usuario) {
		UsuarioDaSessao quem = new UsuarioDaSessao(usuario.nome());
		if (!usuario.temEmpresa()) {
			List<Opcao> opcoes = acesso.empresasDoUsuario(usuario.usuarioId())
				.stream()
				.map(e -> new Opcao(e.id(), e.codigo(), e.nome()))
				.toList();
			return new Sessao(quem, null, null, opcoes, false);
		}
		EmpresaDaSessao empresa = usuario.empresa();
		Acesso acesso = usuario.acesso();
		// A sigla, o nome e o logo vigentes, lidos a cada vez: o admin do sistema pode mudá-los (demandas 035 e 046).
		DadosDaEmpresa.Dados atuais = EmpresaContexto.executarComo(empresa.id(), dadosDaEmpresa::ler);
		String codigo = usuario.adminDoSistema() ? "administrador"
				: acesso.perfis().stream().map(Acesso.PerfilDoAcesso::codigo).findFirst().orElse(null);
		List<PerfilDaPessoa> perfis = acesso.perfis().stream().map(p -> new PerfilDaPessoa(p.codigo(), p.nome())).toList();
		boolean trocarCliente = this.acesso.empresasDoUsuario(usuario.usuarioId())
			.stream()
			.anyMatch(e -> !e.id().equals(empresa.id()));
		return new Sessao(quem, new Opcao(empresa.id(), atuais.codigo(), atuais.nome()),
				new PerfilDaSessao(codigo, usuario.rotuloDoPerfil(), acesso.gestao()), List.of(), false,
				atuais.logo() == null ? null : atuais.logo().id(), usuario.adminDoSistema(), perfis,
				acesso.permissoes().stream().sorted().toList(), acesso.administrador(), funcionalidadesNaOrdem(acesso),
				trocarCliente, false, false);
	}

}
