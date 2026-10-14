package br.com.movia.viagens.internal;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Consultas das viagens (demanda 018a), só leitura, sem as excluídas nas listas (018b, RN-10; a lista da tela
 * as pede só com o filtro "Status: excluída", 032a), na transação com a empresa do contexto: o RLS
 * isola as empresas. A tolerância vem da {@link ContratosDaEmpresa} e os pontos, da
 * {@link LinhasDaEmpresa}. Contrato, cliente, linha, turno, veículo e motorista vêm por junção no
 * banco, só para mostrar o nome, como nas linhas (014b).
 */
@Service
class ServicoDeViagens implements ViagensDaEmpresa {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");
	private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("yyyyMMdd");

	/** As 3 abas da lista (RN-4): antes de hoje, hoje e depois de hoje. */
	enum Aba {
		ACONTECERAM, HOJE, MARCADAS
	}

	private static final String CONSULTA = """
			select v.id, v.data, v.numero, v.contrato_id, c.numero as contrato, cl.id as cliente_id, cl.nome as cliente,
			       v.linha_id, l.codigo as linha, l.nome as linha_nome, t.codigo as turno, v.sentido, v.tipo, v.status,
			       v.saida_prevista, v.chegada_prevista, v.saida_real, v.chegada_real, v.veiculo_id, ve.prefixo as veiculo,
			       v.motorista_id, m.nome as motorista, v.passageiros_previstos, v.passageiros_embarcados,
			       v.km_previsto, v.km_inicial, v.km_final, v.atraso_min, v.observacao, v.motivo,
			       v.excluida_em, v.excluida_por, v.motivo_exclusao, v.turno_id, v.versao, v.criada_por, v.criado_em
			  from movia.viagem v
			  join movia.contrato c on c.id = v.contrato_id
			  join movia.cliente cl on cl.id = c.cliente_id
			  join movia.linha l on l.id = v.linha_id
			  join movia.contrato_turno t on t.id = v.turno_id
			  left join movia.veiculo ve on ve.id = v.veiculo_id
			  left join movia.motorista m on m.id = v.motorista_id
			""";

	/** Uma viagem como está no banco, antes de saber a tolerância do contrato. */
	private record Registro(UUID id, LocalDate data, int numero, UUID contratoId, String contrato, UUID clienteId,
			String cliente, UUID linhaId, String linha, String linhaNome, String turno, String sentido, String tipo,
			String status, OffsetDateTime saidaPrevista, OffsetDateTime chegadaPrevista, OffsetDateTime saidaReal,
			OffsetDateTime chegadaReal, UUID veiculoId, String veiculo, UUID motoristaId, String motorista,
			Integer passageirosPrevistos, Integer passageirosEmbarcados, BigDecimal kmPrevisto, Integer kmInicial,
			Integer kmFinal, int atrasoMin, String observacao, String motivo, OffsetDateTime excluidaEm,
			String excluidaPor, String motivoExclusao, UUID turnoId, int versao, String criadaPor,
			OffsetDateTime criadoEm) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final ContratosDaEmpresa contratos;
	private final LinhasDaEmpresa linhas;
	private final Clock relogio;

	ServicoDeViagens(JdbcClient jdbc, TransactionTemplate transacao, ContratosDaEmpresa contratos,
			LinhasDaEmpresa linhas, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.contratos = contratos;
		this.linhas = linhas;
		this.relogio = relogio.orElse(Clock.system(FUSO));
	}

	@Override
	public List<Resumo> doDia(LocalDate dia) {
		return daAba(Aba.HOJE, dia);
	}

	@Override
	public Optional<LocalDate> primeiroDia() {
		return transacao.execute(s -> jdbc.sql("""
				select data from movia.viagem where excluida_em is null order by data limit 1""")
			.query(LocalDate.class)
			.optional());
	}

	@Override
	public List<Resumo> doPeriodo(LocalDate inicio, LocalDate fim) {
		return consultar("where v.excluida_em is null and v.data between ? and ? order by v.data, v.saida_prevista nulls last, v.numero", inicio,
				fim);
	}

	@Override
	public List<Resumo> doVeiculo(UUID veiculo, LocalDate inicio, LocalDate fim) {
		return consultar("where v.excluida_em is null and v.veiculo_id = ? and v.data between ? and ?"
				+ " order by v.data, v.saida_prevista nulls last, v.numero", veiculo, inicio, fim);
	}

	/**
	 * Hoje, pela saída prevista; Já aconteceram, da mais recente para a mais antiga; Marcadas, da mais
	 * próxima para a mais distante (RN-4).
	 */
	List<Resumo> daAba(Aba aba, LocalDate hoje) {
		return consultar(filtro(aba, false) + ordem(aba), parametros(aba, hoje));
	}

	/**
	 * A lista da tela (032a, RN-23): Já aconteceram também traz as de hoje que terminaram (concluída ou
	 * não realizada, RN-3); cada viagem vem com o nome da linha e os prefixos dos trechos, em ordem. Com
	 * {@code comExcluidas}, as excluídas também vêm, com a marca (RN-9); sem ele, nada muda (018b, RN-10).
	 */
	List<ViagemDaLista> daLista(Aba aba, LocalDate hoje, boolean comExcluidas) {
		String filtro = filtro(aba, comExcluidas);
		Object[] parametros = parametros(aba, hoje);
		return transacao.execute(s -> {
			Map<UUID, List<String>> trechos = new HashMap<>();
			var consultaDosTrechos = jdbc.sql("""
					select t.viagem_id, ve.prefixo
					  from movia.viagem_trecho t
					  join movia.viagem v on v.id = t.viagem_id
					  left join movia.veiculo ve on ve.id = t.veiculo_id
					""" + filtro + " order by t.viagem_id, t.ordem");
			for (Object p : parametros) {
				consultaDosTrechos = consultaDosTrechos.param(p);
			}
			consultaDosTrechos.query(rs -> {
				trechos.computeIfAbsent(rs.getObject("viagem_id", UUID.class), id -> new ArrayList<>())
					.add(rs.getString("prefixo"));
			});
			var consulta = jdbc.sql(CONSULTA + filtro + ordem(aba));
			for (Object p : parametros) {
				consulta = consulta.param(p);
			}
			List<Registro> registros = consulta.query(ServicoDeViagens::registro).list();
			Map<UUID, Integer> tolerancias = new HashMap<>();
			OffsetDateTime agora = agora();
			return registros.stream()
				.map(r -> new ViagemDaLista(
						resumo(r, tolerancias.computeIfAbsent(r.contratoId(), this::tolerancia), agora), r.linhaNome(),
						trechos.getOrDefault(r.id(), List.of()), r.excluidaEm() != null))
				.toList();
		});
	}

	/** Hoje: as de D; Já aconteceram: antes de D e as de D já terminadas (032a, RN-3); Marcadas: depois de D. */
	private static String filtro(Aba aba, boolean comExcluidas) {
		String excluidas = comExcluidas ? "" : "v.excluida_em is null and ";
		return switch (aba) {
			case HOJE -> "where " + excluidas + "v.data = ?";
			case ACONTECERAM -> "where " + excluidas
					+ "(v.data < ? or (v.data = ? and v.status in ('concluida', 'nao_realizada')))";
			case MARCADAS -> "where " + excluidas + "v.data > ?";
		};
	}

	private static String ordem(Aba aba) {
		return switch (aba) {
			case HOJE -> " order by v.saida_prevista nulls last, v.numero";
			case ACONTECERAM -> " order by v.data desc, v.saida_prevista desc nulls last, v.numero desc";
			case MARCADAS -> " order by v.data, v.saida_prevista nulls last, v.numero";
		};
	}

	private static Object[] parametros(Aba aba, LocalDate hoje) {
		return aba == Aba.ACONTECERAM ? new Object[] { hoje, hoje } : new Object[] { hoje };
	}

	private List<Resumo> consultar(String filtro, Object... parametros) {
		return transacao.execute(s -> {
			var consulta = jdbc.sql(CONSULTA + filtro);
			for (Object p : parametros) {
				consulta = consulta.param(p);
			}
			List<Registro> registros = consulta.query(ServicoDeViagens::registro).list();
			Map<UUID, Integer> tolerancias = new HashMap<>();
			return registros.stream()
				.map(r -> resumo(r, tolerancias.computeIfAbsent(r.contratoId(), this::tolerancia), agora()))
				.toList();
		});
	}

	/**
	 * Uma viagem que chegou atrasada, para o "Diário de hoje" (031b).
	 * @param linha código da linha ("302")
	 * @param chegadaReal no horário de Brasília
	 * @param minutos chegada real menos a prevista; sem a prevista, o atraso gravado
	 */
	record ChegadaAtrasada(UUID id, String linha, LocalDateTime chegadaReal, int minutos) {
	}

	/**
	 * As viagens concluídas com a chegada real no dia (horário de Brasília) e o atraso acima da tolerância do
	 * contrato (RN-3), sem as excluídas, pela chegada.
	 */
	List<ChegadaAtrasada> chegadasAtrasadas(LocalDate dia) {
		return transacao.execute(s -> {
			List<Registro> registros = jdbc.sql(CONSULTA + """
					where v.excluida_em is null and v.status = 'concluida' and v.chegada_real is not null
					  and (v.chegada_real at time zone 'America/Sao_Paulo')::date = ?
					order by v.chegada_real, v.numero""")
				.param(dia)
				.query(ServicoDeViagens::registro)
				.list();
			Map<UUID, Integer> tolerancias = new HashMap<>();
			return registros.stream()
				.filter(r -> r.atrasoMin() > tolerancias.computeIfAbsent(r.contratoId(), this::tolerancia))
				.map(r -> new ChegadaAtrasada(r.id(), r.linha(), r.chegadaReal().atZoneSameInstant(FUSO).toLocalDateTime(),
						r.chegadaPrevista() == null ? r.atrasoMin()
								: (int) Duration.between(r.chegadaPrevista(), r.chegadaReal()).toMinutes()))
				.toList();
		});
	}

	@Override
	public Optional<Viagem> buscar(UUID id) {
		return transacao.execute(s -> jdbc.sql(CONSULTA + "where v.id = ?").param(id)
			.query(ServicoDeViagens::registro)
			.optional()
			.map(r -> {
				int tolerancia = tolerancia(r.contratoId());
				List<Trecho> trechos = jdbc.sql("""
						select t.ordem, t.veiculo_id, ve.prefixo, t.inicio, t.fim, t.km_inicial, t.km_final, t.observacao
						  from movia.viagem_trecho t left join movia.veiculo ve on ve.id = t.veiculo_id
						 where t.viagem_id = ? order by t.ordem""")
					.param(id)
					.query((rs, i) -> new Trecho(rs.getInt("ordem"), rs.getObject("veiculo_id", UUID.class),
							rs.getString("prefixo"), hora(rs.getObject("inicio", OffsetDateTime.class)),
							hora(rs.getObject("fim", OffsetDateTime.class)), inteiro(rs, "km_inicial"),
							inteiro(rs, "km_final"), rs.getString("observacao")))
					.list();
				List<Ponto> pontos = linhas.buscar(r.linhaId())
					.map(l -> l.pontos().stream()
						.map(p -> new Ponto(p.ordem(), p.nome(), p.minutosAntesDaChegada()))
						.toList())
					.orElse(List.of());
				return new Viagem(resumo(r, tolerancia, agora()), r.linhaNome(), tolerancia, hora(r.chegadaPrevista()),
						hora(r.chegadaReal()), r.kmPrevisto(), r.kmInicial(), r.kmFinal(), kmRodado(r, trechos),
						r.observacao(), trechos, pontos,
						r.excluidaEm() == null ? null
								: new Exclusao(r.excluidaEm().toInstant(), r.excluidaPor(), r.motivoExclusao()),
						r.turnoId(), r.versao());
			}));
	}

	private int tolerancia(UUID contrato) {
		return contratos.buscar(contrato).map(ContratosDaEmpresa.Contrato::toleranciaAtrasoMin).orElse(0);
	}

	private OffsetDateTime agora() {
		return OffsetDateTime.now(relogio);
	}

	/** RN-5 da 018d: "Nova" nas primeiras 24 horas da viagem criada pela tela. */
	private static boolean nova(Registro r, OffsetDateTime agora) {
		return r.criadaPor() != null && r.criadoEm() != null && r.criadoEm().isAfter(agora.minusHours(24));
	}

	private static Resumo resumo(Registro r, int tolerancia, OffsetDateTime agora) {
		String numero = String.format("%03d", r.numero());
		return new Resumo(r.id(), numero, "V-" + r.data().format(DIA) + "-" + numero, r.data(), hora(r.saidaPrevista()),
				hora(r.chegadaPrevista()), hora(r.saidaReal()), r.contratoId(), r.contrato(), r.clienteId(), r.cliente(), r.linhaId(), r.linha(),
				r.turno(), r.sentido(), r.tipo(), r.veiculoId(), r.veiculo(), r.motoristaId(), r.motorista(),
				r.passageirosEmbarcados(), r.passageirosPrevistos(), r.status(), r.atrasoMin(),
				r.atrasoMin() > tolerancia, r.motivo(), nova(r, agora));
	}

	private static Integer kmRodado(Registro r, List<Trecho> trechos) {
		if (r.kmInicial() != null && r.kmFinal() != null) {
			return r.kmFinal() - r.kmInicial();
		}
		if (!trechos.isEmpty() && trechos.stream().allMatch(t -> t.kmInicial() != null && t.kmFinal() != null)) {
			return trechos.stream().mapToInt(t -> t.kmFinal() - t.kmInicial()).sum();
		}
		return null;
	}

	private static Registro registro(ResultSet rs, int i) throws SQLException {
		return new Registro(rs.getObject("id", UUID.class), rs.getObject("data", LocalDate.class), rs.getInt("numero"),
				rs.getObject("contrato_id", UUID.class), rs.getString("contrato"), rs.getObject("cliente_id", UUID.class),
				rs.getString("cliente"), rs.getObject("linha_id", UUID.class), rs.getString("linha"),
				rs.getString("linha_nome"), rs.getString("turno"), rs.getString("sentido"), rs.getString("tipo"),
				rs.getString("status"), rs.getObject("saida_prevista", OffsetDateTime.class),
				rs.getObject("chegada_prevista", OffsetDateTime.class), rs.getObject("saida_real", OffsetDateTime.class),
				rs.getObject("chegada_real", OffsetDateTime.class), rs.getObject("veiculo_id", UUID.class),
				rs.getString("veiculo"), rs.getObject("motorista_id", UUID.class), rs.getString("motorista"),
				inteiro(rs, "passageiros_previstos"), inteiro(rs, "passageiros_embarcados"),
				rs.getBigDecimal("km_previsto"), inteiro(rs, "km_inicial"), inteiro(rs, "km_final"),
				rs.getInt("atraso_min"), rs.getString("observacao"), rs.getString("motivo"),
				rs.getObject("excluida_em", OffsetDateTime.class), rs.getString("excluida_por"),
				rs.getString("motivo_exclusao"), rs.getObject("turno_id", UUID.class), rs.getInt("versao"),
				rs.getString("criada_por"), rs.getObject("criado_em", OffsetDateTime.class));
	}

	private static Integer inteiro(ResultSet rs, String coluna) throws SQLException {
		int valor = rs.getInt(coluna);
		return rs.wasNull() ? null : valor;
	}

	static String hora(OffsetDateTime instante) {
		return instante == null ? null : instante.atZoneSameInstant(FUSO).format(HORA);
	}

}
