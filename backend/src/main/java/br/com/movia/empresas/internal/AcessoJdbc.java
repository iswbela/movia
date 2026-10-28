package br.com.movia.empresas.internal;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Leituras da autenticação e troca da senha provisória pelas funções privilegiadas das migrações
 * V2, V8 e V37. A tabela de usuários
 * é global e fechada para a aplicação; só estas funções a leem.
 */
@Component
class AcessoJdbc {

	/** @param senhaProvisoria a senha foi gerada pelo sistema e precisa ser trocada (009, RN-1) */
	record Credencial(UUID id, String nome, String senhaHash, boolean ativo, boolean adminSistema,
			boolean senhaProvisoria) {
	}

	record EmpresaDoUsuario(UUID id, String codigo, String nome) {
	}

	private final JdbcClient jdbc;

	AcessoJdbc(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	Optional<Credencial> credencialPorEmail(String email) {
		return jdbc.sql("""
				select id, nome, senha_hash, ativo, admin_sistema, senha_provisoria
				  from movia.credencial_por_email(?)""")
			.param(email)
			.query(Credencial.class)
			.optional();
	}

	/**
	 * Empresas que o usuário pode escolher, em ordem alfabética: as de vínculo ativo (RN-8 da 002)
	 * ou, para o admin do sistema, todas as ativas (RN-5 da 007). Os perfis vêm de {@link AcessosJdbc} (050a).
	 */
	List<EmpresaDoUsuario> empresasDoUsuario(UUID usuarioId) {
		return jdbc.sql("select id, codigo, nome from movia.empresas_do_usuario(?)")
			.param(usuarioId)
			.query(EmpresaDoUsuario.class)
			.list();
	}

	/** Hash da senha provisória da conta, vazio se a senha já não é provisória (009, RN-3). */
	Optional<String> hashDaSenhaProvisoria(UUID usuarioId) {
		return jdbc.sql("select h from (select movia.hash_da_senha_provisoria(?) as h) s where h is not null")
			.param(usuarioId)
			.query(String.class)
			.optional();
	}

	/**
	 * Troca a senha provisória pela própria (009, RN-5), só se a senha ainda é a provisória lida.
	 *
	 * @return se trocou
	 */
	boolean criarSenhaPropria(UUID usuarioId, String hashDaProvisoria, String hashDaNova) {
		return jdbc.sql("select movia.criar_senha_propria(?, ?, ?)")
			.params(usuarioId, hashDaProvisoria, hashDaNova)
			.query(Boolean.class)
			.single();
	}

}
