package br.com.movia.ocorrencias.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.Permissao;
import br.com.movia.ocorrencias.OcorrenciasDaEmpresa;
import br.com.movia.pendencias.AvisosDasOcorrencias;
import br.com.movia.pendencias.AvisosDasOcorrencias.AvisoDaOcorrencia;

/**
 * Consultas das ocorrências (demanda 023), só leitura, na transação com a empresa do contexto: o RLS
 * isola as empresas. Viagem, linha, turno, ônibus e motorista vêm por junção no banco, só para mostrar
 * o nome, como nas viagens (018a).
 *
 * <p>A manutenção vê só as ocorrências de veículo (quebra e avaria), sem o motorista e sem o id da
 * viagem, porque não abre Motoristas nem Viagens (RN-4).
 *
 * <p>016c (RN-11 e RN-13): a OS vem pela referência ({@code os_id}), com o número e o status; na ocorrência
 * ligada a um aviso, o status e o responsável vêm do aviso ({@link AvisosDasOcorrencias}), na lista, nos
 * filtros, no contador e no detalhe. Sem aviso, tudo continua como na 023.
 */
@Service
class ServicoDeOcorrencias implements OcorrenciasDaEmpresa {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	private static final String CONSULTA = """
			select o.id, o.numero, o.data_hora, o.tipo, o.gravidade, o.status, o.descricao, o.viagem_id,
			       v.numero as viagem_numero, v.sentido, t.codigo as turno, l.codigo as linha, o.veiculo_id,
			       ve.prefixo as veiculo, o.motorista_id, m.nome as motorista, o.os_id, os.numero as os_numero,
			       os.status as os_status, o.registrada_por, o.responsavel
			  from movia.ocorrencia o
			  left join movia.ordem_servico os on os.id = o.os_id
			  left join movia.viagem v on v.id = o.viagem_id
			  left join movia.linha l on l.id = v.linha_id
			  left join movia.contrato_turno t on t.id = v.turno_id
			  left join movia.veiculo ve on ve.id = o.veiculo_id
			  left join movia.motorista m on m.id = o.motorista_id
			""";
	private static final String ORDEM = " order by o.data_hora desc, o.numero desc";
	/** As "ocorrências de veículo", as únicas que a manutenção vê (RN-4). */
	private static final String SO_DE_VEICULO = " and o.tipo in ('quebra', 'avaria')";

	/** Uma ocorrência como está no banco, com os nomes das junções. */
	record Registro(Resumo resumo, String descricao, String viagemDescricao, UUID motoristaId, String motorista,
			String os, UUID osId, String osStatus, String registradaPor) {
	}

	/**
	 * O aviso ligado (016c, RN-13).
	 * @param texto "Em andamento · Júlio Ramos (tráfego)"
	 */
	record AvisoLigado(UUID id, String texto) {
	}

	/** Um evento do histórico: quando, quem e o quê. */
	record Evento(LocalDate data, String hora, String quem, String oQue) {
	}

	/**
	 * O detalhe.
	 * @param viagemDescricao "007 · linha 302 · 1º ida"; nulo sem viagem
	 * @param motoristaId nulo sem motorista ou para a manutenção (RN-4)
	 * @param os "OS-0241", pela referência à OS (016c, RN-11); nulo sem OS
	 * @param osId para o link do detalhe da OS (016c, RN-13)
	 * @param osStatus o código gravado da OS ({@code em_diagnostico}, …)
	 * @param aviso o aviso ligado, com o link (016c, RN-13); nulo sem aviso
	 * @param historico em ordem de tempo
	 */
	record Ocorrencia(Resumo resumo, String descricao, String viagemDescricao, UUID motoristaId, String motorista,
			String os, UUID osId, String osStatus, AvisoLigado aviso, String registradaPor, List<Evento> historico) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;
	private final AvisosDasOcorrencias avisos;

	ServicoDeOcorrencias(JdbcClient jdbc, TransactionTemplate transacao, AvisosDasOcorrencias avisos) {
		this.jdbc = jdbc;
		this.transacao = transacao;
		this.avisos = avisos;
	}

	@Override
	public List<Resumo> daViagem(UUID viagemId) {
		return consultar("where o.viagem_id = ?", viagemId, false);
	}

	@Override
	public List<Resumo> doOnibus(UUID veiculoId) {
		return consultar("where o.veiculo_id = ?", veiculoId, false);
	}

	@Override
	public List<Resumo> doPeriodo(LocalDate inicio, LocalDate fim) {
		return transacao.execute(s -> {
			Map<UUID, AvisoDaOcorrencia> ligados = avisos.porOcorrencia();
			return jdbc
				.sql(CONSULTA + "where (o.data_hora at time zone 'America/Sao_Paulo')::date between ? and ?" + ORDEM)
				.param(inicio)
				.param(fim)
				.query((rs, i) -> comAviso(registro(rs, false).resumo(), ligados))
				.list();
		});
	}

	/**
	 * As do dia (horário de Brasília) que o perfil vê, da mais recente para a mais antiga, com o status do aviso
	 * ligado (016c), para o "Diário de hoje" (031b).
	 */
	List<Resumo> doDia(Acesso acesso, LocalDate dia) {
		boolean manutencao = !acesso.pode(Permissao.ACESSAR_OPERADORES);
		return transacao.execute(s -> {
			Map<UUID, AvisoDaOcorrencia> ligados = avisos.porOcorrencia();
			return jdbc
				.sql(CONSULTA + "where (o.data_hora at time zone 'America/Sao_Paulo')::date = ?"
						+ (manutencao ? SO_DE_VEICULO : "") + ORDEM)
				.param(dia)
				.query((rs, i) -> comAviso(registro(rs, manutencao).resumo(), ligados))
				.list();
		});
	}

	/** A lista do perfil, da mais recente para a mais antiga; com {@code viagem}, só as dela. */
	List<Resumo> listar(Acesso acesso, UUID viagem) {
		boolean manutencao = !acesso.pode(Permissao.ACESSAR_OPERADORES);
		return viagem == null ? consultar("where true", null, manutencao)
				: consultar("where o.viagem_id = ?", viagem, manutencao);
	}

	/** O detalhe com o histórico; vazio se não existe na empresa ou se o perfil não a vê. */
	Optional<Ocorrencia> buscar(UUID id, Acesso acesso) {
		boolean manutencao = !acesso.pode(Permissao.ACESSAR_OPERADORES);
		return transacao.execute(s -> {
			Map<UUID, AvisoDaOcorrencia> ligados = avisos.porOcorrencia();
			return jdbc.sql(CONSULTA + "where o.id = ?" + (manutencao ? SO_DE_VEICULO : ""))
			.param(id)
			.query((rs, i) -> registro(rs, manutencao))
			.optional()
			.map(r -> new Ocorrencia(comAviso(r.resumo(), ligados), r.descricao(), r.viagemDescricao(),
					r.motoristaId(), r.motorista(), r.os(), r.osId(), r.osStatus(),
					ligados.containsKey(id) ? new AvisoLigado(ligados.get(id).pendencia(), ligados.get(id).texto())
							: null,
					r.registradaPor(), jdbc.sql("""
							select quando, quem, o_que from movia.ocorrencia_evento
							 where ocorrencia_id = ? order by quando, id""")
						.param(id)
						.query((rs, i) -> {
							ZonedDateTime quando = noFuso(rs.getObject("quando", OffsetDateTime.class));
							return new Evento(quando.toLocalDate(), quando.format(HORA), rs.getString("quem"),
									rs.getString("o_que"));
						})
						.list()));
		});
	}

	private List<Resumo> consultar(String filtro, UUID parametro, boolean manutencao) {
		String sql = CONSULTA + filtro + (manutencao ? SO_DE_VEICULO : "") + ORDEM;
		return transacao.execute(s -> {
			Map<UUID, AvisoDaOcorrencia> ligados = avisos.porOcorrencia();
			var consulta = jdbc.sql(sql);
			if (parametro != null) {
				consulta = consulta.param(parametro);
			}
			return consulta.query((rs, i) -> comAviso(registro(rs, manutencao).resumo(), ligados)).list();
		});
	}

	/** RN-13: o status e o responsável do aviso ligado; no aviso cancelado, os gravados na ocorrência. */
	static Resumo comAviso(Resumo o, Map<UUID, AvisoDaOcorrencia> ligados) {
		AvisoDaOcorrencia aviso = ligados.get(o.id());
		if (aviso == null || aviso.status() == null) {
			return o;
		}
		return new Resumo(o.id(), o.numero(), o.data(), o.hora(), o.tipo(), o.gravidade(), aviso.status(),
				o.veiculoId(), o.veiculo(), o.linha(), o.viagemId(), o.viagem(), aviso.responsavel());
	}

	/** As ocorrências ligadas a um aviso não geram item próprio no Início (016c, RN-15). */
	java.util.Set<UUID> comAviso() {
		return transacao.execute(s -> java.util.Set.copyOf(avisos.porOcorrencia().keySet()));
	}

	private static Registro registro(ResultSet rs, boolean manutencao) throws SQLException {
		ZonedDateTime quando = noFuso(rs.getObject("data_hora", OffsetDateTime.class));
		UUID viagemId = rs.getObject("viagem_id", UUID.class);
		int numeroDaViagem = rs.getInt("viagem_numero");
		String viagem = viagemId == null ? null : String.format("%03d", numeroDaViagem);
		String linha = rs.getString("linha");
		Resumo resumo = new Resumo(rs.getObject("id", UUID.class), rs.getString("numero"), quando.toLocalDate(),
				quando.format(HORA), rs.getString("tipo"), rs.getString("gravidade"), rs.getString("status"),
				rs.getObject("veiculo_id", UUID.class), rs.getString("veiculo"), linha, manutencao ? null : viagemId,
				viagem, rs.getString("responsavel"));
		String viagemDescricao = viagem == null ? null
				: viagem + " · linha " + linha + " · " + rs.getString("turno") + " " + rs.getString("sentido");
		return new Registro(resumo, rs.getString("descricao"), viagemDescricao,
				manutencao ? null : rs.getObject("motorista_id", UUID.class),
				manutencao ? null : rs.getString("motorista"),
				rs.getObject("os_id") == null ? null : String.format("OS-%04d", rs.getInt("os_numero")),
				rs.getObject("os_id", UUID.class), rs.getString("os_status"), rs.getString("registrada_por"));
	}

	private static ZonedDateTime noFuso(OffsetDateTime instante) {
		return instante.atZoneSameInstant(FUSO);
	}

}
