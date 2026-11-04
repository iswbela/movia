package br.com.movia.plataforma.internal;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.documentos.ArquivosDaEmpresa;
import br.com.movia.empresas.AcessoDasContas;
import br.com.movia.empresas.CadastroDeEmpresas;
import br.com.movia.empresas.DadosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.EmpresaResumo;
import br.com.movia.empresas.ListagemPrivilegiadaDeEmpresas;
import br.com.movia.empresas.PlanosDoMovia;
import br.com.movia.empresas.UsuarioLogado;

/**
 * Clientes do Movia (demanda 046): as empresas que usam o sistema, com nome, sigla, telefone para dúvidas e
 * logo. Só o admin do sistema chega aqui (o controller confere). Cada leitura e gravação roda no contexto da
 * empresa do cliente, numa transação dela: o RLS continua valendo, e nada de um cliente passa para outro.
 *
 * <p>As mudanças de nome, sigla, telefone e logo entram no histórico do próprio cliente, como entravam nas
 * Configurações (035): o administrador da empresa continua vendo, lá, quem mudou e quando.
 */
@Service
class ServicoDeClientes {

	/** Entidade do cadastro no histórico; o registro é o id da empresa. */
	static final String ENTIDADE = "empresa";
	/** As alterações entram onde a 035 já as mostrava (histórico das Configurações). */
	static final String ENTIDADE_DAS_CONFIGURACOES = "configuracoes";

	static final String NOME_VAZIO = "Informe o nome do cliente.";
	static final String NOME_CURTO = "Use pelo menos 2 caracteres.";
	static final String NOME_LONGO = "Use até 120 caracteres.";
	static final String SIGLA_INVALIDA = "Use 3 letras, sem acento.";
	static final String SIGLA_EM_USO = "Esta sigla já é de outro cliente.";
	static final String TELEFONE_INVALIDO = "Informe o telefone com DDD.";
	static final String MOTIVO_VAZIO = "Informe o motivo.";
	static final String MOTIVO_LONGO = "Use no máximo 200 caracteres.";
	static final int MAXIMO_DO_MOTIVO = 200;
	static final String CLIENTE_DA_SESSAO = "Entre em outro cliente para inativar este.";
	static final String ULTIMO_ATIVO = "O Movia precisa de pelo menos um cliente ativo.";
	static final String REATIVE_PARA_EDITAR = "Reative o cliente para editar.";
	static final String INATIVOU = "inativou o cliente";
	static final String REATIVOU = "reativou o cliente";
	static final String ESCOLHA_UM_PLANO_ATIVO = "Escolha um plano ativo.";
	static final String MUDOU_O_PLANO = "mudou o plano";

	enum AcaoDoLogo {
		MANTER, TROCAR, REMOVER
	}

	/**
	 * @param telefone só os dígitos, com DDD; nulo sem telefone
	 * @param logo id do logo atual (entra no endereço da imagem); nulo sem logo
	 * @param versao versão dos dados (0 enquanto nada foi gravado), para a edição simultânea
	 * @param inativoDesde quando foi inativado (050d, RN-2 e RN-7); nulo no ativo
	 * @param inativadoPor nome de quem inativou; nulo no ativo
	 * @param motivo o motivo da inativação; nulo no ativo
	 * @param recusaDaInativacao por que este cliente não pode ser inativado agora (050d, RN-5); nulo se pode
	 * @param plano o plano do cliente (050e, RN-8)
	 */
	record Cliente(UUID id, String sigla, String nome, String telefone, UUID logo, boolean ativo, int versao,
			Instant inativoDesde, String inativadoPor, String motivo, String recusaDaInativacao, PlanoDoCliente plano) {
	}

	/** O plano de um cliente: o id e o nome (050e). */
	record PlanoDoCliente(UUID id, String nome) {
	}

	record ArquivoDoLogo(byte[] conteudo, String tipo) {
	}

	/** Campos digitados no cadastro ou na edição, já conferidos. */
	private record Campos(String nome, String sigla, String telefone, String tipoDoLogo) {
	}

	private final ListagemPrivilegiadaDeEmpresas empresas;
	private final CadastroDeEmpresas cadastro;
	private final DadosDaEmpresa dados;
	private final ArquivosDaEmpresa arquivos;
	private final RegistroDeHistorico registro;
	private final TransactionTemplate transacao;
	private final AcessoDasContas acessoDasContas;
	private final PlanosDoMovia planos;

	ServicoDeClientes(ListagemPrivilegiadaDeEmpresas empresas, CadastroDeEmpresas cadastro, DadosDaEmpresa dados,
			ArquivosDaEmpresa arquivos, RegistroDeHistorico registro, TransactionTemplate transacao,
			AcessoDasContas acessoDasContas, PlanosDoMovia planos) {
		this.planos = planos;
		this.empresas = empresas;
		this.cadastro = cadastro;
		this.dados = dados;
		this.arquivos = arquivos;
		this.registro = registro;
		this.transacao = transacao;
		this.acessoDasContas = acessoDasContas;
	}

	/** Todos os clientes, ativos ou não, em ordem de nome. */
	List<Cliente> listar() {
		List<EmpresaResumo> todas = empresas.listarTodas();
		Map<UUID, PlanosDoMovia.Plano> doMovia = planosPorId();
		return todas.stream()
			.sorted(Comparator.comparing(EmpresaResumo::nome, String.CASE_INSENSITIVE_ORDER))
			.map(e -> lerNa(e, todas, doMovia))
			.toList();
	}

	Cliente ler(UUID id) {
		List<EmpresaResumo> todas = empresas.listarTodas();
		return lerNa(resumo(id, todas), todas, planosPorId());
	}

	/**
	 * Inativa o cliente com o motivo (050d, RN-4 a RN-6 e RN-10): só a situação muda, e as sessões abertas nele
	 * terminam depois da gravação, cada uma no histórico dele. Nunca o cliente em que o admin está, nem o último
	 * ativo. Já inativo: nada muda.
	 */
	Cliente inativar(UUID id, String motivoInformado) {
		String motivo = motivoInformado == null ? "" : motivoInformado.strip();
		if (motivo.isEmpty()) {
			throw ProblemaDosClientes.recusado(MOTIVO_VAZIO);
		}
		if (motivo.length() > MAXIMO_DO_MOTIVO) {
			throw ProblemaDosClientes.recusado(MOTIVO_LONGO);
		}
		List<EmpresaResumo> todas = empresas.listarTodas();
		EmpresaResumo empresa = resumo(id, todas);
		if (!empresa.ativa()) {
			return lerNa(empresa, todas, planosPorId());
		}
		String recusa = recusaDaInativacao(empresa, todas);
		if (recusa != null) {
			throw ProblemaDosClientes.recusado(recusa);
		}
		UUID autor = UsuarioLogado.atual().orElseThrow().usuarioId();
		Boolean mudou;
		try {
			mudou = EmpresaContexto.executarComo(id, () -> transacao.execute(s -> {
				if (!cadastro.inativar(id, autor, motivo)) {
					return false;
				}
				registro.registrar(ENTIDADE, id, Operacao.DESATIVACAO,
						List.of(alteracao("situacao", "ativo", "inativo")), Map.of("evento", INATIVOU), motivo);
				return true;
			}));
		}
		catch (CadastroDeEmpresas.UltimaAtiva corrida) {
			throw ProblemaDosClientes.recusado(ULTIMO_ATIVO);
		}
		if (Boolean.TRUE.equals(mudou)) {
			acessoDasContas.encerrarSessoesDaEmpresa(id);
		}
		return ler(id);
	}

	/** Reativa o cliente como estava (050d, RN-8 e RN-10): os vínculos voltam a valer, com os mesmos perfis. */
	Cliente reativar(UUID id) {
		resumo(id, empresas.listarTodas());
		UUID autor = UsuarioLogado.atual().orElseThrow().usuarioId();
		EmpresaContexto.executarComo(id, () -> transacao.executeWithoutResult(s -> {
			if (cadastro.reativar(id, autor)) {
				registro.registrar(ENTIDADE, id, Operacao.REATIVACAO,
						List.of(alteracao("situacao", "inativo", "ativo")), Map.of("evento", REATIVOU));
			}
		}));
		return ler(id);
	}

	/**
	 * Cadastra a empresa, com o catálogo padrão de documentos, os dados e o logo, numa transação só, no contexto
	 * da empresa nova: ou entra tudo, ou nada.
	 */
	Cliente cadastrar(String nome, String sigla, String telefone, byte[] logo) {
		return cadastrar(nome, sigla, telefone, logo, null);
	}

	/**
	 * Como {@link #cadastrar(String, String, String, byte[])}, no plano dado (050e, RN-8); sem plano, no plano
	 * principal.
	 */
	Cliente cadastrar(String nome, String sigla, String telefone, byte[] logo, UUID planoPedido) {
		Campos campos = conferir(null, nome, sigla, telefone, logo == null ? AcaoDoLogo.MANTER : AcaoDoLogo.TROCAR,
				logo);
		PlanosDoMovia.Plano plano = planoParaCliente(planoPedido, null);
		UUID autor = UsuarioLogado.atual().orElseThrow().usuarioId();
		UUID id = UUID.randomUUID();
		try {
			EmpresaContexto.executarComo(id, () -> transacao.executeWithoutResult(s -> {
				cadastro.criar(id, campos.sigla(), campos.nome(), autor);
				planos.definirPlanoDaEmpresa(id, plano.id(), autor);
				DadosDaEmpresa.LogoNovo logoNovo = guardarLogo(campos.tipoDoLogo(), logo);
				if (campos.telefone() != null || logoNovo != null) {
					dados.gravar(0, new DadosDaEmpresa.Mudanca(null, campos.nome(), campos.telefone(), logoNovo, false));
				}
				List<Alteracao> alteracoes = new ArrayList<>();
				alteracoes.add(alteracao("nome", null, campos.nome()));
				alteracoes.add(alteracao("sigla", null, campos.sigla()));
				if (campos.telefone() != null) {
					alteracoes.add(alteracao("telefone", null, campos.telefone()));
				}
				if (logoNovo != null) {
					alteracoes.add(alteracao("logo", null, "enviado"));
				}
				alteracoes.add(alteracao("plano", null, plano.nome()));
				registro.registrar(ENTIDADE, id, Operacao.CRIACAO, alteracoes, Map.of("evento", "cadastrou o cliente"));
			}));
		}
		catch (CadastroDeEmpresas.SiglaEmUso corrida) {
			throw ProblemaDosClientes.camposInvalidos(Map.of("sigla", SIGLA_EM_USO));
		}
		return ler(id);
	}

	/**
	 * Salva nome, sigla, telefone e logo de um cliente. Sem mudança, nada é gravado nem entra no histórico; com
	 * mudança, só se ninguém salvou depois que a tela foi aberta.
	 */
	Cliente salvar(UUID id, String nome, String sigla, String telefone, AcaoDoLogo acao, byte[] arquivo,
			int versao) {
		return salvar(id, nome, sigla, telefone, acao, arquivo, versao, null);
	}

	/**
	 * Como {@link #salvar(UUID, String, String, String, AcaoDoLogo, byte[], int)}, mudando também o plano (050e,
	 * RN-12) se vier um diferente do atual: vale na próxima requisição de cada pessoa do cliente, e nada é apagado.
	 */
	Cliente salvar(UUID id, String nome, String sigla, String telefone, AcaoDoLogo acao, byte[] arquivo,
			int versao, UUID planoPedido) {
		if (!resumo(id, empresas.listarTodas()).ativa()) {
			throw ProblemaDosClientes.recusado(REATIVE_PARA_EDITAR);
		}
		AcaoDoLogo logo = acao == null ? AcaoDoLogo.MANTER : acao;
		Campos campos = conferir(id, nome, sigla, telefone, logo, arquivo);
		UUID autor = UsuarioLogado.atual().orElseThrow().usuarioId();
		try {
			EmpresaContexto.executarComo(id, () -> transacao.executeWithoutResult(s -> {
				mudarPlano(id, planoPedido, autor);
				DadosDaEmpresa.Dados atual = dados.ler();
				List<Alteracao> alteracoes = new ArrayList<>();
				if (!atual.nome().equals(campos.nome())) {
					alteracoes.add(alteracao("nome", atual.nome(), campos.nome()));
				}
				if (!atual.codigo().equals(campos.sigla())) {
					alteracoes.add(alteracao("sigla", atual.codigo(), campos.sigla()));
				}
				if (!Objects.equals(atual.telefone(), campos.telefone())) {
					alteracoes.add(alteracao("telefone", atual.telefone(), campos.telefone()));
				}
				if (logo == AcaoDoLogo.TROCAR) {
					alteracoes.add(alteracao("logo", null, atual.logo() == null ? "enviado" : "trocado"));
				}
				else if (logo == AcaoDoLogo.REMOVER && atual.logo() != null) {
					alteracoes.add(alteracao("logo", null, "removido"));
				}
				if (alteracoes.isEmpty()) {
					return;
				}
				if (atual.versao() != versao) {
					throw ProblemaDosClientes.conflito();
				}
				DadosDaEmpresa.LogoNovo logoNovo = logo == AcaoDoLogo.TROCAR ? guardarLogo(campos.tipoDoLogo(), arquivo)
						: null;
				boolean gravou = dados.gravar(versao, new DadosDaEmpresa.Mudanca(campos.sigla(), campos.nome(),
						campos.telefone(), logoNovo, logo == AcaoDoLogo.REMOVER));
				if (!gravou) {
					throw ProblemaDosClientes.conflito();
				}
				registro.registrar(ENTIDADE_DAS_CONFIGURACOES, id, Operacao.ALTERACAO, alteracoes,
						Map.of("secao", "empresa"));
			}));
		}
		catch (DataIntegrityViolationException corrida) {
			// Outro cliente ficou com a sigla entre a conferência e a gravação: nada deste ficou gravado.
			throw ProblemaDosClientes.camposInvalidos(Map.of("sigla", SIGLA_EM_USO));
		}
		return ler(id);
	}

	ArquivoDoLogo logo(UUID id) {
		resumo(id, empresas.listarTodas());
		return EmpresaContexto.executarComo(id, () -> {
			DadosDaEmpresa.Logo logo = transacao.execute(s -> dados.ler().logo());
			if (logo == null) {
				throw ProblemaDosClientes.semLogo();
			}
			try {
				return new ArquivoDoLogo(arquivos.ler(logo.chave()), logo.tipo());
			}
			catch (ArquivosDaEmpresa.Indisponivel erro) {
				throw ProblemaDosClientes.logoIndisponivel();
			}
		});
	}

	private record Leitura(DadosDaEmpresa.Dados dados, CadastroDeEmpresas.Situacao situacao, UUID plano) {
	}

	private Cliente lerNa(EmpresaResumo empresa, List<EmpresaResumo> todas, Map<UUID, PlanosDoMovia.Plano> doMovia) {
		Leitura l = EmpresaContexto.executarComo(empresa.id(),
				() -> transacao.execute(s -> new Leitura(dados.ler(), cadastro.situacao(), planos.planoDaEmpresa())));
		PlanosDoMovia.Plano plano = doMovia.get(l.plano());
		DadosDaEmpresa.Dados d = l.dados();
		CadastroDeEmpresas.Situacao situacao = l.situacao();
		return new Cliente(empresa.id(), d.codigo(), d.nome(), d.telefone(), d.logo() == null ? null : d.logo().id(),
				situacao.ativa(), d.versao(), situacao.inativaDesde(), situacao.inativadaPor(), situacao.motivo(),
				situacao.ativa() ? recusaDaInativacao(empresa, todas) : null,
				new PlanoDoCliente(l.plano(), plano == null ? null : plano.nome()));
	}

	// --- plano do cliente (050e) ---

	private Map<UUID, PlanosDoMovia.Plano> planosPorId() {
		Map<UUID, PlanosDoMovia.Plano> porId = new LinkedHashMap<>();
		transacao.executeWithoutResult(s -> planos.planos().forEach(p -> porId.put(p.id(), p)));
		return porId;
	}

	/**
	 * O plano escolhido para o cliente: um plano ativo (RN-5), ou o atual dele; sem escolha no cadastro, o principal
	 * (RN-8).
	 */
	private PlanosDoMovia.Plano planoParaCliente(UUID pedido, UUID atual) {
		Map<UUID, PlanosDoMovia.Plano> porId = planosPorId();
		PlanosDoMovia.Plano plano = pedido != null ? porId.get(pedido)
				: porId.values().stream().filter(p -> p.principal() && p.ativo()).findFirst().orElse(null);
		if (plano == null || !plano.ativo() && !plano.id().equals(atual)) {
			throw ProblemaDosClientes.camposInvalidos(Map.of("plano", ESCOLHA_UM_PLANO_ATIVO));
		}
		return plano;
	}

	/** Muda o plano do cliente do contexto, se vier um diferente, com "Plano: antes → depois" no histórico (RN-17). */
	private void mudarPlano(UUID id, UUID pedido, UUID autor) {
		if (pedido == null) {
			return;
		}
		UUID atual = planos.planoDaEmpresa();
		if (pedido.equals(atual)) {
			return;
		}
		PlanosDoMovia.Plano novo = planoParaCliente(pedido, atual);
		Map<UUID, PlanosDoMovia.Plano> porId = planosPorId();
		String antes = porId.containsKey(atual) ? porId.get(atual).nome() : null;
		try {
			if (!planos.definirPlanoDaEmpresa(id, novo.id(), autor)) {
				return;
			}
		}
		catch (PlanosDoMovia.PlanoInativo corrida) {
			throw ProblemaDosClientes.camposInvalidos(Map.of("plano", ESCOLHA_UM_PLANO_ATIVO));
		}
		registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, List.of(alteracao("plano", antes, novo.nome())),
				Map.of("evento", MUDOU_O_PLANO));
	}

	/** RN-5: o cliente em que o admin está e o último cliente ativo não são inativados. */
	private static String recusaDaInativacao(EmpresaResumo empresa, List<EmpresaResumo> todas) {
		boolean daSessao = UsuarioLogado.atual()
			.filter(UsuarioLogado::temEmpresa)
			.filter(u -> u.empresa().id().equals(empresa.id()))
			.isPresent();
		if (daSessao) {
			return CLIENTE_DA_SESSAO;
		}
		if (todas.stream().noneMatch(e -> e.ativa() && !e.id().equals(empresa.id()))) {
			return ULTIMO_ATIVO;
		}
		return null;
	}

	private static EmpresaResumo resumo(UUID id, List<EmpresaResumo> todas) {
		return todas.stream().filter(e -> e.id().equals(id)).findFirst().orElseThrow(ProblemaDosClientes::naoEncontrado);
	}

	/** Confere os campos, com as mesmas mensagens da tela; {@code id} nulo no cadastro. */
	private Campos conferir(UUID id, String nome, String sigla, String telefone, AcaoDoLogo logo, byte[] arquivo) {
		Map<String, String> erros = new LinkedHashMap<>();
		String nomeLimpo = nome == null ? "" : nome.strip();
		if (nomeLimpo.isEmpty()) {
			erros.put("nome", NOME_VAZIO);
		}
		else if (nomeLimpo.length() > 120) {
			erros.put("nome", NOME_LONGO);
		}
		else if (nomeLimpo.length() < 2) {
			erros.put("nome", NOME_CURTO);
		}
		String siglaLimpa = sigla == null ? "" : sigla.strip().toUpperCase(Locale.ROOT);
		if (!siglaLimpa.matches("[A-Z]{3}")) {
			erros.put("sigla", SIGLA_INVALIDA);
		}
		else if (empresas.listarTodas().stream().anyMatch(e -> e.codigo().equals(siglaLimpa) && !e.id().equals(id))) {
			erros.put("sigla", SIGLA_EM_USO);
		}
		String digitos = telefone == null ? "" : telefone.replaceAll("\\D", "");
		if (!digitos.isEmpty() && !digitos.matches("[1-9]\\d{9,10}")) {
			erros.put("telefone", TELEFONE_INVALIDO);
		}
		String tipo = null;
		if (logo == AcaoDoLogo.TROCAR) {
			tipo = ConferenciaDoLogo.tipo(arquivo);
			if (tipo == null) {
				erros.put("logo", ConferenciaDoLogo.RECUSADO);
			}
		}
		if (!erros.isEmpty()) {
			throw ProblemaDosClientes.camposInvalidos(erros);
		}
		return new Campos(nomeLimpo, siglaLimpa, digitos.isEmpty() ? null : digitos, tipo);
	}

	private DadosDaEmpresa.LogoNovo guardarLogo(String tipo, byte[] arquivo) {
		if (tipo == null) {
			return null;
		}
		try {
			return new DadosDaEmpresa.LogoNovo(arquivos.guardar("logo", tipo, arquivo), tipo, arquivo.length);
		}
		catch (ArquivosDaEmpresa.Indisponivel erro) {
			throw ProblemaDosClientes.storageForaDoAr();
		}
	}

	private static Alteracao alteracao(String campo, String antes, String depois) {
		return new Alteracao(campo, antes, depois, false);
	}

}
