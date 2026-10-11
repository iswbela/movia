package br.com.movia.ocorrencias.internal;

import static org.assertj.core.api.Assertions.assertThat;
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
 * Demanda 023 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(OcorrenciasComOSeedTest.ComRelogio.class)
class OcorrenciasComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final List<String> TODAS = List.of("OC-0406", "OC-0405", "OC-0404", "OC-0403", "OC-0402", "OC-0401");

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_ocorrencias_seed");
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca1_seisOcorrenciasDaMaisRecenteParaAMaisAntiga_tresAbertas_eAOC0405ComOsDadosDaMassa() throws Exception {
		List<Map<String, Object>> lista = lista(entrar("diretor.lessa@exemplo.com.br"), "");

		assertThat(lista).extracting(o -> o.get("numero")).containsExactlyElementsOf(TODAS);
		assertThat(lista.stream().filter(o -> !"resolvida".equals(o.get("status")))).hasSize(3);
		assertThat(daOcorrencia(lista, "OC-0405")).containsEntry("data", "2026-10-06")
			.containsEntry("hora", "05:28")
			.containsEntry("tipo", "quebra")
			.containsEntry("gravidade", "alta")
			.containsEntry("veiculo", "1009")
			.containsEntry("linha", "302")
			.containsEntry("viagem", "007")
			.containsEntry("status", "em_tratamento")
			.containsEntry("responsavel", "Júlio Ramos (tráfego)");
		Map<String, Object> oc0403 = daOcorrencia(lista, "OC-0403");
		assertThat(oc0403.get("data")).isEqualTo("2026-10-05");
		assertThat(oc0403.get("linha")).isNull();
		assertThat(oc0403.get("viagem")).isNull();
	}

	@Test
	void ca2_dadosDosFiltros_atrasoE0406e0401_onibus1009E0405_linha302SemResolvida() throws Exception {
		List<Map<String, Object>> lista = lista(entrar("diretor.lessa@exemplo.com.br"), "");

		assertThat(lista.stream().filter(o -> "atraso".equals(o.get("tipo"))).map(o -> o.get("numero")))
			.containsExactly("OC-0406", "OC-0401");
		assertThat(lista.stream().filter(o -> "1009".equals(o.get("veiculo"))).map(o -> o.get("numero")))
			.containsExactly("OC-0405");
		assertThat(lista.stream().filter(o -> "302".equals(o.get("linha")) && "resolvida".equals(o.get("status"))))
			.isEmpty();
		// RN-3: sem viagem, sem linha (fica fora do filtro de linha).
		assertThat(lista.stream().filter(o -> o.get("linha") == null).map(o -> o.get("numero")))
			.containsExactly("OC-0403", "OC-0402", "OC-0401");
	}

	@Test
	void ca3_detalheDaOC0405ComDescricaoViagemMotoristaOsEHistoricoEmOrdem() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String json = corpo(chamar(diretor, "/api/ocorrencias/" + idDe(diretor, "OC-0405")));

		assertThat((String) JsonPath.read(json, "$.descricao")).startsWith("Pane elétrica: ônibus 1009 não ligou")
			.endsWith("Guincho acionado.");
		assertThat((String) JsonPath.read(json, "$.resumo.veiculo")).isEqualTo("1009");
		assertThat((String) JsonPath.read(json, "$.resumo.viagemId")).isNotNull();
		assertThat((String) JsonPath.read(json, "$.viagemDescricao")).isEqualTo("007 · linha 302 · 1º ida");
		assertThat((String) JsonPath.read(json, "$.motorista")).isEqualTo("Vinícius Lima");
		assertThat((String) JsonPath.read(json, "$.motoristaId")).isNotNull();
		assertThat((String) JsonPath.read(json, "$.os")).isEqualTo("OS-0241");
		// 016c, CA-13: a OS vira link (o id pela referência) e o aviso ligado aparece com o link.
		assertThat((String) JsonPath.read(json, "$.osId")).isNotNull();
		assertThat((String) JsonPath.read(json, "$.osStatus")).isEqualTo("em_diagnostico");
		assertThat((String) JsonPath.read(json, "$.aviso.texto")).isEqualTo("Em andamento · Júlio Ramos (tráfego)");
		assertThat((String) JsonPath.read(json, "$.registradaPor")).isEqualTo("motorista (app)");
		assertThat(JsonPath.<List<String>>read(json, "$.historico[*].hora")).containsExactly("05:29", "05:33",
				"05:40", "06:05");
		assertThat(JsonPath.<List<String>>read(json, "$.historico[*].oQue")).containsExactly(
				"Ocorrência de quebra registrada (um toque)", "Reserva 1007 enviado da garagem", "OS-0241 aberta",
				"Passageiros transferidos para o 1007");
		assertThat(JsonPath.<List<String>>read(json, "$.historico[*].quem")).containsExactly("motorista (app)",
				"Júlio Ramos", "Edson Pires", "motorista (app)");
	}

	@Test
	void ca4_asOcorrenciasDaViagem007ESoAOC0405_a001SemNenhuma() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> hoje = JsonPath.read(corpo(chamar(diretor, "/api/viagens?aba=hoje")), "$");
		Object v007 = hoje.stream().filter(v -> "007".equals(v.get("numero"))).findFirst().orElseThrow().get("id");
		Object v001 = hoje.stream().filter(v -> "001".equals(v.get("numero"))).findFirst().orElseThrow().get("id");

		assertThat(lista(diretor, "?viagem=" + v007)).extracting(o -> o.get("numero")).containsExactly("OC-0405");
		assertThat(lista(diretor, "?viagem=" + v001)).isEmpty();
	}

	@Test
	void ca5_trafegoEAdministrativoVeemAsSeis_manutencaoSo0405e0402SemMotoristaNemViagem_clienteRecebe403()
			throws Exception {
		for (String email : List.of("julio.ramos@exemplo.com.br", "patricia.moura@exemplo.com.br")) {
			assertThat(lista(entrar(email), "")).as(email).extracting(o -> o.get("numero")).containsExactlyElementsOf(TODAS);
		}

		ClienteDaApi manutencao = entrar("edson.pires@exemplo.com.br");
		List<Map<String, Object>> daManutencao = lista(manutencao, "");
		assertThat(daManutencao).extracting(o -> o.get("numero")).containsExactly("OC-0405", "OC-0402");
		assertThat(daManutencao).allMatch(o -> o.get("viagemId") == null);
		String detalhe = corpo(chamar(manutencao, "/api/ocorrencias/" + daManutencao.getFirst().get("id")));
		assertThat((String) JsonPath.read(detalhe, "$.viagemDescricao")).isEqualTo("007 · linha 302 · 1º ida");
		Map<String, Object> semNomes = JsonPath.read(detalhe, "$");
		assertThat(((Map<?, ?>) semNomes.get("resumo")).get("viagemId")).isNull();
		assertThat(semNomes.get("motorista")).isNull();
		assertThat(semNomes.get("motoristaId")).isNull();
		assertThat(detalhe).doesNotContain("Vinícius");
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		assertThat(chamar(manutencao, "/api/ocorrencias/" + idDe(diretor, "OC-0406")).getStatus()).isEqualTo(404);

		ClienteDaApi cliente = entrar("renata.duarte@exemplo.com.br");
		assertThat(chamar(cliente, "/api/ocorrencias").getStatus()).isEqualTo(403);
		assertThat(chamar(cliente, "/api/ocorrencias/" + idDe(diretor, "OC-0405")).getStatus()).isEqualTo(403);
	}

	@Test
	void ca7_cartaoComTresAbertasEOLink_eAQuebraEmPrecisaDeVoce_manutencaoUma_evsZero() throws Exception {
		String bloco = "$.cartoes[*].blocos[?(@.chave == 'ocorrencias')]";
		String corpo = corpo(entrar("diretor.lessa@exemplo.com.br").inicio());

		assertThat(JsonPath.<List<Boolean>>read(corpo, bloco + ".emBreve")).containsExactly(false);
		assertThat(JsonPath.<List<Integer>>read(corpo, bloco + ".detalhes[*].valor")).containsExactly(3);
		assertThat(JsonPath.<List<String>>read(corpo, bloco + ".detalhes[*].rotulo"))
			.containsExactly("ocorrências abertas");
		assertThat(JsonPath.<List<String>>read(corpo, bloco + ".detalhes[*].link"))
			.containsExactly("/ocorrencias?status=aberta,em_tratamento");
		List<Map<String, Object>> quebras = JsonPath.read(corpo,
				"$.cartoes[0].itens[?(@.rotulo == 'Quebra · em tratamento')]");
		// 016c, RN-15: a OC-0405 está ligada ao aviso do 1009 e à OS-0241; a quebra aparece uma vez só, pelo
		// aviso, com o conserto e "Ver ordem de serviço".
		assertThat(quebras).hasSize(1);
		assertThat(quebras.getFirst())
			.containsEntry("texto", "Ônibus 1009 quebrou na linha 302 às 05:28. Conserto: OS-0241, em diagnóstico.")
			.containsEntry("severidade", "CRITICO")
			.containsEntry("acao", "Ver ordem de serviço");
		assertThat((String) quebras.getFirst().get("rota")).matches("/manutencao/os/[0-9a-f-]{36}");

		String manutencao = corpo(entrar("edson.pires@exemplo.com.br").inicio());
		assertThat(JsonPath.<List<Integer>>read(manutencao, bloco + ".detalhes[*].valor")).containsExactly(1);
		assertThat(JsonPath.<List<String>>read(manutencao, bloco + ".detalhes[*].rotulo"))
			.containsExactly("ocorrência aberta");
		assertThat(JsonPath.<List<String>>read(manutencao, "$.cartoes[0].itens[*].texto"))
			.contains("Ônibus 1009 quebrou na linha 302 às 05:28. Conserto: OS-0241, em diagnóstico.");

		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		String evs = corpo(equipe.inicio());
		assertThat(JsonPath.<List<Integer>>read(evs, bloco + ".detalhes[*].valor")).containsExactly(0);
		assertThat(JsonPath.<List<String>>read(evs, bloco + ".detalhes[*].rotulo"))
			.containsExactly("ocorrências abertas");
		assertThat(JsonPath.<List<Object>>read(evs, "$.cartoes[0].itens")).isEmpty();
	}

	@Test
	void ca8_seedTem6OcorrenciasE9EventosNaIml_3EmD() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> lista = lista(diretor, "");
		assertThat(lista).hasSize(6);
		assertThat(lista.stream().filter(o -> "2026-10-06".equals(o.get("data")))).hasSize(3);
		assertThat(lista).extracting(o -> o.get("data")).containsExactly("2026-10-06", "2026-10-06", "2026-10-06",
				"2026-10-05", "2026-10-03", "2026-10-01");
		int eventos = 0;
		for (Map<String, Object> o : lista) {
			eventos += JsonPath.<List<Object>>read(corpo(chamar(diretor, "/api/ocorrencias/" + o.get("id"))),
					"$.historico").size();
		}
		assertThat(eventos).isEqualTo(9);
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

	private List<Map<String, Object>> lista(ClienteDaApi api, String consulta) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/ocorrencias" + consulta)), "$");
	}

	private String idDe(ClienteDaApi api, String numero) throws Exception {
		return (String) daOcorrencia(lista(api, ""), numero).get("id");
	}

	private static Map<String, Object> daOcorrencia(List<Map<String, Object>> lista, String numero) {
		return lista.stream().filter(o -> numero.equals(o.get("numero"))).findFirst().orElseThrow();
	}

}
