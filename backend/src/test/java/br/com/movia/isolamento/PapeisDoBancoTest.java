package br.com.movia.isolamento;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.PostgresDeTeste;
import br.com.movia.teste.TesteIntegrado;

/** CA-4: o papel da aplicação não tem BYPASSRLS, não é superusuário e não é dono de nada. */
class PapeisDoBancoTest extends TesteIntegrado {

	@Autowired
	JdbcClient jdbc;

	@Test
	void ca4_aplicacaoConectaComPapelSemPrivilegios() {
		assertThat(jdbc.sql("select current_user").query(String.class).single()).isEqualTo(PostgresDeTeste.PAPEL_APP);

		Map<String, Object> papel = jdbc.sql("select rolsuper, rolbypassrls from pg_roles where rolname = current_user")
			.query()
			.singleRow();
		assertThat(papel).containsEntry("rolsuper", false).containsEntry("rolbypassrls", false);

		List<String> donoDe = jdbc.sql("""
				select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
				 where n.nspname = 'movia' and pg_get_userbyid(c.relowner) = current_user""")
			.query(String.class)
			.list();
		assertThat(donoDe).isEmpty();
	}

	@Test
	void ca4_migracoesRodaramComOPapelDono() throws SQLException {
		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement();
				ResultSet rs = st.executeQuery("select distinct installed_by from movia.flyway_schema_history")) {
			List<String> instaladoPor = new ArrayList<>();
			while (rs.next()) {
				instaladoPor.add(rs.getString(1));
			}
			assertThat(instaladoPor).containsOnly(PostgresDeTeste.PAPEL_DONO);
		}
	}

}
