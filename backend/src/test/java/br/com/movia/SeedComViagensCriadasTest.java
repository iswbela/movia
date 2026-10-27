package br.com.movia;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Map;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.output.MigrateResult;
import org.junit.jupiter.api.Test;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 018d, RN-16 e CA-15: a viagem criada pela tela (criada_por preenchido) continua quando o backend
 * reinicia no mesmo D e some, com o histórico e as alterações da escala que apontam para ela, quando D
 * muda. A reaplicação não falha, mesmo com o nº dela ocupado pela massa deslocada. O Flyway roda como na
 * subida do backend, com o papel dono e o isolamento ligado; a criação é feita com SQL no contexto da HML.
 */
class SeedComViagensCriadasTest {

	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	/** A "053 de 07/10/2026", criada pelo Júlio quando D era 06/10/2026 (CA-2). */
	static final String CRIADA = "0d0d0d0d-0018-4d00-8000-000000000053";

	@Test
	void ca15_mesmoDiaAViagemCriadaContinua_diaNovoElaEOHistoricoSomemSemFalhar() throws Exception {
		String url = BancoComOSeed.criar("movia_seed_viagens_criadas");
		migrar(url, "2026-10-06");

		executar(url, HML, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, tipo,
				                          status, saida_prevista, chegada_prevista, passageiros_previstos, criada_por)
				select '%1$s', empresa_id, data, 53, contrato_id, linha_id, turno_id, 'volta', 'extra', 'programada',
				       saida_prevista - interval '15 minutes', chegada_prevista - interval '15 minutes', 12, 'Júlio Ramos'
				  from movia.viagem where data = '2026-10-07' and numero = 37;
				insert into movia.historico (id, empresa_id, ocorrido_em, autor_tipo, autor_nome, entidade, registro_id,
				                             operacao)
				values (gen_random_uuid(), '%2$s', now(), 'usuario', 'Júlio Ramos', 'viagem', '%1$s', 'criacao');
				insert into movia.escala_alteracao (id, empresa_id, dia, acao_id, tipo, viagem_id, depois_id,
				                                    depois_rotulo, autor_nome)
				values (gen_random_uuid(), '%2$s', '2026-10-07', gen_random_uuid(), 'motorista', '%1$s',
				        gen_random_uuid(), 'Anderson Rodrigues', 'Júlio Ramos');
				""".formatted(CRIADA, HML));
		// Uma entrada de outra empresa com o mesmo id não é tocada (só a HML, pelo RLS).
		executar(url, EVS, """
				insert into movia.historico (id, empresa_id, ocorrido_em, autor_tipo, autor_nome, entidade, registro_id,
				                             operacao)
				values (gen_random_uuid(), '%2$s', now(), 'usuario', 'Equipe Movia', 'viagem', '%1$s', 'alteracao');
				""".formatted(CRIADA, EVS));

		// Mesmo D: nada é reaplicado e a viagem criada continua, com o histórico.
		MigrateResult mesmoDia = migrar(url, "2026-10-06");
		assertThat(mesmoDia.migrationsExecuted).isZero();
		assertThat(contar(url, HML, "select count(*) from movia.viagem where id = '" + CRIADA + "'")).isEqualTo(1);
		assertThat(contar(url, HML, "select count(*) from movia.historico where registro_id = '" + CRIADA + "'"))
			.isEqualTo(1);

		// D = 07/10: a demonstração recomeça, a criada some com o histórico e a alteração da escala, sem falhar.
		MigrateResult diaNovo = migrar(url, "2026-10-07");
		assertThat(diaNovo.success).isTrue();
		assertThat(contar(url, HML, "select count(*) from movia.viagem where id = '" + CRIADA + "'")).isZero();
		assertThat(contar(url, HML, "select count(*) from movia.historico where registro_id = '" + CRIADA + "'"))
			.isZero();
		assertThat(contar(url, HML, "select count(*) from movia.escala_alteracao where viagem_id = '" + CRIADA + "'"))
			.isZero();
		assertThat(contar(url, HML, "select count(*) from movia.viagem where criada_por is not null")).isZero();
		assertThat(contar(url, HML, "select count(*) from movia.viagem where data = '2026-10-07'")).isEqualTo(53);
		assertThat(contar(url, EVS, "select count(*) from movia.historico where registro_id = '" + CRIADA + "'"))
			.isEqualTo(1);
	}

	// --- apoio ---

	private static MigrateResult migrar(String url, String dia) {
		return Flyway.configure()
			.dataSource(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO)
			.schemas("movia")
			.defaultSchema("movia")
			.createSchemas(false)
			.locations("classpath:db/migration", "classpath:db/teste", "classpath:db/seed-local")
			.placeholders(Map.of("papelApp", PostgresDeTeste.PAPEL_APP, "senhaSeed", BancoComOSeed.SENHA_DO_SEED,
					DiaDaMassa.PLACEHOLDER, dia))
			.load()
			.migrate();
	}

	private static void executar(String url, String empresa, String sql) throws SQLException {
		try (Connection c = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
				Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			st.execute(sql);
			c.commit();
		}
	}

	private static int contar(String url, String empresa, String sql) throws SQLException {
		try (Connection c = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
				Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			try (ResultSet rs = st.executeQuery(sql)) {
				assertThat(rs.next()).isTrue();
				int valor = rs.getInt(1);
				c.rollback();
				return valor;
			}
		}
	}

}
