package br.com.movia.ponto.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.io.InputStream;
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
import java.util.UUID;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import jakarta.servlet.http.Cookie;
import tools.jackson.databind.json.JsonMapper;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 047c com a massa da HML (seed do perfil local, isolamento ligado, D = 06/10/2026, relógio às 06:40) e o AFD
 * fictício de setembro ({@code scripts/gerar_afd_ficticio.py}), com os casos das infrações: descanso curto de 9:50
 * (Paulo Barbosa, 30/09, nos últimos 7 dias), intervalo curto (Márcio Costa, 07/09) e extra de 2:30 (Ronaldo
 * Cavalcante, 07/09). A direção contínua sai das viagens, que o AFD não cria: o teste acrescenta três viagens
 * realizadas encadeadas ao Márcio em 12/09. Os testes rodam pelo nome: a importação (a00) vem antes do resto, e o
 * ajuste que desfaz o descanso curto (ca07) depois dos Alertas (ca06).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(InfracoesDoPontoComOSeedTest.ComRelogio.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.MethodName.class)
class InfracoesDoPontoComOSeedTest {

	static final String HML = PontoComOSeedTest.HML;
	static final String EVS = PontoComOSeedTest.EVS;
	static final String SETEMBRO = PontoComOSeedTest.SETEMBRO;
	/** 06/10/2026, 06:40 em São Paulo: os últimos 7 dias vão de 30/09 a 06/10. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String DESCANSO_DO_PAULO = "Descansou só 9:50 nas 24 horas antes da entrada das 07:10 (das 21:20 de "
			+ "29/09 às 07:10). Mínimo: 11:00.";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_ponto_infracoes_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	final JsonMapper json = JsonMapper.builder().build();

	ClienteDaApi patricia;

	@BeforeAll
	void entrar() throws Exception {
		patricia = entrar(PontoComOSeedTest.ADMINISTRATIVO);
	}

	@Test
	void a00_importaOAfdDeSetembro_eAsViagensEncadeadas() throws Exception {
		byte[] afd;
		try (InputStream in = getClass().getResourceAsStream("/ponto/AFD-ficticio-setembro.txt")) {
			afd = in.readAllBytes();
		}
		MockHttpServletResponse r = mvc.perform(multipart("/api/ponto/importacoes")
			.file(new MockMultipartFile("arquivo", "AFD.txt", "text/plain", afd))
			.cookie(new Cookie(ClienteDaApi.COOKIE, patricia.cookieDaSessao()))
			.with(csrf())).andReturn().getResponse();
		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(JsonPath.<Integer>read(r.getContentAsString(StandardCharsets.UTF_8), "$.novas")).isEqualTo(2741);
		// Três viagens realizadas do Márcio no sábado 12/09, com pausas de 10 min: das 05:10 às 09:45.
		executar("""
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, saida_real, chegada_real, veiculo_id, motorista_id)
				select gen_random_uuid(), v.empresa_id, date '2026-09-12', 900 + x.n, v.contrato_id, v.linha_id,
				       v.turno_id, v.sentido, 'concluida',
				       (date '2026-09-12' + x.de) at time zone 'America/Sao_Paulo',
				       (date '2026-09-12' + x.ate) at time zone 'America/Sao_Paulo',
				       (date '2026-09-12' + x.de) at time zone 'America/Sao_Paulo',
				       (date '2026-09-12' + x.ate) at time zone 'America/Sao_Paulo', v.veiculo_id, v.motorista_id
				  from (select * from movia.viagem
				         where motorista_id = (select id from movia.motorista where nome = 'Márcio Costa')
				         order by data limit 1) v,
				       (values (1, time '05:10', time '06:40'), (2, time '06:50', time '08:20'),
				               (3, time '08:30', time '09:45')) x (n, de, ate)""");
	}

	// --- CA-1 a CA-4: os selos e as frases (RN-7) ---

	@Test
	void ca01_descansoDe950_doPauloEm3009_seloEFrase() throws Exception {
		Map<String, Object> dia = dia("Paulo Barbosa", "2026-09-30");
		assertThat(JsonPath.<List<String>>read(dia, "$.infracoes[*].selo")).containsExactly("Descanso curto");
		assertThat(JsonPath.<List<String>>read(dia, "$.infracoes[*].frase")).containsExactly(DESCANSO_DO_PAULO);
		assertThat(JsonPath.<List<String>>read(dia, "$.infracoes[*].tipo")).containsExactly("descanso");
	}

	@Test
	void ca02_direcaoContinuaDe435_dasViagensEncadeadas() throws Exception {
		Map<String, Object> dia = dia("Márcio Costa", "2026-09-12");
		assertThat(JsonPath.<List<String>>read(dia, "$.infracoes[*].selo")).containsExactly("Direção contínua");
		assertThat(JsonPath.<List<String>>read(dia, "$.infracoes[*].frase"))
			.containsExactly("Dirigiu 4:35 sem pausa de 30 min (das 05:10 às 09:45). Limite: 4:00.");
	}

	@Test
	void ca03_jornadaDe7HorasComIntervaloDe40Min() throws Exception {
		Map<String, Object> dia = dia("Márcio Costa", "2026-09-07");
		assertThat(dia.get("trabalhado")).isEqualTo(7 * 60);
		assertThat(JsonPath.<List<String>>read(dia, "$.infracoes[*].selo")).containsExactly("Intervalo curto");
		assertThat(JsonPath.<List<String>>read(dia, "$.infracoes[*].frase"))
			.containsExactly("Intervalo curto: maior intervalo de 0:40 numa jornada de 7:00. Mínimo: 1:00.");
	}

	@Test
	void ca04_extraDe230() throws Exception {
		Map<String, Object> dia = dia("Ronaldo Cavalcante", "2026-09-07");
		assertThat(JsonPath.<List<String>>read(dia, "$.infracoes[*].selo")).containsExactly("Extra acima de 2 h");
		assertThat(JsonPath.<List<String>>read(dia, "$.infracoes[*].frase"))
			.containsExactly("Fez 2:30 de extra no dia. Limite: 2:00.");
	}

	@Test
	void ca04b_rn5_diaIncompleto_semInfracaoDeIntervaloNemDeExtra() throws Exception {
		Map<String, Object> dia = dia("Caio Barros", "2026-09-05");
		assertThat(dia.get("incompleto")).isEqualTo(true);
		assertThat(JsonPath.<List<String>>read(dia, "$.infracoes[*].tipo")).doesNotContain("intervalo", "extra");
	}

	@Test
	void ca04c_viagemForaDoPonto_naGavetaComAsHorasDaViagemEDaBatida() throws Exception {
		String ademir = idDo("Ademir Pereira");
		String gaveta = ler(patricia, "/api/ponto/motoristas/" + ademir + "/dias/2026-09-02");
		List<String> motivos = JsonPath.read(gaveta, "$.dia.viagens[?(@.fora == true)].motivo");
		assertThat(motivos).hasSize(1);
		assertThat(motivos.getFirst()).matches("A viagem das \\d{2}:\\d{2} às \\d{2}:\\d{2} termina depois da saída "
				+ "batida às \\d{2}:\\d{2}\\.");
		assertThat(JsonPath.<List<Object>>read(gaveta, "$.dia.viagens[?(@.fora == false)].motivo"))
			.containsOnlyNulls();
	}

	// --- CA-5: a lista do mês ---

	@Test
	void ca05_listaDoMes_contaAsInfracoesPorMotorista() throws Exception {
		String mes = ler(entrar(PontoComOSeedTest.DIRETOR), SETEMBRO);
		assertThat(linha(mes, "Paulo Barbosa").get("infracoes")).isEqualTo(1);
		assertThat(linha(mes, "Ronaldo Cavalcante").get("infracoes")).isEqualTo(1);
		assertThat(linha(mes, "Márcio Costa").get("infracoes")).as("intervalo curto e direção contínua").isEqualTo(2);
		// A jornada noturna das 21:00 às 05:30, sem intervalo, também é intervalo curto (8:30 sem 1:00 de intervalo).
		assertThat(linha(mes, "Bruno Carvalho").get("infracoes")).isEqualTo(1);
		String espelho = ler(patricia, "/api/ponto/motoristas/" + idDo("Márcio Costa") + "?mes=2026-09");
		assertThat(JsonPath.<Integer>read(espelho, "$.totais.infracoes")).isEqualTo(2);
	}

	// --- CA-6: os Alertas ---

	@Test
	void ca06_alertas_aInfracaoDosUltimos7Dias_comOLinkParaOEspelhoNoDia() throws Exception {
		ClienteDaApi diretor = entrar(PontoComOSeedTest.DIRETOR);
		String alertas = ler(diretor, "/api/alertas");
		List<Map<String, Object>> jornada = JsonPath.read(alertas, "$.alertas[?(@.categoria == 'jornada')]");
		assertThat(jornada).as("só 30/09 está nos últimos 7 dias").hasSize(1);
		Map<String, Object> a = jornada.getFirst();
		assertThat(a.get("texto")).isEqualTo("Descanso curto em 30/09 — Paulo Barbosa");
		assertThat(a.get("severidade")).isEqualTo("atencao");
		assertThat(a.get("prazo")).isEqualTo("Infração de jornada");
		assertThat(a.get("validade")).isEqualTo("2026-09-30");
		assertThat(a.get("donoTipo")).isEqualTo("motorista");
		assertThat(a.get("acompanhamento")).as("sem tratativa").isNull();
		String paulo = idDo("Paulo Barbosa");
		assertThat(a.get("donoId")).isEqualTo(paulo);
		assertThat(JsonPath.<String>read(a, "$.detalhe.motorista")).isEqualTo(paulo);
		assertThat(JsonPath.<String>read(a, "$.detalhe.mes")).isEqualTo("2026-09");
		assertThat(JsonPath.<String>read(a, "$.detalhe.dia")).isEqualTo("2026-09-30");
		assertThat(JsonPath.<String>read(a, "$.detalhe.frase")).isEqualTo(DESCANSO_DO_PAULO);
		// No grupo Atenção, depois dos documentos, das preventivas e dos avisos.
		List<String> atencao = JsonPath.read(alertas, "$.alertas[?(@.severidade == 'atencao')].categoria");
		assertThat(atencao.getLast()).isEqualTo("jornada");
		long total = JsonPath.<Integer>read(ler(diretor, "/api/alertas/total"), "$.total");
		assertThat(total).isEqualTo(JsonPath.<List<Object>>read(alertas, "$.alertas").size());
		assertThat(JsonPath.<List<Object>>read(ler(patricia, "/api/alertas"), "$.alertas[?(@.categoria == 'jornada')]"))
			.hasSize(1);
	}

	@Test
	void ca06b_rn8_trafegoEManutencao_naoVeemAsInfracoesNosAlertas() throws Exception {
		for (String email : List.of(PontoComOSeedTest.TRAFEGO, "edson.pires@exemplo.com.br")) {
			String alertas = ler(entrar(email), "/api/alertas");
			assertThat(JsonPath.<List<Object>>read(alertas, "$.alertas[?(@.categoria == 'jornada')]")).as(email)
				.isEmpty();
		}
	}

	// --- CA-7: o ajuste desfaz a infração ---

	@Test
	void ca07_ajusteQueDesfazAInfracao_someDoEspelhoEDosAlertas() throws Exception {
		String paulo = idDo("Paulo Barbosa");
		String gaveta = ler(patricia, "/api/ponto/motoristas/" + paulo + "/dias/2026-09-29");
		List<String> chaves = JsonPath.read(gaveta, "$.lancamentos[?(@.hora == '21:20')].chave");
		assertThat(chaves).hasSize(1);
		Map<String, Object> pedido = new LinkedHashMap<>();
		pedido.put("tipo", "correcao");
		pedido.put("dia", "2026-09-29");
		pedido.put("alvo", chaves.getFirst());
		pedido.put("hora", "18:40");
		pedido.put("motivo", "Relógio com defeito");
		MockHttpServletResponse r = chamar(patricia, post("/api/ponto/motoristas/" + paulo + "/ajustes")
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(pedido)));
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(201);

		assertThat(JsonPath.<List<Object>>read(dia("Paulo Barbosa", "2026-09-30"), "$.infracoes")).isEmpty();
		assertThat(linha(ler(patricia, SETEMBRO), "Paulo Barbosa").get("infracoes")).isEqualTo(0);
		String alertas = ler(entrar(PontoComOSeedTest.DIRETOR), "/api/alertas");
		assertThat(JsonPath.<List<Object>>read(alertas, "$.alertas[?(@.categoria == 'jornada')]")).isEmpty();
	}

	// --- CA-8: isolamento e permissão ---

	@Test
	void ca08_empresaB_naoVeAsInfracoesDaA_eOTrafegoRecebe403() throws Exception {
		ClienteDaApi equipe = new ClienteDaApi(mvc);
		assertThat(equipe.entrar("equipe.movia@exemplo.com.br", BancoComOSeed.SENHA_DO_SEED, false).getStatus())
			.isEqualTo(200);
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		assertThat(JsonPath.<List<Object>>read(ler(equipe, SETEMBRO), "$.motoristas")).isEmpty();
		assertThat(JsonPath.<List<Object>>read(ler(equipe, "/api/alertas"), "$.alertas[?(@.categoria == 'jornada')]"))
			.isEmpty();
		String marcio = idDo("Márcio Costa");
		assertThat(chamar(equipe, get("/api/ponto/motoristas/" + marcio + "?mes=2026-09")).getStatus()).isEqualTo(404);
		ClienteDaApi julio = entrar(PontoComOSeedTest.TRAFEGO);
		assertThat(chamar(julio, get("/api/ponto/motoristas/" + marcio + "?mes=2026-09")).getStatus()).isEqualTo(403);
		assertThat(chamar(julio, get("/api/ponto/motoristas/" + marcio + "/dias/2026-09-07")).getStatus())
			.isEqualTo(403);
	}

	// --- Os limites são da empresa (Configurações, "Jornada dos motoristas") ---

	@Test
	void zz_limitesDaEmpresa_mudamAsInfracoes_naProximaLeitura() throws Exception {
		ClienteDaApi marcela = entrar(PontoComOSeedTest.ADMINISTRADOR);
		String config = ler(marcela, "/api/configuracoes");
		assertThat(JsonPath.<Integer>read(config, "$.jornada.extraMaxima")).isEqualTo(120);
		int versao = JsonPath.read(config, "$.jornada.versao");
		Map<String, Object> pedido = new LinkedHashMap<>();
		for (String campo : List.of("jornadaDiaria", "jornadaSemanal", "extraUtil", "extraDomingo", "noturnoInicio",
				"noturnoFim", "horaNoturna", "adicionalNoturno", "direcaoContinua", "pausaDaDirecao", "intervaloMinimo",
				"jornadaComIntervalo")) {
			pedido.put(campo, JsonPath.read(config, "$.jornada." + campo));
		}
		pedido.put("extraMaxima", 180);
		pedido.put("versao", versao);
		MockHttpServletResponse r = chamar(marcela,
				put("/api/configuracoes/jornada").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(pedido)));
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		assertThat(JsonPath.<List<Object>>read(dia("Ronaldo Cavalcante", "2026-09-07"), "$.infracoes")).isEmpty();
	}

	// --- Apoio ---

	private Map<String, Object> dia(String motorista, String data) throws Exception {
		String espelho = ler(patricia, "/api/ponto/motoristas/" + idDo(motorista) + "?mes=2026-09");
		List<Map<String, Object>> dias = JsonPath.read(espelho, "$.dias[?(@.data == '" + data + "')]");
		return dias.getFirst();
	}

	private String idDo(String motorista) throws Exception {
		return (String) linha(ler(patricia, SETEMBRO), motorista).get("id");
	}

	private static Map<String, Object> linha(String mes, String motorista) {
		List<Map<String, Object>> achados = JsonPath.read(mes, "$.motoristas[?(@.nome == '" + motorista + "')]");
		assertThat(achados).as(motorista).hasSize(1);
		return achados.getFirst();
	}

	private void executar(String sql) throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			st.execute(sql);
			try (ResultSet rs = st.executeQuery("select count(*) from movia.viagem where numero > 900 and data = date '2026-09-12'")) {
				rs.next();
				assertThat(rs.getInt(1)).isEqualTo(3);
			}
			c.commit();
		}
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req) throws Exception {
		return mvc.perform(api.comSessao(req).with(csrf())).andReturn().getResponse();
	}

	private String ler(ClienteDaApi api, String rota) throws Exception {
		MockHttpServletResponse r = chamar(api, get(rota));
		assertThat(r.getStatus()).as(rota).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
