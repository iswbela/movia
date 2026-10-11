package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.function.Function;
import java.util.function.Predicate;
import java.util.stream.Collectors;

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

/**
 * Demanda 037a: os campos de leitura da lista de ônibus ({@code GET /api/onibus}) com a massa da IML
 * (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(ListaDeOnibusComOSeedTest.ComRelogio.class)
class ListaDeOnibusComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");

	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String ADMIN = "marcela.bastos@exemplo.com.br";
	static final String MANUTENCAO = "edson.pires@exemplo.com.br";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_lista_onibus_seed");
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca1_ca2_situacaoDoDia_15ProntosParaRodar_4EmViagem_2NaOficina_1Parado() throws Exception {
		Map<String, Map<String, Object>> frota = porPrefixo(lista(entrar(DIRETOR)));

		assertThat(frota).hasSize(18);
		Map<String, List<String>> porSituacao = frota.values()
			.stream()
			.collect(Collectors.groupingBy(o -> (String) o.get("situacao"), TreeMap::new,
					Collectors.mapping(o -> (String) o.get("prefixo"), Collectors.toList())));
		assertThat(porSituacao).containsOnlyKeys("pronto", "viagem", "oficina", "parado");
		assertThat(porSituacao.get("viagem")).containsExactly("1001", "1002", "1003", "1017");
		assertThat(porSituacao.get("oficina")).containsExactly("1009", "1015");
		assertThat(porSituacao.get("parado")).containsExactly("1011");
		assertThat(porSituacao.get("pronto")).hasSize(11);

		// A nota da oficina vem da abertura da OS: 0241 aberta hoje às 05:40, 0238 ontem às 08:00.
		assertThat(JsonPath.<String>read(frota.get("1009"), "$.oficina.numero")).isEqualTo("OS-0241");
		assertThat(JsonPath.<String>read(frota.get("1009"), "$.oficina.abertura")).isEqualTo("2026-10-06T08:40:00Z");
		assertThat(JsonPath.<String>read(frota.get("1015"), "$.oficina.numero")).isEqualTo("OS-0238");
		assertThat(JsonPath.<String>read(frota.get("1015"), "$.oficina.abertura")).isEqualTo("2026-10-05T11:00:00Z");
		// A viagem em andamento de hoje.
		assertThat(JsonPath.<String>read(frota.get("1001"), "$.viagemEmAndamento.codigo")).isEqualTo("V-20261006-010");
		assertThat(frota.get("1004").get("viagemEmAndamento")).isNull();
		// 1011: licença de fretamento vencida em 30/09.
		assertThat(JsonPath.<String>read(frota.get("1011"), "$.situacaoDocumental.vencidos[0].tipo"))
			.isEqualTo("Licença de fretamento");
	}

	@Test
	void ca4_linhaPadraoClienteEIdadeMaximaDoContrato_eReserva() throws Exception {
		Map<String, Map<String, Object>> frota = porPrefixo(lista(entrar(DIRETOR)));

		assertThat(linha(frota, "1002")).containsEntry("codigo", "102")
			.containsEntry("cliente", "Mineração Pedra Alta")
			.containsEntry("idadeMaxima", 8)
			.containsEntry("menorLinhaDoCliente", "101")
			.containsEntry("maiorLinhaDoCliente", "104")
			.containsEntry("maisLinhas", 0);
		assertThat(linha(frota, "1001")).containsEntry("codigo", "101").containsEntry("cliente", "Mineração Pedra Alta");
		assertThat(linha(frota, "1009")).containsEntry("codigo", "302")
			.containsEntry("cliente", "Metalúrgica Ferrovale")
			.containsEntry("idadeMaxima", 10);
		for (String reserva : List.of("1007", "1008", "1010", "1011", "1015", "1018")) {
			assertThat(frota.get(reserva).get("linhaPadrao")).as(reserva).isNull();
		}
	}

	@Test
	void ca5_proximoVencimentoEProximaPreventiva() throws Exception {
		Map<String, Map<String, Object>> frota = porPrefixo(lista(entrar(DIRETOR)));

		assertThat(vencimento(frota, "1003")).containsEntry("tipo", "Seguro APP/RC")
			.containsEntry("validade", "2026-10-15")
			.containsEntry("dias", 9);
		assertThat(frota.get("1003").get("documentos")).isEqualTo("vencendo");
		assertThat(vencimento(frota, "1011")).containsEntry("tipo", "Licença de fretamento")
			.containsEntry("validade", "2026-09-30")
			.containsEntry("situacao", "VENCIDO");
		assertThat(vencimento(frota, "1009")).containsEntry("tipo", "CRLV")
			.containsEntry("validade", "2027-04-01")
			.containsEntry("situacao", "EM_DIA");

		assertThat(JsonPath.<String>read(frota.get("1003"), "$.proximaPreventiva.item"))
			.isEqualTo("Alinhamento e balanceamento");
		assertThat(JsonPath.<Integer>read(frota.get("1003"), "$.proximaPreventiva.faltamKm")).isEqualTo(-1200);
		assertThat(JsonPath.<String>read(frota.get("1005"), "$.proximaPreventiva.situacao")).isEqualTo("proxima");
		assertThat(JsonPath.<Integer>read(frota.get("1005"), "$.proximaPreventiva.faltamKm")).isEqualTo(420);
		assertThat(JsonPath.<String>read(frota.get("1015"), "$.proximaPreventiva.item")).isEqualTo("Revisão de freios");
		assertThat(JsonPath.<Integer>read(frota.get("1015"), "$.proximaPreventiva.faltamKm")).isEqualTo(-150);
	}

	@Test
	void ca6_contagensDosFiltrosDocumentosManutencaoECliente_eAFaixaDeAtencaoNoCabecalho() throws Exception {
		MockHttpServletResponse r = listar(entrar(DIRETOR));
		assertThat(r.getHeader("X-Faixa-Atencao-Dias")).isEqualTo("30");
		Map<String, Map<String, Object>> frota = porPrefixo(r.getContentAsString(StandardCharsets.UTF_8));

		assertThat(contar(frota, o -> (String) o.get("documentos"))).containsExactlyInAnyOrderEntriesOf(
				Map.of("em_dia", 14L, "vencendo", 3L, "vencido", 1L));
		assertThat(prefixos(frota, o -> "vencendo".equals(o.get("documentos")))).containsExactly("1003", "1006", "1014");

		assertThat(prefixos(frota, o -> manutencao(o, "preventivaVencida"))).containsExactly("1003", "1015");
		assertThat(prefixos(frota, o -> manutencao(o, "preventivaProxima"))).containsExactly("1005");
		assertThat(prefixos(frota, o -> ((Number) ((Map<?, ?>) o.get("manutencao")).get("consertosAbertos")).intValue() > 0))
			.containsExactly("1005", "1008", "1009", "1015", "1017");

		Map<String, Long> porCliente = contar(frota,
				o -> o.get("linhaPadrao") == null ? "Reserva" : (String) ((Map<?, ?>) o.get("linhaPadrao")).get("cliente"));
		assertThat(porCliente).containsExactlyInAnyOrderEntriesOf(Map.of("Mineração Pedra Alta", 4L,
				"Laticínios Vertente", 2L, "Metalúrgica Ferrovale", 3L, "Atlas Log — Centro de Distribuição", 2L,
				"Hospital Vida Plena", 1L, "Reserva", 6L));
	}

	@Test
	void ca8_soComPendencia_9Onibus() throws Exception {
		Map<String, Map<String, Object>> frota = porPrefixo(lista(entrar(DIRETOR)));

		assertThat(prefixos(frota, ListaDeOnibusComOSeedTest::comPendencia)).containsExactly("1003", "1005", "1006",
				"1008", "1009", "1011", "1014", "1015", "1017");
	}

	@Test
	void ca12_desativadoPelaAdmin_saiDaSituacaoDoDia() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		Map<String, Map<String, Object>> antes = porPrefixo(lista(admin));
		String id1008 = (String) antes.get("1008").get("id");
		try {
			MockHttpServletResponse r = mvc.perform(admin.comSessao(post("/api/onibus/" + id1008 + "/desativar"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"motivo\":\"vendido\"}")).andReturn().getResponse();
			assertThat(r.getStatus()).isEqualTo(200);

			Map<String, Map<String, Object>> depois = porPrefixo(lista(entrar(DIRETOR)));
			assertThat(depois.get("1008")).containsEntry("situacao", "desativado")
				.containsEntry("motivoDesativacao", "vendido")
				.containsEntry("ativo", false);
			assertThat(prefixos(depois, o -> !"desativado".equals(o.get("situacao")))).hasSize(17);
			assertThat(prefixos(depois, o -> List.of("pronto", "viagem").contains(o.get("situacao")))).hasSize(14);
		}
		finally {
			mvc.perform(admin.comSessao(post("/api/onibus/" + id1008 + "/reativar")).with(csrf()));
		}
	}

	@Test
	void ca14_manutencaoNaoRecebeLinhaClienteNemIdadeMaxima_eTemAMesmaSituacao() throws Exception {
		String json = lista(entrar(MANUTENCAO));
		Map<String, Map<String, Object>> frota = porPrefixo(json);

		assertThat(frota).hasSize(18);
		assertThat(frota.values()).allSatisfy(o -> {
			assertThat(o.get("linhaPadrao")).isNull();
			assertThat(o.get("viagemEmAndamento")).isNull();
		});
		assertThat(json).doesNotContain("Mineração Pedra Alta", "idadeMaxima\":8", "\"cliente\":\"");
		Map<String, Map<String, Object>> doDiretor = porPrefixo(lista(entrar(DIRETOR)));
		assertThat(contar(frota, o -> (String) o.get("situacao")))
			.isEqualTo(contar(doDiretor, o -> (String) o.get("situacao")));
	}

	@Test
	void ca15_administrativoETrafegoVeemOMesmoQueODiretor_clienteRecebe403() throws Exception {
		Map<String, Map<String, Object>> doDiretor = porPrefixo(lista(entrar(DIRETOR)));
		for (String email : List.of("patricia.moura@exemplo.com.br", "julio.ramos@exemplo.com.br")) {
			Map<String, Map<String, Object>> frota = porPrefixo(lista(entrar(email)));
			assertThat(frota.keySet()).as(email).isEqualTo(doDiretor.keySet());
			for (String prefixo : frota.keySet()) {
				assertThat(frota.get(prefixo).get("situacao")).as(email + " " + prefixo)
					.isEqualTo(doDiretor.get(prefixo).get("situacao"));
				assertThat(frota.get(prefixo).get("linhaPadrao")).as(email + " " + prefixo)
					.isEqualTo(doDiretor.get(prefixo).get("linhaPadrao"));
			}
		}
		assertThat(listar(entrar("renata.duarte@exemplo.com.br")).getStatus()).isEqualTo(403);
	}

	static boolean comPendencia(Map<String, Object> o) {
		return Boolean.TRUE.equals(o.get("ativo")) && (!"em_dia".equals(o.get("documentos"))
				|| manutencao(o, "preventivaVencida") || manutencao(o, "preventivaProxima")
				|| ((Number) ((Map<?, ?>) o.get("manutencao")).get("consertosAbertos")).intValue() > 0
				|| Boolean.TRUE.equals(o.get("problemaEmAberto")));
	}

	private static boolean manutencao(Map<String, Object> o, String campo) {
		return Boolean.TRUE.equals(((Map<?, ?>) o.get("manutencao")).get(campo));
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> linha(Map<String, Map<String, Object>> frota, String prefixo) {
		return (Map<String, Object>) frota.get(prefixo).get("linhaPadrao");
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> vencimento(Map<String, Map<String, Object>> frota, String prefixo) {
		return (Map<String, Object>) frota.get(prefixo).get("proximoVencimento");
	}

	private static List<String> prefixos(Map<String, Map<String, Object>> frota, Predicate<Map<String, Object>> filtro) {
		return frota.values().stream().filter(filtro).map(o -> (String) o.get("prefixo")).sorted().toList();
	}

	private static Map<String, Long> contar(Map<String, Map<String, Object>> frota,
			Function<Map<String, Object>, String> chave) {
		return frota.values().stream().collect(Collectors.groupingBy(chave, TreeMap::new, Collectors.counting()));
	}

	private static Map<String, Map<String, Object>> porPrefixo(String json) {
		List<Map<String, Object>> lista = JsonPath.read(json, "$");
		Map<String, Map<String, Object>> mapa = new LinkedHashMap<>();
		lista.forEach(o -> mapa.put((String) o.get("prefixo"), o));
		return mapa;
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse listar(ClienteDaApi api) throws Exception {
		return mvc.perform(api.comSessao(get("/api/onibus"))).andReturn().getResponse();
	}

	private String lista(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = listar(api);
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
