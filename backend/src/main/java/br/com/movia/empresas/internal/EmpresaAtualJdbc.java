package br.com.movia.empresas.internal;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaAtual;

/** A empresa do contexto, filtrada pelo isolamento (era o {@code GET /api/inicio} da 002). */
@Component
class EmpresaAtualJdbc implements EmpresaAtual {

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;

	EmpresaAtualJdbc(JdbcClient jdbc, TransactionTemplate transacao) {
		this.jdbc = jdbc;
		this.transacao = transacao;
	}

	@Override
	public Identificacao identificacao() {
		return transacao.execute(s -> jdbc.sql("select codigo, nome from movia.empresa")
			.query(Identificacao.class)
			.single());
	}

}
