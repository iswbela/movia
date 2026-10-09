package br.com.movia.viagens.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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

/**
 * Demanda 018a com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(ViagensComOSeedTest.ComRelogio.class)
class ViagensComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_viagens_seed");
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca1_hojeTem53ViagensPelaSaidaPrevistaEA007ComOsDadosDaMassa() throws Exception {
		List<Map<String, Object>> hoje = lista(entrar("diretor.lessa@exemplo.com.br"), "hoje");

		assertThat(hoje).hasSize(53);
		assertThat(hoje.getFirst().get("numero")).isEqualTo("001");
		assertThat(hoje).extracting(v -> (String) v.get("saidaPrevista")).isSorted();
		assertThat(contarPorStatus(hoje)).containsEntry("concluida", 10L)
			.containsEntry("em_andamento", 4L)
			.containsEntry("programada", 39L);
		assertThat(hoje.stream().filter(v -> (Boolean) v.get("acimaDaTolerancia")).map(v -> v.get("numero")))
			.containsExactly("004", "007");

		Map<String, Object> v007 = daViagem(hoje, "007");
		assertThat(v007).containsEntry("saidaPrevista", "05:10")
			.containsEntry("saidaReal", "05:10")
			.containsEntry("cliente", "Metalúrgica Ferrovale")
			.containsEntry("linha", "302")
			.containsEntry("turno", "1º")
			.containsEntry("sentido", "ida")
			.containsEntry("veiculo", "1007")
			.containsEntry("motorista", "Vinícius Lima")
			.containsEntry("passageirosEmbarcados", 32)
			.containsEntry("passageirosPrevistos", 36)
			.containsEntry("status", "concluida")
			.containsEntry("atrasoMin", 41)
			.containsEntry("codigo", "V-20261006-007")
			.containsEntry("data", "2026-10-06");
	}

	@Test
	void ca2_jaAconteceramTemAs18DeSetembro_eMarcadasVazia() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> passadas = lista(diretor, null);

		assertThat(passadas).hasSize(18);
		assertThat(passadas.getFirst().get("data")).isEqualTo("2026-09-30");
		assertThat(passadas.getLast().get("data")).isEqualTo("2026-09-02");
		List<Map<String, Object>> naoRealizadas = passadas.stream()
			.filter(v -> "nao_realizada".equals(v.get("status")))
			.toList();
		assertThat(naoRealizadas).hasSize(5).allMatch(v -> v.get("motivo") != null);
		assertThat(passadas.stream().filter(v -> "concluida".equals(v.get("status"))))
			.hasSize(13)
			.allMatch(v -> (Boolean) v.get("acimaDaTolerancia"));
		assertThat(passadas).allMatch(v -> v.get("veiculo") == null && v.get("motorista") == null
				&& v.get("passageirosEmbarcados") == null && v.get("saidaReal") == null);
		Map<String, Object> pneu = passadas.stream()
			.filter(v -> "V-20260905-006".equals(v.get("codigo")))
			.findFirst()
			.orElseThrow();
		assertThat(pneu).containsEntry("motivo", "Pneu furado na saída da garagem").containsEntry("linha", "104");

		assertThat(lista(diretor, "marcadas")).isEmpty();
	}

	@Test
	void ca3_dadosDosFiltros_pedraAlta24_problema004e007_onibus1009() throws Exception {
		List<Map<String, Object>> hoje = lista(entrar("diretor.lessa@exemplo.com.br"), "hoje");

		assertThat(hoje.stream().filter(v -> "Mineração Pedra Alta".equals(v.get("cliente")))).hasSize(24);
		assertThat(hoje.stream()
			.filter(v -> (Boolean) v.get("acimaDaTolerancia") || "nao_realizada".equals(v.get("status")))
			.map(v -> v.get("numero"))).containsExactly("004", "007");
		assertThat(hoje.stream().filter(v -> "1009".equals(v.get("veiculo"))).map(v -> v.get("numero")))
			.containsExactly("031", "034", "051");
	}

	@Test
	void ca4_detalheDa007ComTrechosEPontos_eA053Extra() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> hoje = lista(diretor, "hoje");

		String v007 = corpo(chamar(diretor, "/api/viagens/" + daViagem(hoje, "007").get("id")));
		assertThat((String) JsonPath.read(v007, "$.resumo.status")).isEqualTo("concluida");
		assertThat((Integer) JsonPath.read(v007, "$.resumo.atrasoMin")).isEqualTo(41);
		assertThat(JsonPath.<List<String>>read(v007, "$.trechos[*].veiculo")).containsExactly("1009", "1007");
		assertThat(JsonPath.<List<String>>read(v007, "$.trechos[*].inicio")).containsExactly("05:10", "06:05");
		assertThat(JsonPath.<List<String>>read(v007, "$.trechos[*].fim")).containsExactly("05:28", "06:31");
		assertThat(JsonPath.<List<Integer>>read(v007, "$.trechos[*].kmInicial")).containsExactly(778303, 270361);
		assertThat((String) JsonPath.read(v007, "$.trechos[0].observacao")).isEqualTo("Quebrou no ponto 2");
		assertThat((String) JsonPath.read(v007, "$.observacao")).contains("quebrou no ponto 2");
		assertThat(JsonPath.<List<String>>read(v007, "$.pontos[*].nome")).hasSize(5)
			.startsWith("Praça da CEMIG")
			.endsWith("Portaria — Metalúrgica Ferrovale");

		String v053 = corpo(chamar(diretor, "/api/viagens/" + daViagem(hoje, "053").get("id")));
		assertThat((String) JsonPath.read(v053, "$.resumo.tipo")).isEqualTo("extra");
		assertThat((String) JsonPath.read(v053, "$.observacao")).contains("e-mail de 05/10");
	}

	@Test
	void ca7_cartaoViagensDeHojeComNumerosLinksELinhaDoTempo() throws Exception {
		String corpo = corpo(entrar("diretor.lessa@exemplo.com.br").inicio());
		String bloco = "$.cartoes[*].blocos[?(@.chave == 'viagens')]";

		assertThat(JsonPath.<List<Boolean>>read(corpo, bloco + ".emBreve")).containsExactly(false);
		assertThat(JsonPath.<List<Integer>>read(corpo, bloco + ".principal.valor")).containsExactly(53);
		assertThat(JsonPath.<List<String>>read(corpo, bloco + ".detalhes[*].rotulo")).containsExactly("concluídas",
				"em andamento", "programadas", "atrasadas acima da tolerância");
		assertThat(JsonPath.<List<Integer>>read(corpo, bloco + ".detalhes[*].valor")).containsExactly(10, 4, 39, 2);
		assertThat(JsonPath.<List<String>>read(corpo, bloco + ".detalhes[*].link")).containsExactly(
				"/viagens?aba=hoje&status=concluida", "/viagens?aba=hoje&status=em_andamento",
				"/viagens?aba=hoje&status=programada", "/viagens?aba=hoje&problema=atraso");
		List<String> cores = JsonPath.read(corpo, bloco + ".linhaDoTempo[*].severidade");
		assertThat(cores).hasSize(53);
		assertThat(cores.stream().collect(Collectors.groupingBy(c -> c, Collectors.counting())))
			.containsEntry("POSITIVO", 8L)
			.containsEntry("BLOQUEANTE", 2L)
			.containsEntry("INFORMATIVO", 4L)
			.containsEntry("NEUTRO", 39L);
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[0].itens[*].texto").toString()).doesNotContain("viagem");

		// RN-6: a manutenção vê os números sem link.
		String manutencao = corpo(entrar("edson.pires@exemplo.com.br").inicio());
		assertThat(JsonPath.<List<Integer>>read(manutencao, bloco + ".principal.valor")).containsExactly(53);
		assertThat(JsonPath.<List<String>>read(manutencao, bloco + ".detalhes[*].link")).containsOnlyNulls();

		// Outra empresa: 0 e nenhuma barra.
		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		String evs = corpo(equipe.inicio());
		assertThat(JsonPath.<List<Integer>>read(evs, bloco + ".principal.valor")).containsExactly(0);
		assertThat(JsonPath.<List<Object>>read(evs, bloco + ".linhaDoTempo[*]")).isEmpty();
	}

	@Test
	void ca8_seedTem71ViagensE2TrechosNaIml_53EmD() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> hoje = lista(diretor, "hoje");
		assertThat(hoje).hasSize(53).allMatch(v -> "2026-10-06".equals(v.get("data")));
		int total = hoje.size() + lista(diretor, null).size() + lista(diretor, "marcadas").size();
		assertThat(total).isEqualTo(71);
		int trechos = 0;
		for (Map<String, Object> v : hoje) {
			trechos += JsonPath.<List<Object>>read(corpo(chamar(diretor, "/api/viagens/" + v.get("id"))), "$.trechos")
				.size();
		}
		assertThat(trechos).isEqualTo(2);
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

	private List<Map<String, Object>> lista(ClienteDaApi api, String aba) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/viagens" + (aba == null ? "" : "?aba=" + aba))), "$");
	}

	private static Map<String, Object> daViagem(List<Map<String, Object>> viagens, String numero) {
		return viagens.stream().filter(v -> numero.equals(v.get("numero"))).findFirst().orElseThrow();
	}

	private static Map<String, Long> contarPorStatus(List<Map<String, Object>> viagens) {
		return viagens.stream().collect(Collectors.groupingBy(v -> (String) v.get("status"), Collectors.counting()));
	}

}
