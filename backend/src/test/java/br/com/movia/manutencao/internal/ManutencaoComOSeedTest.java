package br.com.movia.manutencao.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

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
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Demanda 024 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(ManutencaoComOSeedTest.ComRelogio.class)
class ManutencaoComOSeedTest {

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
		BancoComOSeed.registrar(registro, "movia_manutencao_seed");
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca1_kanbanComAsColunasDaMassa_5Abertas_0241ParadaHa1h_0231Retrabalho_eA0230NasCanceladas() throws Exception {
		List<Map<String, Object>> os = JsonPath.read(ler(entrar("edson.pires@exemplo.com.br"), "/api/manutencao/os"),
				"$");

		Map<String, List<Object>> porStatus = os.stream()
			.collect(Collectors.groupingBy(o -> (String) o.get("status"), LinkedHashMap::new,
					Collectors.mapping(o -> o.get("numero"), Collectors.toList())));
		assertThat(porStatus).containsEntry("aberta", List.of("OS-0239", "OS-0240")) // abertura mais recente primeiro (RN-4)
			.containsEntry("em_diagnostico", List.of("OS-0241"))
			.containsEntry("aguardando_peca", List.of("OS-0236"))
			.containsEntry("em_execucao", List.of("OS-0238"))
			.containsEntry("concluida", List.of("OS-0235", "OS-0233", "OS-0231"))
			.containsEntry("cancelada", List.of("OS-0230"));
		assertThat(os.stream()
			.filter(o -> List.of("aberta", "em_diagnostico", "aguardando_peca", "em_execucao").contains(o.get("status"))))
			.hasSize(5);

		Map<String, Object> os0241 = daOs(os, "OS-0241");
		assertThat(os0241).containsEntry("impedeRodar", true)
			.containsEntry("deixaNaOficina", true)
			.containsEntry("paradoHoras", 1)
			.containsEntry("veiculo", "1009");
		assertThat(daOs(os, "OS-0238")).containsEntry("deixaNaOficina", true).containsEntry("paradoHoras", 22);
		assertThat(daOs(os, "OS-0231")).containsEntry("retrabalho", true).containsEntry("paradoHoras", null);
		// O 1005 e o 1017 têm OS abertas sem "impede rodar": não estão na oficina (RN-3).
		assertThat(daOs(os, "OS-0240")).containsEntry("deixaNaOficina", false).containsEntry("paradoHoras", null);
		assertThat(daOs(os, "OS-0239")).containsEntry("deixaNaOficina", false);
		assertThat(daOs(os, "OS-0239").get("oficina")).isEqualTo("Terceirizada — Refrigeração Frio Bom (fictícia)");
	}

	@Test
	void ca2_detalheDa0241EMotivoDaCancelada0230() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> os = JsonPath.read(ler(diretor, "/api/manutencao/os"), "$");

		String detalhe = ler(diretor, "/api/manutencao/os/" + daOs(os, "OS-0241").get("id"));
		assertThat(JsonPath.<String>read(detalhe, "$.numero")).isEqualTo("OS-0241");
		assertThat(JsonPath.<String>read(detalhe, "$.veiculo")).isEqualTo("1009");
		assertThat(JsonPath.<String>read(detalhe, "$.tipo")).isEqualTo("corretiva");
		assertThat(JsonPath.<String>read(detalhe, "$.status")).isEqualTo("em_diagnostico");
		assertThat(JsonPath.<String>read(detalhe, "$.origem")).isEqualTo("ocorrência OC-0405 (quebra em viagem)");
		assertThat(JsonPath.<String>read(detalhe, "$.oficina")).isEqualTo("Própria");
		assertThat(JsonPath.<String>read(detalhe, "$.responsavel")).isEqualTo("Edson Pires");
		// Amanhã às 12:00 em São Paulo.
		assertThat(JsonPath.<String>read(detalhe, "$.previsao")).isEqualTo("2026-10-07T15:00:00Z");
		assertThat(JsonPath.<String>read(detalhe, "$.abertura")).isEqualTo("2026-10-06T08:40:00Z");

		String cancelada = ler(diretor, "/api/manutencao/os/" + daOs(os, "OS-0230").get("id"));
		assertThat(JsonPath.<String>read(cancelada, "$.motivoCancelamento"))
			.isEqualTo("Duplicada (feita junto com a OS-0228).");
		String concluida = ler(diretor, "/api/manutencao/os/" + daOs(os, "OS-0233").get("id"));
		assertThat(JsonPath.<String>read(concluida, "$.observacao")).startsWith("Alinhamento do 1003 está vencido");
	}

	@Test
	void ca3_plano88Linhas_2Vencidas_1Proxima_85EmDia_nessaOrdem() throws Exception {
		List<Map<String, Object>> plano = JsonPath.read(ler(entrar("julio.ramos@exemplo.com.br"),
				"/api/manutencao/plano"), "$");

		assertThat(plano).hasSize(88);
		assertThat(plano.subList(0, 3)).extracting(p -> p.get("veiculo") + " · " + p.get("item") + " · "
				+ p.get("situacao") + " · " + p.get("faltamKm"))
			.containsExactly("1003 · Alinhamento e balanceamento · vencida · -1200",
					"1015 · Revisão de freios · vencida · -150",
					"1005 · Troca de óleo do motor e filtros · proxima · 420");
		assertThat(plano.subList(3, 88)).allMatch(p -> "em_dia".equals(p.get("situacao")));
		assertThat(plano.getFirst()).containsEntry("medida", "km").containsEntry("progresso", 100);
	}

	@Test
	void ca4_fichaDo1009NaOficinaComA0241_1015TambemNaOficina_1005E1017NaFrota_1011Parado_1001SemOs()
			throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		Map<String, String> ids = new HashMap<>();
		for (Map<String, Object> o : JsonPath.<List<Map<String, Object>>>read(ler(edson, "/api/onibus"), "$")) {
			ids.put((String) o.get("prefixo"), (String) o.get("id"));
		}

		String ficha1009 = ler(edson, "/api/onibus/" + ids.get("1009"));
		assertThat(JsonPath.<String>read(ficha1009, "$.oficina.numero")).isEqualTo("OS-0241");
		assertThat(JsonPath.<String>read(ficha1009, "$.oficina.status")).isEqualTo("em_diagnostico");
		assertThat(JsonPath.<String>read(ficha1009, "$.oficina.previsao")).isEqualTo("2026-10-07T15:00:00Z");
		assertThat(JsonPath.<String>read(ler(edson, "/api/onibus/" + ids.get("1015")), "$.oficina.numero"))
			.isEqualTo("OS-0238");
		for (String naFrota : List.of("1005", "1017", "1011", "1001")) {
			assertThat(JsonPath.<Object>read(ler(edson, "/api/onibus/" + ids.get(naFrota)), "$.oficina")).as(naFrota)
				.isNull();
		}
		assertThat(JsonPath.<Boolean>read(ler(edson, "/api/onibus/" + ids.get("1011")),
				"$.situacaoDocumental.indisponivel")).isTrue();

		String aba1009 = ler(edson, "/api/manutencao/onibus/" + ids.get("1009"));
		assertThat(JsonPath.<List<String>>read(aba1009, "$.os[*].numero")).containsExactly("OS-0241");
		assertThat(JsonPath.<List<String>>read(aba1009, "$.plano[*].item")).hasSize(5);
		assertThat(JsonPath.<List<String>>read(ler(edson, "/api/manutencao/onibus/" + ids.get("1008")), "$.os[*].numero"))
			.containsExactly("OS-0236", "OS-0231");
		assertThat(JsonPath.<List<String>>read(ler(edson, "/api/manutencao/onibus/" + ids.get("1001")), "$.os"))
			.isEmpty();
	}

	@Test
	void polimento_listaDeOnibusComNaOficinaEAProximaPreventiva() throws Exception {
		Map<String, Map<String, Object>> porPrefixo = new HashMap<>();
		for (Map<String, Object> o : JsonPath.<List<Map<String, Object>>>read(
				ler(entrar("diretor.lessa@exemplo.com.br"), "/api/onibus"), "$")) {
			porPrefixo.put((String) o.get("prefixo"), o);
		}

		assertThat(numeroDaOficina(porPrefixo.get("1009"))).isEqualTo("OS-0241");
		assertThat(numeroDaOficina(porPrefixo.get("1015"))).isEqualTo("OS-0238");
		for (String fora : List.of("1001", "1005", "1011", "1017")) {
			assertThat(porPrefixo.get(fora).get("oficina")).as(fora).isNull();
		}
		assertThat(proxima(porPrefixo.get("1003"))).isEqualTo("Alinhamento e balanceamento · vencida · -1200");
		assertThat(proxima(porPrefixo.get("1015"))).isEqualTo("Revisão de freios · vencida · -150");
		assertThat(proxima(porPrefixo.get("1005"))).isEqualTo("Troca de óleo do motor e filtros · proxima · 420");
		assertThat(porPrefixo.values()).filteredOn(o -> Boolean.TRUE.equals(o.get("ativo")))
			.allMatch(o -> o.get("proximaPreventiva") != null);
	}

	@SuppressWarnings("unchecked")
	private static String numeroDaOficina(Map<String, Object> onibus) {
		return (String) ((Map<String, Object>) onibus.get("oficina")).get("numero");
	}

	@SuppressWarnings("unchecked")
	private static String proxima(Map<String, Object> onibus) {
		Map<String, Object> p = (Map<String, Object>) onibus.get("proximaPreventiva");
		return p.get("item") + " · " + p.get("situacao") + " · " + p.get("faltamKm");
	}

	@Test
	void ca5_homeDoDiretor_15de18Prontos_3Parados_aCorretivaNaOficinaEAPreventivaEmRevisao() throws Exception {
		MockHttpServletResponse r = entrar("diretor.lessa@exemplo.com.br").inicio();
		String corpo = r.getContentAsString(StandardCharsets.UTF_8);
		String frota = "$.cartoes[*].blocos[?(@.chave == 'frota')]";

		// 031, RN-8: a OS-0241 (corretiva) deixa o 1009 na "oficina"; a OS-0238 (preventiva), o 1015 em "revisão".
		assertThat(JsonPath.<List<Integer>>read(corpo, frota + ".principal.valor")).containsExactly(15);
		assertThat(JsonPath.<List<String>>read(corpo, frota + ".detalhes[*].rotulo"))
			.containsExactly("parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido)");
		assertThat(JsonPath.<List<Integer>>read(corpo, frota + ".detalhes[*].valor")).containsExactly(3);
	}

	@Test
	void ca6_clienteRecebe403EmProblemDetail() throws Exception {
		ClienteDaApi renata = entrar("renata.duarte@exemplo.com.br");
		for (String url : List.of("/api/manutencao/os", "/api/manutencao/plano",
				"/api/manutencao/os/00000000-0000-0000-0000-000000000001",
				"/api/manutencao/onibus/00000000-0000-0000-0000-000000000001")) {
			MockHttpServletResponse r = mvc.perform(renata.comSessao(get(url))).andReturn().getResponse();
			assertThat(r.getStatus()).as(url).isEqualTo(403);
			assertThat(r.getContentType()).as(url).startsWith("application/problem+json");
			assertThat(r.getContentAsString(StandardCharsets.UTF_8)).as(url).contains("não tem acesso");
		}
	}

	@Test
	void ca8_seedCom9OsE88PlanosComAsSituacoesDaMassa() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		JsonNode massa = JsonMapper.builder()
			.build()
			.readTree(Files.readString(Path.of("..", "docs", "design", "dados-ficticios.json")));

		List<Map<String, Object>> os = JsonPath.read(ler(diretor, "/api/manutencao/os"), "$");
		assertThat(os).hasSize(massa.get("ordens_servico").size()).hasSize(9);

		List<Map<String, Object>> plano = JsonPath.read(ler(diretor, "/api/manutencao/plano"), "$");
		Map<String, Map<String, Object>> porChave = plano.stream()
			.collect(Collectors.toMap(p -> p.get("veiculo") + ":" + p.get("item"), p -> p));
		assertThat(massa.get("planos_preventiva").size()).isEqualTo(88);
		assertThat(porChave).hasSize(88);
		for (JsonNode p : massa.get("planos_preventiva")) {
			String chave = p.get("veiculo_prefixo").asString() + ":" + p.get("item").asString();
			Map<String, Object> lido = porChave.get(chave);
			assertThat(lido).as(chave).isNotNull();
			assertThat(lido.get("situacao")).as(chave).isEqualTo(p.get("situacao").asString());
			if (p.has("faltam_km")) {
				assertThat(lido.get("faltamKm")).as(chave).isEqualTo(p.get("faltam_km").asInt());
			}
			if (p.has("proxima_data")) {
				assertThat(lido.get("proximaData")).as(chave).isEqualTo(p.get("proxima_data").asString());
			}
		}
	}

	@Test
	void ca22_024bSeedComCustosELigacoesComOPlano_e0240SemHistorico() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> os = JsonPath.read(ler(diretor, "/api/manutencao/os"), "$");

		String os0238 = ler(diretor, "/api/manutencao/os/" + daOs(os, "OS-0238").get("id"));
		assertThat(JsonPath.<Double>read(os0238, "$.custoPecas")).isEqualTo(1840.0);
		assertThat(JsonPath.<Object>read(os0238, "$.custoMaoObra")).isNull();
		assertThat(JsonPath.<Object>read(os0238, "$.kmConclusao")).isNull();
		assertThat(JsonPath.<List<String>>read(os0238, "$.itensDoPlano[*].item"))
			.containsExactlyInAnyOrder("Revisão de freios", "Lubrificação geral");
		String os0231 = ler(diretor, "/api/manutencao/os/" + daOs(os, "OS-0231").get("id"));
		assertThat(JsonPath.<Double>read(os0231, "$.custoPecas")).isEqualTo(950.0);
		assertThat(JsonPath.<Double>read(os0231, "$.custoMaoObra")).isEqualTo(600.0);
		assertThat(JsonPath.<List<String>>read(os0231, "$.itensDoPlano")).isEmpty();
		assertThat(JsonPath.<List<String>>read(ler(diretor, "/api/manutencao/os/" + daOs(os, "OS-0240").get("id")),
				"$.itensDoPlano[*].item"))
			.containsExactly("Troca de óleo do motor e filtros");
		assertThat(JsonPath.<List<String>>read(ler(diretor, "/api/manutencao/os/" + daOs(os, "OS-0230").get("id")),
				"$.itensDoPlano[*].item"))
			.containsExactly("Lubrificação geral");
		// Nas listas, os itens do plano não vêm (só no detalhe).
		assertThat(daOs(os, "OS-0238").get("itensDoPlano")).isNull();

		// 024b CA-15: a OS-0240 do seed não tem nenhuma entrada no histórico.
		assertThat(JsonPath.<List<Object>>read(
				ler(diretor, "/api/manutencao/os/" + daOs(os, "OS-0240").get("id") + "/historico"), "$.itens"))
			.isEmpty();
	}

	// --- apoio ---

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private String ler(ClienteDaApi api, String url) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
		assertThat(r.getStatus()).as(url).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static Map<String, Object> daOs(List<Map<String, Object>> os, String numero) {
		return os.stream().filter(o -> numero.equals(o.get("numero"))).findFirst().orElseThrow();
	}

}
