package br.com.movia.empresas.internal;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Dados iniciais da página Início provisória (RN-24 da 002). A empresa vem do banco, filtrada
 * pelo isolamento da sessão: é a prova de ponta a ponta de que cada requisição roda na empresa
 * escolhida, qualquer que seja o id enviado pelo cliente.
 */
@RestController
class InicioController {

	record EmpresaDoInicio(String codigo, String nome) {
	}

	record Inicio(EmpresaDoInicio empresa) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate transacao;

	InicioController(JdbcClient jdbc, TransactionTemplate transacao) {
		this.jdbc = jdbc;
		this.transacao = transacao;
	}

	@GetMapping("/api/inicio")
	Inicio inicio() {
		return transacao.execute(s -> new Inicio(
				jdbc.sql("select codigo, nome from movia.empresa").query(EmpresaDoInicio.class).single()));
	}

}
