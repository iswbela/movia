package br.com.movia.linhas.internal;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.linhas.LinhasDaEmpresa;

/**
 * Consultas das linhas (demanda 014b), só leitura, na transação com a empresa do contexto: o RLS
 * isola as empresas. O contrato, o cliente, o veículo e o motorista vêm por junção no banco, só para
 * mostrar o nome; quando houver consultas públicas de frota e motoristas por id, elas substituem a
 * junção.
 */
@Service
class ServicoDeLinhas implements LinhasDaEmpresa {

	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;

	ServicoDeLinhas(JdbcClient jdbc, TransactionTemplate transacao) {
		this.jdbc = jdbc;
		this.transacao = transacao;
	}

	@Override
	public List<Resumo> listar(UUID contrato) {
		return transacao.execute(s -> {
			Map<UUID, List<String>> turnos = new LinkedHashMap<>();
			jdbc.sql("""
					select l.id, t.codigo from movia.linha l
					  join movia.contrato_turno t on t.contrato_id = l.contrato_id
					 order by l.id, t.ordem""")
				.query(rs -> {
					turnos.computeIfAbsent(rs.getObject("id", UUID.class), k -> new ArrayList<>())
						.add(rs.getString("codigo"));
				});
			JdbcClient.StatementSpec consulta = jdbc.sql("""
					select l.id, l.codigo, l.nome, l.contrato_id, c.numero as contrato, cl.nome as cliente,
					       l.km_por_viagem, l.duracao_min,
					       (select count(*) from movia.ponto_embarque p where p.linha_id = l.id) as pontos
					  from movia.linha l
					  join movia.contrato c on c.id = l.contrato_id
					  join movia.cliente cl on cl.id = c.cliente_id
					 where (cast(? as uuid) is null or l.contrato_id = cast(? as uuid))
					 order by l.codigo""").param(contrato).param(contrato);
			return consulta.query((rs, i) -> {
				UUID id = rs.getObject("id", UUID.class);
				return new Resumo(id, rs.getString("codigo"), rs.getString("nome"),
						rs.getObject("contrato_id", UUID.class), rs.getString("contrato"), rs.getString("cliente"),
						turnos.getOrDefault(id, List.of()), rs.getInt("pontos"), rs.getBigDecimal("km_por_viagem"),
						(Integer) rs.getObject("duracao_min", Integer.class));
			}).list();
		});
	}

	@Override
	public Map<UUID, List<Resumo>> linhasDosVeiculos() {
		return transacao.execute(s -> {
			Map<UUID, Resumo> linhas = new LinkedHashMap<>();
			listar(null).forEach(l -> linhas.put(l.id(), l));
			Map<UUID, List<Resumo>> porVeiculo = new LinkedHashMap<>();
			jdbc.sql("""
					select distinct e.veiculo_id, e.linha_id from movia.escala_padrao e
					 where e.veiculo_id is not null""")
				.query(rs -> {
					Resumo linha = linhas.get(rs.getObject("linha_id", UUID.class));
					if (linha != null) {
						porVeiculo.computeIfAbsent(rs.getObject("veiculo_id", UUID.class), k -> new ArrayList<>())
							.add(linha);
					}
				});
			porVeiculo.values().forEach(l -> l.sort(Comparator.comparing(Resumo::codigo)));
			return porVeiculo;
		});
	}

	@Override
	public Optional<Linha> buscar(UUID id) {
		return transacao.execute(s -> {
			List<Ponto> pontos = jdbc.sql("""
					select ordem, nome, minutos_antes_chegada, latitude, longitude
					  from movia.ponto_embarque where linha_id = ? order by ordem""")
				.param(id)
				.query((rs, i) -> new Ponto(rs.getInt("ordem"), rs.getString("nome"),
						rs.getInt("minutos_antes_chegada"), rs.getBigDecimal("latitude"), rs.getBigDecimal("longitude")))
				.list();
			List<EscalaDoTurno> escala = jdbc.sql("""
					select t.id as turno_id, t.codigo, t.inicio, t.fim, e.veiculo_id, v.prefixo, e.motorista_id,
					       m.nome as motorista
					  from movia.linha l
					  join movia.contrato_turno t on t.contrato_id = l.contrato_id
					  left join movia.escala_padrao e on e.linha_id = l.id and e.turno_id = t.id
					  left join movia.veiculo v on v.id = e.veiculo_id
					  left join movia.motorista m on m.id = e.motorista_id
					 where l.id = ?
					 order by t.ordem""")
				.param(id)
				.query((rs, i) -> new EscalaDoTurno(rs.getObject("turno_id", UUID.class), rs.getString("codigo"),
						rs.getObject("inicio", LocalTime.class).format(HORA), rs.getObject("fim", LocalTime.class).format(HORA),
						rs.getObject("veiculo_id", UUID.class), rs.getString("prefixo"),
						rs.getObject("motorista_id", UUID.class), rs.getString("motorista")))
				.list();
			return jdbc.sql("""
					select l.id, l.codigo, l.nome, l.contrato_id, c.numero as contrato, cl.nome as cliente,
					       l.km_por_viagem, l.duracao_min
					  from movia.linha l
					  join movia.contrato c on c.id = l.contrato_id
					  join movia.cliente cl on cl.id = c.cliente_id
					 where l.id = ?""")
				.param(id)
				.query((rs, i) -> new Linha(rs.getObject("id", UUID.class), rs.getString("codigo"), rs.getString("nome"),
						rs.getObject("contrato_id", UUID.class), rs.getString("contrato"), rs.getString("cliente"),
						rs.getBigDecimal("km_por_viagem"), (Integer) rs.getObject("duracao_min", Integer.class), pontos,
						escala))
				.optional();
		});
	}

}
