package br.com.movia.mapa.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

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
 * Demanda 025 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(MapaComOSeedTest.Configuracao.class)
class MapaComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String EM_VIAGEM = "$.cartoes[*].blocos[?(@.chave == 'em-viagem')]";

	@TestConfiguration
	static class Configuracao {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_mapa_seed");
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca1_12Linhas50PontosE4VeiculosComOsNumerosDaTabela() throws Exception {
		String corpo = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/mapa"));

		assertThat(JsonPath.<String>read(corpo, "$.agora")).isEqualTo("06:40");
		assertThat(JsonPath.<List<String>>read(corpo, "$.linhas[*].codigo")).hasSize(12).startsWith("101", "102");
		assertThat(JsonPath.<List<Object>>read(corpo, "$.linhas[*].pontos[*]")).hasSize(50);
		assertThat(JsonPath.<List<Object>>read(corpo, "$.linhas[*].pontos[?(@.chegada == true)]")).hasSize(12);
		assertThat(JsonPath.<List<String>>read(corpo, "$.linhas[*].pontos[?(@.chegada == true)].nome"))
			.contains("Portaria — Mineração Pedra Alta");

		assertThat(JsonPath.<List<String>>read(corpo, "$.veiculos[*].veiculo")).containsExactly("1001", "1002", "1003",
				"1017");
		assertThat(JsonPath.<List<String>>read(corpo, "$.veiculos[*].viagem")).containsExactly("010", "011", "012",
				"014");
		assertThat(JsonPath.<List<String>>read(corpo, "$.veiculos[*].linha")).containsExactly("101", "102", "103",
				"501");
		assertThat(JsonPath.<List<String>>read(corpo, "$.veiculos[*].sentido")).containsExactly("volta", "volta",
				"volta", "ida");
		assertThat(JsonPath.<List<String>>read(corpo, "$.veiculos[*].turno")).containsExactly("C", "C", "C",
				"Diurno");
		assertThat(JsonPath.<List<String>>read(corpo, "$.veiculos[*].motorista")).containsExactly("Fernando Martins",
				"Elaine Fonseca", "Rogério Campos", "Hélio Correia");
		assertThat(JsonPath.<List<String>>read(corpo, "$.veiculos[*].saida")).containsExactly("06:08", "06:06",
				"06:05", "06:16");
		assertThat(JsonPath.<List<Integer>>read(corpo, "$.veiculos[*].percentual")).containsExactly(43, 52, 78, 69);
		assertThat(JsonPath.<List<String>>read(corpo, "$.veiculos[*].chegadaEstimada")).containsExactly("07:23",
				"07:11", "06:50", "06:51");
	}

	@Test
	void ca2_aApiDevolveO1001EntreAPortariaEOPostoDaBr040ComOProximoPontoAs0653() throws Exception {
		String corpo = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/mapa"));
		Map<String, Object> v1001 = JsonPath.<List<Map<String, Object>>>read(corpo,
				"$.veiculos[?(@.veiculo == '1001')]").getFirst();

		assertThat(((Number) v1001.get("latitude")).doubleValue()).isCloseTo(-20.126, within(0.001));
		assertThat(((Number) v1001.get("longitude")).doubleValue()).isCloseTo(-43.900, within(0.001));
		assertThat(v1001).containsEntry("pontoAnterior", "Portaria — Mineração Pedra Alta")
			.containsEntry("proximoPonto", "Posto da BR-040 (km 530)")
			.containsEntry("horaDoProximo", "06:53");
		assertThat(corpo).doesNotContain("posicao");
	}

	@Test
	void ca4_trafegoEAdministrativoVeem_manutencaoEClienteRecebem403() throws Exception {
		for (String email : List.of("julio.ramos@exemplo.com.br", "patricia.moura@exemplo.com.br")) {
			String corpo = corpo(chamar(entrar(email), "/api/mapa"));
			assertThat(JsonPath.<List<Object>>read(corpo, "$.veiculos")).as(email).hasSize(4);
		}
		for (String email : List.of("edson.pires@exemplo.com.br", "renata.duarte@exemplo.com.br")) {
			assertThat(chamar(entrar(email), "/api/mapa").getStatus()).as(email).isEqualTo(403);
		}
	}

	@Test
	void ca6_cartaoEmViagemAgoraCom4VeiculosOMiniMapaEALegenda() throws Exception {
		String corpo = corpo(entrar("diretor.lessa@exemplo.com.br").inicio());
		Map<String, Object> bloco = JsonPath.<List<Map<String, Object>>>read(corpo, EM_VIAGEM).getFirst();

		assertThat(bloco.get("emBreve")).isEqualTo(false);
		assertThat(JsonPath.<Integer>read(bloco, "$.principal.valor")).isEqualTo(4);
		assertThat(JsonPath.<String>read(bloco, "$.principal.rotulo")).isEqualTo("em viagem");
		assertThat(JsonPath.<String>read(bloco, "$.principal.link")).isEqualTo("/mapa");
		assertThat(JsonPath.<List<String>>read(bloco, "$.lista[*].texto")).containsExactly("Linha 101 · 1001",
				"Linha 102 · 1002", "Linha 103 · 1003", "Linha 501 · 1017");
		assertThat(JsonPath.<List<String>>read(bloco, "$.lista[*].complemento")).containsExactly("chega 07:23",
				"chega 07:11", "chega 06:50", "chega 06:51");
		assertThat(JsonPath.<List<Integer>>read(bloco, "$.lista[*].percentual")).containsExactly(43, 52, 78, 69);
		assertThat(JsonPath.<String>read(bloco, "$.mapa.legenda")).isEqualTo("posição estimada às 06:40");
		assertThat(JsonPath.<List<String>>read(bloco, "$.mapa.marcadores[*].rotulo")).containsExactly("1001", "1002",
				"1003", "1017");
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[0].itens[?(@.rota == '/mapa')]")).isEmpty();
	}

	@Test
	void ca6_evsMostra0EmViagem_eAManutencaoVeOCartaoSemLink() throws Exception {
		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		Map<String, Object> evs = JsonPath.<List<Map<String, Object>>>read(corpo(equipe.inicio()), EM_VIAGEM)
			.getFirst();
		assertThat(JsonPath.<Integer>read(evs, "$.principal.valor")).isZero();
		assertThat(JsonPath.<List<Object>>read(evs, "$.lista")).isEmpty();
		assertThat(JsonPath.<List<Object>>read(evs, "$.mapa.marcadores")).isEmpty();

		Map<String, Object> manutencao = JsonPath
			.<List<Map<String, Object>>>read(corpo(entrar("edson.pires@exemplo.com.br").inicio()), EM_VIAGEM)
			.getFirst();
		assertThat(JsonPath.<Integer>read(manutencao, "$.principal.valor")).isEqualTo(4);
		assertThat(JsonPath.<Object>read(manutencao, "$.principal.link")).isNull();
		assertThat(JsonPath.<List<String>>read(manutencao, "$.mapa.marcadores[*].rotulo")).hasSize(4);
	}

	// --- apoio ---

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
