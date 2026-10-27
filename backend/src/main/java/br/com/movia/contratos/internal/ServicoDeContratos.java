package br.com.movia.contratos.internal;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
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
 * isola as empresas. A situação vem da vigência, do encerramento (014c) e do dia de hoje em
 * America/Sao_Paulo.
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

	LocalDate hoje() {
		return LocalDate.ofInstant(relogio.instant(), FUSO);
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
		LocalDate hoje = hoje();
		return transacao.execute(s -> {
			Map<UUID, List<Turno>> turnos = turnos(null);
			return jdbc.sql("""
					select c.id, c.numero, c.cliente_id, cl.nome as cliente, cl.cidade, cl.ativo as cliente_ativo,
					       c.dias_operacao, c.cobranca_modelo, c.vigencia_inicio, c.vigencia_fim, c.encerramento_data,
					       c.tolerancia_atraso_min
					  from movia.contrato c join movia.cliente cl on cl.id = c.cliente_id
					 order by c.numero""")
				.query((rs, i) -> {
					UUID id = rs.getObject("id", UUID.class);
					LocalDate inicio = rs.getObject("vigencia_inicio", LocalDate.class);
					LocalDate fim = rs.getObject("vigencia_fim", LocalDate.class);
					LocalDate encerramento = rs.getObject("encerramento_data", LocalDate.class);
					LocalDate fimEfetivo = encerramento != null ? encerramento : fim;
					return new Resumo(id, rs.getString("numero"), rs.getObject("cliente_id", UUID.class),
							rs.getString("cliente"), rs.getString("cidade"), turnos.getOrDefault(id, List.of()),
							rs.getString("dias_operacao"), rs.getString("cobranca_modelo"), inicio, fim,
							situacao(inicio, fimEfetivo, hoje), rs.getInt("tolerancia_atraso_min"), encerramento,
							fimEfetivo, rs.getBoolean("cliente_ativo"));
				})
				.list();
		});
	}

	@Override
	public List<Cliente> clientes() {
		return transacao.execute(s -> jdbc.sql("""
				select id, nome, cnpj, cidade, contato_nome, contato_cargo, contato_telefone, contato_email, ativo, versao
				  from movia.cliente order by nome""")
			.query((rs, i) -> cliente(rs, "id", "nome"))
			.list());
	}

	/** O cliente da empresa do contexto, ou vazio (inclusive o de outra empresa). */
	Optional<Cliente> cliente(UUID id) {
		return transacao.execute(s -> jdbc.sql("""
				select id, nome, cnpj, cidade, contato_nome, contato_cargo, contato_telefone, contato_email, ativo, versao
				  from movia.cliente where id = ?""")
			.param(id)
			.query((rs, i) -> cliente(rs, "id", "nome"))
			.optional());
	}

	@Override
	public Optional<Contrato> buscar(UUID id) {
		LocalDate hoje = hoje();
		return transacao.execute(s -> {
			List<Turno> turnos = turnos(id).getOrDefault(id, List.of());
			List<VeiculoContratado> veiculos = veiculos(id);
			return jdbc.sql("""
					select c.*, cl.nome as cliente_nome, cl.cnpj, cl.cidade, cl.contato_nome, cl.contato_cargo,
					       cl.contato_telefone, cl.contato_email, cl.ativo as cliente_ativo, cl.versao as cliente_versao
					  from movia.contrato c join movia.cliente cl on cl.id = c.cliente_id
					 where c.id = ?""")
				.param(id)
				.query((rs, i) -> contrato(rs, turnos, veiculos, hoje))
				.optional();
		});
	}

	/** Turnos de um contrato (ou de todos, com {@code null}), na ordem do contrato. */
	private Map<UUID, List<Turno>> turnos(UUID contrato) {
		String sql = "select id, contrato_id, codigo, inicio, fim from movia.contrato_turno"
				+ (contrato == null ? "" : " where contrato_id = ?") + " order by contrato_id, ordem";
		JdbcClient.StatementSpec consulta = jdbc.sql(sql);
		if (contrato != null) {
			consulta = consulta.param(contrato);
		}
		Map<UUID, List<Turno>> porContrato = new LinkedHashMap<>();
		consulta.query(rs -> {
			porContrato.computeIfAbsent(rs.getObject("contrato_id", UUID.class), k -> new ArrayList<>())
				.add(new Turno(rs.getObject("id", UUID.class), rs.getString("codigo"),
						rs.getObject("inicio", LocalTime.class).format(HORA),
						rs.getObject("fim", LocalTime.class).format(HORA)));
		});
		return porContrato;
	}

	private List<VeiculoContratado> veiculos(UUID contrato) {
		return jdbc.sql("""
				select tipo, quantidade, valor_mensal from movia.contrato_veiculo where contrato_id = ? order by ordem""")
			.param(contrato)
			.query((rs, i) -> new VeiculoContratado(rs.getString("tipo"), rs.getInt("quantidade"),
					rs.getBigDecimal("valor_mensal")))
			.list();
	}

	private static Cliente cliente(ResultSet rs, String id, String nome) throws SQLException {
		return new Cliente(rs.getObject(id, UUID.class), rs.getString(nome), rs.getString("cnpj"),
				rs.getString("cidade"), rs.getString("contato_nome"), rs.getString("contato_cargo"),
				rs.getString("contato_telefone"), rs.getString("contato_email"), rs.getBoolean("ativo"),
				rs.getInt("versao"));
	}

	private static Contrato contrato(ResultSet rs, List<Turno> turnos, List<VeiculoContratado> veiculos,
			LocalDate hoje) throws SQLException {
		LocalDate inicio = rs.getObject("vigencia_inicio", LocalDate.class);
		LocalDate fim = rs.getObject("vigencia_fim", LocalDate.class);
		LocalDate encerramento = rs.getObject("encerramento_data", LocalDate.class);
		LocalDate fimEfetivo = encerramento != null ? encerramento : fim;
		Cliente cliente = new Cliente(rs.getObject("cliente_id", UUID.class), rs.getString("cliente_nome"),
				rs.getString("cnpj"), rs.getString("cidade"), rs.getString("contato_nome"),
				rs.getString("contato_cargo"), rs.getString("contato_telefone"), rs.getString("contato_email"),
				rs.getBoolean("cliente_ativo"), rs.getInt("cliente_versao"));
		Cobranca cobranca = new Cobranca(rs.getString("cobranca_modelo"), rs.getBigDecimal("valor_mensal_por_veiculo"),
				rs.getBigDecimal("valor_mensal_micro"), rs.getBigDecimal("valor_mensal_van"),
				rs.getBigDecimal("valor_por_viagem"), rs.getBigDecimal("valor_por_km"), rs.getBigDecimal("minimo_mensal"),
				rs.getBigDecimal("valor_viagem_extra"), rs.getBigDecimal("glosa_viagem_nao_realizada"),
				rs.getBigDecimal("glosa_atraso"), veiculos);
		String indice = rs.getString("reajuste_indice");
		String dataBase = rs.getString("reajuste_data_base");
		Reajuste reajuste = new Reajuste(indice, dataBase,
				indice == null ? null : Formatos.proximoReajuste(dataBase, inicio, hoje));
		Exigencias exigencias = new Exigencias((Integer) rs.getObject("idade_maxima_veiculo_anos", Integer.class),
				rs.getString("tipo_veiculo_exigido"), rs.getBoolean("ar_condicionado_exigido"),
				Formatos.linhas(rs.getString("outras_exigencias")), new LinkedHashSet<>(texto(rs.getArray("tipos_aceitos"))));
		return new Contrato(rs.getObject("id", UUID.class), rs.getString("numero"), rs.getString("objeto"), cliente,
				inicio, fim, situacao(inicio, fimEfetivo, hoje), rs.getString("dias_operacao"),
				rs.getInt("tolerancia_atraso_min"), turnos, cobranca, reajuste, exigencias, rs.getInt("versao"),
				inteiros(rs.getArray("dias_semana")), encerramento, rs.getString("encerramento_motivo"), fimEfetivo);
	}

	static List<Integer> inteiros(Array array) throws SQLException {
		if (array == null) {
			return List.of();
		}
		return Arrays.stream((Object[]) array.getArray()).map(o -> ((Number) o).intValue()).sorted().toList();
	}

	static List<String> texto(Array array) throws SQLException {
		if (array == null) {
			return List.of();
		}
		return Arrays.stream((Object[]) array.getArray()).map(String::valueOf).toList();
	}

	/**
	 * "A iniciar" antes do início, "Vigente" do início ao fim efetivo (inclusive) e "Encerrado" depois dele
	 * (014c RN-17). Um contrato encerrado antes de começar fica "Encerrado" depois da data de encerramento.
	 */
	static Situacao situacao(LocalDate inicio, LocalDate fimEfetivo, LocalDate hoje) {
		if (hoje.isAfter(fimEfetivo)) {
			return Situacao.ENCERRADO;
		}
		return hoje.isBefore(inicio) ? Situacao.A_INICIAR : Situacao.VIGENTE;
	}

}
