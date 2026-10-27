package br.com.movia.fadiga.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.ArmazenamentoDeTeste;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 045 com a massa da HML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o relógio às
 * 06:40 em São Paulo. Paulo Barbosa cobriu a volta 046 de ontem (ônibus 1001). O vídeo do fornecedor vai para um MinIO
 * real. Os testes rodam pelo nome: a lista (ca1) vem antes do evento recebido pela API (ca6).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(FadigaComOSeedTest.ComRelogio.class)
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.MethodName.class)
class FadigaComOSeedTest {

	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String TRAFEGO = "julio.ramos@exemplo.com.br";
	static final String ADMINISTRATIVO = "patricia.moura@exemplo.com.br";
	static final String MANUTENCAO = "edson.pires@exemplo.com.br";
	/** Chaves fictícias de teste: o banco guarda só o hash. */
	static final String CHAVE_HML = "chave-ficticia-de-teste-hml";
	static final String CHAVE_EVS = "chave-ficticia-de-teste-evs";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_fadiga_seed");
		ArmazenamentoDeTeste.registrar(registro);
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeAll
	void chavesDaIntegracao() throws Exception {
		for (String[] e : List.of(new String[] { HML, CHAVE_HML }, new String[] { EVS, CHAVE_EVS })) {
			try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
					PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
				c.setAutoCommit(false);
				st.execute("select set_config('app.empresa_id', '" + e[0] + "', true)");
				st.execute("insert into movia.fadiga_integracao (id, empresa_id, nome, chave_hash) values ('"
						+ UUID.randomUUID() + "', '" + e[0] + "', 'Fornecedor de teste', '"
						+ SegurancaDaIntegracao.hash(e[1]) + "')");
				c.commit();
			}
		}
	}

	// --- CA-1 ---

	@Test
	void ca1_seteDias_doMaisRecenteParaOMaisAntigo_comODescansoCurtoDoPaulo() throws Exception {
		String lista = ler(entrar(DIRETOR), "/api/fadiga/eventos?periodo=7");
		List<String> tipos = JsonPath.read(lista, "$.itens[*].tipo");
		List<String> motoristas = JsonPath.read(lista, "$.itens[*].motorista");
		assertThat(tipos).containsExactly("descanso", "freada", "freada", "freada", "cochilo", "bocejo", "celular",
				"cochilo");
		assertThat(motoristas).containsExactly("Paulo Barbosa", "Robson Bittencourt", "Sabrina Silva", "Paulo Barbosa",
				"Reginaldo Tavares", "Reginaldo Tavares", "Leandro Fernandes", "Caio Barros");
		assertThat(JsonPath.<Map<String, Integer>>read(lista, "$.contagem")).isEqualTo(
				Map.of("cochilo", 2, "celular", 1, "bocejo", 1, "freada", 3, "descanso", 1));
		assertThat(JsonPath.<List<String>>read(lista, "$.itens[3].evidencias"))
			.containsExactly("cabine", "frontal", "mapa", "velocidade");
		assertThat(JsonPath.<String>read(lista, "$.itens[3].veiculo")).isEqualTo("1001");
		assertThat(JsonPath.<String>read(lista, "$.itens[3].viagem.numero")).isEqualTo("046");
		assertThat(JsonPath.<List<String>>read(lista, "$.itens[0].evidencias")).containsExactly("escala");
		// A frase curta da lista (045c, RN-6).
		assertThat(JsonPath.<String>read(lista, "$.itens[0].resumo"))
			.isEqualTo("Descansou só 9:50 nas 24 horas antes da volta 037 (18:05). Mínimo: 11:00.");
		assertThat(JsonPath.<String>read(lista, "$.itens[3].resumo"))
			.isEqualTo("O ônibus foi de 58 para 6 km/h em 2,1 segundos (0,70 g).");
		assertThat(JsonPath.<String>read(lista, "$.itens[4].resumo"))
			.isEqualTo("Olhos fechados por 2,4 segundos a 61 km/h.");
		assertThat(JsonPath.<String>read(lista, "$.itens[6].resumo"))
			.isEqualTo("Celular na mão por 6,0 segundos a 44 km/h.");

		String hoje = ler(entrar(DIRETOR), "/api/fadiga/eventos");
		assertThat(JsonPath.<List<String>>read(hoje, "$.itens[*].motorista"))
			.containsExactly("Paulo Barbosa", "Robson Bittencourt", "Sabrina Silva");
	}

	// --- CA-2 e CA-3 ---

	@Test
	void ca2_freadaDoPaulo_comSerieMapaEAsDuasCameras() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String detalhe = ler(diretor, "/api/fadiga/eventos/" + idDo(diretor, "freada", "Paulo Barbosa"));
		assertThat(JsonPath.<List<String>>read(detalhe, "$.oQueHouve"))
			.containsExactly("O ônibus foi de 58 para 6 km/h em 2,1 segundos (desaceleração de 0,70 g).");
		assertThat(JsonPath.<List<Object>>read(detalhe, "$.serie")).hasSize(41);
		assertThat(JsonPath.<Double>read(detalhe, "$.noTrecho")).isEqualTo(10.0);
		assertThat(JsonPath.<List<String>>read(detalhe, "$.videos[*].camera")).containsExactly("cabine", "frontal");
		assertThat(JsonPath.<List<Boolean>>read(detalhe, "$.videos[*].exemplo")).containsOnly(true);
		assertThat(JsonPath.<String>read(detalhe, "$.historico[0].autor")).isEqualTo("Telemetria");
	}

	@Test
	void ca3_cochiloDoReginaldo_eOSegundoAlertaNaViagem() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String detalhe = ler(diretor, "/api/fadiga/eventos/" + idDo(diretor, "cochilo", "Reginaldo Tavares"));
		assertThat(JsonPath.<List<String>>read(detalhe, "$.oQueHouve")).containsExactly(
				"A câmera da cabine detectou os olhos fechados por 2,4 segundos a 61 km/h.",
				"É o 2º alerta dele nesta viagem.");
		assertThat(JsonPath.<List<String>>read(detalhe, "$.videos[*].camera")).containsExactly("cabine");
	}

	// --- CA-4 ---

	@Test
	void ca4_tratativaObrigatoria_historicoComOAutor_eAdministrativoSoVe() throws Exception {
		ClienteDaApi julio = entrar(TRAFEGO);
		String id = idDo(julio, "bocejo", "Reginaldo Tavares");
		String rota = "/api/fadiga/eventos/" + id + "/situacao";

		MockHttpServletResponse semTexto = chamar(julio, post(rota), "{\"situacao\": \"tratado\", \"versao\": 0}");
		assertThat(semTexto.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(semTexto.getContentAsString(StandardCharsets.UTF_8), "$.erros.texto"))
			.isEqualTo("Escreva o que foi feito com o motorista.");

		MockHttpServletResponse tratado = chamar(julio, post(rota),
				"{\"situacao\": \"tratado\", \"texto\": \"Conversei com o Reginaldo; folga amanhã.\", \"versao\": 0}");
		assertThat(tratado.getStatus()).isEqualTo(200);
		String corpo = tratado.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<String>read(corpo, "$.situacao")).isEqualTo("tratado");
		assertThat(JsonPath.<String>read(corpo, "$.tratativa")).isEqualTo("Conversei com o Reginaldo; folga amanhã.");
		assertThat(JsonPath.<String>read(corpo, "$.historico[0].autor")).isEqualTo("Júlio Ramos");
		assertThat(JsonPath.<String>read(corpo, "$.historico[0].de")).isEqualTo("novo");
		assertThat(JsonPath.<String>read(corpo, "$.historico[0].para")).isEqualTo("tratado");

		// Versão velha: outra pessoa já mudou.
		assertThat(chamar(julio, post(rota), "{\"situacao\": \"em_analise\", \"texto\": \"Rever\", \"versao\": 0}")
			.getStatus()).isEqualTo(409);

		ClienteDaApi patricia = entrar(ADMINISTRATIVO);
		assertThat(chamar(patricia, get("/api/fadiga/eventos/" + id), null).getStatus()).isEqualTo(200);
		assertThat(chamar(patricia, post(rota), "{\"situacao\": \"em_analise\", \"texto\": \"x\", \"versao\": 1}")
			.getStatus()).isEqualTo(403);
	}

	// --- CA-5 ---

	@Test
	void ca5_descansoCurtoDoPaulo_comAsViagensDas24Horas() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String lista = ler(diretor, "/api/fadiga/eventos");
		String paulo = JsonPath.<List<String>>read(lista, "$.itens[?(@.tipo == 'descanso')].motoristaId").getFirst();
		String descanso = ler(diretor, "/api/fadiga/descanso/" + paulo + "/2026-10-06");
		assertThat(JsonPath.<Integer>read(descanso, "$.minutos")).isEqualTo(590);
		assertThat(JsonPath.<Boolean>read(descanso, "$.curto")).isTrue();
		assertThat(JsonPath.<String>read(descanso, "$.frase")).isEqualTo(
				"Nas 24 horas antes da volta 037 (18:05), o maior descanso foi de 9:50 (das 07:50 às 17:40). Mínimo: 11:00.");
		assertThat(JsonPath.<List<String>>read(descanso, "$.viagens[*].numero"))
			.containsExactly("037", "046", "017", "053", "037");
	}

	// --- CA-6 ---

	@Test
	void ca6_fornecedorMandaAFreada_achaAViagemEOMotorista_semDuplicar_eOVideoESservido() throws Exception {
		String evento = """
				{"referencia": "forn-123", "tipo": "freada", "ocorridoEm": "2026-10-05T22:52:40-03:00", "prefixo": "1001",
				 "local": "Av. de teste", "latitude": -19.98, "longitude": -44.0, "velocidadeKmh": 50,
				 "velocidadeFinalKmh": 10, "duracaoMs": 1500, "desaceleracaoG": 0.75,
				 "inicioDoTrecho": "2026-10-05T22:52:30-03:00",
				 "serie": [{"t": 0, "v": 50, "lat": -19.98, "lon": -44.0}, {"t": 10, "v": 10}]}""";
		MockHttpServletResponse criado = integracao(post("/api/integracao/fadiga/eventos"), CHAVE_HML, evento);
		assertThat(criado.getStatus()).isEqualTo(201);
		String id = JsonPath.read(criado.getContentAsString(), "$.id");
		assertThat(integracao(post("/api/integracao/fadiga/eventos"), CHAVE_HML, evento).getStatus()).isEqualTo(200);

		byte[] video = { 0, 0, 0, 24, 'f', 't', 'y', 'p', 'm', 'p', '4', '2' };
		MockHttpServletResponse enviado = mvc.perform(put("/api/integracao/fadiga/eventos/forn-123/videos/cabine")
			.header("Authorization", "Bearer " + CHAVE_HML).contentType("video/mp4").content(video))
			.andReturn().getResponse();
		assertThat(enviado.getStatus()).isEqualTo(201);

		ClienteDaApi diretor = entrar(DIRETOR);
		String detalhe = ler(diretor, "/api/fadiga/eventos/" + id);
		assertThat(JsonPath.<String>read(detalhe, "$.motorista")).isEqualTo("Paulo Barbosa");
		assertThat(JsonPath.<String>read(detalhe, "$.viagem.numero")).isEqualTo("046");
		assertThat(JsonPath.<String>read(detalhe, "$.gravidade")).isEqualTo("grave");
		String videoId = JsonPath.<List<String>>read(detalhe, "$.videos[?(@.camera == 'cabine')].id").getFirst();
		MockHttpServletResponse arquivo = chamar(diretor, get("/api/fadiga/eventos/" + id + "/videos/" + videoId), null);
		assertThat(arquivo.getStatus()).isEqualTo(200);
		assertThat(arquivo.getContentType()).isEqualTo("video/mp4");
		assertThat(arquivo.getContentAsByteArray()).isEqualTo(video);

		assertThat(integracao(post("/api/integracao/fadiga/eventos"), "chave-errada", evento).getStatus()).isEqualTo(401);
		assertThat(mvc.perform(post("/api/integracao/fadiga/eventos").contentType(MediaType.APPLICATION_JSON)
			.content(evento)).andReturn().getResponse().getStatus()).isEqualTo(401);
		// O 1001 é da HML: a chave da EVS não o encontra (CA-8).
		MockHttpServletResponse outraEmpresa = integracao(post("/api/integracao/fadiga/eventos"), CHAVE_EVS,
				evento.replace("forn-123", "forn-evs"));
		assertThat(outraEmpresa.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(outraEmpresa.getContentAsString(StandardCharsets.UTF_8), "$.erros.prefixo"))
			.isEqualTo("Ônibus não encontrado.");
		assertThat(integracao(post("/api/integracao/fadiga/eventos"), CHAVE_HML,
				evento.replace("\"freada\"", "\"velocidade\"").replace("forn-123", "forn-124")).getStatus()).isEqualTo(422);
	}

	// --- CA-7 e CA-8 ---

	@Test
	void ca7_manutencaoRecebe403_eCa8_aEvsNaoVeOsEventosDaHml() throws Exception {
		ClienteDaApi edson = entrar(MANUTENCAO);
		assertThat(chamar(edson, get("/api/fadiga/eventos"), null).getStatus()).isEqualTo(403);

		ClienteDaApi equipe = new ClienteDaApi(mvc);
		assertThat(equipe.entrar("equipe.movia@exemplo.com.br", BancoComOSeed.SENHA_DO_SEED, false).getStatus())
			.isEqualTo(200);
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		String lista = ler(equipe, "/api/fadiga/eventos?periodo=30");
		assertThat(JsonPath.<List<String>>read(lista, "$.itens[*].motorista"))
			.doesNotContain("Paulo Barbosa", "Reginaldo Tavares", "Caio Barros");
		String idDaHml = idDo(entrar(DIRETOR), "freada", "Paulo Barbosa");
		assertThat(chamar(equipe, get("/api/fadiga/eventos/" + idDaHml), null).getStatus()).isEqualTo(404);
	}

	// --- apoio ---

	private String idDo(ClienteDaApi api, String tipo, String motorista) throws Exception {
		String lista = ler(api, "/api/fadiga/eventos?periodo=30");
		return JsonPath.<List<String>>read(lista,
				"$.itens[?(@.tipo == '" + tipo + "' && @.motorista == '" + motorista + "')].id").getFirst();
	}

	private MockHttpServletResponse integracao(MockHttpServletRequestBuilder req, String chave, String corpo)
			throws Exception {
		return mvc.perform(req.header("Authorization", "Bearer " + chave).contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo)
			throws Exception {
		req = api.comSessao(req).with(csrf());
		if (corpo != null) {
			req = req.contentType(MediaType.APPLICATION_JSON).content(corpo);
		}
		return mvc.perform(req).andReturn().getResponse();
	}

	private String ler(ClienteDaApi api, String rota) throws Exception {
		MockHttpServletResponse r = chamar(api, get(rota), null);
		assertThat(r.getStatus()).as(rota).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
