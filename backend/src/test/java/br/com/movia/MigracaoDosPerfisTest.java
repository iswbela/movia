package br.com.movia;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 050a, CA-11 e CA-14: a migração num banco já em uso (as migrações até a V72, com vínculos ativos, um
 * desativado e um de cliente) dá a cada vínculo o perfil padrão do mesmo código, sem mexer em ativo e desativado, e
 * registra no histórico da empresa a criação dos perfis padrão e a migração de cada vínculo, com o autor "Sistema".
 */
class MigracaoDosPerfisTest {

	static final String EMPRESA = "5a5a5a5a-0000-4000-8000-000000000001";
	static final String DIRETOR = "5a5a5a5a-0000-4000-8000-000000000011";
	static final String TRAFEGO_DESATIVADO = "5a5a5a5a-0000-4000-8000-000000000012";
	static final String RENATA = "5a5a5a5a-0000-4000-8000-000000000013";

	@Test
	void ca11_ca14_migraOsVinculosSemPerda_eRegistraNoHistorico() throws SQLException {
		String url = BancoComOSeed.criar("movia_migracao_050a");
		migrar(url, "72");
		try (Connection c = dono(url); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + EMPRESA + "', true)");
			st.execute("insert into movia.empresa (id, codigo, nome) values ('" + EMPRESA + "', 'MIG', 'Em uso')");
			st.execute("""
					insert into movia.usuario (id, nome, email, senha_hash) values
					    ('%s', 'Diretor', 'diretor.mig@exemplo.com.br', 'x'),
					    ('%s', 'Tráfego desativado', 'trafego.mig@exemplo.com.br', 'x'),
					    ('%s', 'Renata Duarte', 'renata.mig@exemplo.com.br', 'x')"""
				.formatted(DIRETOR, TRAFEGO_DESATIVADO, RENATA));
			st.execute("""
					insert into movia.vinculo (id, empresa_id, usuario_id, perfil, ativo, desativado_em, motivo_desativacao)
					values (gen_random_uuid(), '%1$s', '%2$s', 'diretor', true, null, null),
					       (gen_random_uuid(), '%1$s', '%3$s', 'trafego', false, now(), 'Saiu da empresa'),
					       (gen_random_uuid(), '%1$s', '%4$s', 'cliente', true, null, null)"""
				.formatted(EMPRESA, DIRETOR, TRAFEGO_DESATIVADO, RENATA));
			c.commit();
		}

		migrar(url, null);

		assertThat(vinculos(url)).containsExactly(DIRETOR + ":diretor:true", TRAFEGO_DESATIVADO + ":trafego:false",
				RENATA + ":cliente:true");
		// A Renata continua fora da gestão (o estado "sem permissão" da 007).
		assertThat(umValor(url, "select p.acessa_gestao::text from movia.perfil p where p.codigo = 'cliente'"))
			.isEqualTo("false");

		// Reativar devolve o mesmo perfil: os perfis ficam no vínculo desativado.
		try (Connection c = dono(url); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + EMPRESA + "', true)");
			st.execute("update movia.vinculo set ativo = true, desativado_em = null, motivo_desativacao = null"
					+ " where usuario_id = '" + TRAFEGO_DESATIVADO + "'");
			c.commit();
		}
		assertThat(vinculos(url)).contains(TRAFEGO_DESATIVADO + ":trafego:true");

		// CA-14: o histórico da empresa tem a criação dos 7 perfis padrão e a migração dos 3 vínculos, pelo Sistema.
		assertThat(umValor(url, """
				select count(*) from movia.historico
				 where entidade = 'perfil' and operacao = 'criacao' and autor_tipo = 'sistema' and autor_nome = 'Sistema'
				   and detalhe ->> 'tarefa' = 'migração 050a'""")).isEqualTo("7");
		assertThat(umValor(url, """
				select string_agg(registro_id::text || ':' || (detalhe ->> 'perfil'), ',' order by registro_id)
				  from movia.historico
				 where entidade = 'usuario' and autor_nome = 'Sistema' and detalhe ->> 'tarefa' = 'migração 050a'"""))
			.isEqualTo(DIRETOR + ":diretor," + TRAFEGO_DESATIVADO + ":trafego," + RENATA + ":cliente");
	}

	static void migrar(String url, String ate) {
		var config = Flyway.configure()
			.dataSource(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO)
			.schemas("movia")
			.defaultSchema("movia")
			.createSchemas(false)
			.locations("classpath:db/migration")
			.placeholders(Map.of("papelApp", PostgresDeTeste.PAPEL_APP, "senhaSeed", BancoComOSeed.SENHA_DO_SEED,
					DiaDaMassa.PLACEHOLDER, BancoComOSeed.DIA_DA_MASSA.toString()));
		if (ate != null) {
			config.target(ate);
		}
		config.load().migrate();
	}

	static Connection dono(String url) throws SQLException {
		return DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

	static List<String> vinculos(String url) throws SQLException {
		List<String> linhas = new ArrayList<>();
		try (Connection c = dono(url); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + EMPRESA + "', true)");
			ResultSet rs = st.executeQuery("""
					select v.usuario_id, string_agg(p.codigo, ',' order by p.ordem), v.ativo
					  from movia.vinculo v
					  join movia.vinculo_perfil vp on vp.vinculo_id = v.id
					  join movia.perfil p on p.id = vp.perfil_id
					 group by v.usuario_id, v.ativo
					 order by v.usuario_id""");
			while (rs.next()) {
				linhas.add(rs.getString(1) + ":" + rs.getString(2) + ":" + rs.getBoolean(3));
			}
			c.rollback();
		}
		return linhas;
	}

	static String umValor(String url, String sql) throws SQLException {
		try (Connection c = dono(url); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + EMPRESA + "', true)");
			ResultSet rs = st.executeQuery(sql);
			rs.next();
			String v = rs.getString(1);
			c.rollback();
			return v;
		}
	}

}
