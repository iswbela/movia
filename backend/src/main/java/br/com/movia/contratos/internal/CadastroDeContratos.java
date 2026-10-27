package br.com.movia.contratos.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.contratos.ContratosDaEmpresa.Contrato;
import br.com.movia.contratos.ContratosDaEmpresa.Situacao;

/**
 * Cadastrar e editar o contrato, encerrar e cancelar o encerramento (demanda 014c, RN-9 a RN-17), cada um numa
 * transação na empresa do contexto (o RLS isola as empresas). Gravado com SQL direto, então o histórico sai pelo
 * {@link RegistroDeHistorico} na mesma transação, só com o que mudou e com os turnos por código (RN-22). As
 * colunas antigas da V18 (o texto dos dias, os valores mensais por tipo e o tipo exigido em texto) são gravadas
 * junto, para quem ainda as lê (RN-25).
 */
@Service
class CadastroDeContratos {

	static final String ENTIDADE = "contrato";

	static final String ESCOLHA_UM_CLIENTE = "Escolha um cliente.";
	static final String CLIENTE_DESATIVADO = "Este cliente está desativado.";
	static final String CLIENTE_NAO_MUDA = "O cliente do contrato não muda depois de cadastrado.";
	static final String INFORME_O_NUMERO = "Informe o número do contrato.";
	static final String FIM_ANTES_DO_INICIO = "O fim da vigência não pode ser antes do início.";
	static final String MARQUE_UM_DIA = "Marque pelo menos um dia de operação.";
	static final String UM_TURNO = "Cadastre pelo menos um turno.";
	static final String HORARIO = "Informe o horário no formato HH:MM.";
	static final String TURNO_EM_USO = "Este turno tem linhas, viagens ou passageiros ligados.";
	static final String ESCOLHA_A_COBRANCA = "Escolha a forma de cobrança.";
	static final String UM_TIPO = "Cadastre pelo menos um tipo de veículo.";
	static final String QUANTIDADE = "A quantidade vai de 1 a 99.";
	static final String MAIOR_QUE_ZERO = "Informe um valor maior que zero.";
	static final String TOLERANCIA = "A tolerância vai de 0 a 120 minutos.";
	static final String IDADE = "A idade máxima vai de 1 a 40 anos.";
	static final String INFORME_A_DATA_BASE = "Informe a data-base do reajuste.";
	static final String DIA_DE_TODO_ANO = "Escolha um dia que exista em todos os anos.";
	static final String DATA_DE_ENCERRAMENTO = "Informe a data de encerramento.";
	static final String ENCERRAMENTO_ANTES_DE_HOJE = "A data de encerramento não pode ser antes de hoje.";
	static final String EDITADO_POR_OUTRA = "Este contrato foi alterado por outra pessoa enquanto você editava. Feche "
			+ "e abra de novo para ver a versão atual.";
	/** [HIPÓTESE] encerrar um contrato cuja vigência já acabou. */
	static final String JA_ENCERRADO = "Este contrato já está encerrado.";
	/** [HIPÓTESE] cancelar sem encerramento marcado. */
	static final String SEM_ENCERRAMENTO = "Este contrato não tem encerramento marcado.";
	static final String NAO_ENCONTRADO = "Contrato não encontrado.";

	static final Set<String> MODELOS = Set.of("fixo_mensal_por_veiculo", "por_viagem", "por_km");
	static final List<String> TIPOS = List.of("onibus", "micro", "van");
	private static final BigDecimal TETO = new BigDecimal("9999999999.99");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	record Turno(UUID id, String codigo, String inicio, String fim) {
	}

	record Veiculo(String tipo, Integer quantidade, BigDecimal valorMensal) {
	}

	/**
	 * O que o painel do contrato envia (RN-9 a RN-14). {@code versao} e {@code motivo} só na edição.
	 * @param reajusteIndice nulo ou vazio = "Sem reajuste"
	 */
	record Pedido(UUID cliente, String numero, String objeto, LocalDate vigenciaInicio, LocalDate vigenciaFim,
			List<Integer> diasDaSemana, List<Turno> turnos, String cobrancaModelo, List<Veiculo> veiculos,
			BigDecimal valorPorViagem, BigDecimal valorPorKm, BigDecimal minimoMensal, BigDecimal valorViagemExtra,
			BigDecimal glosaViagemNaoRealizada, BigDecimal glosaAtraso, Integer toleranciaAtrasoMin,
			Integer idadeMaximaVeiculoAnos, List<String> tiposAceitos, Boolean arCondicionado,
			List<String> outrasExigencias, String reajusteIndice, String reajusteDataBase, Integer versao,
			String motivo) {
	}

	/** @param mudancas quantas linhas foram para o histórico (0: "Nada mudou no contrato CT-…") */
	record ResultadoDaEdicao(Contrato contrato, int mudancas) {
	}

	/** O pedido já conferido e normalizado. */
	private record Campos(UUID cliente, String numero, String objeto, LocalDate inicio, LocalDate fim,
			List<Integer> dias, List<TurnoValido> turnos, String modelo, List<Veiculo> veiculos,
			BigDecimal valorPorViagem, BigDecimal valorPorKm, BigDecimal minimoMensal, BigDecimal extra,
			BigDecimal glosaNaoRealizada, BigDecimal glosaAtraso, int tolerancia, Integer idade, List<String> tipos,
			boolean ar, List<String> outras, String indice, String dataBase) {
	}

	private record TurnoValido(UUID id, String codigo, LocalTime inicio, LocalTime fim) {

		String horario() {
			return inicio.format(HORA) + "–" + fim.format(HORA);
		}

	}

	/** O contrato como está gravado, travado para editar ou encerrar. */
	private record Atual(UUID id, String numero, UUID cliente, LocalDate inicio, LocalDate fim,
			LocalDate encerramento, int versao, Campos campos) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final RegistroDeHistorico registro;
	private final ServicoDeContratos leitura;
	private final Clock relogio;

	CadastroDeContratos(JdbcClient jdbc, TransactionTemplate transacao, RegistroDeHistorico registro,
			ServicoDeContratos leitura, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.registro = registro;
		this.leitura = leitura;
		this.relogio = relogio.orElse(Clock.system(ServicoDeContratos.FUSO));
	}

	private LocalDate hoje() {
		return LocalDate.ofInstant(relogio.instant(), ServicoDeContratos.FUSO);
	}

	/** RN-10 a RN-13 e RN-22: grava o contrato, os turnos e os veículos e registra a criação. */
	Contrato cadastrar(Pedido pedido) {
		UUID id = semRepetir(pedido, () -> transacao.execute(s -> {
			Map<String, String> erros = new LinkedHashMap<>();
			UUID cliente = null;
			if (pedido.cliente() == null) {
				erros.put("cliente", ESCOLHA_UM_CLIENTE);
			}
			else {
				Optional<Boolean> ativo = jdbc.sql("select ativo from movia.cliente where id = ? for share")
					.param(pedido.cliente())
					.query(Boolean.class)
					.optional();
				if (ativo.isEmpty()) {
					erros.put("cliente", ESCOLHA_UM_CLIENTE);
				}
				else if (!ativo.get()) {
					erros.put("cliente", CLIENTE_DESATIVADO);
				}
				else {
					cliente = pedido.cliente();
				}
			}
			Campos c = validar(pedido, cliente, null, erros);
			UUID novo = UUID.randomUUID();
			jdbc.sql("""
					insert into movia.contrato (id, empresa_id, cliente_id, numero, objeto, vigencia_inicio, vigencia_fim,
					    dias_operacao, dias_semana, tolerancia_atraso_min, cobranca_modelo, valor_mensal_por_veiculo,
					    valor_mensal_micro, valor_mensal_van, valor_por_viagem, valor_por_km, minimo_mensal,
					    valor_viagem_extra, glosa_viagem_nao_realizada, glosa_atraso, reajuste_indice, reajuste_data_base,
					    reajuste_proximo, idade_maxima_veiculo_anos, tipo_veiculo_exigido, tipos_aceitos,
					    ar_condicionado_exigido, outras_exigencias)
					values (?, movia.empresa_atual(), ?, ?, ?, ?, ?, ?, string_to_array(?, ',')::smallint[], ?, ?, ?, ?, ?,
					    ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, string_to_array(?, ',')::varchar(10)[], ?, ?)""")
				.params(parametros(novo, c))
				.update();
			gravarTurnos(novo, List.of(), c.turnos());
			gravarVeiculos(novo, c);
			List<Alteracao> iniciais = diferencas(null, c);
			for (TurnoValido t : c.turnos()) {
				iniciais.add(new Alteracao("Turno " + t.codigo(), null, t.horario(), false));
			}
			registro.registrar(ENTIDADE, novo, Operacao.CRIACAO, iniciais, Map.of("numero", c.numero()));
			return novo;
		}));
		return leitura.buscar(id).orElseThrow();
	}

	/**
	 * RN-14, RN-11 e RN-21: o cliente não muda; o motivo é obrigatório no contrato que já começou; turno em uso
	 * não sai; sem mudança, nada é gravado.
	 */
	ResultadoDaEdicao editar(UUID id, Pedido pedido) {
		int mudancas = semRepetir(pedido, () -> transacao.execute(s -> {
			Atual atual = travar(id);
			conferirVersao(atual, pedido.versao());
			Map<String, String> erros = new LinkedHashMap<>();
			if (pedido.cliente() != null && !pedido.cliente().equals(atual.cliente())) {
				throw ProblemaDosContratos.campo("cliente", CLIENTE_NAO_MUDA);
			}
			Campos c = validar(pedido, atual.cliente(), atual, erros);

			Map<UUID, TurnoValido> gravados = new LinkedHashMap<>();
			atual.campos().turnos().forEach(t -> gravados.put(t.id(), t));
			Set<UUID> mantidos = new HashSet<>();
			for (TurnoValido t : c.turnos()) {
				if (t.id() != null) {
					mantidos.add(t.id());
				}
			}
			List<TurnoValido> removidos = gravados.values().stream().filter(t -> !mantidos.contains(t.id())).toList();
			Set<UUID> emUso = turnosEmUso(id);
			for (TurnoValido r : removidos) {
				if (emUso.contains(r.id())) {
					throw ProblemaDosContratos.conflito(TURNO_EM_USO);
				}
			}

			List<Alteracao> alteracoes = diferencas(atual.campos(), c);
			for (TurnoValido t : c.turnos()) {
				TurnoValido antes = t.id() == null ? null : gravados.get(t.id());
				if (antes == null) {
					alteracoes.add(new Alteracao("Turno " + t.codigo(), null, t.horario(), false));
					continue;
				}
				if (!antes.codigo().equals(t.codigo())) {
					alteracoes.add(new Alteracao("Código do turno " + antes.codigo(), antes.codigo(), t.codigo(), false));
				}
				if (!antes.horario().equals(t.horario())) {
					alteracoes.add(new Alteracao("Turno " + t.codigo(), antes.horario(), t.horario(), false));
				}
			}
			for (TurnoValido r : removidos) {
				alteracoes.add(new Alteracao("Turno " + r.codigo(), r.horario(), null, false));
			}
			if (alteracoes.isEmpty()) {
				return 0;
			}
			String motivo = null;
			Situacao situacao = ServicoDeContratos.situacao(atual.inicio(),
					atual.encerramento() != null ? atual.encerramento() : atual.fim(), hoje());
			if (situacao != Situacao.A_INICIAR) {
				motivo = CadastroDeClientes.motivo(pedido.motivo());
			}
			else if (CadastroDeClientes.texto(pedido.motivo()) != null) {
				motivo = CadastroDeClientes.motivo(pedido.motivo());
			}
			if (atual.encerramento() != null && c.fim().isBefore(atual.encerramento())) {
				throw ProblemaDosContratos.camposInvalidos(Map.of("vigenciaFim",
						"O fim da vigência não pode ser antes do encerramento marcado ("
								+ Formatos.data(atual.encerramento()) + ")."));
			}

			List<Object> valores = parametros(id, c);
			// Sem o id (o primeiro) e sem a empresa: o update usa as mesmas colunas do insert, na mesma ordem.
			List<Object> doUpdate = new ArrayList<>(valores.subList(1, valores.size()));
			doUpdate.add(id);
			jdbc.sql("""
					update movia.contrato
					   set cliente_id = ?, numero = ?, objeto = ?, vigencia_inicio = ?, vigencia_fim = ?, dias_operacao = ?,
					       dias_semana = string_to_array(?, ',')::smallint[], tolerancia_atraso_min = ?, cobranca_modelo = ?,
					       valor_mensal_por_veiculo = ?, valor_mensal_micro = ?, valor_mensal_van = ?, valor_por_viagem = ?,
					       valor_por_km = ?, minimo_mensal = ?, valor_viagem_extra = ?, glosa_viagem_nao_realizada = ?,
					       glosa_atraso = ?, reajuste_indice = ?, reajuste_data_base = ?, reajuste_proximo = ?,
					       idade_maxima_veiculo_anos = ?, tipo_veiculo_exigido = ?,
					       tipos_aceitos = string_to_array(?, ',')::varchar(10)[], ar_condicionado_exigido = ?,
					       outras_exigencias = ?, versao = versao + 1
					 where id = ?""")
				.params(doUpdate)
				.update();
			for (TurnoValido r : removidos) {
				try {
					jdbc.sql("delete from movia.contrato_turno where id = ?").param(r.id()).update();
				}
				catch (DataIntegrityViolationException e) {
					throw ProblemaDosContratos.conflito(TURNO_EM_USO);
				}
			}
			gravarTurnos(id, List.copyOf(gravados.keySet()), c.turnos());
			gravarVeiculos(id, c);
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO, alteracoes, Map.of("numero", c.numero()), motivo);
			return alteracoes.size();
		}));
		return new ResultadoDaEdicao(leitura.buscar(id).orElseThrow(), mudancas);
	}

	/**
	 * RN-15: a data de encerramento vai de hoje ao fim da vigência, com motivo. O contrato opera até o fim desse
	 * dia; o fim da vigência original continua gravado.
	 */
	Contrato encerrar(UUID id, Integer versao, LocalDate data, String motivo) {
		transacao.executeWithoutResult(s -> {
			Atual atual = travar(id);
			conferirVersao(atual, versao);
			if (atual.encerramento() != null) {
				throw ProblemaDosContratos.conflito(
						"Este contrato já tem encerramento marcado para " + Formatos.data(atual.encerramento()) + ".");
			}
			LocalDate hoje = hoje();
			if (hoje.isAfter(atual.fim())) {
				throw ProblemaDosContratos.conflito(JA_ENCERRADO);
			}
			Map<String, String> erros = new LinkedHashMap<>();
			if (data == null) {
				erros.put("data", DATA_DE_ENCERRAMENTO);
			}
			else if (data.isBefore(hoje)) {
				erros.put("data", ENCERRAMENTO_ANTES_DE_HOJE);
			}
			else if (data.isAfter(atual.fim())) {
				erros.put("data", "A data de encerramento não pode passar do fim da vigência ("
						+ Formatos.data(atual.fim()) + ").");
			}
			String texto = null;
			try {
				texto = CadastroDeClientes.motivo(motivo);
			}
			catch (ProblemaDosContratos p) {
				erros.putAll(p.erros());
			}
			if (!erros.isEmpty()) {
				throw ProblemaDosContratos.camposInvalidos(erros);
			}
			jdbc.sql("""
					update movia.contrato set encerramento_data = ?, encerramento_motivo = ?, versao = versao + 1
					 where id = ?""")
				.param(data)
				.param(texto)
				.param(id)
				.update();
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO,
					List.of(new Alteracao("Encerramento", null, Formatos.data(data), false)),
					Map.of("numero", atual.numero(), "acao", "encerramento"), texto);
		});
		return leitura.buscar(id).orElseThrow();
	}

	/** RN-16: enquanto a data não passou, com motivo; o fim efetivo volta ao fim da vigência. */
	Contrato cancelarEncerramento(UUID id, Integer versao, String motivo) {
		transacao.executeWithoutResult(s -> {
			Atual atual = travar(id);
			conferirVersao(atual, versao);
			if (atual.encerramento() == null) {
				throw ProblemaDosContratos.conflito(SEM_ENCERRAMENTO);
			}
			if (hoje().isAfter(atual.encerramento())) {
				throw ProblemaDosContratos.conflito("O contrato foi encerrado em " + Formatos.data(atual.encerramento())
						+ " e não reabre.");
			}
			String texto = CadastroDeClientes.motivo(motivo);
			jdbc.sql("""
					update movia.contrato set encerramento_data = null, encerramento_motivo = null, versao = versao + 1
					 where id = ?""")
				.param(id)
				.update();
			registro.registrar(ENTIDADE, id, Operacao.ALTERACAO,
					List.of(new Alteracao("Encerramento", Formatos.data(atual.encerramento()), null, false)),
					Map.of("numero", atual.numero(), "acao", "cancelamento_do_encerramento"), texto);
		});
		return leitura.buscar(id).orElseThrow();
	}

	/** RN-11: os turnos do contrato com linha na escala padrão, viagem ou passageiro ligado. */
	Set<UUID> turnosEmUso(UUID contrato) {
		return new HashSet<>(jdbc.sql("""
				select t.id from movia.contrato_turno t
				 where t.contrato_id = ?
				   and (exists (select 1 from movia.escala_padrao e where e.turno_id = t.id)
				     or exists (select 1 from movia.viagem v where v.turno_id = t.id)
				     or exists (select 1 from movia.passageiro p where p.turno_id = t.id))""")
			.param(contrato)
			.query(UUID.class)
			.list());
	}

	/** Os turnos em uso de um contrato da empresa; 404 para o de outra. */
	Set<UUID> turnosEmUsoDoContrato(UUID contrato) {
		return transacao.execute(s -> {
			if (!jdbc.sql("select exists (select 1 from movia.contrato where id = ?)").param(contrato)
				.query(Boolean.class).single()) {
				throw ProblemaDosContratos.naoEncontrado(NAO_ENCONTRADO);
			}
			return turnosEmUso(contrato);
		});
	}

	private Atual travar(UUID id) {
		Optional<Atual> atual = jdbc.sql("select * from movia.contrato where id = ? for update")
			.param(id)
			.query((rs, i) -> {
				String outras = rs.getString("outras_exigencias");
				List<Veiculo> veiculos = new ArrayList<>();
				Campos campos = new Campos(rs.getObject("cliente_id", UUID.class), rs.getString("numero"),
						rs.getString("objeto"), rs.getObject("vigencia_inicio", LocalDate.class),
						rs.getObject("vigencia_fim", LocalDate.class),
						ServicoDeContratos.inteiros(rs.getArray("dias_semana")), new ArrayList<>(),
						rs.getString("cobranca_modelo"), veiculos, rs.getBigDecimal("valor_por_viagem"),
						rs.getBigDecimal("valor_por_km"), rs.getBigDecimal("minimo_mensal"),
						rs.getBigDecimal("valor_viagem_extra"), rs.getBigDecimal("glosa_viagem_nao_realizada"),
						rs.getBigDecimal("glosa_atraso"), rs.getInt("tolerancia_atraso_min"),
						(Integer) rs.getObject("idade_maxima_veiculo_anos", Integer.class),
						ordenarTipos(ServicoDeContratos.texto(rs.getArray("tipos_aceitos"))),
						rs.getBoolean("ar_condicionado_exigido"), Formatos.linhas(outras),
						rs.getString("reajuste_indice"), rs.getString("reajuste_data_base"));
				return new Atual(rs.getObject("id", UUID.class), rs.getString("numero"),
						rs.getObject("cliente_id", UUID.class), campos.inicio(), campos.fim(),
						rs.getObject("encerramento_data", LocalDate.class), rs.getInt("versao"), campos);
			})
			.optional();
		Atual a = atual.orElseThrow(() -> ProblemaDosContratos.naoEncontrado(NAO_ENCONTRADO));
		jdbc.sql("select id, codigo, inicio, fim from movia.contrato_turno where contrato_id = ? order by ordem")
			.param(id)
			.query((rs, i) -> new TurnoValido(rs.getObject("id", UUID.class), rs.getString("codigo"),
					rs.getObject("inicio", LocalTime.class), rs.getObject("fim", LocalTime.class)))
			.list()
			.forEach(a.campos().turnos()::add);
		jdbc.sql("select tipo, quantidade, valor_mensal from movia.contrato_veiculo where contrato_id = ? order by ordem")
			.param(id)
			.query((rs, i) -> new Veiculo(rs.getString("tipo"), rs.getInt("quantidade"),
					rs.getBigDecimal("valor_mensal").setScale(2, RoundingMode.HALF_UP)))
			.list()
			.forEach(a.campos().veiculos()::add);
		return a;
	}

	private static void conferirVersao(Atual atual, Integer versao) {
		if (versao != null && versao != atual.versao()) {
			throw ProblemaDosContratos.conflito(EDITADO_POR_OUTRA);
		}
	}

	/** Confere tudo de novo (RN-19), com as mesmas mensagens da tela; um erro por campo. */
	private Campos validar(Pedido p, UUID cliente, Atual atual, Map<String, String> erros) {
		String numero = CadastroDeClientes.texto(p.numero());
		if (numero == null) {
			erros.put("numero", INFORME_O_NUMERO);
		}
		else if (numero.length() > 20) {
			erros.put("numero", "Use até 20 caracteres.");
		}
		else if (jdbc.sql("select exists (select 1 from movia.contrato where numero = ? and id is distinct from ?)")
			.param(numero)
			.param(atual == null ? null : atual.id())
			.query(Boolean.class)
			.single()) {
			erros.put("numero", repetido(numero));
		}
		String objeto = CadastroDeClientes.texto(p.objeto());
		if (objeto != null && objeto.length() > 200) {
			erros.put("objeto", "Use até 200 caracteres.");
		}
		if (p.vigenciaInicio() == null) {
			erros.put("vigenciaInicio", "Informe o início da vigência.");
		}
		if (p.vigenciaFim() == null) {
			erros.put("vigenciaFim", "Informe o fim da vigência.");
		}
		else if (p.vigenciaInicio() != null && p.vigenciaFim().isBefore(p.vigenciaInicio())) {
			erros.put("vigenciaFim", FIM_ANTES_DO_INICIO);
		}
		List<Integer> dias = p.diasDaSemana() == null ? List.of()
				: p.diasDaSemana().stream().filter(Objects::nonNull).distinct().sorted().toList();
		if (dias.isEmpty() || dias.stream().anyMatch(d -> d < 1 || d > 7)) {
			erros.put("diasDaSemana", MARQUE_UM_DIA);
		}

		List<TurnoValido> turnos = new ArrayList<>();
		List<Turno> pedidos = p.turnos() == null ? List.of() : p.turnos();
		Set<UUID> doContrato = new HashSet<>();
		if (atual != null) {
			atual.campos().turnos().forEach(t -> doContrato.add(t.id()));
		}
		if (pedidos.isEmpty()) {
			erros.put("turnos", UM_TURNO);
		}
		Set<String> codigos = new HashSet<>();
		for (int i = 0; i < pedidos.size(); i++) {
			Turno t = pedidos.get(i);
			String chave = "turnos." + i + ".";
			String codigo = CadastroDeClientes.texto(t.codigo());
			if (codigo == null) {
				erros.put(chave + "codigo", "Informe o código do turno.");
			}
			else if (codigo.length() > 10) {
				erros.put(chave + "codigo", "Use até 10 caracteres.");
			}
			else if (!codigos.add(codigo)) {
				erros.put(chave + "codigo", "Já existe o turno " + codigo + " neste contrato.");
			}
			LocalTime inicio = hora(t.inicio());
			LocalTime fim = hora(t.fim());
			if (inicio == null) {
				erros.put(chave + "inicio", HORARIO);
			}
			if (fim == null) {
				erros.put(chave + "fim", HORARIO);
			}
			UUID id = t.id();
			if (id != null && !doContrato.contains(id)) {
				// [HIPÓTESE] id de turno que não é deste contrato: entra como turno novo.
				id = null;
			}
			turnos.add(new TurnoValido(id, codigo, inicio, fim));
		}

		String modelo = CadastroDeClientes.texto(p.cobrancaModelo());
		if (modelo == null || !MODELOS.contains(modelo)) {
			erros.put("cobrancaModelo", ESCOLHA_A_COBRANCA);
			modelo = null;
		}
		List<Veiculo> veiculos = new ArrayList<>();
		BigDecimal porViagem = null;
		BigDecimal porKm = null;
		BigDecimal minimo = null;
		if ("fixo_mensal_por_veiculo".equals(modelo)) {
			List<Veiculo> pedidosDeVeiculo = p.veiculos() == null ? List.of() : p.veiculos();
			if (pedidosDeVeiculo.isEmpty()) {
				erros.put("veiculos", UM_TIPO);
			}
			Set<String> tipos = new HashSet<>();
			for (int i = 0; i < pedidosDeVeiculo.size(); i++) {
				Veiculo v = pedidosDeVeiculo.get(i);
				String chave = "veiculos." + i + ".";
				if (v.tipo() == null || !TIPOS.contains(v.tipo())) {
					erros.put(chave + "tipo", "Escolha o tipo de veículo.");
				}
				else if (!tipos.add(v.tipo())) {
					erros.put(chave + "tipo", "O tipo " + Formatos.TIPOS.get(v.tipo()) + " já está na lista.");
				}
				if (v.quantidade() == null || v.quantidade() < 1 || v.quantidade() > 99) {
					erros.put(chave + "quantidade", QUANTIDADE);
				}
				BigDecimal valor = positivo(erros, chave + "valorMensal", v.valorMensal(), true);
				veiculos.add(new Veiculo(v.tipo(), v.quantidade(), valor));
			}
		}
		else if ("por_viagem".equals(modelo)) {
			porViagem = positivo(erros, "valorPorViagem", p.valorPorViagem(), true);
		}
		else if ("por_km".equals(modelo)) {
			porKm = positivo(erros, "valorPorKm", p.valorPorKm(), true);
			if (p.minimoMensal() != null) {
				if (p.minimoMensal().signum() < 0 || p.minimoMensal().compareTo(TETO) > 0) {
					erros.put("minimoMensal", "O mínimo vai de R$ 0,00 em diante.");
				}
				else {
					minimo = p.minimoMensal().setScale(2, RoundingMode.HALF_UP);
				}
			}
		}
		BigDecimal extra = positivo(erros, "valorViagemExtra", p.valorViagemExtra(), false);
		BigDecimal glosaNaoRealizada = positivo(erros, "glosaViagemNaoRealizada", p.glosaViagemNaoRealizada(), false);
		BigDecimal glosaAtraso = positivo(erros, "glosaAtraso", p.glosaAtraso(), false);
		if (p.toleranciaAtrasoMin() == null) {
			erros.put("toleranciaAtrasoMin", "Informe a tolerância.");
		}
		else if (p.toleranciaAtrasoMin() < 0 || p.toleranciaAtrasoMin() > 120) {
			erros.put("toleranciaAtrasoMin", TOLERANCIA);
		}

		if (p.idadeMaximaVeiculoAnos() != null
				&& (p.idadeMaximaVeiculoAnos() < 1 || p.idadeMaximaVeiculoAnos() > 40)) {
			erros.put("idadeMaximaVeiculoAnos", IDADE);
		}
		List<String> tiposAceitos = p.tiposAceitos() == null ? List.of() : p.tiposAceitos();
		if (tiposAceitos.stream().anyMatch(t -> !TIPOS.contains(t))) {
			erros.put("tiposAceitos", "Escolha ônibus, micro ou van.");
		}
		List<String> outras = p.outrasExigencias() == null ? List.of()
				: p.outrasExigencias().stream().map(CadastroDeClientes::texto).filter(Objects::nonNull).toList();
		if (outras.size() > 10) {
			erros.put("outrasExigencias", "Use até 10 exigências.");
		}
		else if (outras.stream().anyMatch(o -> o.length() > 200)) {
			erros.put("outrasExigencias", "Use até 200 caracteres em cada exigência.");
		}
		String indice = CadastroDeClientes.texto(p.reajusteIndice());
		String dataBase = null;
		if (indice != null) {
			if (indice.length() > 10) {
				erros.put("reajusteIndice", "Use até 10 caracteres.");
			}
			String base = CadastroDeClientes.texto(p.reajusteDataBase());
			if (base == null) {
				erros.put("reajusteDataBase", INFORME_A_DATA_BASE);
			}
			else if (Formatos.dataBase(base).isEmpty()) {
				erros.put("reajusteDataBase", DIA_DE_TODO_ANO);
			}
			else {
				dataBase = base;
			}
		}
		if (!erros.isEmpty()) {
			throw ProblemaDosContratos.camposInvalidos(erros);
		}
		return new Campos(cliente, numero, objeto, p.vigenciaInicio(), p.vigenciaFim(), dias, turnos, modelo,
				veiculos, porViagem, porKm, minimo, extra, glosaNaoRealizada, glosaAtraso, p.toleranciaAtrasoMin(),
				p.idadeMaximaVeiculoAnos(), ordenarTipos(tiposAceitos), Boolean.TRUE.equals(p.arCondicionado()),
				outras, indice, dataBase);
	}

	private static String repetido(String numero) {
		return "Já existe o contrato " + numero + " nesta empresa.";
	}

	/** Valor em reais maior que zero; vazio vale nulo ("não se aplica" ou "sem glosa") quando não é obrigatório. */
	private static BigDecimal positivo(Map<String, String> erros, String campo, BigDecimal valor, boolean obrigatorio) {
		if (valor == null) {
			if (obrigatorio) {
				erros.put(campo, MAIOR_QUE_ZERO);
			}
			return null;
		}
		if (valor.signum() <= 0 || valor.compareTo(TETO) > 0) {
			erros.put(campo, MAIOR_QUE_ZERO);
			return null;
		}
		return valor.setScale(2, RoundingMode.HALF_UP);
	}

	private static LocalTime hora(String texto) {
		if (texto == null || !texto.strip().matches("\\d{2}:\\d{2}")) {
			return null;
		}
		try {
			return LocalTime.parse(texto.strip(), HORA);
		}
		catch (DateTimeParseException e) {
			return null;
		}
	}

	private static List<String> ordenarTipos(List<String> tipos) {
		return TIPOS.stream().filter(tipos::contains).toList();
	}

	/** Os valores do insert, na ordem das colunas: a coluna antiga ao lado da nova (RN-25). */
	private List<Object> parametros(UUID id, Campos c) {
		BigDecimal onibus = null;
		BigDecimal micro = null;
		BigDecimal van = null;
		for (Veiculo v : c.veiculos()) {
			switch (v.tipo()) {
				case "onibus" -> onibus = v.valorMensal();
				case "micro" -> micro = v.valorMensal();
				default -> van = v.valorMensal();
			}
		}
		List<Object> valores = new ArrayList<>();
		valores.add(id);
		valores.add(c.cliente());
		valores.add(c.numero());
		valores.add(c.objeto());
		valores.add(c.inicio());
		valores.add(c.fim());
		valores.add(Formatos.diasPorExtenso(c.dias()));
		valores.add(String.join(",", c.dias().stream().map(String::valueOf).toList()));
		valores.add(c.tolerancia());
		valores.add(c.modelo());
		valores.add(onibus);
		valores.add(micro);
		valores.add(van);
		valores.add(c.valorPorViagem());
		valores.add(c.valorPorKm());
		valores.add(c.minimoMensal());
		valores.add(c.extra());
		valores.add(c.glosaNaoRealizada());
		valores.add(c.glosaAtraso());
		valores.add(c.indice());
		valores.add(c.dataBase());
		valores.add(c.indice() == null ? null : Formatos.proximoReajuste(c.dataBase(), c.inicio(), hoje()));
		valores.add(c.idade());
		valores.add(Formatos.tiposEmTexto(c.tipos()));
		valores.add(String.join(",", c.tipos()));
		valores.add(c.ar());
		valores.add(c.outras().isEmpty() ? null : String.join("\n", c.outras()));
		return valores;
	}

	/**
	 * Grava os turnos na ordem do pedido: os novos entram, os que já existiam são atualizados. Os removidos já
	 * saíram antes (RN-11).
	 */
	private void gravarTurnos(UUID contrato, List<UUID> existentes, List<TurnoValido> turnos) {
		// Os códigos ganham um prefixo provisório antes, para trocar "A" por "B" e "B" por "A" sem bater na chave única.
		for (TurnoValido t : turnos) {
			if (t.id() != null && existentes.contains(t.id())) {
				jdbc.sql("update movia.contrato_turno set codigo = left('~' || id::text, 10) where id = ?")
					.param(t.id())
					.update();
			}
		}
		short ordem = 1;
		for (TurnoValido t : turnos) {
			if (t.id() != null && existentes.contains(t.id())) {
				jdbc.sql("update movia.contrato_turno set codigo = ?, inicio = ?, fim = ?, ordem = ? where id = ?")
					.param(t.codigo())
					.param(t.inicio())
					.param(t.fim())
					.param(ordem)
					.param(t.id())
					.update();
			}
			else {
				jdbc.sql("""
						insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
						values (?, movia.empresa_atual(), ?, ?, ?, ?, ?)""")
					.param(UUID.randomUUID())
					.param(contrato)
					.param(t.codigo())
					.param(t.inicio())
					.param(t.fim())
					.param(ordem)
					.update();
			}
			ordem++;
		}
	}

	/** Os veículos contratados são os do pedido (no fixo mensal); nos outros modelos, nenhum (RN-12). */
	private void gravarVeiculos(UUID contrato, Campos c) {
		jdbc.sql("delete from movia.contrato_veiculo where contrato_id = ?").param(contrato).update();
		short ordem = 1;
		for (Veiculo v : c.veiculos()) {
			jdbc.sql("""
					insert into movia.contrato_veiculo (id, empresa_id, contrato_id, tipo, quantidade, valor_mensal, ordem)
					values (?, movia.empresa_atual(), ?, ?, ?, ?, ?)""")
				.param(UUID.randomUUID())
				.param(contrato)
				.param(v.tipo())
				.param(v.quantidade().shortValue())
				.param(v.valorMensal())
				.param(ordem++)
				.update();
		}
	}

	/**
	 * RN-22: uma linha por campo que mudou, com os valores como a tela mostra ("R$ 58.500,00", "todos os dias",
	 * "01/11/2026"). Na criação ({@code antes} nulo), os campos informados.
	 */
	private static List<Alteracao> diferencas(Campos antes, Campos depois) {
		Map<String, String> a = antes == null ? Map.of() : retrato(antes);
		Map<String, String> d = retrato(depois);
		Set<String> campos = new LinkedHashSet<>(a.keySet());
		campos.addAll(d.keySet());
		List<Alteracao> alteracoes = new ArrayList<>();
		for (String campo : campos) {
			String de = a.get(campo);
			String para = d.get(campo);
			if (!Objects.equals(de, para)) {
				alteracoes.add(new Alteracao(campo, de, para, false));
			}
		}
		return alteracoes;
	}

	/** Cada campo do contrato com o rótulo e o valor em pt-BR; o que não tem valor fica de fora. */
	private static Map<String, String> retrato(Campos c) {
		Map<String, String> r = new LinkedHashMap<>();
		r.put("Número", c.numero());
		r.put("Objeto", c.objeto());
		r.put("Início da vigência", Formatos.data(c.inicio()));
		r.put("Fim da vigência", Formatos.data(c.fim()));
		r.put("Dias de operação", c.dias().isEmpty() ? null : Formatos.diasPorExtenso(c.dias()));
		r.put("Forma de cobrança", c.modelo() == null ? null : switch (c.modelo()) {
			case "fixo_mensal_por_veiculo" -> "Fixo mensal por veículo";
			case "por_viagem" -> "Por viagem";
			default -> "Por km, com mínimo mensal";
		});
		for (String tipo : TIPOS) {
			Veiculo v = c.veiculos().stream().filter(x -> tipo.equals(x.tipo())).findFirst().orElse(null);
			String nome = Formatos.TIPOS.get(tipo);
			r.put("Quantidade de " + nome, v == null ? null : String.valueOf(v.quantidade()));
			r.put("Valor mensal por " + nome, v == null ? null : Formatos.reais(v.valorMensal()));
		}
		r.put("Valor por viagem realizada", Formatos.reais(c.valorPorViagem()));
		r.put("Valor por km", Formatos.reais(c.valorPorKm()));
		r.put("Mínimo mensal", Formatos.reais(c.minimoMensal()));
		r.put("Viagem extra", Formatos.reais(c.extra()));
		r.put("Glosa por viagem não realizada", Formatos.reais(c.glosaNaoRealizada()));
		r.put("Glosa por atraso", Formatos.reais(c.glosaAtraso()));
		r.put("Tolerância de atraso", c.tolerancia() + " min");
		r.put("Idade máxima do veículo", c.idade() == null ? null : c.idade() + " anos");
		r.put("Tipos de veículo aceitos", c.tipos().isEmpty() ? null
				: Formatos.tiposEmTexto(c.tipos()).replace("onibus", "ônibus"));
		r.put("Ar-condicionado obrigatório", c.ar() ? "Sim" : "Não");
		r.put("Outras exigências", c.outras().isEmpty() ? null : String.join("; ", c.outras()));
		r.put("Índice de reajuste", c.indice());
		r.put("Data-base do reajuste", c.dataBase());
		r.values().removeIf(Objects::isNull);
		return r;
	}

	/** RN-19: dois cadastros simultâneos com o mesmo número: a chave única recusa o segundo, com 422. */
	private static <T> T semRepetir(Pedido pedido, Supplier<T> gravacao) {
		try {
			return gravacao.get();
		}
		catch (DuplicateKeyException e) {
			String causa = String.valueOf(e.getMostSpecificCause().getMessage());
			if (causa.contains("contrato_numero_uk")) {
				String numero = CadastroDeClientes.texto(pedido.numero());
				throw ProblemaDosContratos.camposInvalidos(Map.of("numero", repetido(numero)));
			}
			throw e;
		}
	}

}
