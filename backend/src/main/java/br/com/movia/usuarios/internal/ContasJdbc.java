package br.com.movia.usuarios.internal;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Contas pelas funções privilegiadas das migrações V34 e V37 (ADR-029). A tabela de usuários continua
 * fechada para a aplicação (ADR-016): nada aqui lê a senha nem a marca de admin do sistema.
 */
@Component
class ContasJdbc {

	record Conta(UUID id, String nome, boolean ativo) {
	}

	/**
	 * @param senhaProvisoria ainda não fez o primeiro acesso (009, RN-6)
	 * @param soPeloSuporte tem acesso a outra empresa ou é admin do sistema, sem dizer qual (009, RN-8)
	 */
	record Pessoa(UUID id, String nome, String email, String perfil, boolean senhaProvisoria,
			boolean soPeloSuporte) {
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
		return jdbc.sql("""
				select id, nome, email, perfil, senha_provisoria, so_pelo_suporte
				  from movia.pessoas_da_empresa()""").query(Pessoa.class).list();
	}

	/**
	 * Nova senha provisória (009, RN-10), só para quem tem vínculo ativo na empresa do contexto.
	 *
	 * @return se a senha foi trocada
	 */
	boolean definirSenhaProvisoria(UUID id, String senhaHash) {
		return jdbc.sql("select movia.definir_senha_provisoria(?, ?)")
			.params(id, senhaHash)
			.query(Boolean.class)
			.single();
	}

	/** Empresas em que a conta tem vínculo ativo (009, RN-12). */
	List<UUID> empresasComVinculoAtivo(UUID id) {
		return jdbc.sql("select movia.empresas_com_vinculo_ativo(?)").param(id).query(UUID.class).list();
	}

}
