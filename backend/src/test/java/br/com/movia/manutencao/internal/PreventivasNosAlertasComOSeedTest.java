package br.com.movia.manutencao.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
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

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 017a com a massa da HML (seed do perfil local, isolamento ligado) e o relógio dos testes,
 * 06/10/2026, 06:40 em São Paulo: as preventivas são calculadas na leitura, então concluir a OS-0238
 * (024b) tira a linha do 1015 na próxima leitura, e abrir Alertas não grava nada (CA-4). Banco
 * próprio, porque o teste conclui uma OS.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PreventivasNosAlertasComOSeedTest.ComRelogio.class)
class PreventivasNosAlertasComOSeedTest {

	static final String BANCO = "movia_preventivas_alertas_seed";
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, BANCO);
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca4_concluirAOs0238TiraO1015NaProximaLeitura_eAbrirAlertasNaoGravaNada() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");

		long historicoAntes = historico();
		String antes = alertas(diretor);
		total(diretor);
		diretor.inicio();
		assertThat(historico()).as("abrir Alertas, o sino e o Início não grava histórico").isEqualTo(historicoAntes);
		// Com o aviso do 1009 (016c) em Vencido.
		assertThat(resumo(antes)).containsExactly(5L, 2L, 4L, 0L);

		MockHttpServletResponse concluida = mvc
			.perform(edson.comSessao(post("/api/manutencao/os/" + idDa(edson, "OS-0238") + "/concluir"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"de\": \"em_execucao\", \"custoPecas\": 1840.00, \"custoMaoObra\": 600.00, \"km\": 333629}"))
			.andReturn()
			.getResponse();
		assertThat(concluida.getStatus()).isEqualTo(200);

		String depois = alertas(diretor);
		assertThat(JsonPath.<List<String>>read(depois, "$.alertas[?(@.categoria == 'preventiva')].texto"))
			.containsExactly("Alinhamento e balanceamento — ônibus 1003",
					"Troca de óleo do motor e filtros — ônibus 1005");
		assertThat(depois).doesNotContain("micro 1015");
		assertThat(resumo(depois)).containsExactly(4L, 2L, 4L, 0L);
		assertThat(total(diretor)).isEqualTo(10);
		String inicio = diretor.inicio().getContentAsString(StandardCharsets.UTF_8);
		// 031, RN-9: o cartão "Vencimentos" com os vencidos e os críticos.
		assertThat(JsonPath.<List<Integer>>read(inicio, "$.cartoes[*].blocos[?(@.chave == 'vencimentos')].principal.valor"))
			.containsExactly(4);
		assertThat(JsonPath.<List<Integer>>read(inicio,
				"$.cartoes[*].blocos[?(@.chave == 'vencimentos')].detalhes[*].valor"))
			.containsExactly(2);
	}

	// --- apoio ---

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private String alertas(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get("/api/alertas"))).andReturn().getResponse();
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private int total(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get("/api/alertas/total"))).andReturn().getResponse();
		assertThat(r.getStatus()).isEqualTo(200);
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.total");
	}

	/** Vencido · Crítico · Atenção · Planejamento, como o resumo da tela conta. */
	private static List<Long> resumo(String corpo) {
		List<String> severidades = JsonPath.read(corpo, "$.alertas[*].severidade");
		return List.of("vencido", "critico", "atencao", "planejamento")
			.stream()
			.map(s -> severidades.stream().filter(s::equals).count())
			.toList();
	}

	private String idDa(ClienteDaApi api, String numero) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get("/api/manutencao/os"))).andReturn().getResponse();
		List<Map<String, Object>> os = JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$");
		return (String) os.stream().filter(o -> numero.equals(o.get("numero"))).findFirst().orElseThrow().get("id");
	}

	/** Entradas do histórico da HML, fora as de sessão. */
	private static long historico() throws SQLException {
		String url = PostgresDeTeste.container().getJdbcUrl().replace("/movia", "/" + BANCO);
		try (Connection c = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO)) {
			c.setAutoCommit(false);
			try (Statement st = c.createStatement()) {
				st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
				try (ResultSet rs = st.executeQuery("""
						select count(*) from movia.historico
						where operacao not in ('entrada', 'escolha_empresa', 'saida', 'sessao_expirada')""")) {
					rs.next();
					long n = rs.getLong(1);
					c.commit();
					return n;
				}
			}
		}
	}

}
