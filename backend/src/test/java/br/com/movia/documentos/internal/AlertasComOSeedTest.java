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
 * Demandas 016a e 017a: {@code GET /api/alertas} e {@code GET /api/alertas/total} com a massa da IML
 * (seed do perfil local, isolamento ligado) e o relógio dos testes, 06/10/2026, 06:40 em São Paulo.
 * Desde a 017a, as 3 preventivas da massa (1003, 1015 e 1005) entram depois dos documentos de cada
 * grupo: 7 documentos + 3 preventivas.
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
	void ca1_016a_017a_ca14_016c_diretorVeOsDocumentosAsPreventivasEOAvisoDo1009NosGruposENaOrdem() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String corpo = alertas(diretor);

		assertThat(JsonPath.<Integer>read(corpo, "$.criticoDias")).isEqualTo(15);
		assertThat(JsonPath.<Integer>read(corpo, "$.atencaoDias")).isEqualTo(30);
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].texto")).containsExactly(
				"Licença de fretamento — ônibus 1011", "Exame toxicológico — Rogério Campos",
				"Alinhamento e balanceamento — ônibus 1003", "Revisão de freios — micro 1015",
				"Quebrou / não liga — ônibus 1009", "Seguro APP/RC — ônibus 1003", "CNH — Sabrina Silva",
				"Aferição do cronotacógrafo — ônibus 1006", "CRLV — micro 1014",
				"Curso de transporte coletivo — Thiago Santos", "Troca de óleo do motor e filtros — ônibus 1005");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].severidade")).containsExactly("vencido",
				"vencido", "vencido", "vencido", "vencido", "critico", "critico", "atencao", "atencao", "atencao",
				"atencao");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].prazo")).containsExactly("vencido há 6 dias",
				"vencido há 1 dia", "vencida há 1.200 km", "vencida há 150 km", "Em andamento · Júlio Ramos (tráfego)",
				"vence em 9 dias", "vence em 14 dias", "vence em 22 dias", "vence em 25 dias", "vence em 28 dias",
				"faltam 420 km");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].validade")).containsExactly("2026-09-30",
				"2026-10-05", null, null, null, "2026-10-15", "2026-10-20", "2026-10-28", "2026-10-31", "2026-11-03",
				"2027-02-01");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].categoria")).containsExactly("documento",
				"documento", "preventiva", "preventiva", "problema", "documento", "documento", "documento", "documento",
				"documento", "preventiva");
		assertThat(JsonPath.<String>read(corpo, "$.alertas[1].donoTipo")).isEqualTo("motorista");
		assertThat(JsonPath.<String>read(corpo, "$.alertas[0].donoTipo")).isEqualTo("veiculo");
		// 016c, CA-14: a linha do aviso, com "avisado às 05:29" e o link "Ver o aviso" (o id do aviso).
		assertThat(JsonPath.<String>read(corpo, "$.alertas[4].complemento")).isEqualTo("avisado às 05:29");
		assertThat(JsonPath.<String>read(corpo, "$.alertas[4].detalhe.pendencia")).isNotBlank();
		assertThat(total(diretor)).isEqualTo(11);
	}

	@Test
	void ca1_ca3_017a_linhasDePreventivaComPorKmEAOsAbertaDa0238EDa0240() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String corpo = alertas(diretor);

		List<Map<String, Object>> preventivas = JsonPath.read(corpo, "$.alertas[?(@.categoria == 'preventiva')]");
		// RN-4: "por km" no item só por km; a data do próximo no item por km e dias (a troca de óleo do 1005).
		assertThat(preventivas).extracting(p -> p.get("complemento")).containsExactly("por km", "por km", null);
		assertThat(preventivas).extracting(p -> p.get("validade")).containsExactly(null, null, "2027-02-01");
		assertThat(preventivas).extracting(p -> p.get("donoTipo")).containsOnly("veiculo");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[?(@.categoria == 'preventiva')].detalhe.item"))
			.containsExactly("Alinhamento e balanceamento", "Revisão de freios", "Troca de óleo do motor e filtros");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[?(@.categoria == 'preventiva')].detalhe.veiculo"))
			.containsExactly("1003", "1015", "1005");
		// RN-5: o 1003 não tem OS (Gerar OS); o 1015 está na OS-0238 e o 1005 na OS-0240.
		assertThat(((Map<?, ?>) preventivas.get(0).get("detalhe")).get("osAberta")).isNull();
		assertThat(JsonPath.<List<String>>read(corpo,
				"$.alertas[?(@.categoria == 'preventiva')].detalhe.osAberta.numero"))
			.containsExactly("OS-0238", "OS-0240");
		// O dono é o ônibus, para o "Ver plano" (ficha na aba Manutenção).
		assertThat(preventivas).allSatisfy(
				p -> assertThat(p.get("donoId")).isEqualTo(((Map<?, ?>) p.get("detalhe")).get("veiculoId")));
		// Os documentos não têm complemento nem detalhe.
		assertThat(JsonPath.<List<Object>>read(corpo, "$.alertas[?(@.categoria == 'documento')].complemento"))
			.containsOnlyNulls();
		assertThat(JsonPath.<List<Object>>read(corpo, "$.alertas[?(@.categoria == 'documento')].detalhe"))
			.containsOnlyNulls();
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
		// As preventivas da massa são por km: o dia não as muda (017a).
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].severidade")).containsExactly("vencido",
				"vencido", "vencido", "vencido", "vencido", "vencido", "critico", "critico", "critico", "atencao",
				"atencao");
		// 016c: o aviso do 1009 continua aberto, agora "avisado em 06/10/2026".
		assertThat(alertas.stream().filter(a -> "problema".equals(a.get("categoria"))).map(a -> a.get("complemento")))
			.containsExactly("avisado em 06/10/2026");
	}

	@Test
	void ca4_016a_ca6_017a_ca14_016c_manutencaoVeOsAlertasDosOnibusAsPreventivasEOAviso_4_1_3_0() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		String corpo = alertas(edson);

		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].severidade")).containsExactly("vencido",
				"vencido", "vencido", "vencido", "critico", "atencao", "atencao", "atencao");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[?(@.categoria == 'problema')].texto"))
			.containsExactly("Quebrou / não liga — ônibus 1009");
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[?(@.categoria == 'preventiva')].texto"))
			.containsExactly("Alinhamento e balanceamento — ônibus 1003", "Revisão de freios — micro 1015",
					"Troca de óleo do motor e filtros — ônibus 1005");
		assertThat(corpo).doesNotContain("Rogério", "Sabrina", "Thiago", "motorista");
		assertThat(total(edson)).isEqualTo(8);
	}

	@Test
	void ca4_016a_ca3_017a_trafegoEAdministrativoVeemOsOnze() throws Exception {
		for (String email : List.of("julio.ramos@exemplo.com.br", "patricia.moura@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			String corpo = alertas(api);
			assertThat(JsonPath.<List<Object>>read(corpo, "$.alertas")).as(email).hasSize(11);
			assertThat(JsonPath.<List<String>>read(corpo,
					"$.alertas[?(@.categoria == 'preventiva')].detalhe.osAberta.numero"))
				.as(email)
				.containsExactly("OS-0238", "OS-0240");
			assertThat(total(api)).as(email).isEqualTo(11);
		}
	}

	@Test
	void ca4_016a_ca6_017a_clienteRecebe403EmProblemDetailNaListaENoTotal() throws Exception {
		ClienteDaApi cliente = entrar("renata.duarte@exemplo.com.br");
		for (String rota : List.of("/api/alertas", "/api/alertas/total")) {
			MockHttpServletResponse r = mvc.perform(cliente.comSessao(get(rota))).andReturn().getResponse();
			assertThat(r.getStatus()).as(rota).isEqualTo(403);
			assertThat(r.getContentType()).as(rota).startsWith("application/problem+json");
			assertThat(r.getContentAsString(StandardCharsets.UTF_8)).as(rota).contains("não tem acesso");
		}
	}

	@Test
	void ca6_016a_ca7_017a_numerosDoCartaoDoInicioSaoOsDaTelaELevamAAlertas() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String inicio = diretor.inicio().getContentAsString(StandardCharsets.UTF_8);
		String bloco = "$.cartoes[*].blocos[?(@.chave == 'vencimentos')]";

		// 016c, CA-14: o aviso do 1009 entra em Vencido também no cartão. 031, RN-9: o cartão "Vencimentos" mostra
		// os vencidos e os críticos ("vencem em até 15 dias") e leva a /alertas.
		assertThat(JsonPath.<List<Integer>>read(inicio, bloco + ".principal.valor")).containsExactly(5);
		assertThat(JsonPath.<List<Integer>>read(inicio, bloco + ".detalhes[*].valor")).containsExactly(2);
		assertThat(JsonPath.<List<String>>read(inicio, bloco + ".principal.link")).containsExactly("/alertas");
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
