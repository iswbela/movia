package br.com.movia.passageiros.internal;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.passageiros.PassageirosDaEmpresa;

/**
 * Consultas dos passageiros (demanda 022), só leitura, na transação com a empresa do contexto: o RLS
 * isola as empresas. A linha, o turno e o ponto vêm por junção no banco, só para mostrar o código e o
 * nome.
 */
@Service
class ServicoDePassageiros implements PassageirosDaEmpresa {

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;

	ServicoDePassageiros(JdbcClient jdbc, TransactionTemplate transacao) {
		this.jdbc = jdbc;
		this.transacao = transacao;
	}

	@Override
	public List<Passageiro> daLinha(UUID linha) {
		return transacao.execute(s -> jdbc.sql("""
				select p.id, p.nome, p.matricula, t.codigo as turno, pe.ordem, pe.nome as ponto
				  from movia.passageiro p
				  join movia.contrato_turno t on t.id = p.turno_id
				  join movia.ponto_embarque pe on pe.id = p.ponto_id
				 where p.linha_id = ? and p.ativo
				 order by t.ordem, p.nome, p.matricula""")
			.param(linha)
			.query((rs, i) -> new Passageiro(rs.getObject("id", UUID.class), rs.getString("nome"),
					rs.getString("matricula"), rs.getString("turno"), rs.getInt("ordem"), rs.getString("ponto")))
			.list());
	}

	@Override
	public List<ContagemDaLinha> contagemDoContrato(UUID contrato) {
		return transacao.execute(s -> {
			record Celula(UUID linha, String codigo, String nome, String turno, int total) {
			}
			List<Celula> celulas = jdbc.sql("""
					select l.id, l.codigo, l.nome, t.codigo as turno,
					       (select count(*) from movia.passageiro p
					         where p.linha_id = l.id and p.turno_id = t.id and p.ativo) as total
					  from movia.linha l
					  join movia.contrato_turno t on t.contrato_id = l.contrato_id
					 where l.contrato_id = ?
					 order by l.codigo, t.ordem""")
				.param(contrato)
				.query((rs, i) -> new Celula(rs.getObject("id", UUID.class), rs.getString("codigo"),
						rs.getString("nome"), rs.getString("turno"), rs.getInt("total")))
				.list();
			Map<UUID, List<Celula>> porLinha = new LinkedHashMap<>();
			celulas.forEach(c -> porLinha.computeIfAbsent(c.linha(), k -> new ArrayList<>()).add(c));
			return porLinha.values().stream().map(cs -> {
				Celula primeira = cs.getFirst();
				List<ContagemDoTurno> turnos = cs.stream().map(c -> new ContagemDoTurno(c.turno(), c.total())).toList();
				int total = turnos.stream().mapToInt(ContagemDoTurno::total).sum();
				return new ContagemDaLinha(primeira.linha(), primeira.codigo(), primeira.nome(), turnos, total);
			}).toList();
		});
	}

}
