package br.com.movia;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.postgresql.PostgreSQLContainer;

import br.com.movia.teste.PostgresDeTeste;

/**
 * CA-2 e RN-13: o seed do perfil local cria as 7 empresas, respeitando o RLS. Roda num banco
 * próprio, com a mesma configuração de Flyway do {@code application-local.yml}.
 */
class SeedLocalTest {

	@Test
	void ca2_seedLocalCriaAsSeteEmpresas() throws SQLException {
		PostgreSQLContainer pg = PostgresDeTeste.container();
		try (Connection admin = pg.createConnection(""); Statement st = admin.createStatement()) {
			st.execute("drop database if exists movia_seed");
			st.execute("create database movia_seed");
		}
		String url = pg.getJdbcUrl().replace("/movia", "/movia_seed");
		try (Connection admin = DriverManager.getConnection(url, pg.getUsername(), pg.getPassword());
				Statement st = admin.createStatement()) {
			st.execute("create extension if not exists pgcrypto");
			st.execute("create schema movia authorization " + PostgresDeTeste.PAPEL_DONO);
			st.execute("revoke all on schema movia from public");
		}

		Flyway.configure()
			.dataSource(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO)
			.schemas("movia")
			.defaultSchema("movia")
			.createSchemas(false)
			.locations("classpath:db/migration", "classpath:db/seed-local")
			.placeholders(java.util.Map.of("papelApp", PostgresDeTeste.PAPEL_APP, "senhaSeed", "senha-do-seed"))
			.load()
			.migrate();

		List<String> codigos = new ArrayList<>();
		try (Connection app = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_APP, PostgresDeTeste.SENHA_APP);
				Statement st = app.createStatement();
				ResultSet rs = st.executeQuery("select codigo from movia.listar_empresas() where ativa")) {
			while (rs.next()) {
				codigos.add(rs.getString(1));
			}
		}
		assertThat(codigos).containsExactlyInAnyOrder("IML", "VIP", "EVS", "RQT", "FPC", "TLG", "CNV");

		// Demanda 002: usuários do seed, senha só como hash e a equipe Movia nas 7 empresas.
		try (Connection dono = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
				Statement st = dono.createStatement()) {
			ResultSet usuarios = st.executeQuery(
					"select count(*), bool_and(senha_hash like '{bcrypt}%' and senha_hash not like '%senha-do-seed%') from movia.usuario");
			usuarios.next();
			assertThat(usuarios.getInt(1)).isEqualTo(6);
			assertThat(usuarios.getBoolean(2)).isTrue();
			ResultSet equipe = st.executeQuery("""
					select count(*) from movia.empresas_do_usuario(
					  (select id from movia.credencial_por_email('equipe.movia@exemplo.com.br')))""");
			equipe.next();
			assertThat(equipe.getInt(1)).isEqualTo(7);
		}

		// Demanda 005: os 18 veículos do JSON na Irmãos Lessa, vistos no contexto dela.
		try (Connection app = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_APP, PostgresDeTeste.SENHA_APP)) {
			app.setAutoCommit(false);
			try (Statement st = app.createStatement()) {
				st.execute("select set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true)");
				ResultSet frota = st.executeQuery("""
						select count(*), count(*) filter (where tipo = 'micro'), count(*) filter (where acessibilidade),
						       count(*) filter (where carroceria is null)
						  from movia.veiculo""");
				frota.next();
				assertThat(frota.getInt(1)).isEqualTo(18);
				assertThat(frota.getInt(2)).isEqualTo(4);
				assertThat(frota.getInt(3)).isEqualTo(4);
				assertThat(frota.getInt(4)).isEqualTo(7);
			}
			app.rollback();
		}
	}

}
