package br.com.movia.usuarios.internal;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import jakarta.persistence.OptimisticLockException;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.AcessoDasContas;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.EmpresaResumo;
import br.com.movia.empresas.ListagemPrivilegiadaDeEmpresas;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Editar o nome e os acessos de uma pessoa, desativar e reativar o acesso dela à empresa da sessão e
 * consultar o histórico (demanda 010). Tudo parte da empresa da sessão: quem não tem vínculo nela
 * recebe 404, sem revelar que a pessoa existe (RN-19). O admin da empresa só vê e muda o vínculo da
 * própria empresa; o admin do sistema vê e muda os de todas as empresas ativas (RN-6 e RN-7). Cada
 * salvamento é uma transação só (RN-11), com o histórico de cada empresa no contexto dela (RN-17).
 */
@Service
class EdicaoDeUsuarios {

	static final String ALTERADO_POR_OUTRA_PESSOA = "Este usuário foi alterado por outra pessoa enquanto você "
			+ "editava. Feche e abra de novo para ver a versão atual.";
	static final String EMAIL_NAO_MUDA = "O e-mail não muda por aqui.";
	static final String JA_DESATIVADO = "Este acesso já está desativado.";
	static final String JA_ATIVO = "Este acesso já está ativo.";
	static final String CONTA_DESATIVADA = "Esta conta está desativada. Fale com o suporte Movia.";
	/** [HIPÓTESE] Editar só vale com o acesso ativo (RN-4); pela API, como o ônibus desativado (006). */
	static final String REATIVE_ANTES = "Este acesso está desativado. Reative antes de editar.";
	static final String MOTIVO_LONGO = "Use no máximo 200 caracteres.";
	static final int MAXIMO_DO_MOTIVO = 200;

	/**
	 * @param situacao {@code ativo}, {@code desativado} ou {@code sem_acesso} (RN-7)
	 * @param versao do vínculo, nula sem vínculo
	 */
	/** @param perfis os perfis do vínculo (050b); {@code perfil} é o primeiro deles */
	record AcessoDoPainel(UUID empresaId, String codigo, String nome, String situacao, String perfil,
			Integer versao, List<String> perfis) {
	}

	/**
	 * Dados do painel "Editar". Para o admin da empresa, {@code acessos} tem só a empresa da sessão e
	 * nada diz das outras (RN-6). {@code nomeEditavel} não diz por quê (RN-8).
	 */
	record Painel(UUID id, String nome, String email, int versao, boolean nomeEditavel, boolean perfilEditavel,
			boolean escolhe, List<AcessoDoPainel> acessos, List<UsuariosController.PerfilDoCadastro> perfis) {

		/** O painel com os perfis que ele oferece (050b, RN-9). */
		Painel comPerfis(List<UsuariosController.PerfilDoCadastro> lista) {
			return new Painel(id, nome, email, versao, nomeEditavel, perfilEditavel, escolhe, acessos, lista);
		}

	}

	/** {@code perfil} é o de um perfil só, de antes da 050b; com {@code perfis}, vale a lista (050b, RN-9). */
	record AcessoEditado(UUID empresaId, String perfil, Integer versao, List<String> perfis) {

		AcessoEditado(UUID empresaId, String perfil, Integer versao) {
			this(empresaId, perfil, versao, null);
		}

		List<String> codigos() {
			return ServicoDeUsuarios.perfisPedidos(perfil, perfis);
		}

	}

	/** O que o painel envia. Outros campos do corpo são ignorados (007, RN-8). */
	record Edicao(Integer versao, String nome, String email, List<AcessoEditado> acessos) {
	}

	record ResultadoDaEdicao(int mudancas, String nome) {
	}

	private final ContasJdbc contas;
	private final Vinculos vinculos;
	private final PerfisDosVinculos perfisDosVinculos;
	private final ServicoDeUsuarios servicoDeUsuarios;
	private final TrocaDeEmpresa outraEmpresa;
	private final ListagemPrivilegiadaDeEmpresas empresas;
	private final RegistroDeHistorico registro;
	private final HistoricoDeRegistros historico;
	private final AcessoDasContas acessoDasContas;
	private final TransactionTemplate transacao;
	private final Clock relogio;

	EdicaoDeUsuarios(ContasJdbc contas, Vinculos vinculos, TrocaDeEmpresa outraEmpresa,
			ListagemPrivilegiadaDeEmpresas empresas, RegistroDeHistorico registro, HistoricoDeRegistros historico,
			AcessoDasContas acessoDasContas, TransactionTemplate transacao, Optional<Clock> relogio,
			PerfisDosVinculos perfisDosVinculos, ServicoDeUsuarios servicoDeUsuarios) {
		this.servicoDeUsuarios = servicoDeUsuarios;
		this.perfisDosVinculos = perfisDosVinculos;
		this.contas = contas;
		this.vinculos = vinculos;
		this.outraEmpresa = outraEmpresa;
		this.empresas = empresas;
		this.registro = registro;
		this.historico = historico;
		this.acessoDasContas = acessoDasContas;
		this.transacao = transacao;
		this.relogio = relogio.orElse(Clock.systemUTC());
	}

	// --- Painel "Editar" ---

	Painel painel(UUID id) {
		return painel(id, null);
	}

	/** O painel a partir do cliente da linha (050c, RN-8): sem cliente, o da sessão; outro, só o admin Movia. */
	Painel painel(UUID id, UUID daLinha) {
		UsuarioLogado quem = UsuarioLogado.atual().orElseThrow();
		return transacao.execute(s -> outraEmpresa.naEmpresaDaLinha(daLinha, () -> {
			ContasJdbc.Pessoa pessoa = pessoaDaEmpresa(id);
			List<AcessoDoPainel> acessos = new ArrayList<>();
			if (QuemEditaUsuario.veOutrasEmpresas(quem)) {
				for (EmpresaResumo empresa : ativasEmOrdem()) {
					Vinculo v = outraEmpresa.executarNa(empresa.id(), () -> vinculos.findByUsuarioId(id).orElse(null));
					acessos.add(acesso(empresa, v));
				}
			}
			else {
				UsuarioLogado.EmpresaDaSessao e = quem.empresa();
				Vinculo v = vinculos.findByUsuarioId(id).orElseThrow(ProblemaDeUsuarios::usuarioNaoEncontrado);
				acessos.add(acesso(new EmpresaResumo(e.id(), e.codigo(), e.nome(), true), v));
			}
			return new Painel(pessoa.id(), pessoa.nome(), pessoa.email(), pessoa.versaoDaConta(),
					QuemEditaUsuario.mudaONome(quem, pessoa.soPeloSuporte()),
					QuemEditaUsuario.mudaOPerfilEDesativa(quem, pessoa.id()), QuemEditaUsuario.veOutrasEmpresas(quem),
					List.copyOf(acessos), List.of());
		}));
	}

	private AcessoDoPainel acesso(EmpresaResumo empresa, Vinculo v) {
		if (v == null) {
			return new AcessoDoPainel(empresa.id(), empresa.codigo(), empresa.nome(), "sem_acesso", null, null,
					List.of());
		}
		List<String> perfis = outraEmpresa.executarNa(empresa.id(), () -> perfisDosVinculos.doVinculo(v.getId()));
		return new AcessoDoPainel(empresa.id(), empresa.codigo(), empresa.nome(),
				v.isAtivo() ? "ativo" : "desativado", perfis.isEmpty() ? null : perfis.getFirst(), v.getVersao(), perfis);
	}

	// --- Salvar ---

	/** Uma mudança de vínculo já conferida, a gravar. */
	private record Mudanca(UUID empresaId, Vinculo vinculo, String perfilAntes, String perfilDepois) {

		boolean novo() {
			return vinculo == null;
		}

	}

	ResultadoDaEdicao editar(UUID id, Edicao edicao) {
		return editar(id, edicao, null);
	}

	/** Salva a partir do cliente da linha (050c, RN-8). */
	ResultadoDaEdicao editar(UUID id, Edicao edicao, UUID empresa) {
		UsuarioLogado quem = UsuarioLogado.atual().orElseThrow();
		try {
			return transacao.execute(s -> outraEmpresa.naEmpresaDaLinha(empresa, () -> gravar(quem, id, edicao)));
		}
		catch (OptimisticLockingFailureException | OptimisticLockException | DataIntegrityViolationException corrida) {
			// Outra pessoa salvou depois que o painel abriu: nada deste salvamento ficou (RN-11).
			throw ProblemaDeUsuarios.conflito(ALTERADO_POR_OUTRA_PESSOA);
		}
	}

	private ResultadoDaEdicao gravar(UsuarioLogado quem, UUID id, Edicao edicao) {
		ContasJdbc.Pessoa pessoa = pessoaDaEmpresa(id);
		contas.exigirContaSemMarca(id);
		if (!pessoa.vinculoAtivo()) {
			throw ProblemaDeUsuarios.conflito(REATIVE_ANTES);
		}
		if (edicao.email() != null && !edicao.email().strip().toLowerCase(Locale.ROOT).equals(pessoa.email())) {
			throw ProblemaDeUsuarios.invalido(EMAIL_NAO_MUDA);
		}
		List<AcessoEditado> acessos = semRepeticao(edicao.acessos());
		// RN-10 (008, RN-12): o admin da empresa só envia a dele; o admin do sistema, empresas ativas.
		List<UUID> permitidas = QuemEditaUsuario.veOutrasEmpresas(quem)
				? ativasEmOrdem().stream().map(EmpresaResumo::id).toList() : List.of(quem.empresa().id());
		if (acessos.stream().anyMatch(a -> a.empresaId() == null || !permitidas.contains(a.empresaId()))) {
			throw ProblemaDeUsuarios.empresaSemAcesso();
		}

		String nome = edicao.nome() == null ? pessoa.nome() : edicao.nome().strip();
		Map<String, String> erros = new LinkedHashMap<>();
		if (nome.isEmpty()) {
			erros.put("nome", "Informe o nome");
		}
		else if (nome.length() > 120) {
			erros.put("nome", "Use até 120 caracteres");
		}
		java.util.Set<String> doConjunto = servicoDeUsuarios.codigosDoConjunto();
		for (AcessoEditado acesso : acessos) {
			if (!ServicoDeUsuarios.perfisValidos(acesso.codigos()) || !doConjunto.containsAll(acesso.codigos())) {
				erros.put("acesso." + acesso.empresaId(), ServicoDeUsuarios.ESCOLHA_UM_PERFIL);
			}
		}
		if (!erros.isEmpty()) {
			throw ProblemaDeUsuarios.camposInvalidos(erros);
		}
		if (edicao.versao() == null || edicao.versao() != pessoa.versaoDaConta()) {
			throw ProblemaDeUsuarios.conflito(ALTERADO_POR_OUTRA_PESSOA);
		}

		boolean mudaONome = !nome.equals(pessoa.nome());
		if (mudaONome && !QuemEditaUsuario.mudaONome(quem, pessoa.soPeloSuporte())) {
			throw ProblemaDeUsuarios.proibido(QuemEditaUsuario.NOME_SO_PELO_SUPORTE);
		}

		List<Mudanca> mudancas = new ArrayList<>();
		for (AcessoEditado acesso : acessos) {
			Vinculo v = outraEmpresa.executarNa(acesso.empresaId(), () -> vinculos.findByUsuarioId(id).orElse(null));
			if (v == null) {
				if (acesso.versao() != null) {
					throw ProblemaDeUsuarios.conflito(ALTERADO_POR_OUTRA_PESSOA);
				}
				mudancas.add(new Mudanca(acesso.empresaId(), null, null, String.join(",", acesso.codigos())));
				continue;
			}
			if (acesso.versao() == null || acesso.versao() != v.getVersao()) {
				throw ProblemaDeUsuarios.conflito(ALTERADO_POR_OUTRA_PESSOA);
			}
			List<String> antes = outraEmpresa.executarNa(acesso.empresaId(), () -> perfisDosVinculos.doVinculo(v.getId()));
			String perfilAntes = String.join(",", antes);
			if (java.util.Set.copyOf(antes).equals(java.util.Set.copyOf(acesso.codigos()))) {
				continue;
			}
			// RN-7: o vínculo desativado não se edita; reativar é na lista da empresa.
			if (!v.isAtivo()) {
				throw ProblemaDeUsuarios.conflito(REATIVE_ANTES);
			}
			if (!QuemEditaUsuario.mudaOPerfilEDesativa(quem, id)) {
				throw ProblemaDeUsuarios.invalido(QuemEditaUsuario.PROPRIA_CONTA);
			}
			mudancas.add(new Mudanca(acesso.empresaId(), v, perfilAntes, String.join(",", acesso.codigos())));
		}

		if (!mudaONome && mudancas.isEmpty()) {
			return new ResultadoDaEdicao(0, pessoa.nome());
		}

		// Alterações de cada empresa que já tinha vínculo: nome (todas, RN-17) e perfil (a do vínculo).
		Map<UUID, List<Alteracao>> porEmpresa = new LinkedHashMap<>();
		for (Mudanca m : mudancas) {
			if (!m.novo()) {
				porEmpresa.computeIfAbsent(m.empresaId(), e -> new ArrayList<>())
					.add(new Alteracao("perfil", m.perfilAntes(), m.perfilDepois(), false));
			}
		}
		if (mudaONome) {
			if (!contas.renomear(id, pessoa.versaoDaConta(), nome)) {
				throw ProblemaDeUsuarios.conflito(ALTERADO_POR_OUTRA_PESSOA);
			}
			outraEmpresa.executarEmCadaEmpresaDaConta(id, empresa -> {
				List<Alteracao> alteracoes = new ArrayList<>();
				alteracoes.add(new Alteracao("nome", pessoa.nome(), nome, false));
				alteracoes.addAll(porEmpresa.getOrDefault(empresa, List.of()));
				registro.registrar(ServicoDeUsuarios.ENTIDADE, id, Operacao.ALTERACAO, alteracoes, Map.of());
			});
		}
		for (Mudanca m : mudancas) {
			outraEmpresa.executarNa(m.empresaId(), () -> {
				if (m.novo()) {
					Vinculo novo = vinculos.saveAndFlush(new Vinculo(m.empresaId(), id));
					perfisDosVinculos.definir(novo, List.of(m.perfilDepois().split(",")));
					// RN-17: "Deu acesso com o perfil Diretor", só na empresa nova.
					registro.registrar(ServicoDeUsuarios.ENTIDADE, id, Operacao.CRIACAO,
							List.of(new Alteracao("perfil", null, m.perfilDepois(), false)),
							Map.of("conta", "existente", "evento", ServicoDeUsuarios.DEU_ACESSO, "perfil",
									m.perfilDepois()));
				}
				else {
					perfisDosVinculos.trocar(m.vinculo(), List.of(m.perfilDepois().split(",")));
					if (!mudaONome) {
						registro.registrar(ServicoDeUsuarios.ENTIDADE, id, Operacao.ALTERACAO,
								porEmpresa.get(m.empresaId()), Map.of());
					}
					// RN-16: o perfil novo vale na próxima entrada nesta empresa.
					acessoDasContas.encerrarSessoesNaEmpresa(id, m.empresaId());
				}
				return null;
			});
		}
		return new ResultadoDaEdicao((mudaONome ? 1 : 0) + mudancas.size(), nome);
	}

	private static List<AcessoEditado> semRepeticao(List<AcessoEditado> acessos) {
		if (acessos == null) {
			return List.of();
		}
		Map<UUID, AcessoEditado> unicos = new LinkedHashMap<>();
		for (AcessoEditado acesso : acessos) {
			if (acesso != null) {
				unicos.putIfAbsent(acesso.empresaId(), acesso);
			}
		}
		return new ArrayList<>(unicos.values());
	}

	// --- Desativar e reativar ---

	/** Desativa o acesso à empresa da sessão (RN-12 a RN-14). Devolve o nome da pessoa. */
	String desativar(UUID id, String motivoInformado) {
		return desativar(id, motivoInformado, null);
	}

	/**
	 * Desativa o acesso ao cliente da linha (050c, RN-8): sem cliente, o da sessão; outro, só o admin Movia, com o
	 * histórico e o fim das sessões naquele cliente.
	 */
	String desativar(UUID id, String motivoInformado, UUID empresa) {
		String motivo = Auditoria.exigirMotivo(motivoInformado);
		if (motivo.length() > MAXIMO_DO_MOTIVO) {
			throw ProblemaDeUsuarios.invalido(MOTIVO_LONGO);
		}
		UsuarioLogado quem = UsuarioLogado.atual().orElseThrow();
		return transacao.execute(s -> outraEmpresa.naEmpresaDaLinha(empresa, () -> {
			ContasJdbc.Pessoa pessoa = pessoaDaEmpresa(id);
			if (!QuemEditaUsuario.mudaOPerfilEDesativa(quem, id)) {
				throw ProblemaDeUsuarios.invalido(QuemEditaUsuario.PROPRIA_CONTA);
			}
			Vinculo v = vinculos.findByUsuarioId(id).orElseThrow(ProblemaDeUsuarios::usuarioNaoEncontrado);
			if (!v.isAtivo()) {
				throw ProblemaDeUsuarios.conflito(JA_DESATIVADO);
			}
			v.desativar(motivo, Instant.now(relogio));
			vinculos.flush();
			registro.registrar(ServicoDeUsuarios.ENTIDADE, id, Operacao.DESATIVACAO, List.of(), Map.of(), motivo);
			// RN-14: as sessões abertas nesta empresa terminam; as outras empresas e a conta seguem.
			acessoDasContas.encerrarSessoesNaEmpresa(id, EmpresaContexto.atual().orElseThrow());
			return pessoa.nome();
		}));
	}

	/** Reativa o acesso à empresa da sessão, com o mesmo perfil de antes (RN-15). */
	String reativar(UUID id) {
		return reativar(id, null);
	}

	/** Reativa o acesso ao cliente da linha (050c, RN-8). */
	String reativar(UUID id, UUID empresa) {
		return transacao.execute(s -> outraEmpresa.naEmpresaDaLinha(empresa, () -> {
			ContasJdbc.Pessoa pessoa = contas.daEmpresa(id).orElseThrow(ProblemaDeUsuarios::usuarioNaoEncontrado);
			contas.exigirContaSemMarca(id);
			if (!pessoa.contaAtiva()) {
				throw ProblemaDeUsuarios.invalido(CONTA_DESATIVADA);
			}
			Vinculo v = vinculos.findByUsuarioId(id).orElseThrow(ProblemaDeUsuarios::usuarioNaoEncontrado);
			if (v.isAtivo()) {
				throw ProblemaDeUsuarios.conflito(JA_ATIVO);
			}
			v.reativar();
			vinculos.flush();
			registro.registrar(ServicoDeUsuarios.ENTIDADE, id, Operacao.REATIVACAO, List.of(), Map.of());
			return pessoa.nome();
		}));
	}

	// --- Histórico ---

	/** Entradas desta pessoa só na empresa da sessão (RN-18), sem leituras de dado sensível. */
	HistoricoDeRegistros.Pagina historico(UUID id, int pagina, int tamanho) {
		return historico(id, pagina, tamanho, null);
	}

	/** O histórico no cliente da linha (050c, RN-8 e RN-11). */
	HistoricoDeRegistros.Pagina historico(UUID id, int pagina, int tamanho, UUID empresa) {
		return transacao.execute(s -> outraEmpresa.naEmpresaDaLinha(empresa, () -> {
			pessoaDaEmpresa(id);
			return historico.consultarAlteracoes(ServicoDeUsuarios.ENTIDADE, id, pagina, tamanho);
		}));
	}

	// --- Apoio ---

	/**
	 * A pessoa com vínculo, ativo ou não, na empresa da sessão e com a conta ativa; senão 404, sem
	 * revelar se ela existe (RN-19).
	 */
	private ContasJdbc.Pessoa pessoaDaEmpresa(UUID id) {
		return contas.daEmpresa(id).filter(ContasJdbc.Pessoa::contaAtiva)
			.orElseThrow(ProblemaDeUsuarios::usuarioNaoEncontrado);
	}

	private List<EmpresaResumo> ativasEmOrdem() {
		return empresas.listarAtivas().stream().sorted(Comparator.comparing(EmpresaResumo::nome)).toList();
	}

}
