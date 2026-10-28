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
 * CA-2 e RN-13: o seed do perfil local cria as 8 empresas, respeitando o RLS. Roda num banco
 * próprio, com a mesma configuração de Flyway do {@code application-local.yml}.
 */
class SeedLocalTest {

	static final String EQUIPE = "7b3e9d10-5a1c-4c2e-8f00-000000000006";
	static final String MARCELA = "7b3e9d10-5a1c-4c2e-8f00-000000000007";
	static final String IRMAOS_LESSA = "6f1c2a40-1e55-4a7a-9c1d-000000000008";

	/** Cria um banco vazio com o nome dado e aplica as migrações das pastas indicadas. */
	static String migrarBancoNovo(String nome, String... pastas) throws SQLException {
		PostgreSQLContainer pg = PostgresDeTeste.container();
		try (Connection admin = pg.createConnection(""); Statement st = admin.createStatement()) {
			st.execute("drop database if exists " + nome);
			st.execute("create database " + nome);
		}
		String url = pg.getJdbcUrl().replace("/movia", "/" + nome);
		try (Connection admin = DriverManager.getConnection(url, pg.getUsername(), pg.getPassword());
				Statement st = admin.createStatement()) {
			st.execute("create extension if not exists pgcrypto");
			st.execute("create schema movia authorization " + PostgresDeTeste.PAPEL_DONO);
			st.execute("revoke all on schema movia from public");
		}
		migrar(url, pastas);
		return url;
	}

	static void migrar(String url, String... pastas) {
		Flyway.configure()
			.dataSource(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO)
			.schemas("movia")
			.defaultSchema("movia")
			.createSchemas(false)
			.locations(pastas)
			.placeholders(java.util.Map.of("papelApp", PostgresDeTeste.PAPEL_APP, "senhaSeed", "senha-do-seed",
					DiaDaMassa.PLACEHOLDER, br.com.movia.teste.BancoComOSeed.DIA_DA_MASSA.toString()))
			.load()
			.migrate();
	}

	@Test
	void ca2_seedLocalCriaAsOitoEmpresas() throws SQLException {
		String url = migrarBancoNovo("movia_seed", "classpath:db/migration", "classpath:db/seed-local");

		List<String> codigos = new ArrayList<>();
		try (Connection app = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_APP, PostgresDeTeste.SENHA_APP);
				Statement st = app.createStatement();
				ResultSet rs = st.executeQuery("select codigo from movia.listar_empresas() where ativa")) {
			while (rs.next()) {
				codigos.add(rs.getString(1));
			}
		}
		assertThat(codigos).containsExactlyInAnyOrder("HML", "IML", "VIP", "EVS", "RQT", "FPC", "TLG", "CNV");

		// Demanda 002: usuários do seed, senha só como hash. Demanda 007: a equipe Movia entra nas 8
		// empresas pela marca de admin do sistema, sem vínculo.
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
			assertThat(equipe.getInt(1)).isEqualTo(8);
		}
		assertThat(vinculosAtivosDa(url, EQUIPE)).isEmpty();
		assertThat(ehAdminDoSistema(url, EQUIPE)).isTrue();
		assertThat(vinculosAtivosDa(url, MARCELA)).containsExactly("HML:administrador");

		// Demanda 005: os 18 veículos do JSON na Homologação, vistos no contexto dela.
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
		conferirDocumentos(url);
		conferirCrlv(url);
		conferirContratos(url);
		conferirLinhas(url);
		conferirPassageiros(url);
		conferirIrmaosLessaSemMassa(url);
	}

	/**
	 * A massa fictícia fica só na HML (Homologação): a IML (Irmãos Lessa) tem só o catálogo padrão de
	 * documentos, sem usuários, frota, cadastros nem movimento. O dono lê empresas e vínculos sem filtro, por
	 * isso o filtro explícito.
	 */
	private static void conferirIrmaosLessaSemMassa(String url) throws SQLException {
		try (Connection dono = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO)) {
			dono.setAutoCommit(false);
			try (Statement st = dono.createStatement()) {
				st.execute("select set_config('app.empresa_id', '" + IRMAOS_LESSA + "', true)");
				ResultSet empresa = st.executeQuery("select codigo, nome from movia.empresa where id = '" + IRMAOS_LESSA + "'");
				empresa.next();
				assertThat(empresa.getString(1) + " · " + empresa.getString(2)).isEqualTo("IML · Irmãos Lessa");
				for (String tabela : List.of("vinculo", "veiculo", "motorista", "documento", "ausencia_motorista", "cliente",
						"contrato", "linha", "passageiro", "garagem", "viagem", "ocorrencia", "ordem_servico", "pendencia",
						"medicao", "conta_receber", "conta_pagar", "rentabilidade_custo", "fadiga_evento")) {
					ResultSet r = st.executeQuery(
							"select count(*) from movia." + tabela + " where empresa_id = '" + IRMAOS_LESSA + "'");
					r.next();
					assertThat(r.getInt(1)).as(tabela).isZero();
				}
			}
			dono.rollback();
		}
	}

	/** CA-6 da 022: 821 passageiros na HML, todos com turno e ponto da própria linha; 113 na 102. */
	private static void conferirPassageiros(String url) throws SQLException {
		try (Connection app = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_APP, PostgresDeTeste.SENHA_APP)) {
			app.setAutoCommit(false);
			try (Statement st = app.createStatement()) {
				st.execute("select set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true)");
				ResultSet r = st.executeQuery("""
						select (select count(*) from movia.passageiro),
						       (select count(*) from movia.passageiro p
						          join movia.ponto_embarque pe on pe.id = p.ponto_id
						          join movia.linha l on l.id = p.linha_id
						          join movia.contrato_turno t on t.id = p.turno_id
						         where pe.linha_id <> p.linha_id or t.contrato_id <> l.contrato_id),
						       (select count(*) from movia.passageiro p join movia.linha l on l.id = p.linha_id
						         where l.codigo = '102')""");
				r.next();
				assertThat(r.getInt(1)).isEqualTo(821);
				assertThat(r.getInt(2)).isZero();
				assertThat(r.getInt(3)).isEqualTo(113);
			}
			app.rollback();
		}
	}

	/** CA-6 da 014b: 12 linhas, 50 pontos e 26 escalas padrão completas na HML. */
	private static void conferirLinhas(String url) throws SQLException {
		try (Connection app = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_APP, PostgresDeTeste.SENHA_APP)) {
			app.setAutoCommit(false);
			try (Statement st = app.createStatement()) {
				st.execute("select set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true)");
				ResultSet r = st.executeQuery("""
						select (select count(*) from movia.linha), (select count(*) from movia.ponto_embarque),
						       (select count(*) from movia.escala_padrao),
						       (select count(*) from movia.escala_padrao where veiculo_id is null or motorista_id is null),
						       (select string_agg(p.nome, ',' order by p.ordem) from movia.ponto_embarque p
						          join movia.linha l on l.id = p.linha_id where l.codigo = '101')""");
				r.next();
				assertThat(r.getInt(1)).isEqualTo(12);
				assertThat(r.getInt(2)).isEqualTo(50);
				assertThat(r.getInt(3)).isEqualTo(26);
				assertThat(r.getInt(4)).isZero();
				assertThat(r.getString(5)).startsWith("Praça do Eldorado,");

				// CA-15 da 014d: 52 horários (uma ida e uma volta por turno), os dias pelos dias de operação do
				// contrato, "Vale de" igual ao início do contrato, todas ativas; a 101 com os horários da RN-23.
				ResultSet m = st.executeQuery("""
						select (select count(*) from movia.linha_horario),
						       (select count(*) from movia.linha where ativa),
						       (select count(*) from movia.linha l join movia.contrato c on c.id = l.contrato_id
						         where l.vale_de = c.vigencia_inicio and l.vale_ate is null),
						       (select count(*) from movia.linha_horario h join movia.linha l on l.id = h.linha_id
						          join movia.contrato c on c.id = l.contrato_id
						         where h.dias <> case c.dias_operacao when 'todos os dias' then 127
						                              when 'segunda a sábado' then 63 else 31 end),
						       (select string_agg(t.codigo || ' ' || h.sentido || ' ' || to_char(h.saida, 'HH24:MI'), ', '
						                          order by t.ordem, h.sentido)
						          from movia.linha_horario h join movia.linha l on l.id = h.linha_id
						          join movia.contrato_turno t on t.id = h.turno_id where l.codigo = '101')""");
				m.next();
				assertThat(m.getInt(1)).isEqualTo(52);
				assertThat(m.getInt(2)).isEqualTo(12);
				assertThat(m.getInt(3)).isEqualTo(12);
				assertThat(m.getInt(4)).isZero();
				assertThat(m.getString(5))
					.isEqualTo("A ida 04:35, A volta 14:05, B ida 12:35, B volta 22:05, C ida 20:35, C volta 06:05");
			}
			app.rollback();
		}
	}

	/** CA-6 da 014a: 5 clientes, 5 contratos e 10 turnos da massa na HML. */
	private static void conferirContratos(String url) throws SQLException {
		try (Connection app = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_APP, PostgresDeTeste.SENHA_APP)) {
			app.setAutoCommit(false);
			try (Statement st = app.createStatement()) {
				st.execute("select set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true)");
				ResultSet r = st.executeQuery("""
						select (select count(*) from movia.cliente), (select count(*) from movia.contrato),
						       (select count(*) from movia.contrato_turno),
						       (select string_agg(codigo, ',' order by ordem) from movia.contrato_turno t
						          join movia.contrato c on c.id = t.contrato_id where c.numero = 'CT-2024-007')""");
				r.next();
				assertThat(r.getInt(1)).isEqualTo(5);
				assertThat(r.getInt(2)).isEqualTo(5);
				assertThat(r.getInt(3)).isEqualTo(10);
				assertThat(r.getString(4)).isEqualTo("A,B,C");
				// 014c CA-1: os veículos contratados (4 ônibus; 1 micro e 1 van), os dias da semana e os tipos aceitos.
				ResultSet v = st.executeQuery("""
						select string_agg(c.numero || ':' || v.tipo || 'x' || v.quantidade || '=' || v.valor_mensal, ','
						                  order by c.numero, v.ordem),
						       (select string_agg(numero || ':' || array_to_string(dias_semana, '') || ':'
						                          || array_to_string(tipos_aceitos, '+'), ',' order by numero)
						          from movia.contrato)
						  from movia.contrato_veiculo v join movia.contrato c on c.id = v.contrato_id""");
				v.next();
				assertThat(v.getString(1))
					.isEqualTo("CT-2024-007:onibusx4=58500.00,CT-2025-009:microx1=13800.00,CT-2025-009:vanx1=10400.00");
				assertThat(v.getString(2)).isEqualTo("CT-2023-011:12345:onibus,CT-2024-007:1234567:onibus,"
						+ "CT-2025-002:123456:micro,CT-2025-009:12345:micro+van,CT-2026-001:1234567:van");
			}
			app.rollback();
		}
	}

	/**
	 * CA-20 da 011c: os 18 veículos da HML com RENAVAM (11 dígitos, verificador válido) e chassi
	 * (17 caracteres, sem I, O e Q) fictícios, sem repetição; o 1009 com os valores da demanda.
	 */
	private static void conferirCrlv(String url) throws SQLException {
		try (Connection app = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_APP, PostgresDeTeste.SENHA_APP)) {
			app.setAutoCommit(false);
			try (Statement st = app.createStatement()) {
				st.execute("select set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true)");
				ResultSet r = st.executeQuery("select prefixo, renavam, chassi from movia.veiculo order by prefixo");
				java.util.Set<String> renavams = new java.util.HashSet<>();
				java.util.Set<String> chassis = new java.util.HashSet<>();
				int total = 0;
				while (r.next()) {
					total++;
					String renavam = r.getString(2);
					String chassi = r.getString(3);
					assertThat(renavamValido(renavam)).as(renavam).isTrue();
					assertThat(chassi).matches("[A-HJ-NPR-Z0-9]{17}");
					renavams.add(renavam);
					chassis.add(chassi);
					if ("1009".equals(r.getString(1))) {
						assertThat(renavam).isEqualTo("00000010090");
						assertThat(chassi).isEqualTo("9MVSEED0000001009");
					}
				}
				assertThat(total).isEqualTo(18);
				assertThat(renavams).hasSize(18);
				assertThat(chassis).hasSize(18);
			}
			app.rollback();
		}
	}

	/** Verificador do RENAVAM (cálculo padrão), como em RegrasDoCrlv. */
	private static boolean renavamValido(String onze) {
		if (onze == null || !onze.matches("[0-9]{11}")) {
			return false;
		}
		int[] pesos = { 3, 2, 9, 8, 7, 6, 5, 4, 3, 2 };
		int soma = 0;
		for (int i = 0; i < 10; i++) {
			soma += (onze.charAt(i) - '0') * pesos[i];
		}
		int resto = (soma * 10) % 11;
		return onze.charAt(10) - '0' == (resto == 10 ? 0 : resto);
	}

	/**
	 * Demanda 011a: catálogo padrão em todas as empresas (CA-1) e os 72 documentos dos veículos da
	 * HML, sem arquivo, com a situação da massa no relógio da demo (CA-27). Demanda 011b: os 93
	 * documentos dos motoristas, 3 por motorista, com o exame de Rogério Campos vencido (CA-18).
	 */
	private static void conferirDocumentos(String url) throws SQLException {
		try (Connection app = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_APP, PostgresDeTeste.SENHA_APP)) {
			app.setAutoCommit(false);
			try (Statement st = app.createStatement()) {
				for (String empresa : List.of("6f1c2a40-1e55-4a7a-9c1d-000000000001", "6f1c2a40-1e55-4a7a-9c1d-000000000003")) {
					st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
					ResultSet catalogo = st.executeQuery("""
							select count(*) filter (where dono_tipo = 'veiculo'), count(*) filter (where dono_tipo = 'motorista'),
							       (select critico_dias || '/' || atencao_dias from movia.faixa_severidade)
							  from movia.tipo_documento""");
					catalogo.next();
					assertThat(catalogo.getInt(1)).as(empresa).isEqualTo(4);
					assertThat(catalogo.getInt(2)).as(empresa).isEqualTo(3);
					assertThat(catalogo.getString(3)).as(empresa).isEqualTo("15/30");
				}
				st.execute("select set_config('app.empresa_id', '6f1c2a40-1e55-4a7a-9c1d-000000000001', true)");
				ResultSet docs = st.executeQuery("""
						select count(*), count(*) filter (where arquivo_chave is not null),
						       count(distinct dono_id),
						       count(*) filter (where validade < date '2026-10-06'),
						       count(*) filter (where validade - date '2026-10-06' between 0 and 15),
						       count(*) filter (where validade - date '2026-10-06' between 16 and 30),
						       count(*) filter (where validade - date '2026-10-06' > 30)
						  from movia.documento where atual and dono_tipo = 'veiculo'""");
				docs.next();
				assertThat(docs.getInt(1)).isEqualTo(72);
				assertThat(docs.getInt(2)).isZero();
				assertThat(docs.getInt(3)).isEqualTo(18);
				assertThat(docs.getInt(4)).isEqualTo(1);
				assertThat(docs.getInt(5)).isEqualTo(1);
				assertThat(docs.getInt(6)).isEqualTo(2);
				assertThat(docs.getInt(7)).isEqualTo(68);

				ResultSet mot = st.executeQuery("""
						select count(*), count(*) filter (where d.arquivo_chave is not null),
						       count(distinct d.dono_id),
						       count(*) filter (where d.validade < date '2026-10-06'),
						       count(*) filter (where d.validade - date '2026-10-06' between 0 and 15),
						       count(*) filter (where d.validade - date '2026-10-06' between 16 and 30),
						       count(*) filter (where d.validade - date '2026-10-06' > 30),
						       string_agg(t.nome, ',') filter (where d.validade < date '2026-10-06'),
						       count(distinct d.dono_id || '/' || d.tipo_id)
						  from movia.documento d join movia.tipo_documento t on t.id = d.tipo_id
						 where d.atual and d.dono_tipo = 'motorista'""");
				mot.next();
				assertThat(mot.getInt(1)).isEqualTo(93);
				assertThat(mot.getInt(2)).isZero();
				assertThat(mot.getInt(3)).isEqualTo(31);
				assertThat(mot.getInt(4)).isEqualTo(1);
				assertThat(mot.getInt(5)).isEqualTo(1);
				assertThat(mot.getInt(6)).isEqualTo(1);
				assertThat(mot.getInt(7)).isEqualTo(90);
				assertThat(mot.getString(8)).isEqualTo("Exame toxicológico");
				assertThat(mot.getInt(9)).isEqualTo(93);
				// O vencido é de Rogério Campos (mot_009).
				ResultSet rogerio = st.executeQuery("""
						select m.nome from movia.documento d join movia.motorista m on m.id = d.dono_id
						 where d.atual and d.dono_tipo = 'motorista' and d.validade < date '2026-10-06'""");
				rogerio.next();
				assertThat(rogerio.getString(1)).isEqualTo("Rogério Campos");
			}
			app.rollback();
		}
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
				// 051a (CA-10): todo motorista da massa tem o cargo Motorista, e a HML tem os dois padrão.
				ResultSet cargos = st.executeQuery("""
						select (select count(*) from movia.motorista m join movia.cargo c on c.id = m.cargo_id
						         where c.padrao = 'motorista'),
						       (select string_agg(nome, ',' order by padrao desc) from movia.cargo)""");
				cargos.next();
				assertThat(cargos.getInt(1)).isEqualTo(31);
				assertThat(cargos.getString(2)).isEqualTo("Motorista,Mecânico");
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

	/**
	 * CA-14 da 007: num banco que já tinha o seed da 002, os vínculos administrador da equipe Movia
	 * ficam inativos quando o seed novo roda.
	 */
	@Test
	void ca14_seedNovoInativaOsVinculosAntigosDaEquipeMovia() throws SQLException {
		String url = migrarBancoNovo("movia_seed_antigo", "classpath:db/migration", "classpath:db/seed-local");
		try (Connection dono = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
				Statement st = dono.createStatement()) {
			dono.setAutoCommit(false);
			// Como o seed da 002 deixava: vínculo administrador ativo em cada empresa.
			for (String empresa : List.of("6f1c2a40-1e55-4a7a-9c1d-000000000001", "6f1c2a40-1e55-4a7a-9c1d-000000000003")) {
				st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
				st.execute("with v as (insert into movia.vinculo (id, empresa_id, usuario_id) values (gen_random_uuid(), '"
						+ empresa + "', '" + EQUIPE + "') returning id, empresa_id) "
						+ "insert into movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id) select v.empresa_id, v.id, p.id "
						+ "from v join movia.perfil p on p.empresa_id = v.empresa_id and p.codigo = 'administrador'");
			}
			st.execute("delete from movia.flyway_schema_history where script = 'R__usuarios_ficticios.sql'");
			dono.commit();
		}
		assertThat(vinculosAtivosDa(url, EQUIPE)).hasSize(2);

		migrar(url, "classpath:db/migration", "classpath:db/seed-local");

		assertThat(vinculosAtivosDa(url, EQUIPE)).isEmpty();
		assertThat(ehAdminDoSistema(url, EQUIPE)).isTrue();
	}

	/** CA-4 da 007: com uma única empresa ativa, o admin do sistema tem só ela para escolher. */
	@Test
	void ca4_comUmaEmpresaSoOAdminDoSistemaTemSoEla() throws SQLException {
		String url = migrarBancoNovo("movia_uma_empresa", "classpath:db/migration");
		try (Connection dono = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
				Statement st = dono.createStatement()) {
			dono.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '11111111-1111-1111-1111-111111111111', true)");
			st.execute("insert into movia.empresa (id, codigo, nome) values ('11111111-1111-1111-1111-111111111111', 'UNI', 'Única')");
			st.execute("select set_config('app.empresa_id', '22222222-2222-2222-2222-222222222222', true)");
			st.execute("insert into movia.empresa (id, codigo, nome, ativa) values ('22222222-2222-2222-2222-222222222222', 'INA', 'Inativa', false)");
			st.execute("insert into movia.usuario (id, nome, email, senha_hash, admin_sistema) values ('"
					+ EQUIPE + "', 'Equipe Movia', 'equipe@exemplo.com.br', 'x', true)");
			dono.commit();
		}
		try (Connection app = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_APP, PostgresDeTeste.SENHA_APP);
				Statement st = app.createStatement();
				ResultSet rs = st.executeQuery("select codigo from movia.empresas_do_usuario('" + EQUIPE + "')")) {
			assertThat(rs.next()).isTrue();
			// Os perfis vêm à parte, já na empresa escolhida (050a); o admin do sistema tem as permissões do Administrador.
			assertThat(rs.getString(1)).isEqualTo("UNI");
			assertThat(rs.next()).isFalse();
		}
	}

	static List<String> vinculosAtivosDa(String url, String usuario) throws SQLException {
		List<String> vinculos = new ArrayList<>();
		try (Connection dono = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
				Statement st = dono.createStatement();
				ResultSet rs = st.executeQuery("""
						select e.codigo, (select string_agg(p.codigo, ',') from movia.vinculo_perfil vp
						                   join movia.perfil p on p.id = vp.perfil_id where vp.vinculo_id = v.id)
						  from movia.vinculo v join movia.listar_empresas() e on e.id = v.empresa_id
						 where v.usuario_id = '%s' and v.ativo order by e.codigo""".formatted(usuario))) {
			while (rs.next()) {
				vinculos.add(rs.getString(1) + ":" + rs.getString(2));
			}
		}
		return vinculos;
	}

	static boolean ehAdminDoSistema(String url, String usuario) throws SQLException {
		try (Connection dono = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
				Statement st = dono.createStatement();
				ResultSet rs = st.executeQuery("select admin_sistema from movia.usuario where id = '" + usuario + "'")) {
			rs.next();
			return rs.getBoolean(1);
		}
	}

}
