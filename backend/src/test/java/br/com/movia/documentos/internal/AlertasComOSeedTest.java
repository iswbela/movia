package br.com.movia.documentos.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;

/**
 * Demanda 016a: {@code GET /api/alertas} e {@code GET /api/alertas/total} com a massa da IML (seed
 * do perfil local, isolamento ligado) e o relógio dos testes, 06/10/2026, 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AlertasComOSeedTest.ComRelogio.class)
class AlertasComOSeedTest {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");

	static final class RelogioAjustavel extends Clock {

		volatile Instant agora = DEMO;

		@Override
		public ZoneId getZone() {
			return FUSO;
		}

		@Override
		public Clock withZone(ZoneId zona) {
			return Clock.fixed(agora, zona);
		}

		@Override
		public Instant instant() {
			return agora;
		}

	}

	@TestConfiguration
	static class ComRelogio {

		@Bean
		RelogioAjustavel relogio() {
			return new RelogioAjustavel();
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_alertas_seed");
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	RelogioAjustavel relogio;

	@AfterEach
	void voltarODia() {
		relogio.agora = DEMO;
	}

	@Test
	void ca1_diretorVeOsSeteAlertasDaMassaNosGruposENaOrdem() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String corpo = alertas(diretor);

		assertThat(JsonPath.<Integer>read(corpo, "$.criticoDias")).isEqualTo(15);
		assertThat(JsonPath.<Integer>read(corpo, "$.atencaoDias")).isEqualTo(30);
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].texto")).containsExactly(
				"Licença de fretamento — ônibus 1011", "Exame toxicológico — Rogério Campos",
				"Seguro APP/RC — ônibus 1003", "CNH — Sabrina Silva", "Aferição do cronotacógrafo — ônibus 1006",
				"CRLV — micro 1014", "Curso de transporte coletivo — Thiago Santos");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].severidade")).containsExactly("vencido",
				"vencido", "critico", "critico", "atencao", "atencao", "atencao");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].prazo")).containsExactly("vencido há 6 dias",
				"vencido há 1 dia", "vence em 9 dias", "vence em 14 dias", "vence em 22 dias", "vence em 25 dias",
				"vence em 28 dias");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].validade")).containsExactly("2026-09-30",
				"2026-10-05", "2026-10-15", "2026-10-20", "2026-10-28", "2026-10-31", "2026-11-03");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].categoria")).containsOnly("documento");
		assertThat(JsonPath.<String>read(corpo, "$.alertas[1].donoTipo")).isEqualTo("motorista");
		assertThat(JsonPath.<String>read(corpo, "$.alertas[0].donoTipo")).isEqualTo("veiculo");
		assertThat(total(diretor)).isEqualTo(7);
	}

	@Test
	void ca3_em16DeOutubroOSeguroDo1003Venceu() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		relogio.agora = Instant.parse("2026-10-16T03:00:00Z");

		String corpo = alertas(diretor);

		List<Map<String, Object>> alertas = JsonPath.read(corpo, "$.alertas");
		Map<String, Object> seguro = alertas.stream()
			.filter(a -> a.get("texto").equals("Seguro APP/RC — ônibus 1003"))
			.findFirst()
			.orElseThrow();
		assertThat(seguro.get("severidade")).isEqualTo("vencido");
		assertThat(seguro.get("prazo")).isEqualTo("vencido há 1 dia");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].severidade")).containsExactly("vencido",
				"vencido", "vencido", "critico", "critico", "critico", "atencao");
	}

	@Test
	void ca4_manutencaoSoVeOsAlertasDosOnibus() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		String corpo = alertas(edson);

		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].severidade")).containsExactly("vencido",
				"critico", "atencao", "atencao");
		assertThat(corpo).doesNotContain("Rogério", "Sabrina", "Thiago", "motorista");
		assertThat(total(edson)).isEqualTo(4);
	}

	@Test
	void ca4_trafegoEAdministrativoVeemOsSete() throws Exception {
		for (String email : List.of("julio.ramos@exemplo.com.br", "patricia.moura@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			assertThat(JsonPath.<List<Object>>read(alertas(api), "$.alertas")).as(email).hasSize(7);
			assertThat(total(api)).as(email).isEqualTo(7);
		}
	}

	@Test
	void ca4_clienteRecebe403NaListaENoTotal() throws Exception {
		ClienteDaApi cliente = entrar("renata.duarte@exemplo.com.br");
		assertThat(mvc.perform(cliente.comSessao(get("/api/alertas"))).andReturn().getResponse().getStatus())
			.isEqualTo(403);
		assertThat(mvc.perform(cliente.comSessao(get("/api/alertas/total"))).andReturn().getResponse().getStatus())
			.isEqualTo(403);
	}

	@Test
	void ca6_numerosDoCartaoDoInicioSaoOsDaTelaELevamAoGrupo() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String inicio = diretor.inicio().getContentAsString(StandardCharsets.UTF_8);
		String bloco = "$.cartoes[*].blocos[?(@.chave == 'alertas')].detalhes[*]";

		assertThat(JsonPath.<List<Integer>>read(inicio, bloco + ".valor")).containsExactly(2, 2, 3);
		assertThat(JsonPath.<List<String>>read(inicio, bloco + ".link")).containsExactly(
				"/alertas?severidade=vencido", "/alertas?severidade=critico", "/alertas?severidade=atencao");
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

}
