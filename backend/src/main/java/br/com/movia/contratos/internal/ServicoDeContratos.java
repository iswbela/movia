package br.com.movia.contratos.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contratos.ContratosDaEmpresa;

/**
 * Consultas dos contratos (demanda 014a), só leitura, na transação com a empresa do contexto: o RLS
 * isola as empresas. A situação vem da vigência e do dia de hoje em America/Sao_Paulo.
 */
@Service
class ServicoDeContratos implements ContratosDaEmpresa {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final Clock relogio;

	ServicoDeContratos(JdbcClient jdbc, TransactionTemplate transacao, Optional<Clock> relogio) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.relogio = relogio.orElse(Clock.system(FUSO));
	}

	@Override
	public Map<UUID, Integer> idadesMaximas() {
		return transacao.execute(s -> {
			Map<UUID, Integer> idades = new LinkedHashMap<>();
			jdbc.sql("select id, idade_maxima_veiculo_anos from movia.contrato where idade_maxima_veiculo_anos is not null")
				.query(rs -> {
					idades.put(rs.getObject("id", UUID.class), rs.getInt("idade_maxima_veiculo_anos"));
				});
			return idades;
		});
	}

	@Override
	public List<Resumo> listar() {
		LocalDate hoje = LocalDate.now(relogio.withZone(FUSO));
		return transacao.execute(s -> {
			Map<UUID, List<Turno>> turnos = turnos(null);
			return jdbc.sql("""
					select c.id, c.numero, c.cliente_id, cl.nome as cliente, cl.cidade, c.dias_operacao,
					       c.cobranca_modelo, c.vigencia_inicio, c.vigencia_fim, c.tolerancia_atraso_min
					  from movia.contrato c join movia.cliente cl on cl.id = c.cliente_id
					 order by c.numero""")
				.query((rs, i) -> {
					UUID id = rs.getObject("id", UUID.class);
					LocalDate inicio = rs.getObject("vigencia_inicio", LocalDate.class);
					LocalDate fim = rs.getObject("vigencia_fim", LocalDate.class);
					return new Resumo(id, rs.getString("numero"), rs.getObject("cliente_id", UUID.class),
							rs.getString("cliente"), rs.getString("cidade"), turnos.getOrDefault(id, List.of()),
							rs.getString("dias_operacao"), rs.getString("cobranca_modelo"), inicio, fim,
							situacao(inicio, fim, hoje), rs.getInt("tolerancia_atraso_min"));
				})
				.list();
		});
	}

	@Override
	public List<Cliente> clientes() {
		return transacao.execute(s -> jdbc.sql("""
				select id, nome, cnpj, cidade, contato_nome, contato_cargo, contato_telefone, contato_email
				  from movia.cliente order by nome""")
			.query((rs, i) -> new Cliente(rs.getObject("id", UUID.class), rs.getString("nome"), rs.getString("cnpj"),
					rs.getString("cidade"), rs.getString("contato_nome"), rs.getString("contato_cargo"),
					rs.getString("contato_telefone"), rs.getString("contato_email")))
			.list());
	}

	@Override
	public Optional<Contrato> buscar(UUID id) {
		LocalDate hoje = LocalDate.now(relogio.withZone(FUSO));
		return transacao.execute(s -> {
			List<Turno> turnos = turnos(id).getOrDefault(id, List.of());
			return jdbc.sql("""
					select c.*, cl.nome as cliente_nome, cl.cnpj, cl.cidade, cl.contato_nome, cl.contato_cargo,
					       cl.contato_telefone, cl.contato_email
					  from movia.contrato c join movia.cliente cl on cl.id = c.cliente_id
					 where c.id = ?""")
				.param(id)
				.query((rs, i) -> contrato(rs, turnos, hoje))
				.optional();
		});
	}

	/** Turnos de um contrato (ou de todos, com {@code null}), na ordem do contrato. */
	private Map<UUID, List<Turno>> turnos(UUID contrato) {
		String sql = "select contrato_id, codigo, inicio, fim from movia.contrato_turno"
				+ (contrato == null ? "" : " where contrato_id = ?") + " order by contrato_id, ordem";
		JdbcClient.StatementSpec consulta = jdbc.sql(sql);
		if (contrato != null) {
			consulta = consulta.param(contrato);
		}
		Map<UUID, List<Turno>> porContrato = new LinkedHashMap<>();
		consulta.query(rs -> {
			porContrato.computeIfAbsent(rs.getObject("contrato_id", UUID.class), k -> new java.util.ArrayList<>())
				.add(new Turno(rs.getString("codigo"), rs.getObject("inicio", java.time.LocalTime.class).format(HORA),
						rs.getObject("fim", java.time.LocalTime.class).format(HORA)));
		});
		return porContrato;
	}

	private static Contrato contrato(ResultSet rs, List<Turno> turnos, LocalDate hoje) throws SQLException {
		LocalDate inicio = rs.getObject("vigencia_inicio", LocalDate.class);
		LocalDate fim = rs.getObject("vigencia_fim", LocalDate.class);
		Cliente cliente = new Cliente(rs.getObject("cliente_id", UUID.class), rs.getString("cliente_nome"),
				rs.getString("cnpj"), rs.getString("cidade"), rs.getString("contato_nome"),
				rs.getString("contato_cargo"), rs.getString("contato_telefone"), rs.getString("contato_email"));
		Cobranca cobranca = new Cobranca(rs.getString("cobranca_modelo"), rs.getBigDecimal("valor_mensal_por_veiculo"),
				rs.getBigDecimal("valor_mensal_micro"), rs.getBigDecimal("valor_mensal_van"),
				rs.getBigDecimal("valor_por_viagem"), rs.getBigDecimal("valor_por_km"), rs.getBigDecimal("minimo_mensal"),
				rs.getBigDecimal("valor_viagem_extra"), rs.getBigDecimal("glosa_viagem_nao_realizada"),
				rs.getBigDecimal("glosa_atraso"));
		Reajuste reajuste = new Reajuste(rs.getString("reajuste_indice"), rs.getString("reajuste_data_base"),
				rs.getObject("reajuste_proximo", LocalDate.class));
		String outras = rs.getString("outras_exigencias");
		Exigencias exigencias = new Exigencias((Integer) rs.getObject("idade_maxima_veiculo_anos", Integer.class),
				rs.getString("tipo_veiculo_exigido"), rs.getBoolean("ar_condicionado_exigido"),
				outras == null || outras.isBlank() ? List.of() : Arrays.stream(outras.split("\n")).map(String::strip).toList());
		return new Contrato(rs.getObject("id", UUID.class), rs.getString("numero"), rs.getString("objeto"), cliente,
				inicio, fim, situacao(inicio, fim, hoje), rs.getString("dias_operacao"),
				rs.getInt("tolerancia_atraso_min"), turnos, cobranca, reajuste, exigencias);
	}

	static Situacao situacao(LocalDate inicio, LocalDate fim, LocalDate hoje) {
		if (hoje.isBefore(inicio)) {
			return Situacao.A_INICIAR;
		}
		return hoje.isAfter(fim) ? Situacao.ENCERRADO : Situacao.VIGENTE;
	}

}
