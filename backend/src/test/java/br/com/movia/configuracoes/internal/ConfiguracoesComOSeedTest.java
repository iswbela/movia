package br.com.movia.configuracoes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 035 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o relógio
 * às 06:40 em São Paulo. Antes de cada teste, as configurações da IML e da EVS voltam às da massa.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(ConfiguracoesComOSeedTest.ComRelogio.class)
class ConfiguracoesComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String MARCELA = "marcela.bastos@exemplo.com.br";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_configuracoes_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeEach
	void configuracoesDaMassa() throws Exception {
		for (String empresa : List.of(IML, EVS)) {
			try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
					PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
				c.setAutoCommit(false);
				st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
				st.execute("delete from movia.historico where entidade = 'configuracoes'");
				st.execute("delete from movia.empresa_dados");
				st.execute("delete from movia.preventiva_limite");
				st.execute("update movia.faixa_severidade set critico_dias = 15, atencao_dias = 30, versao = 0");
				c.commit();
			}
		}
	}

	// --- CA-1 ---

	@Test
	void ca1_marcelaAbreAsConfiguracoesDaIml_comOsValoresDaMassa() throws Exception {
		ClienteDaApi marcela = entrar(MARCELA);
		String corpo = ler(marcela, "/api/configuracoes");
		assertThat(JsonPath.<String>read(corpo, "$.empresa.nome")).isEqualTo("Irmãos Lessa");
		assertThat(JsonPath.<String>read(corpo, "$.empresa.codigo")).isEqualTo("IML");
		assertThat(JsonPath.<Object>read(corpo, "$.empresa.telefone")).isNull();
		assertThat(JsonPath.<Object>read(corpo, "$.empresa.logo")).isNull();
		assertThat(JsonPath.<Integer>read(corpo, "$.prazos.criticoDias")).isEqualTo(15);
		assertThat(JsonPath.<Integer>read(corpo, "$.prazos.atencaoDias")).isEqualTo(30);
		assertThat(JsonPath.<Integer>read(corpo, "$.preventiva.km")).isEqualTo(1000);
		assertThat(JsonPath.<Integer>read(corpo, "$.preventiva.dias")).isEqualTo(15);
		assertThat(JsonPath.<List<Object>>read(ler(marcela, "/api/configuracoes/historico"), "$.itens")).isEmpty();
		// Sem logo: o menu mostra o selo com o código.
		assertThat(JsonPath.<Object>read(marcela.sessao().getContentAsString(), "$.logo")).isNull();
		assertThat(JsonPath.<String>read(marcela.sessao().getContentAsString(), "$.empresa.codigo")).isEqualTo("IML");
	}

	// --- CA-5 ---

	@Test
	void ca5_faixas7e20_mudamOsAlertasNaProximaLeitura_eOInicioBateComAlertas() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		Map<String, String> antes = severidades(ler(diretor, "/api/alertas"));
		assertThat(antes).containsEntry("Seguro APP/RC — ônibus 1003", "critico")
			.containsEntry("Curso de transporte coletivo — Thiago Santos", "atencao")
			.containsEntry("Licença de fretamento — ônibus 1011", "vencido");

		ClienteDaApi marcela = entrar(MARCELA);
		MockHttpServletResponse r = chamar(marcela, put("/api/configuracoes/prazos"),
				"{\"criticoDias\": 7, \"atencaoDias\": 20, \"versao\": 0}");
		assertThat(r.getStatus()).isEqualTo(200);

		String alertas = ler(diretor, "/api/alertas");
		Map<String, String> depois = severidades(alertas);
		assertThat(depois).containsEntry("Seguro APP/RC — ônibus 1003", "atencao")
			.doesNotContainKey("Curso de transporte coletivo — Thiago Santos")
			.containsEntry("Licença de fretamento — ônibus 1011", "vencido");
		assertThat(JsonPath.<Integer>read(alertas, "$.criticoDias")).isEqualTo(7);
		assertThat(JsonPath.<Integer>read(alertas, "$.atencaoDias")).isEqualTo(20);
		// O cartão Vencimentos do Início (031) tem os números da tela e a faixa crítica nova.
		String inicio = diretor.inicio().getContentAsString(StandardCharsets.UTF_8);
		String vencimentos = "$.cartoes[*].blocos[?(@.chave == 'vencimentos')]";
		Map<String, Object> principal = JsonPath.<List<Map<String, Object>>>read(inicio, vencimentos + ".principal")
			.getFirst();
		Object valor = principal.get("valorFormatado") != null ? principal.get("valorFormatado") : principal.get("valor");
		assertThat(String.valueOf(valor)).isEqualTo(String.valueOf(contar(depois, "vencido")));
		assertThat(JsonPath.<List<String>>read(inicio, vencimentos + ".detalhes[*].rotulo"))
			.anySatisfy(rotulo -> assertThat(rotulo).endsWith("em até 7 dias"));
		// O 1011 continua parado pelo documento vencido.
		assertThat(JsonPath.<List<Boolean>>read(ler(diretor, "/api/onibus"),
				"$[?(@.prefixo == '1011')].situacaoDocumental.indisponivel")).containsExactly(true);

		// Recusas da RN-7.
		assertThat(erro(chamar(marcela, put("/api/configuracoes/prazos"),
				"{\"criticoDias\": 30, \"atencaoDias\": 20, \"versao\": 1}"), "criticoDias"))
			.isEqualTo("O prazo crítico precisa ser menor que o de atenção.");
		assertThat(erro(chamar(marcela, put("/api/configuracoes/prazos"),
				"{\"criticoDias\": 20, \"atencaoDias\": 20, \"versao\": 1}"), "criticoDias"))
			.isEqualTo("O prazo crítico precisa ser menor que o de atenção.");
		assertThat(erro(chamar(marcela, put("/api/configuracoes/prazos"),
				"{\"criticoDias\": 7, \"atencaoDias\": 400, \"versao\": 1}"), "atencaoDias"))
			.isEqualTo("Use um número de 0 a 365 dias.");
		assertThat(JsonPath.<List<String>>read(ler(marcela, "/api/configuracoes/historico"), "$.itens[0].linhas"))
			.containsExactly("Crítico a partir de: 15 → 7 dias", "Atenção a partir de: 30 → 20 dias");
	}

	// --- CA-6 ---

	@Test
	void ca6_preventiva400km_o1005FicaEmDia_eVoltaAProximaCom1000() throws Exception {
		ClienteDaApi marcela = entrar(MARCELA);
		assertThat(trocaDeOleoDo1005(marcela)).isEqualTo("proxima");

		assertThat(chamar(marcela, put("/api/configuracoes/preventiva"), "{\"km\": 400, \"dias\": 15, \"versao\": 0}")
			.getStatus()).isEqualTo(200);
		assertThat(trocaDeOleoDo1005(marcela)).isEqualTo("em_dia");
		List<Map<String, Object>> plano = JsonPath.read(ler(marcela, "/api/manutencao/plano"), "$");
		assertThat(plano).noneMatch(p -> "proxima".equals(p.get("situacao")));

		assertThat(chamar(marcela, put("/api/configuracoes/preventiva"), "{\"km\": 1000, \"dias\": 15, \"versao\": 1}")
			.getStatus()).isEqualTo(200);
		assertThat(trocaDeOleoDo1005(marcela)).isEqualTo("proxima");

		assertThat(erro(chamar(marcela, put("/api/configuracoes/preventiva"), "{\"km\": 50, \"dias\": 15, \"versao\": 2}"),
				"km")).isEqualTo("Use de 100 a 20.000 km.");
		assertThat(erro(chamar(marcela, put("/api/configuracoes/preventiva"), "{\"km\": 1000, \"dias\": 0, \"versao\": 2}"),
				"dias")).isEqualTo("Use de 1 a 90 dias.");
		assertThat(JsonPath.<List<String>>read(ler(marcela, "/api/configuracoes/historico"), "$.itens[*].linhas[0]"))
			.containsExactly("Preventiva próxima: 400 → 1.000 km", "Preventiva próxima: 1.000 → 400 km");
	}

	// --- CA-7 ---

	@Test
	void ca7_osOutrosPerfisDaMassaRecebem403_eAEquipeMoviaMudaOTelefoneDaEvs() throws Exception {
		for (String email : List.of("diretor.lessa@exemplo.com.br", "patricia.moura@exemplo.com.br",
				"julio.ramos@exemplo.com.br", "edson.pires@exemplo.com.br", "renata.duarte@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			assertThat(chamar(api, get("/api/configuracoes"), null).getStatus()).as(email).isEqualTo(403);
			assertThat(chamar(api, put("/api/configuracoes/prazos"), "{\"criticoDias\": 7, \"atencaoDias\": 20, \"versao\": 0}")
				.getStatus()).as(email).isEqualTo(403);
		}

		ClienteDaApi equipe = new ClienteDaApi(mvc);
		assertThat(equipe.entrar("equipe.movia@exemplo.com.br", BancoComOSeed.SENHA_DO_SEED, false).getStatus())
			.isEqualTo(200);
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		// Os dados da empresa saíram das Configurações (046): a equipe muda o telefone no cadastro do cliente.
		String evs = ler(equipe, "/api/plataforma/clientes/" + EVS);
		assertThat(JsonPath.<String>read(evs, "$.sigla")).isEqualTo("EVS");
		String dados = "{\"nome\": \"%s\", \"sigla\": \"EVS\", \"telefone\": \"(31) 3333-5555\", \"logo\": \"manter\", \"versao\": 0}"
			.formatted(JsonPath.<String>read(evs, "$.nome"));
		MockHttpServletResponse r = mvc.perform(multipart("/api/plataforma/clientes/" + EVS).cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, equipe.cookieDaSessao())).file(
				new MockMultipartFile("dados", "", MediaType.APPLICATION_JSON_VALUE, dados.getBytes(StandardCharsets.UTF_8)))
			.with(csrf())).andReturn().getResponse();
		assertThat(r.getStatus()).isEqualTo(200);
		String historico = ler(equipe, "/api/configuracoes/historico");
		assertThat(JsonPath.<String>read(historico, "$.itens[0].autor")).isEqualTo("Equipe Movia");
		assertThat(JsonPath.<List<String>>read(historico, "$.itens[0].linhas"))
			.containsExactly("Telefone: — → (31) 3333-5555");
		// A IML não mudou.
		assertThat(JsonPath.<Object>read(ler(equipe, "/api/plataforma/clientes/" + IML), "$.telefone")).isNull();
	}

	// --- apoio ---

	private String trocaDeOleoDo1005(ClienteDaApi api) throws Exception {
		List<Map<String, Object>> plano = JsonPath.read(ler(api, "/api/manutencao/plano"), "$");
		return (String) plano.stream()
			.filter(p -> "1005".equals(p.get("veiculo")) && "Troca de óleo do motor e filtros".equals(p.get("item")))
			.findFirst()
			.orElseThrow()
			.get("situacao");
	}

	private static Map<String, String> severidades(String alertas) {
		List<Map<String, Object>> lista = JsonPath.read(alertas, "$.alertas");
		Map<String, String> porTexto = new java.util.LinkedHashMap<>();
		lista.forEach(a -> porTexto.put((String) a.get("texto"), (String) a.get("severidade")));
		return porTexto;
	}

	private static int contar(Map<String, String> severidades, String severidade) {
		return (int) severidades.values().stream().filter(severidade::equals).count();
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

	private static String erro(MockHttpServletResponse r, String campo) throws Exception {
		assertThat(r.getStatus()).isEqualTo(422);
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.erros." + campo);
	}

}
