package br.com.movia.teste;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;

import org.springframework.test.context.DynamicPropertyRegistry;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Um banco próprio, no mesmo contêiner de {@link PostgresDeTeste}, com as migrações e o seed do
 * perfil local (a massa da IML e as 7 empresas), para os testes que conferem os números da massa
 * (019a). Inclui a tabela de amostra dos testes ({@code db/teste}), que as entidades de teste
 * exigem. O seed respeita o RLS, como no ambiente local, e o isolamento continua ligado. Sem
 * object storage: credenciais fictícias, que estes testes não usam.
 */
public final class BancoComOSeed {

	public static final String SENHA_DO_SEED = "senha-do-seed";
	/** O "D" das datas relativas do seed (plano acelerado, seção 4): 06/10/2026, o dia da massa. */
	public static final java.time.LocalDate DIA_DA_MASSA = java.time.LocalDate.of(2026, 10, 6);

	private BancoComOSeed() {
	}

	/**
	 * A conferência de prazos das 04:30 do dia da massa concluída nas empresas dadas (017b): sem ela, às 06:40 o
	 * administrador e o diretor veem o item "Sistema · prazos" em "Precisa de você agora". Não duplica.
	 */
	public static void conferenciaDePrazosConcluida(String nome, String... empresas) throws SQLException {
		String url = PostgresDeTeste.container().getJdbcUrl().replace("/movia", "/" + nome);
		for (String empresa : empresas) {
			try (Connection c = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
					Statement st = c.createStatement()) {
				c.setAutoCommit(false);
				st.execute("select set_config('app.empresa_id', '" + java.util.UUID.fromString(empresa) + "', true)");
				st.execute("""
						insert into movia.conferencia_de_prazos (id, empresa_id, dia, iniciada_em, terminada_em, inicio,
						    resultado)
						select gen_random_uuid(), movia.empresa_atual(), date '%1$s', timestamptz '%1$s 04:30-03',
						       timestamptz '%1$s 04:30-03', 'agendada', 'concluida'
						 where not exists (select 1 from movia.conferencia_de_prazos where dia = date '%1$s')"""
					.formatted(DIA_DA_MASSA));
				c.commit();
			}
		}
	}

	/** Cria o banco vazio (recriado a cada contexto) e registra a aplicação e o Flyway nele. */
	public static void registrar(DynamicPropertyRegistry registro, String nome) {
		registrar(registro, nome, DIA_DA_MASSA);
	}

	/** Como {@link #registrar(DynamicPropertyRegistry, String)}, com outro "D" para as datas relativas (027, CA-3). */
	public static void registrar(DynamicPropertyRegistry registro, String nome, java.time.LocalDate dia) {
		String url = criar(nome);
		registro.add("spring.datasource.url", () -> url);
		registro.add("spring.datasource.username", () -> PostgresDeTeste.PAPEL_APP);
		registro.add("spring.datasource.password", () -> PostgresDeTeste.SENHA_APP);
		registro.add("spring.flyway.url", () -> url);
		registro.add("spring.flyway.user", () -> PostgresDeTeste.PAPEL_DONO);
		registro.add("spring.flyway.password", () -> PostgresDeTeste.SENHA_DONO);
		registro.add("spring.flyway.locations", () -> "classpath:db/migration,classpath:db/teste,classpath:db/seed-local");
		registro.add("spring.flyway.placeholders.senhaSeed", () -> SENHA_DO_SEED);
		// Os seeds com datas relativas usam o dia de hoje como "D" (placeholder diaDaMassa, 018b); nos testes,
		// D é o dia da massa.
		registro.add("spring.flyway.placeholders.diaDaMassa", dia::toString);
		registro.add("movia.login.segredo", () -> TesteIntegrado.SEGREDO_DO_LOGIN);
		TesteIntegrado.resumoDosTestes(registro);
		registro.add("movia.arquivos.usuario", () -> "teste-sem-storage");
		registro.add("movia.arquivos.senha", () -> "teste-sem-storage-senha");
		PostgresDeTeste.desligarAgendas(registro);
	}

	/** Cria o banco vazio, com o schema do dono, e devolve a URL (o Flyway roda à parte, como na 018b, CA-17). */
	public static String criar(String nome) {
		PostgreSQLContainer pg = PostgresDeTeste.container();
		try (Connection admin = pg.createConnection(""); Statement st = admin.createStatement()) {
			st.execute("drop database if exists " + nome + " with (force)");
			st.execute("create database " + nome);
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
		String url = pg.getJdbcUrl().replace("/movia", "/" + nome);
		try (Connection admin = DriverManager.getConnection(url, pg.getUsername(), pg.getPassword());
				Statement st = admin.createStatement()) {
			st.execute("create extension if not exists pgcrypto");
			st.execute("create schema movia authorization " + PostgresDeTeste.PAPEL_DONO);
			st.execute("revoke all on schema movia from public");
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
		return url;
	}

}
