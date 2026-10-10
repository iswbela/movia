package br.com.movia.usuarios.internal;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Contas pelas funções privilegiadas da migração V34 (ADR-029). A tabela de usuários continua
 * fechada para a aplicação (ADR-016): nada aqui lê a senha nem a marca de admin do sistema.
 */
@Component
class ContasJdbc {

	record Conta(UUID id, String nome, boolean ativo) {
	}

	record Pessoa(UUID id, String nome, String email, String perfil) {
	}

	private final JdbcClient jdbc;

	ContasJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	Optional<Conta> porEmail(String email) {
		return jdbc.sql("select id, nome, ativo from movia.conta_por_email(?)").param(email).query(Conta.class).optional();
	}

	void criar(UUID id, String nome, String email, String senhaHash) {
		jdbc.sql("select movia.criar_conta(?, ?, ?, ?)")
			.param(id)
			.param(nome)
			.param(email)
			.param(senhaHash)
			.query((rs, linha) -> null)
			.list();
	}

	/** Pessoas com vínculo ativo na empresa do contexto. Precisa de transação com empresa. */
	List<Pessoa> daEmpresa() {
		return jdbc.sql("select id, nome, email, perfil from movia.pessoas_da_empresa()").query(Pessoa.class).list();
	}

}
