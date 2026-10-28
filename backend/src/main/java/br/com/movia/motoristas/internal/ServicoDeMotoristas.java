package br.com.movia.motoristas.internal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.data.domain.Sort;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.LeiturasSensiveis;
import br.com.movia.auditoria.Operacao;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DocumentosDosDonos.LinhaDoCadastro;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.empresas.EmpresaContexto;

/**
 * Regras do cadastro de operadores (demandas 013a, 013b e 051a): leitura com máscaras e "mostrar",
 * validação com as mesmas mensagens da tela, unicidade de CPF e CNH na empresa (contando os
 * desativados), o cargo de cada um (CNH obrigatória só para o cargo Motorista), edição simultânea,
 * desativação com motivo e histórico. O isolamento entre empresas vem do banco (RLS): as consultas não
 * filtram por empresa, e o id de outra empresa simplesmente não é encontrado. CPF e CNH digitados nunca
 * vão para mensagem de erro nem para o log.
 */
@Service
class ServicoDeMotoristas {

	static final String ENTIDADE = "motorista";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final Pattern ONZE_DIGITOS = Pattern.compile("^\\d{11}$");
	/** DDD + 8 dígitos (fixo) ou DDD + 9 e mais 8 dígitos (celular). */
	private static final Pattern TELEFONE = Pattern.compile("^[1-9]\\d(9\\d{8}|\\d{8})$");
	private static final List<String> CATEGORIAS = List.of("D", "E");

	private static final String DESATIVADO_NAO_EDITA = "Cadastro desativado não pode ser editado. Reative antes.";

	private static final String ALTERADO_POR_OUTRA_PESSOA = "Este cadastro foi alterado por outra pessoa enquanto você "
			+ "editava. Feche e abra de novo para ver a versão atual.";
	/** Os únicos quatro motivos de desativação (013b, RN-19; "Outros": resposta da Isabela à P-1). */
	private static final Map<String, String> MOTIVOS = Map.of("saiu_da_empresa", "Saiu da empresa", "mudou_de_funcao",
			"Mudou de função", "cadastro_por_engano", "Cadastro por engano", "outros", "Outros");

	/** Campos que o "mostrar" revela: o nome na rota e o campo na entidade (013a, RN-8). */
	private static final Map<String, CampoSensivel> SENSIVEIS = Map.of(
			"cpf", new CampoSensivel("cpf", Motorista::getCpf),
			"cnh", new CampoSensivel("cnhNumero", Motorista::getCnhNumero));

	private record CampoSensivel(String campo, Function<Motorista, String> valor) {
	}

	/**
	 * Dados digitados no painel "Novo operador" / "Editar". Na edição, CPF e CNH nulos querem dizer
	 * "manter o atual" (013b, RN-13). Admissão no formato aaaa-mm-dd, ou vazia.
	 * @param cargoId o cargo escolhido (051a, RN-5); nulo mantém o atual na edição e, no cadastro (importação
	 *        e quem chama a API sem o campo), vale o cargo Motorista (RN-9)
	 */
	record Dados(String nome, String cpf, String telefone, String cnhNumero, String cnhCategoria, String admissao,
			String cargoId) {

		Dados(String nome, String cpf, String telefone, String cnhNumero, String cnhCategoria, String admissao) {
			this(nome, cpf, telefone, cnhNumero, cnhCategoria, admissao, null);
		}

	}

	/**
	 * @param cnhNumero a CNH digitada, só os dígitos, ou nula (vazia ou não informada)
	 * @param informouCnh a CNH veio no envio: na edição, {@code false} mantém a atual (013b, RN-13)
	 * @param cargoId nulo vale o cargo Motorista no cadastro
	 */
	record Normalizados(String nome, String cpf, String telefone, String cnhNumero, String cnhCategoria,
			LocalDate admissao, UUID cargoId, boolean informouCnh) {
	}

	private final Motoristas motoristas;
	private final Cargos cargos;
	private final TransactionTemplate transacao;
	private final LeiturasSensiveis leituras;
	private final Auditoria auditoria;
	private final HistoricoDeRegistros historico;
	private final DocumentosDosDonos documentos;
	private final JdbcClient jdbc;
	private final Clock relogio;

	ServicoDeMotoristas(Motoristas motoristas, Cargos cargos, TransactionTemplate transacao,
			LeiturasSensiveis leituras, Auditoria auditoria, HistoricoDeRegistros historico,
			DocumentosDosDonos documentos, JdbcClient jdbc, Optional<Clock> relogio) {
		this.motoristas = motoristas;
		this.cargos = cargos;
		this.transacao = transacao;
		this.leituras = leituras;
		this.auditoria = auditoria;
		this.historico = historico;
		this.documentos = documentos;
		this.jdbc = jdbc;
		this.relogio = relogio.orElse(Clock.system(FUSO));
	}

	List<Motorista> listar() {
		return transacao.execute(s -> motoristas.findAll(Sort.by("nome")));
	}

	/**
	 * Os ativos com o cargo Motorista, por nome: os que dirigem, para os alertas de documento e o Início (051b,
	 * RN-1 e RN-3).
	 */
	List<Motorista> listarQueDirigem() {
		return transacao.execute(s -> {
			UUID motorista = cargos.padrao(Cargo.MOTORISTA).map(Cargo::getId).orElse(null);
			return motoristas.findAll(Sort.by("nome"))
				.stream()
				.filter(m -> m.isAtivo() && m.getCargoId() != null && m.getCargoId().equals(motorista))
				.toList();
		});
	}

	Motorista buscar(UUID id) {
		return transacao.execute(s -> carregar(id));
	}

	/** Todos os cargos pelo id, inclusive os excluídos, para dar o nome na lista e na ficha (051a). */
	Map<UUID, Cargo> cargosPorId() {
		return transacao.execute(s -> {
			Map<UUID, Cargo> todos = new LinkedHashMap<>();
			cargos.findAll().forEach(c -> todos.put(c.getId(), c));
			return todos;
		});
	}

	/** Para informar ou renovar documento: desativado não muda (011b, RN-5; 013b, RN-21). */
	Motorista exigirAtivo(UUID id) {
		Motorista motorista = buscar(id);
		if (!motorista.isAtivo()) {
			throw ProblemaDosMotoristas.conflito(DESATIVADO_NAO_EDITA);
		}
		return motorista;
	}

	/**
	 * Devolve o valor completo do campo, depois de gravar a leitura na mesma transação. Se a
	 * gravação falhar, a exceção desfaz tudo e o valor não sai (falha fechada, 013a RN-9).
	 */
	String mostrar(UUID id, String nomeDoCampo) {
		CampoSensivel campo = SENSIVEIS.get(nomeDoCampo);
		if (campo == null) {
			throw ProblemaDosMotoristas.campoDesconhecido();
		}
		return transacao.execute(s -> {
			Motorista motorista = carregar(id);
			String valor = campo.valor().apply(motorista);
			if (valor == null) {
				// Operador sem CNH (051a, RN-6): não há o que mostrar nem leitura a registrar.
				throw ProblemaDosMotoristas.campoDesconhecido();
			}
			leituras.registrar(ENTIDADE, motorista.getId(), campo.campo());
			return valor;
		});
	}

	Motorista cadastrar(Dados dados) {
		return cadastrar(dados, List.of());
	}

	/** Cadastro com o passo Documentos (011c, RN-12): operador e documentos juntos, ou nada. */
	Motorista cadastrar(Dados dados, List<LinhaDoCadastro> linhas) {
		String cpf = vazioComoNulo(digitos(dados.cpf()));
		String cnh = vazioComoNulo(digitos(dados.cnhNumero()));
		try {
			return transacao.execute(s -> {
				Map<String, String> erros = new LinkedHashMap<>();
				Cargo cargo = cargoEscolhido(dados.cargoId(), null, erros);
				Normalizados n = regras(dados, erros, true, cargo != null && cargo.isMotorista(), null);
				erros.putAll(duplicidades(n.cpf(), n.cnhNumero(), null));
				if (!erros.isEmpty()) {
					throw ProblemaDosMotoristas.camposInvalidos(erros);
				}
				return gravarNovo(comCargo(n, cargo), linhas);
			});
		}
		catch (DataIntegrityViolationException corrida) {
			// Dois cadastros ao mesmo tempo: o banco garante a unicidade e o segundo recebe a mensagem.
			throw ProblemaDosMotoristas.camposInvalidos(transacao.execute(s -> duplicidades(cpf, cnh, null)));
		}
	}

	/**
	 * Grava um operador novo já conferido (sem erro e sem CPF ou CNH repetidos), com os documentos, na
	 * transação de quem chama: o painel (011c) e a importação da planilha (012b), que cadastra com o cargo
	 * Motorista (051a, RN-9).
	 */
	Motorista gravarNovo(Normalizados n, List<LinhaDoCadastro> linhas) {
		UUID empresa = EmpresaContexto.atual().orElseThrow();
		UUID cargo = n.cargoId() != null ? n.cargoId() : cargos.padrao(Cargo.MOTORISTA).orElseThrow().getId();
		Motorista novo = motoristas.saveAndFlush(new Motorista(empresa, cargo, n.nome(), n.cpf(), n.telefone(),
				n.cnhNumero(), n.cnhCategoria(), n.admissao()));
		documentos.aplicarNoCadastro(DonoTipo.MOTORISTA, novo.getId(), ENTIDADE, linhas);
		return novo;
	}

	/** Devolve quantos campos mudaram (0 quando nada mudou, sem entrada no histórico). */
	int editar(UUID id, int versao, Dados dados) {
		return editar(id, versao, dados, List.of());
	}

	/**
	 * Edição com o passo Documentos (011c, RN-12), tudo ou nada. Devolve quantas linhas entram no
	 * histórico (campos do cadastro e cada mudança de documento).
	 */
	int editar(UUID id, int versao, Dados dados, List<LinhaDoCadastro> linhas) {
		String cpf = vazioComoNulo(digitos(dados.cpf()));
		String cnh = vazioComoNulo(digitos(dados.cnhNumero()));
		try {
			return transacao.execute(s -> {
				Map<String, String> erros = new LinkedHashMap<>();
				Motorista motorista = carregar(id);
				if (!motorista.isAtivo()) {
					throw ProblemaDosMotoristas.conflito(DESATIVADO_NAO_EDITA);
				}
				if (motorista.getVersao() != versao) {
					throw ProblemaDosMotoristas.conflito(ALTERADO_POR_OUTRA_PESSOA);
				}
				Cargo cargo = cargoEscolhido(dados.cargoId(), motorista.getCargoId(), erros);
				Normalizados n = regras(dados, erros, false, cargo != null && cargo.isMotorista(),
						motorista.getCnhNumero());
				erros.putAll(duplicidades(n.cpf(), n.cnhNumero(), motorista.getId()));
				if (!erros.isEmpty()) {
					throw ProblemaDosMotoristas.camposInvalidos(erros);
				}
				exigirQueDeixeDeDirigirSemEscala(motorista, cargo);
				int mudancas = motorista.atualizar(cargo.getId(), n.nome(),
						n.cpf() != null ? n.cpf() : motorista.getCpf(), n.telefone(),
						n.informouCnh() ? n.cnhNumero() : motorista.getCnhNumero(), n.cnhCategoria(), n.admissao());
				motoristas.flush();
				return mudancas + documentos.aplicarNoCadastro(DonoTipo.MOTORISTA, motorista.getId(), ENTIDADE, linhas);
			});
		}
		catch (DataIntegrityViolationException corrida) {
			throw ProblemaDosMotoristas.camposInvalidos(transacao.execute(s -> duplicidades(cpf, cnh, id)));
		}
		catch (OptimisticLockingFailureException | DocumentosDosDonos.DocumentoAlteradoPorOutraPessoa corrida) {
			// Outra edição confirmou entre a conferência da versão e a gravação (RN-18).
			throw ProblemaDosMotoristas.conflito(ALTERADO_POR_OUTRA_PESSOA);
		}
	}

	/**
	 * O cargo do envio, do próprio cliente e não excluído, com trava compartilhada até o fim da transação
	 * (a exclusão do mesmo cargo espera). Sem cargo no envio, o atual (edição) ou o Motorista (cadastro,
	 * 051a RN-9). Cargo de outro cliente (RLS), excluído ou que não é um id: "Escolha o cargo" e nulo
	 * (RN-10, CA-9).
	 */
	private Cargo cargoEscolhido(String informado, UUID atual, Map<String, String> erros) {
		if (informado == null) {
			return atual != null ? cargos.travarParaUsar(atual).orElseThrow()
					: cargos.padrao(Cargo.MOTORISTA).orElseThrow();
		}
		Optional<Cargo> cargo = Optional.empty();
		try {
			cargo = cargos.travarParaUsar(UUID.fromString(informado.strip())).filter(c -> !c.isExcluido());
		}
		catch (IllegalArgumentException naoEhId) {
			// Cai na mensagem do campo, como um cargo que não existe.
		}
		if (cargo.isEmpty()) {
			erros.put("cargoId", "Escolha o cargo");
			return null;
		}
		return cargo.get();
	}

	/**
	 * Deixar o cargo Motorista é recusado enquanto o operador estiver em viagem programada ou em andamento de hoje
	 * em diante, ou for o motorista padrão de horário de linha vigente (051b, RN-6), para a escala não ficar com
	 * quem não dirige.
	 */
	private void exigirQueDeixeDeDirigirSemEscala(Motorista motorista, Cargo novo) {
		if (novo.isMotorista() || motorista.getCargoId() == null
				|| !cargos.findById(motorista.getCargoId()).map(Cargo::isMotorista).orElse(false)) {
			return;
		}
		LocalDate hoje = LocalDate.now(relogio.withZone(FUSO));
		int viagens = jdbc.sql("""
				select count(*) from movia.viagem
				 where motorista_id = ? and data >= ? and excluida_em is null
				   and status in ('programada', 'em_andamento')""")
			.params(motorista.getId(), hoje)
			.query(Integer.class)
			.single();
		if (viagens > 0) {
			throw ProblemaDosMotoristas.invalido("cargoId", motorista.getNome() + " está em " + viagens
					+ (viagens == 1 ? " viagem" : " viagens")
					+ " a partir de hoje. Tire-o dessas viagens antes de mudar o cargo.");
		}
		// Cada horário da linha conta; a escala padrão de um turno sem horário cadastrado conta como um.
		int horarios = jdbc.sql("""
				select coalesce(sum(greatest(1, (select count(*) from movia.linha_horario h
				                                  where h.linha_id = e.linha_id and h.turno_id = e.turno_id))), 0)
				  from movia.escala_padrao e
				  join movia.linha l on l.id = e.linha_id
				 where e.motorista_id = ? and l.ativa and (l.vale_ate is null or l.vale_ate >= ?)""")
			.params(motorista.getId(), hoje)
			.query(Integer.class)
			.single();
		if (horarios > 0) {
			throw ProblemaDosMotoristas.invalido("cargoId", motorista.getNome() + " é o motorista padrão de " + horarios
					+ (horarios == 1 ? " horário" : " horários")
					+ " de linha. Troque nas linhas antes de mudar o cargo.");
		}
	}

	private static Normalizados comCargo(Normalizados n, Cargo cargo) {
		return new Normalizados(n.nome(), n.cpf(), n.telefone(), n.cnhNumero(), n.cnhCategoria(), n.admissao(),
				cargo.getId(), n.informouCnh());
	}

	/** Devolve o motivo como ele aparece na tela (ex.: "Saiu da empresa"). */
	String desativar(UUID id, String motivoInformado) {
		String motivo = Auditoria.exigirMotivo(motivoInformado).toLowerCase(Locale.ROOT);
		if (!MOTIVOS.containsKey(motivo)) {
			throw ProblemaDosMotoristas
				.invalido("Escolha o motivo: saiu da empresa, mudou de função, cadastro por engano ou outros.");
		}
		String rotulo = MOTIVOS.get(motivo);
		transacao.executeWithoutResult(s -> {
			Motorista motorista = carregar(id);
			if (!motorista.isAtivo()) {
				throw ProblemaDosMotoristas.conflito("Este cadastro já está desativado.");
			}
			auditoria.comMotivo(rotulo, Operacao.DESATIVACAO, () -> motorista.desativar(motivo, Instant.now(relogio)));
		});
		return rotulo;
	}

	void reativar(UUID id) {
		transacao.executeWithoutResult(s -> {
			Motorista motorista = carregar(id);
			if (motorista.isAtivo()) {
				throw ProblemaDosMotoristas.conflito("Este cadastro já está ativo.");
			}
			auditoria.comMotivo(null, Operacao.REATIVACAO, motorista::reativar);
		});
	}

	/** Só o que mudou no cadastro: as leituras de CPF e CNH continuam gravadas, mas não aparecem aqui. */
	HistoricoDeRegistros.Pagina historico(UUID id, int pagina, int tamanho) {
		return transacao.execute(s -> {
			carregar(id);
			HistoricoDeRegistros.Pagina p = historico.consultarAlteracoes(ENTIDADE, id, pagina, tamanho);
			return new HistoricoDeRegistros.Pagina(p.itens().stream().map(this::comNomeDoCargo).toList(),
					p.pagina(), p.tamanho(), p.total());
		});
	}

	/** "Cargo: Mecânico → Manobrista" (051a, RN-11): o id do cargo vira o nome, mesmo do cargo excluído. */
	private HistoricoDeRegistros.Entrada comNomeDoCargo(HistoricoDeRegistros.Entrada e) {
		if (e.alteracoes().stream().noneMatch(a -> "cargoId".equals(a.campo()))) {
			return e;
		}
		List<HistoricoDeRegistros.Alteracao> alteracoes = e.alteracoes()
			.stream()
			.map(a -> "cargoId".equals(a.campo())
					? new HistoricoDeRegistros.Alteracao("cargo", nomeDoCargo(a.antes()), nomeDoCargo(a.depois()), false)
					: a)
			.toList();
		return new HistoricoDeRegistros.Entrada(e.ocorridoEm(), e.autorTipo(), e.autorId(), e.autorNome(),
				e.autorAdminDoSistema(), e.entidade(), e.registroId(), e.operacao(), alteracoes, e.detalhe(),
				e.motivo());
	}

	private String nomeDoCargo(String id) {
		if (id == null) {
			return null;
		}
		try {
			return cargos.findById(UUID.fromString(id)).map(Cargo::getNome).orElse(null);
		}
		catch (IllegalArgumentException naoEhId) {
			return null;
		}
	}

	static String rotuloDoMotivo(String motivo) {
		return motivo == null ? null : MOTIVOS.get(motivo);
	}

	private Motorista carregar(UUID id) {
		return motoristas.findById(id).orElseThrow(ProblemaDosMotoristas::naoEncontrado);
	}

	/** As regras da importação da planilha (012b), que cadastra motoristas: a CNH é obrigatória (051a, RN-9). */
	Normalizados regras(Dados d, Map<String, String> erros, boolean novo) {
		return regras(d, erros, novo, true, null);
	}

	/**
	 * As regras e mensagens do cadastro (013b, RN-14), sem lançar: os erros ficam em {@code erros}, pelo
	 * nome do campo. Na edição, CPF e CNH ausentes ficam nulos ("manter"). Número e categoria da CNH só são
	 * obrigatórios para o cargo Motorista; nos outros cargos, se preenchidos, valem as mesmas regras (051a,
	 * RN-6).
	 * @param cnhAtual na edição, a CNH gravada, que vale quando o envio não traz outra
	 */
	Normalizados regras(Dados d, Map<String, String> erros, boolean novo, boolean exigeCnh, String cnhAtual) {
		String nome = d.nome() == null ? "" : d.nome().strip().replaceAll("\\s+", " ");
		if (nome.isEmpty()) {
			erros.put("nome", "Informe o nome");
		}
		else if (nome.length() > 120) {
			erros.put("nome", "Use até 120 caracteres");
		}
		String cpf = null;
		if (novo || d.cpf() != null) {
			cpf = digitos(d.cpf());
			if (cpf.isEmpty()) {
				erros.put("cpf", "Informe o CPF");
			}
			else if (!cpfValido(cpf)) {
				erros.put("cpf", "CPF inválido. Confira os números.");
			}
		}
		String telefone = digitos(d.telefone());
		if (telefone.isEmpty()) {
			erros.put("telefone", "Informe o telefone");
		}
		else if (!TELEFONE.matcher(telefone).matches()) {
			erros.put("telefone", "Telefone com DDD, ex.: (31) 91234-5678");
		}
		boolean informouCnh = novo || d.cnhNumero() != null;
		String cnh = informouCnh ? vazioComoNulo(digitos(d.cnhNumero())) : null;
		if (cnh != null && !ONZE_DIGITOS.matcher(cnh).matches()) {
			erros.put("cnhNumero", "A CNH tem 11 números");
		}
		else if (exigeCnh && (informouCnh ? cnh : cnhAtual) == null) {
			erros.put("cnhNumero", "Informe o número da CNH");
		}
		String categoria = d.cnhCategoria() == null || d.cnhCategoria().isBlank() ? null : d.cnhCategoria();
		if (categoria == null ? exigeCnh : !CATEGORIAS.contains(categoria)) {
			erros.put("cnhCategoria", "Escolha a categoria da CNH");
		}
		LocalDate admissao = null;
		if (d.admissao() != null && !d.admissao().isBlank()) {
			try {
				admissao = LocalDate.parse(d.admissao().strip());
				if (admissao.isAfter(LocalDate.now(relogio.withZone(FUSO)))) {
					erros.put("admissao", "A admissão não pode ser depois de hoje");
				}
			}
			catch (DateTimeParseException invalida) {
				erros.put("admissao", "Informe uma data válida (dd/mm/aaaa)");
			}
		}
		return new Normalizados(nome, cpf, telefone, cnh, categoria, admissao, null, informouCnh);
	}

	/** Mensagens de CPF e CNH repetidos na empresa; só cita operadores da própria empresa (RLS). */
	private Map<String, String> duplicidades(String cpf, String cnh, UUID ignorar) {
		Map<String, String> erros = new LinkedHashMap<>();
		if (cpf != null) {
			motoristas.findByCpf(cpf)
				.filter(m -> !m.getId().equals(ignorar))
				.ifPresent(m -> erros.put("cpf", "Este CPF já é de " + m.getNome() + desativado(m) + "."));
		}
		if (cnh != null) {
			motoristas.findByCnhNumero(cnh)
				.filter(m -> !m.getId().equals(ignorar))
				.ifPresent(m -> erros.put("cnhNumero", "Esta CNH já é de " + m.getNome() + desativado(m) + "."));
		}
		return erros;
	}

	private static String desativado(Motorista m) {
		return m.isAtivo() ? "" : " (desativado)";
	}

	private static String digitos(String texto) {
		return texto == null ? "" : texto.replaceAll("\\D", "");
	}

	private static String vazioComoNulo(String texto) {
		return texto == null || texto.isEmpty() ? null : texto;
	}

	/** 11 dígitos, não todos iguais, e os dois dígitos verificadores certos. */
	static boolean cpfValido(String cpf) {
		if (!ONZE_DIGITOS.matcher(cpf).matches() || cpf.chars().distinct().count() == 1) {
			return false;
		}
		for (int tamanho = 9; tamanho <= 10; tamanho++) {
			int soma = 0;
			for (int i = 0; i < tamanho; i++) {
				soma += (cpf.charAt(i) - '0') * (tamanho + 1 - i);
			}
			int resto = soma % 11;
			if (cpf.charAt(tamanho) - '0' != (resto < 2 ? 0 : 11 - resto)) {
				return false;
			}
		}
		return true;
	}

}
