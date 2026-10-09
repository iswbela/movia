package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Map;
import java.util.UUID;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.postgresql.PostgreSQLContainer;

import br.com.movia.teste.PostgresDeTeste;

/**
 * CA-11 da 021-b: as linhas gravadas com o resumo antigo (SHA-256 sem segredo, V12) são descartadas
 * pela V15 (RN-8). Usa um banco próprio, no mesmo Postgres dos testes, migrado em duas etapas.
 */
class MigracaoDasTentativasTest {

	@Test
	void ca11_asLinhasDaV12SaoDescartadasPelasMigracoesSeguintes() throws SQLException {
		PostgreSQLContainer pg = PostgresDeTeste.container();
		String banco = "movia_v12_" + UUID.randomUUID().toString().substring(0, 8);
		String url = "jdbc:postgresql://" + pg.getHost() + ":" + pg.getMappedPort(5432) + "/" + banco;

		// O mesmo preparo do script de papéis (infra/postgres/init), para um banco novo.
		try (Connection admin = DriverManager.getConnection(pg.getJdbcUrl(), pg.getUsername(), pg.getPassword());
				Statement st = admin.createStatement()) {
			st.execute("create database " + banco);
		}
		try (Connection admin = DriverManager.getConnection(url, pg.getUsername(), pg.getPassword());
				Statement st = admin.createStatement()) {
			st.execute("create extension if not exists pgcrypto");
			st.execute("grant connect on database " + banco + " to movia_owner, movia_app");
			st.execute("create schema movia authorization movia_owner");
			st.execute("revoke all on schema movia from public");
		}

		migrarAte(url, "12");
		try (Connection dono = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
				Statement st = dono.createStatement()) {
			for (int i = 0; i < 5; i++) {
				st.execute("""
						select * from movia.registrar_falha_de_login('bloqueado.v12@exemplo.com.br', now(), 5,
						                                             interval '15 minutes')""");
			}
			for (int i = 0; i < 3; i++) {
				st.execute("""
						select * from movia.registrar_falha_de_login('tres.falhas.v12@exemplo.com.br', now(), 5,
						                                             interval '15 minutes')""");
			}
			try (ResultSet rs = st.executeQuery("""
					select count(*) filter (where bloqueado_ate > now()), count(*) filter (where falhas = 3)
					  from movia.tentativa_de_login""")) {
				rs.next();
				assertThat(rs.getInt(1)).as("bloqueio vigente gravado pela V12").isEqualTo(1);
				assertThat(rs.getInt(2)).as("3 falhas gravadas pela V12").isEqualTo(1);
			}
		}

		migrarAte(url, "latest");
		try (Connection dono = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
				Statement st = dono.createStatement();
				ResultSet rs = st.executeQuery("select count(*) from movia.tentativa_de_login")) {
			rs.next();
			assertThat(rs.getInt(1)).isZero();
		}
	}

	static void migrarAte(String url, String versao) {
		Flyway.configure()
			.dataSource(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO)
			.schemas("movia")
			.defaultSchema("movia")
			.createSchemas(false)
			.locations("classpath:db/migration")
			.placeholders(Map.of("papelApp", PostgresDeTeste.PAPEL_APP))
			.target(versao)
			.load()
			.migrate();
	}

}
