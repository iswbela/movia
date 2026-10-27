package br.com.movia;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.Map;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.output.MigrateResult;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 018b, RN-18 a RN-20: os seeds com datas relativas a D só são reaplicados quando o conteúdo
 * muda ou quando D muda (o placeholder {@code diaDaMassa}). O Flyway roda como na subida do backend,
 * com o papel dono e o isolamento ligado; as "ações da tela" são feitas com SQL no contexto da HML.
 */
class SeedDoDiaTest {

	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	/** A 053 de D (extra da Atlas Log) e a 001 de D+1: o id da massa vem do deslocamento em relação a D. */
	static final String V053 = "b451c070-9a83-5fa0-9daa-f92c931933c2";
	static final String V052 = "f61804ad-b542-5b79-b835-5ddfe71943c7";
	static final String V001_AMANHA = "43045a48-97d4-5103-95a1-2faf0b306785";
	static final List<String> SEEDS_DO_DIA = List.of("empresas ficticias contratos contas",
			"motoristas ficticios ausencias", "motoristas ficticios documentos", "veiculos ficticios documentos",
			"veiculos ficticios manutencao", "viagens ficticias",
			"viagens ficticias fadiga", "viagens ficticias medicoes", "viagens ficticias ocorrencias", "viagens ficticias pendencias",
			"viagens ficticias rentabilidade");

	@TempDir
	Path pastaDosSeeds;

	@Test
	void ca17_ca18_mesmoDiaNaoReaplica_diaNovoRecomecaADemonstracaoSoNasViagensDaMassa() throws Exception {
		String url = BancoComOSeed.criar("movia_seed_do_dia");
		migrar(url, "2026-10-06", "classpath:db/seed-local");

		// As ações feitas na tela no dia 06/10: a 053 cancelada, a 001 de 07/10 excluída, com o histórico; um
		// ônibus alterado na HML e uma entrada no histórico de outra empresa.
		executar(url, HML, """
				update movia.viagem set status = 'cancelada', motivo = 'Cliente cancelou' where id = '%1$s';
				update movia.viagem set excluida_em = now(), excluida_por = 'Sr. Lessa', motivo_exclusao = 'Criada por engano'
				 where id = '%2$s';
				insert into movia.historico (id, empresa_id, ocorrido_em, autor_tipo, autor_nome, entidade, registro_id,
				                             operacao, motivo)
				values (gen_random_uuid(), '%3$s', now(), 'usuario', 'Sr. Lessa', 'viagem', '%1$s', 'cancelamento',
				        'Cliente cancelou'),
				       (gen_random_uuid(), '%3$s', now(), 'usuario', 'Sr. Lessa', 'viagem', '%2$s', 'exclusao',
				        'Criada por engano'),
				       (gen_random_uuid(), '%3$s', now(), 'usuario', 'Sr. Lessa', 'veiculo', gen_random_uuid(), 'alteracao',
				        null);
				""".formatted(V053, V001_AMANHA, HML));
		executar(url, EVS, """
				insert into movia.historico (id, empresa_id, ocorrido_em, autor_tipo, autor_nome, entidade, registro_id,
				                             operacao)
				values (gen_random_uuid(), '%2$s', now(), 'usuario', 'Equipe Movia', 'viagem', '%1$s', 'alteracao');
				""".formatted(V053, EVS));
		int linhasDoFlyway = contar(url, null, "select count(*) from movia.flyway_schema_history");

		// CA-17: mesmo D, nenhum seed reaplicado, e o que foi feito continua lá.
		MigrateResult mesmoDia = migrar(url, "2026-10-06", "classpath:db/seed-local");
		assertThat(mesmoDia.migrationsExecuted).isZero();
		assertThat(contar(url, null, "select count(*) from movia.flyway_schema_history")).isEqualTo(linhasDoFlyway);
		assertThat(texto(url, HML, "select status from movia.viagem where id = '" + V053 + "'")).isEqualTo("cancelada");
		assertThat(contar(url, HML, "select count(*) from movia.viagem where id = '" + V001_AMANHA
				+ "' and excluida_em is not null")).isEqualTo(1);
		assertThat(contar(url, HML, "select count(*) from movia.historico where entidade = 'viagem'")).isEqualTo(2);

		// CA-18: D = 07/10, os seeds do dia (com o aviso do 1009, 016c, e os documentos) são reaplicados e a demonstração recomeça.
		MigrateResult diaNovo = migrar(url, "2026-10-07", "classpath:db/seed-local");
		assertThat(diaNovo.migrations).extracting(m -> m.description)
			.containsExactlyInAnyOrderElementsOf(SEEDS_DO_DIA);
		assertThat(texto(url, HML, "select status || ' ' || data from movia.viagem where id = '" + V053 + "'"))
			.isEqualTo("programada 2026-10-07");
		assertThat(texto(url, HML, "select coalesce(motivo, '—') from movia.viagem where id = '" + V053 + "'"))
			.isEqualTo("—");
		assertThat(texto(url, HML, "select data || ' ' || numero || ' ' || (excluida_em is null) from movia.viagem"
				+ " where id = '" + V001_AMANHA + "'")).isEqualTo("2026-10-08 1 true");
		assertThat(contar(url, HML, "select count(*) from movia.historico where entidade = 'viagem'")).isZero();
		assertThat(contar(url, HML, "select count(*) from movia.historico where entidade = 'veiculo'")).isEqualTo(1);
		assertThat(contar(url, EVS, "select count(*) from movia.historico where entidade = 'viagem'")).isEqualTo(1);
		assertThat(contar(url, HML, "select count(*) from movia.medicao_falha")).isEqualTo(18);
		assertThat(contar(url, HML, """
				select count(*) from movia.medicao_falha f join movia.viagem v on v.id = f.viagem_id
				 where v.excluida_em is null""")).isEqualTo(18);
		assertThat(contar(url, HML, "select count(*) from movia.viagem where data = '2026-10-07'")).isEqualTo(53);
	}

	@Test
	void ca19_mesmoDiaComOSeedDasViagensRegerado_soEleEReaplicado_semErroDeNumeroRepetido() throws Exception {
		String url = BancoComOSeed.criar("movia_seed_massa_nova");
		copiarSeeds();
		migrar(url, "2026-10-06", "filesystem:" + pastaDosSeeds);

		// "Outra massa": a 052 e a 053 de hoje trocam de número.
		Path viagens = pastaDosSeeds.resolve("R__viagens_ficticias.sql");
		String seed = Files.readString(viagens, StandardCharsets.UTF_8)
			.replace("'" + V052 + "'::uuid, 52::smallint", "'" + V052 + "'::uuid, 99::smallint")
			.replace("'" + V053 + "'::uuid, 53::smallint", "'" + V053 + "'::uuid, 52::smallint")
			.replace("'" + V052 + "'::uuid, 99::smallint", "'" + V052 + "'::uuid, 53::smallint");
		Files.writeString(viagens, seed, StandardCharsets.UTF_8);

		MigrateResult depois = migrar(url, "2026-10-06", "filesystem:" + pastaDosSeeds);

		assertThat(depois.migrations).extracting(m -> m.description).containsExactly("viagens ficticias");
		assertThat(contar(url, HML, "select numero from movia.viagem where id = '" + V053 + "'")).isEqualTo(52);
		assertThat(contar(url, HML, "select numero from movia.viagem where id = '" + V052 + "'")).isEqualTo(53);
	}

	// --- apoio ---

	private static MigrateResult migrar(String url, String dia, String seeds) {
		return Flyway.configure()
			.dataSource(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO)
			.schemas("movia")
			.defaultSchema("movia")
			.createSchemas(false)
			.locations("classpath:db/migration", "classpath:db/teste", seeds)
			.placeholders(Map.of("papelApp", PostgresDeTeste.PAPEL_APP, "senhaSeed", BancoComOSeed.SENHA_DO_SEED,
					DiaDaMassa.PLACEHOLDER, dia))
			.load()
			.migrate();
	}

	private void copiarSeeds() throws IOException {
		for (Resource r : new PathMatchingResourcePatternResolver().getResources("classpath:db/seed-local/*.sql")) {
			try (InputStream in = r.getInputStream()) {
				Files.copy(in, pastaDosSeeds.resolve(r.getFilename()));
			}
		}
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
		return Integer.parseInt(texto(url, empresa, sql));
	}

	private static String texto(String url, String empresa, String sql) throws SQLException {
		try (Connection c = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
				Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			if (empresa != null) {
				st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			}
			try (ResultSet rs = st.executeQuery(sql)) {
				assertThat(rs.next()).isTrue();
				String valor = rs.getString(1);
				c.rollback();
				return valor;
			}
		}
	}

}
