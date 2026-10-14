package br.com.movia.financeiro.internal;

import static br.com.movia.financeiro.internal.FinanceiroComOSeedTest.corpo;
import static br.com.movia.financeiro.internal.FinanceiroComOSeedTest.numero;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import tools.jackson.databind.json.JsonMapper;
import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;
import br.com.movia.teste.RelogioDeTeste;

/**
 * Demanda 030d com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o relógio
 * às 06:41 em São Paulo. Antes de cada teste, o seed das contas é reaplicado com o papel dono, no contexto da
 * IML: ele apaga as cobranças e as linhas delas no histórico (RN-14).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(CobrancaComOSeedTest.ComRelogio.class)
class CobrancaComOSeedTest {

	static final Instant DEMO = RelogioDeTeste.brasilia(2026, 10, 6, 6, 41, 0);
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String CORDIAL = """
			Bom dia, Diego! Tudo bem?
			A NF 1.282, da medição de agosto (R$ 24.200,00), venceu em 30/09 e ainda não consta como paga aqui. \
			Consegue me passar a previsão de pagamento? Se já foi paga, me envie o comprovante, por favor.
			Obrigado!
			Sr. Lessa — Irmãos Lessa""";
	static final Relogio RELOGIO = new Relogio(new AtomicReference<>(DEMO), ZoneId.of("America/Sao_Paulo"));

	/** Relógio que o teste ajusta e que aceita {@code withZone} (os contratos pedem o relógio em São Paulo). */
	record Relogio(AtomicReference<Instant> agora, ZoneId zona) {

		void ajustar(Instant instante) {
			agora.set(instante);
		}

		Clock comoClock() {
			Relogio r = this;
			return new Clock() {

				@Override
				public ZoneId getZone() {
					return r.zona();
				}

				@Override
				public Clock withZone(ZoneId z) {
					return new Relogio(r.agora(), z).comoClock();
				}

				@Override
				public Instant instant() {
					return r.agora().get();
				}

			};
		}

	}

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return RELOGIO.comoClock();
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_financeiro_cobranca_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeEach
	void massaOriginal() throws Exception {
		RELOGIO.ajustar(DEMO);
		reaplicarOSeedDasContas();
	}

	// --- CA-1 e CA-2: "De onde vem" ---

	@Test
	void ca1_aGavetaDaNf1282_contratoMedicaoDeAgostoForaDoSistemaESetembroMedido() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String painel = painel(diretor);
		assertThat(JsonPath.<List<String>>read(painel,
				"$.clientes[?(@.nome == 'Atlas Log — Centro de Distribuição')].contatoTelefone"))
			.containsExactly("(31) 90000-0404");

		String json = corpo(gaveta(diretor, id(painel, "CR-1282")));
		Map<String, Object> contrato = JsonPath.read(json, "$.contrato");
		assertThat(contrato).containsEntry("numero", "CT-2025-009")
			.containsEntry("modelo", "fixo_mensal_por_veiculo")
			.containsEntry("objeto", "Transporte do turno administrativo — segunda a sexta")
			.containsEntry("vigenciaInicio", "2025-11-01")
			.containsEntry("vigenciaFim", "2027-10-31");
		assertThat((String) JsonPath.read(json, "$.competencia")).isEqualTo("2026-08");
		assertThat((Object) JsonPath.read(json, "$.medicao")).isNull();
		// "Os registros de viagens começam em setembro/2026".
		assertThat((String) JsonPath.read(json, "$.viagensDesde")).startsWith("2026-09-");
		// "Setembro medido: R$ 24.580", sem "(ainda sem nota)".
		assertThat((String) JsonPath.read(json, "$.mesAnterior.competencia")).isEqualTo("2026-09");
		assertThat(numero(JsonPath.read(json, "$.mesAnterior.valor"))).isEqualByComparingTo("24580");
		assertThat((Boolean) JsonPath.read(json, "$.mesAnterior.faturada")).isTrue();
	}

	@Test
	void ca2_nf1284ComAMedicaoDeSetembro_nf1276DeJulho_eACp0906SemContrato() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String painel = painel(diretor);

		String nf1284 = corpo(gaveta(diretor, id(painel, "CR-1284")));
		Map<String, Object> medicao = JsonPath.read(nf1284, "$.medicao");
		assertThat(medicao).containsEntry("competencia", "2026-09")
			.containsEntry("status", "faturada")
			.containsEntry("previstas", 84)
			.containsEntry("realizadas", 84)
			.containsEntry("extras", 1)
			.containsEntry("kmEmLinha", 1488);
		assertThat(numero(medicao.get("pontualidade"))).isEqualByComparingTo("100.0");

		String nf1276 = corpo(gaveta(diretor, id(painel, "CR-1276")));
		assertThat((String) JsonPath.read(nf1276, "$.competencia")).isEqualTo("2026-07");
		assertThat((Object) JsonPath.read(nf1276, "$.medicao")).isNull();
		assertThat((String) JsonPath.read(nf1276, "$.contrato.numero")).isEqualTo("CT-2024-007");
		// "Setembro medido: R$ 233.020 (ainda sem nota)".
		assertThat(numero(JsonPath.read(nf1276, "$.mesAnterior.valor"))).isEqualByComparingTo("233020");
		assertThat((Boolean) JsonPath.read(nf1276, "$.mesAnterior.faturada")).isFalse();

		String cp0906 = corpo(gaveta(diretor, id(painel, "CP-0906")));
		assertThat((Object) JsonPath.read(cp0906, "$.contrato")).isNull();
		assertThat((Object) JsonPath.read(cp0906, "$.competencia")).isNull();

		assertThat((String) JsonPath.read(corpo(gaveta(diretor, id(painel, "CR-1283"))), "$.contrato.numero"))
			.isEqualTo("CT-2026-001");
	}

	// --- CA-4 a CA-7 e CA-10: a cobrança ---

	@Test
	void ca4_ca7_aCobrancaCordialFicaRegistradaNaNota_eNoHistoricoSemOTexto() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String nf1282 = id(painel(diretor), "CR-1282");

		String cobranca = corpo(cobrar(diretor, nf1282, "cordial", CORDIAL));
		assertThat((Map<String, Object>) JsonPath.read(cobranca, "$")).containsEntry("dia", "2026-10-06")
			.containsEntry("hora", "06:41")
			.containsEntry("autor", "Sr. Lessa")
			.containsEntry("tom", "cordial")
			.containsEntry("contato", "Diego Furtado");

		Map<String, String> registro = umaLinha("""
				select r.numero, c.contato_nome, c.contato_telefone, c.tom, c.texto, c.autor_nome, c.dia::text as dia,
				       to_char(c.cobrada_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando
				  from movia.conta_cobranca c join movia.conta_receber r on r.id = c.conta_receber_id""");
		assertThat(registro).containsEntry("numero", "CR-1282")
			.containsEntry("contato_nome", "Diego Furtado")
			.containsEntry("contato_telefone", "(31) 90000-0404")
			.containsEntry("tom", "cordial")
			.containsEntry("texto", CORDIAL)
			.containsEntry("autor_nome", "Sr. Lessa")
			.containsEntry("quando", "06/10/2026 06:41");

		// Recarregar a página: a última cobrança vem no painel.
		Map<String, Object> ultima = ultimaCobranca(painel(entrar(DIRETOR)), "CR-1282");
		assertThat(ultima).containsEntry("dia", "2026-10-06")
			.containsEntry("hora", "06:41")
			.containsEntry("tom", "cordial")
			.containsEntry("contato", "Diego Furtado");

		// CA-7: uma linha no histórico da empresa, sem o texto da mensagem.
		Map<String, String> historico = umaLinha("""
				select autor_nome, operacao, detalhe::text as detalhe,
				       to_char(ocorrido_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') as quando,
				       (select count(*) from movia.historico where entidade = 'conta_cobranca')::text as linhas
				  from movia.historico where entidade = 'conta_cobranca'""");
		assertThat(historico).containsEntry("autor_nome", "Sr. Lessa")
			.containsEntry("operacao", "criacao")
			.containsEntry("linhas", "1");
		// O histórico marca a hora do servidor (003), não o relógio do teste; a da cobrança é a do registro.
		assertThat(historico.get("quando")).isNotNull();
		@SuppressWarnings("unchecked")
		Map<String, Object> detalhe = JsonMapper.builder().build().readValue(historico.get("detalhe"), Map.class);
		assertThat(detalhe).containsEntry("acao", "cobranca_enviada")
			.containsEntry("conta", "CR-1282")
			.containsEntry("contato", "Diego Furtado")
			.containsEntry("tom", "cordial");
		assertThat(historico.get("detalhe")).doesNotContain("Bom dia", "previsão", "Irmãos Lessa");
	}

	@Test
	void ca5_segundaCobrancaNoMesmoDia_eANf1279NaoVencida_respondem409_semRegistroNemHistorico() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String painel = painel(diretor);
		assertThat(cobrar(diretor, id(painel, "CR-1282"), "cordial", CORDIAL).getStatus()).isEqualTo(200);

		MockHttpServletResponse segunda = cobrar(diretor, id(painel, "CR-1282"), "direto", "Diego, bom dia.");
		assertThat(segunda.getStatus()).isEqualTo(409);
		assertThat(titulo(segunda)).isEqualTo("Esta nota já foi cobrada hoje.");
		MockHttpServletResponse nf1279 = cobrar(diretor, id(painel, "CR-1279"), "cordial", "Bom dia!");
		assertThat(nf1279.getStatus()).isEqualTo(409);
		assertThat(titulo(nf1279)).isEqualTo("Esta nota não está mais vencida.");

		assertThat(contar("select count(*) from movia.conta_cobranca")).isEqualTo(1);
		assertThat(contar("select count(*) from movia.historico where entidade = 'conta_cobranca'")).isEqualTo(1);
	}

	@Test
	void ca6_noOutroDia_aUltimaCobrancaContinua_eDaParaCobrarDeNovo() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String nf1282 = id(painel(diretor), "CR-1282");
		assertThat(cobrar(diretor, nf1282, "cordial", CORDIAL).getStatus()).isEqualTo(200);

		RELOGIO.ajustar(RelogioDeTeste.brasilia(2026, 10, 7, 8, 0, 0));
		ClienteDaApi noDia7 = entrar(DIRETOR);
		String painel = painel(noDia7);
		assertThat((String) JsonPath.read(painel, "$.hoje")).isEqualTo("2026-10-07");
		assertThat(ultimaCobranca(painel, "CR-1282")).containsEntry("dia", "2026-10-06")
			.containsEntry("hora", "06:41")
			.containsEntry("autor", "Sr. Lessa")
			.containsEntry("tom", "cordial");
		assertThat(cobrar(noDia7, nf1282, "direto", "Diego, bom dia.").getStatus()).isEqualTo(200);
		assertThat(ultimaCobranca(painel(noDia7), "CR-1282")).containsEntry("dia", "2026-10-07")
			.containsEntry("hora", "08:00")
			.containsEntry("tom", "direto");
	}

	@Test
	void ca8_administrativoEAdministradorAbremAGaveta_trafegoManutencaoEClienteRecebem403() throws Exception {
		String nf1282 = id(painel(entrar(DIRETOR)), "CR-1282");
		for (String email : List.of("patricia.moura@exemplo.com.br", "marcela.bastos@exemplo.com.br")) {
			assertThat(gaveta(entrar(email), nf1282).getStatus()).as(email).isEqualTo(200);
		}
		for (String email : List.of("julio.ramos@exemplo.com.br", "edson.pires@exemplo.com.br",
				"renata.duarte@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			assertThat(gaveta(api, nf1282).getStatus()).as(email).isEqualTo(403);
			assertThat(cobrar(api, nf1282, "cordial", CORDIAL).getStatus()).as(email).isEqualTo(403);
		}
		assertThat(contar("select count(*) from movia.conta_cobranca")).isZero();
	}

	@Test
	void ca10_oSeedReaplicadoApagaACobrancaEALinhaDoHistorico() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		assertThat(cobrar(diretor, id(painel(diretor), "CR-1282"), "cordial", CORDIAL).getStatus()).isEqualTo(200);
		assertThat(ultimaCobranca(painel(diretor), "CR-1282")).isNotNull();

		reaplicarOSeedDasContas();

		assertThat(ultimaCobranca(painel(diretor), "CR-1282")).isNull();
		assertThat(contar("select count(*) from movia.conta_cobranca")).isZero();
		assertThat(contar("select count(*) from movia.historico where entidade = 'conta_cobranca'")).isZero();
	}

	// --- apoio ---

	private void reaplicarOSeedDasContas() throws Exception {
		String seed;
		try (var arquivo = getClass().getResourceAsStream("/db/seed-local/R__empresas_ficticias_contratos_contas.sql")) {
			seed = new String(arquivo.readAllBytes(), StandardCharsets.UTF_8).replace("${diaDaMassa}",
					BancoComOSeed.DIA_DA_MASSA.toString());
		}
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute(seed);
			c.commit();
		}
	}

	private Connection dono() throws Exception {
		return DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

	/** Uma linha de uma consulta no contexto da IML, como o dono vê. */
	private Map<String, String> umaLinha(String sql) throws Exception {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			Map<String, String> linha = new LinkedHashMap<>();
			try (ResultSet rs = st.executeQuery(sql)) {
				assertThat(rs.next()).as(sql).isTrue();
				for (int i = 1; i <= rs.getMetaData().getColumnCount(); i++) {
					linha.put(rs.getMetaData().getColumnLabel(i), rs.getString(i));
				}
				assertThat(rs.next()).as("uma linha só: " + sql).isFalse();
			}
			c.commit();
			return linha;
		}
	}

	private long contar(String sql) throws Exception {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			try (ResultSet rs = st.executeQuery(sql)) {
				rs.next();
				long n = rs.getLong(1);
				c.commit();
				return n;
			}
		}
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private String painel(ClienteDaApi api) throws Exception {
		return corpo(mvc.perform(api.comSessao(get("/api/financeiro"))).andReturn().getResponse());
	}

	private MockHttpServletResponse gaveta(ClienteDaApi api, String conta) throws Exception {
		return mvc.perform(api.comSessao(get("/api/financeiro/contas/" + conta))).andReturn().getResponse();
	}

	private MockHttpServletResponse cobrar(ClienteDaApi api, String conta, String tom, String texto) throws Exception {
		String corpo = JsonMapper.builder().build().writeValueAsString(Map.of("tom", tom, "texto", texto));
		return mvc.perform(api.comSessao(post("/api/financeiro/contas/" + conta + "/cobrancas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	private static String id(String painel, String numero) {
		return JsonPath.<List<String>>read(painel, "$.contas[?(@.numero == '" + numero + "')].id").getFirst();
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> ultimaCobranca(String painel, String numero) {
		return JsonPath.<List<Map<String, Object>>>read(painel, "$.contas[?(@.numero == '" + numero + "')]")
			.getFirst()
			.get("ultimaCobranca") instanceof Map<?, ?> m ? (Map<String, Object>) m : null;
	}

	private static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.title");
	}

}
