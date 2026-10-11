package br.com.movia.contas.internal;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.contas.ContasDaEmpresa;

/**
 * Todas as contas da empresa do contexto (demanda 030a), na transação com a empresa: o RLS isola as
 * empresas.
 */
@Service
class TodasAsContas implements ContasDaEmpresa {

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;

	TodasAsContas(JdbcClient jdbc, TransactionTemplate transacao) {
		this.jdbc = jdbc;
		this.transacao = transacao;
	}

	@Override
	public List<Conta> todas() {
		return transacao.execute(s -> {
			List<Conta> contas = new ArrayList<>(jdbc.sql("""
					select id, numero, descricao, cliente_id, medicao_id, valor, vencimento, recebido_em
					  from movia.conta_receber""")
				.query((rs, i) -> new Conta(rs.getObject("id", UUID.class), Tipo.RECEBER, rs.getString("numero"),
						rs.getString("descricao"), null, rs.getObject("cliente_id", UUID.class),
						rs.getObject("medicao_id", UUID.class), rs.getBigDecimal("valor"),
						rs.getObject("vencimento", LocalDate.class), rs.getObject("recebido_em", LocalDate.class)))
				.list());
			contas.addAll(jdbc.sql("""
					select id, numero, descricao, categoria, valor, vencimento, pago_em
					  from movia.conta_pagar""")
				.query((rs, i) -> new Conta(rs.getObject("id", UUID.class), Tipo.PAGAR, rs.getString("numero"),
						rs.getString("descricao"), rs.getString("categoria"), null, null, rs.getBigDecimal("valor"),
						rs.getObject("vencimento", LocalDate.class), rs.getObject("pago_em", LocalDate.class)))
				.list());
			contas.sort(Comparator.comparing(Conta::vencimento).thenComparing(Conta::numero));
			return contas;
		});
	}

	@Override
	public Optional<BigDecimal> saldoAte(LocalDate dia) {
		return transacao.execute(s -> jdbc.sql("""
				select valor from movia.saldo_bancario
				 where data <= ? order by data desc limit 1""")
			.param(dia)
			.query(BigDecimal.class)
			.optional());
	}

}
