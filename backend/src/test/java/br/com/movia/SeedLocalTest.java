package br.com.movia;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.postgresql.PostgreSQLContainer;

import br.com.movia.teste.PostgresDeTeste;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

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
			assertThat(usuarios.getInt(1)).isEqualTo(7);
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

		conferirMotoristas(url);
	}

	/** CA-23 da demanda 013a: os 31 motoristas da massa, com CPF e CNH fictícios coerentes com ela. */
	private static void conferirMotoristas(String url) throws SQLException {
		JsonNode massa;
		try {
			massa = JsonMapper.builder().build().readTree(
					Files.readString(Path.of("..", "docs", "design", "dados-ficticios.json"))).get("motoristas");
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
		Map<String, JsonNode> porNome = new HashMap<>();
		massa.forEach(m -> porNome.put(m.get("nome").asString(), m));

		try (Connection app = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_APP, PostgresDeTeste.SENHA_APP)) {
			app.setAutoCommit(false);
			try (Statement st = app.createStatement()) {
				st.execute("select set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true)");
				ResultSet rs = st.executeQuery(
						"select nome, cpf, telefone, cnh_numero, cnh_categoria, admissao from movia.motorista");
				Set<String> cpfs = new HashSet<>();
				Set<String> cnhs = new HashSet<>();
				int total = 0;
				while (rs.next()) {
					total++;
					JsonNode m = porNome.get(rs.getString("nome"));
					assertThat(m).as(rs.getString("nome")).isNotNull();
					String cpf = rs.getString("cpf");
					String cnh = rs.getString("cnh_numero");
					assertThat(cpfValido(cpf)).as("CPF de " + rs.getString("nome")).isTrue();
					assertThat("***." + cpf.substring(3, 6) + "." + cpf.substring(6, 9) + "-**")
						.isEqualTo(m.get("cpf").asString());
					assertThat(cnh).hasSize(11).endsWith(m.get("cnh").get("numero").asString().substring(7));
					assertThat(rs.getString("telefone")).isEqualTo(m.get("telefone").asString().replaceAll("\\D", ""));
					assertThat(rs.getString("cnh_categoria")).isEqualTo(m.get("cnh").get("categoria").asString());
					assertThat(rs.getDate("admissao").toLocalDate().toString()).isEqualTo(m.get("admissao").asString());
					cpfs.add(cpf);
					cnhs.add(cnh);
				}
				assertThat(total).isEqualTo(massa.size()).isEqualTo(31);
				assertThat(cpfs).hasSize(31);
				assertThat(cnhs).hasSize(31);
				ResultSet rogerio = st.executeQuery(
						"select cpf, cnh_numero from movia.motorista where nome = 'Rogério Campos'");
				rogerio.next();
				assertThat(rogerio.getString(1)).isEqualTo("00933990731");
				assertThat(rogerio.getString(2)).isEqualTo("00000094535");
				// RN-2: status, observação, validades e jornada não viram coluna.
				ResultSet colunas = st.executeQuery("""
						select string_agg(column_name, ',') from information_schema.columns
						 where table_schema = 'movia' and table_name = 'motorista'""");
				colunas.next();
				assertThat(colunas.getString(1)).doesNotContain("status", "observacao", "validade", "jornada", "ear");
			}
			app.rollback();
		}
	}

	private static boolean cpfValido(String cpf) {
		if (!cpf.matches("\\d{11}") || cpf.chars().distinct().count() == 1) {
			return false;
		}
		for (int tamanho = 9; tamanho <= 10; tamanho++) {
			int soma = 0;
			for (int i = 0; i < tamanho; i++) {
				soma += (cpf.charAt(i) - '0') * (tamanho + 1 - i);
			}
			int resto = soma % 11;
			if (cpf.charAt(tamanho) - '0' != (resto < 2 ? 0 : 11 - resto)) {
				return false;
			}
		}
		return true;
	}

}
