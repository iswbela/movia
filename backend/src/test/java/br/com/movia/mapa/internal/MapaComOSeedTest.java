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
 * Demandas 025 e 040 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e
 * o relógio às 06:40 em São Paulo.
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
	void ca1_040_aFrotaInteiraPorSituacaoNaOrdemDaLista() throws Exception {
		String corpo = mapa("diretor.lessa@exemplo.com.br");

		assertThat(JsonPath.<String>read(corpo, "$.agora")).isEqualTo("06:40");
		assertThat(JsonPath.<List<String>>read(corpo, "$.onibus[*].prefixo")).hasSize(18);
		assertThat(prefixos(corpo, "em_viagem")).containsExactly("1001", "1002", "1003", "1017");
		assertThat(prefixos(corpo, "aguardando")).containsExactly("1004", "1005", "1006", "1007", "1013", "1014");
		assertThat(prefixos(corpo, "garagem")).containsExactly("1008", "1010", "1012", "1016", "1018");
		assertThat(prefixos(corpo, "oficina")).containsExactly("1009", "1015");
		assertThat(prefixos(corpo, "documento")).containsExactly("1011");
		// As linhas continuam na resposta, para o trajeto do ônibus aberto e o ?linha= (a tela não as desenha).
		assertThat(JsonPath.<List<String>>read(corpo, "$.linhas[*].codigo")).hasSize(12).startsWith("101", "102");
		assertThat(JsonPath.<List<Object>>read(corpo, "$.linhas[*].pontos[*]")).hasSize(50);
		assertThat(JsonPath.<Boolean>read(corpo, "$.garagemCadastrada")).isTrue();
	}

	@Test
	void ca2_040_osResumosDaLista() throws Exception {
		String corpo = mapa("diretor.lessa@exemplo.com.br");

		assertThat(campo(corpo, "1001", "resumo")).isEqualTo("Linha 101 · volta · chega 07:23");
		assertThat(campo(corpo, "1014", "resumo")).isEqualTo("Portaria — Laticínios Vertente · desde 04:50");
		assertThat(campo(corpo, "1004", "resumo")).isEqualTo("Rodoviária de Itabirito · desde 06:39");
		assertThat(campo(corpo, "1009", "resumo")).isEqualTo("OS-0241 · desde 05:40");
		assertThat(campo(corpo, "1015", "resumo")).isEqualTo("OS-0238 · desde ontem, 08:00");
		assertThat(campo(corpo, "1011", "resumo")).isEqualTo("Licença de fretamento vencida");
		assertThat(campo(corpo, "1012", "resumo")).isEqualTo("Sai 07:05 · linha 401");
		assertThat(campo(corpo, "1016", "resumo")).isEqualTo("Sai 07:25 · linha 402");
		for (String prefixo : List.of("1008", "1010", "1018")) {
			assertThat(campo(corpo, prefixo, "resumo")).as(prefixo).isEqualTo("Reserva livre");
		}
	}

	@Test
	void ca3_040_aBuscaDoThiagoEDaPlacaTemOQueProcurar() throws Exception {
		String corpo = mapa("diretor.lessa@exemplo.com.br");

		// A tela procura no motorista da viagem atual ou da próxima: só o 1012 sai com o Thiago Santos.
		List<String> comThiago = JsonPath.<List<Map<String, Object>>>read(corpo, "$.onibus[*]")
			.stream()
			.filter(o -> String.valueOf(JsonPath.<Object>read(o, "$.motorista")).contains("Thiago")
					|| String.valueOf(JsonPath.<Object>read(o, "$.proximas")).contains("Thiago"))
			.map(o -> (String) o.get("prefixo"))
			.toList();
		assertThat(comThiago).containsExactly("1012");
		assertThat(campo(corpo, "1009", "placa")).isEqualTo("HDP0R23");
	}

	@Test
	void ca4_040_osEmViagemNaPosicaoDa025EOsParadosNoLocal() throws Exception {
		String corpo = mapa("diretor.lessa@exemplo.com.br");

		Map<String, Object> o1001 = onibus(corpo, "1001");
		assertThat(((Number) o1001.get("latitude")).doubleValue()).isCloseTo(-20.126, within(0.001));
		assertThat(((Number) o1001.get("longitude")).doubleValue()).isCloseTo(-43.900, within(0.001));
		assertThat(corpo).doesNotContain("posicao");

		Map<String, Object> ferrovale = local(corpo, "Portaria — Metalúrgica Ferrovale");
		Map<String, Object> vertente = local(corpo, "Portaria — Laticínios Vertente");
		Map<String, Object> itabirito = local(corpo, "Rodoviária de Itabirito");
		Map<String, Object> garagem = local(corpo, "Garagem Irmãos Lessa");
		assertThat(garagem).containsEntry("latitude", -19.93).containsEntry("longitude", -44.07)
			.containsEntry("descricao", "Contagem · pátio e oficina própria")
			.containsEntry("garagem", true);
		assertThat(ferrovale).containsEntry("descricao", "Metalúrgica Ferrovale");

		for (String p : List.of("1005", "1006", "1007")) {
			assertNoLocal(corpo, p, ferrovale);
		}
		for (String p : List.of("1013", "1014")) {
			assertNoLocal(corpo, p, vertente);
		}
		assertNoLocal(corpo, "1004", itabirito);
		for (String p : List.of("1008", "1009", "1010", "1011", "1012", "1015", "1016", "1018")) {
			assertNoLocal(corpo, p, garagem);
		}
		assertThat(JsonPath.<List<String>>read(corpo, "$.locais[*].nome")).containsExactlyInAnyOrder(
				"Garagem Irmãos Lessa", "Portaria — Metalúrgica Ferrovale", "Portaria — Laticínios Vertente",
				"Rodoviária de Itabirito");
	}

	@Test
	void ca5_040_oPainelDo1001EmViagem() throws Exception {
		String corpo = mapa("diretor.lessa@exemplo.com.br");
		Map<String, Object> o = onibus(corpo, "1001");

		assertThat(o).containsEntry("tipo", "onibus").containsEntry("linha", "101").containsEntry("placa", "GWK4R35")
			.containsEntry("ficha", "Volkswagen 17.230 OD · Marcopolo Torino · 2019 · 44 lugares · com ar");
		Map<String, Object> v = JsonPath.read(o, "$.viagem");
		assertThat(v).containsEntry("numero", "010")
			.containsEntry("linhaNome", "Mina Pedra Alta → Contagem (Eldorado)")
			.containsEntry("cliente", "Mineração Pedra Alta")
			.containsEntry("sentido", "volta")
			.containsEntry("turno", "C")
			.containsEntry("saida", "06:08")
			.containsEntry("chegadaEstimada", "07:23")
			.containsEntry("minutosParaChegar", 43)
			.containsEntry("percentual", 43)
			.containsEntry("proximoPonto", "Posto da BR-040 (km 530)")
			.containsEntry("horaDoProximo", "06:53");
		assertThat((Integer) v.get("kmFaltando")).isPositive();
		assertThat(((Number) v.get("rumo")).doubleValue()).isBetween(0.0, 360.0);
		List<String> passados = JsonPath.read(v, "$.itinerario[?(@.passado == true)].nome");
		List<String> todos = JsonPath.read(v, "$.itinerario[*].nome");
		assertThat(passados).containsExactly("Portaria — Mineração Pedra Alta");
		assertThat(todos.get(passados.size())).isEqualTo("Posto da BR-040 (km 530)");
		assertThat(JsonPath.<String>read(v, "$.itinerario[1].hora")).isEqualTo("06:53");
		assertThat(JsonPath.<Map<String, Object>>read(o, "$.motorista")).containsEntry("nome", "Fernando Martins")
			.containsEntry("telefone", "31900001003");
		// Até 4 (RN-8): a massa tem também a volta das 22:05 com o 1001, além das 3 que o CA cita.
		assertThat(JsonPath.<List<String>>read(o, "$.proximas[*].hora")).containsExactly("12:35", "14:05", "20:35",
				"22:05");
		assertThat(JsonPath.<List<String>>read(o, "$.proximas[*].linha")).containsOnly("101");
	}

	@Test
	void ca6_040_osPaineisDosParados() throws Exception {
		String corpo = mapa("diretor.lessa@exemplo.com.br");

		Map<String, Object> o1009 = onibus(corpo, "1009");
		assertThat(o1009).containsEntry("desde", "05:40");
		assertThat(JsonPath.<String>read(o1009, "$.oficina.os")).isEqualTo("OS-0241");
		assertThat(JsonPath.<String>read(o1009, "$.oficina.descricao")).isNotBlank();
		assertThat(JsonPath.<List<String>>read(o1009, "$.proximas[*].hora")).containsExactly("14:10", "15:05", "23:53");
		assertThat(JsonPath.<List<String>>read(o1009, "$.proximas[*].linha")).containsOnly("302");

		Map<String, Object> o1011 = onibus(corpo, "1011");
		assertThat(JsonPath.<Map<String, Object>>read(o1011, "$.documento"))
			.containsEntry("tipo", "Licença de fretamento")
			.containsEntry("vencidoEm", "30/09/2026");
		assertThat(JsonPath.<List<Object>>read(o1011, "$.proximas")).isEmpty();

		Map<String, Object> o1007 = onibus(corpo, "1007");
		assertThat(o1007).containsEntry("chegouDe", "Cobriu a linha 302 no lugar do 1009 — chegou com 41 min de atraso")
			.containsEntry("desde", "06:31");
		assertThat(JsonPath.<String>read(o1007, "$.motorista.nome")).isEqualTo("Vinícius Lima");

		assertThat(onibus(corpo, "1005")).containsEntry("chegouDe", "Chegou da linha 301 (ida das 05:10)");

		Map<String, Object> o1010 = onibus(corpo, "1010");
		assertThat(o1010).containsEntry("localId", "garagem").containsEntry("motorista", null);
		assertThat(JsonPath.<List<Object>>read(o1010, "$.proximas")).isEmpty();

		Map<String, Object> o1012 = onibus(corpo, "1012");
		assertThat(JsonPath.<String>read(o1012, "$.proximas[0].hora")).isEqualTo("07:05");
		assertThat(JsonPath.<String>read(o1012, "$.motorista.nome")).isEqualTo("Thiago Santos");
	}

	@Test
	void ca8_040_trafegoEAdministrativoVeemOsTelefones_manutencaoEClienteRecebem403() throws Exception {
		for (String email : List.of("julio.ramos@exemplo.com.br", "patricia.moura@exemplo.com.br")) {
			String corpo = mapa(email);
			assertThat(JsonPath.<List<String>>read(corpo, "$.onibus[*].prefixo")).as(email).hasSize(18);
			assertThat(campo(corpo, "1001", "motorista")).as(email).contains("31900001003");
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

	private String mapa(String email) throws Exception {
		return corpo(chamar(entrar(email), "/api/mapa"));
	}

	private static List<String> prefixos(String corpo, String situacao) {
		return JsonPath.read(corpo, "$.onibus[?(@.situacao == '" + situacao + "')].prefixo");
	}

	private static Map<String, Object> onibus(String corpo, String prefixo) {
		return JsonPath.<List<Map<String, Object>>>read(corpo, "$.onibus[?(@.prefixo == '" + prefixo + "')]")
			.getFirst();
	}

	private static String campo(String corpo, String prefixo, String nome) {
		return String.valueOf(onibus(corpo, prefixo).get(nome));
	}

	private static Map<String, Object> local(String corpo, String nome) {
		return JsonPath.<List<Map<String, Object>>>read(corpo, "$.locais[?(@.nome == '" + nome + "')]").getFirst();
	}

	private static void assertNoLocal(String corpo, String prefixo, Map<String, Object> local) {
		Map<String, Object> o = onibus(corpo, prefixo);
		assertThat(o.get("localId")).as(prefixo).isEqualTo(local.get("id"));
		assertThat(((Number) o.get("latitude")).doubleValue()).as(prefixo)
			.isEqualTo(((Number) local.get("latitude")).doubleValue());
		assertThat(((Number) o.get("longitude")).doubleValue()).as(prefixo)
			.isEqualTo(((Number) local.get("longitude")).doubleValue());
	}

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
