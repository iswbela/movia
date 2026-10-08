package br.com.movia.empresas.internal;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Leituras da autenticação pelas funções privilegiadas das migrações V2 e V8. A tabela de usuários
 * é global e fechada para a aplicação; só estas funções a leem.
 */
@Component
class AcessoJdbc {

	record Credencial(UUID id, String nome, String senhaHash, boolean ativo, boolean adminSistema) {
	}

	record EmpresaDoUsuario(UUID id, String codigo, String nome, String perfil) {
	}

	private final JdbcClient jdbc;

	AcessoJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	Optional<Credencial> credencialPorEmail(String email) {
		return jdbc.sql("select id, nome, senha_hash, ativo, admin_sistema from movia.credencial_por_email(?)")
			.param(email)
			.query(Credencial.class)
			.optional();
	}

	/**
	 * Empresas que o usuário pode escolher, em ordem alfabética: as de vínculo ativo (RN-8 da 002)
	 * ou, para o admin do sistema, todas as ativas, como administrador (RN-5 da 007).
	 */
	List<EmpresaDoUsuario> empresasDoUsuario(UUID usuarioId) {
		return jdbc.sql("select id, codigo, nome, perfil from movia.empresas_do_usuario(?)")
			.param(usuarioId)
			.query(EmpresaDoUsuario.class)
			.list();
	}

	/** Primeiro diretor da empresa do contexto. Precisa rodar dentro de uma transação com empresa. */
	Optional<String> contatoDaEmpresa() {
		return jdbc.sql("select movia.contato_da_empresa()")
			.query((rs, linha) -> Optional.ofNullable(rs.getString(1)))
			.single();
	}

}
