package br.com.movia.linhas.internal;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.linhas.LinhasDaEmpresa;

/**
 * Consultas das linhas (demanda 014b), só leitura, na transação com a empresa do contexto: o RLS
 * isola as empresas. O contrato, o cliente, o veículo e o motorista vêm por junção no banco, só para
 * mostrar o nome; quando houver consultas públicas de frota e motoristas por id, elas substituem a
 * junção. Com a 014d: os turnos da linha são os da escala padrão (não mais todos os do contrato), os
 * pontos removidos ficam de fora, e a ficha traz a vigência, a situação, a versão e os horários.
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
					select e.linha_id as id, t.codigo from movia.escala_padrao e
					  join movia.contrato_turno t on t.id = e.turno_id
					 order by e.linha_id, t.ordem""")
				.query(rs -> {
					turnos.computeIfAbsent(rs.getObject("id", UUID.class), k -> new ArrayList<>())
						.add(rs.getString("codigo"));
				});
			JdbcClient.StatementSpec consulta = jdbc.sql("""
					select l.id, l.codigo, l.nome, l.contrato_id, c.numero as contrato, cl.nome as cliente,
					       l.km_por_viagem, l.duracao_min, l.ativa,
					       (select count(*) from movia.ponto_embarque p
					         where p.linha_id = l.id and p.removido_em is null) as pontos,
					       exists (select 1 from movia.linha_horario h where h.linha_id = l.id) as tem_horarios
					  from movia.linha l
					  join movia.contrato c on c.id = l.contrato_id
					  join movia.cliente cl on cl.id = c.cliente_id
					 where (cast(? as uuid) is null or l.contrato_id = cast(? as uuid))
					 order by l.codigo""").param(contrato).param(contrato);
			return consulta.query((rs, i) -> {
				UUID id = rs.getObject("id", UUID.class);
				boolean ativa = rs.getBoolean("ativa");
				String situacao = !ativa ? "desativada" : rs.getBoolean("tem_horarios") ? "ativa" : "sem_horarios";
				return new Resumo(id, rs.getString("codigo"), rs.getString("nome"),
						rs.getObject("contrato_id", UUID.class), rs.getString("contrato"), rs.getString("cliente"),
						turnos.getOrDefault(id, List.of()), rs.getInt("pontos"), rs.getBigDecimal("km_por_viagem"),
						(Integer) rs.getObject("duracao_min", Integer.class), ativa, situacao);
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
					select id, ordem, nome, minutos_antes_chegada, latitude, longitude
					  from movia.ponto_embarque where linha_id = ? and removido_em is null order by ordem""")
				.param(id)
				.query((rs, i) -> new Ponto(rs.getObject("id", UUID.class), rs.getInt("ordem"), rs.getString("nome"),
						rs.getInt("minutos_antes_chegada"), rs.getBigDecimal("latitude"), rs.getBigDecimal("longitude")))
				.list();
			Integer duracao = jdbc.sql("select duracao_min from movia.linha where id = ?")
				.param(id)
				.query((rs, i) -> (Integer) rs.getObject(1, Integer.class))
				.optional()
				.orElse(null);
			Map<UUID, List<Horario>> horarios = new HashMap<>();
			jdbc.sql("""
					select turno_id, sentido, saida, dias from movia.linha_horario
					 where linha_id = ? order by case sentido when 'ida' then 0 else 1 end""")
				.param(id)
				.query(rs -> {
					horarios.computeIfAbsent(rs.getObject("turno_id", UUID.class), k -> new ArrayList<>())
						.add(horario(rs.getString("sentido"), rs.getObject("saida", LocalTime.class), duracao,
								rs.getInt("dias")));
				});
			List<EscalaDoTurno> escala = jdbc.sql("""
					select t.id as turno_id, t.codigo, t.inicio, t.fim, e.veiculo_id, v.prefixo, e.motorista_id,
					       m.nome as motorista
					  from movia.escala_padrao e
					  join movia.contrato_turno t on t.id = e.turno_id
					  left join movia.veiculo v on v.id = e.veiculo_id
					  left join movia.motorista m on m.id = e.motorista_id
					 where e.linha_id = ?
					 order by t.ordem""")
				.param(id)
				.query((rs, i) -> {
					UUID turno = rs.getObject("turno_id", UUID.class);
					return new EscalaDoTurno(turno, rs.getString("codigo"),
							rs.getObject("inicio", LocalTime.class).format(HORA),
							rs.getObject("fim", LocalTime.class).format(HORA), rs.getObject("veiculo_id", UUID.class),
							rs.getString("prefixo"), rs.getObject("motorista_id", UUID.class), rs.getString("motorista"),
							List.copyOf(horarios.getOrDefault(turno, List.of())));
				})
				.list();
			List<TurnoDoContrato> doContrato = jdbc.sql("""
					select t.id, t.codigo, t.inicio, t.fim from movia.contrato_turno t
					  join movia.linha l on l.contrato_id = t.contrato_id
					 where l.id = ? order by t.ordem""")
				.param(id)
				.query((rs, i) -> new TurnoDoContrato(rs.getObject("id", UUID.class), rs.getString("codigo"),
						rs.getObject("inicio", LocalTime.class).format(HORA),
						rs.getObject("fim", LocalTime.class).format(HORA)))
				.list();
			return jdbc.sql("""
					select l.id, l.codigo, l.nome, l.contrato_id, c.numero as contrato, cl.nome as cliente,
					       l.km_por_viagem, l.duracao_min, coalesce(l.vale_de, c.vigencia_inicio) as vale_de, l.vale_ate,
					       c.vigencia_inicio, c.vigencia_fim, c.dias_operacao, l.ativa, l.desativada_em,
					       l.motivo_desativacao, l.ultima_viagem_em, l.versao
					  from movia.linha l
					  join movia.contrato c on c.id = l.contrato_id
					  join movia.cliente cl on cl.id = c.cliente_id
					 where l.id = ?""")
				.param(id)
				.query((rs, i) -> new Linha(rs.getObject("id", UUID.class), rs.getString("codigo"), rs.getString("nome"),
						rs.getObject("contrato_id", UUID.class), rs.getString("contrato"), rs.getString("cliente"),
						rs.getBigDecimal("km_por_viagem"), (Integer) rs.getObject("duracao_min", Integer.class), pontos,
						escala, rs.getObject("vale_de", LocalDate.class), rs.getObject("vale_ate", LocalDate.class),
						rs.getObject("vigencia_inicio", LocalDate.class), rs.getObject("vigencia_fim", LocalDate.class),
						rs.getString("dias_operacao"), doContrato, rs.getBoolean("ativa"),
						rs.getObject("desativada_em", OffsetDateTime.class), rs.getString("motivo_desativacao"),
						rs.getObject("ultima_viagem_em", LocalDate.class), rs.getInt("versao")))
				.optional();
		});
	}

	@Override
	public List<ViagemDoMolde> moldeDoDia(LocalDate dia) {
		int bit = Dias.bit(dia.getDayOfWeek().getValue());
		return transacao.execute(s -> jdbc.sql("""
				select l.id as linha_id, l.codigo, l.contrato_id, t.id as turno_id, t.codigo as turno, h.sentido, h.saida,
				       l.duracao_min, l.km_por_viagem, e.veiculo_id, v.prefixo, e.motorista_id, m.nome as motorista
				  from movia.linha_horario h
				  join movia.linha l on l.id = h.linha_id
				  join movia.escala_padrao e on e.linha_id = h.linha_id and e.turno_id = h.turno_id
				  join movia.contrato_turno t on t.id = h.turno_id
				  join movia.contrato c on c.id = l.contrato_id
				  left join movia.veiculo v on v.id = e.veiculo_id
				  left join movia.motorista m on m.id = e.motorista_id
				 where (l.ativa or l.ultima_viagem_em >= ?)
				   and coalesce(l.vale_de, c.vigencia_inicio) <= ? and (l.vale_ate is null or l.vale_ate >= ?)
				   and c.vigencia_inicio <= ? and c.vigencia_fim >= ?
				   and (h.dias & ?) <> 0
				 order by h.saida, l.codigo, t.ordem, h.sentido""")
			.param(dia)
			.param(dia)
			.param(dia)
			.param(dia)
			.param(dia)
			.param(bit)
			.query((rs, i) -> {
				LocalTime saida = rs.getObject("saida", LocalTime.class);
				Integer duracao = (Integer) rs.getObject("duracao_min", Integer.class);
				return new ViagemDoMolde(dia, rs.getObject("linha_id", UUID.class), rs.getString("codigo"),
						rs.getObject("contrato_id", UUID.class), rs.getObject("turno_id", UUID.class),
						rs.getString("turno"), rs.getString("sentido"), dia.atTime(saida),
						duracao == null ? null : dia.atTime(saida).plusMinutes(duracao), rs.getBigDecimal("km_por_viagem"),
						rs.getObject("veiculo_id", UUID.class), rs.getString("prefixo"),
						rs.getObject("motorista_id", UUID.class), rs.getString("motorista"));
			})
			.list());
	}

	/** O horário com a chegada calculada (RN-10): saída + duração, com "(+1)" quando passa da meia-noite. */
	static Horario horario(String sentido, LocalTime saida, Integer duracao, int dias) {
		String chegada = null;
		boolean seguinte = false;
		if (duracao != null) {
			int minutos = saida.getHour() * 60 + saida.getMinute() + duracao;
			seguinte = minutos >= 24 * 60;
			chegada = saida.plusMinutes(duracao).format(HORA);
		}
		return new Horario(sentido, saida.format(HORA), chegada, seguinte, Dias.lista(dias));
	}

	/** Os dias da semana do horário num número de 7 bits: segunda = 1 ... domingo = 64 (V71). */
	static final class Dias {

		private static final String[] CURTOS = { "seg", "ter", "qua", "qui", "sex", "sáb", "dom" };

		private Dias() {
		}

		static int bit(int diaDaSemana) {
			return 1 << (diaDaSemana - 1);
		}

		static List<Integer> lista(int dias) {
			List<Integer> lista = new ArrayList<>();
			for (int d = 1; d <= 7; d++) {
				if ((dias & bit(d)) != 0) {
					lista.add(d);
				}
			}
			return List.copyOf(lista);
		}

		static int numero(Set<Integer> dias) {
			int n = 0;
			for (int d : dias) {
				n |= bit(d);
			}
			return n;
		}

		/** "todos os dias", "seg a sex", "seg, qua e sex" (RN-20). */
		static String texto(int dias) {
			List<Integer> lista = lista(dias);
			if (lista.size() == 7) {
				return "todos os dias";
			}
			boolean seguidos = lista.size() >= 3 && lista.getLast() - lista.getFirst() == lista.size() - 1;
			if (seguidos) {
				return CURTOS[lista.getFirst() - 1] + " a " + CURTOS[lista.getLast() - 1];
			}
			List<String> nomes = lista.stream().map(d -> CURTOS[d - 1]).toList();
			if (nomes.size() == 1) {
				return nomes.getFirst();
			}
			return String.join(", ", nomes.subList(0, nomes.size() - 1)) + " e " + nomes.getLast();
		}

	}

}
