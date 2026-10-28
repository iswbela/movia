package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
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
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import jakarta.servlet.http.Cookie;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;

/**
 * Demanda 051b com a massa da HML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 às 06:40, e o
 * mecânico "Rui Teixeira" (051a), cadastrado pela Marcela antes dos testes, ativo e sem nenhum documento: ele não
 * aparece onde o Movia escolhe, sugere, conta ou cobra documentos de quem dirige.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@Import(OperadoresQueNaoDirigemComOSeedTest.ComRelogio.class)
class OperadoresQueNaoDirigemComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String JULIO = "julio.ramos@exemplo.com.br";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String MARCELA = "marcela.bastos@exemplo.com.br";
	static final String PATRICIA = "patricia.moura@exemplo.com.br";
	/** CPF fictício válido do Rui, fora da massa. */
	static final String CPF_RUI = "52998224725";
	/** Robson Bittencourt e Kátia Dias, da massa, com batidas no AFD fictício de setembro (047a). */
	static final List<String> CPFS_DA_MASSA = List.of("01599198436", "01356078842");

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_operadores_seed");
	}

	@Autowired
	MockMvc mvc;

	String rui;

	@BeforeAll
	void cadastrarORui() throws Exception {
		ClienteDaApi marcela = entrar(MARCELA);
		List<String> mecanico = JsonPath.read(corpo(chamar(marcela, "/api/motoristas/cargos")),
				"$[?(@.codigoPadrao == 'mecanico')].id");
		MockHttpServletResponse r = mvc.perform(marcela.comSessao(post("/api/motoristas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nome\":\"Rui Teixeira\",\"cpf\":\"%s\",\"telefone\":\"31987654321\",\"cargoId\":\"%s\"}"
				.formatted(CPF_RUI, mecanico.getFirst()))).andReturn().getResponse();
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(201);
		rui = JsonPath.read(r.getContentAsString(), "$.id");
	}

	@Test
	void ca1_oRuiNaoApareceNosLivresNemNaTroca_ePelaApiATrocaParaEleE422() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		String escala = corpo(chamar(julio, "/api/escala"));
		assertThat(JsonPath.<List<String>>read(escala, "$.livres.motoristas[*].id")).isNotEmpty().doesNotContain(rui);
		assertThat(JsonPath.<List<String>>read(escala, "$.livres.foraHoje[*].id")).doesNotContain(rui);
		assertThat(escala).doesNotContain("Rui Teixeira");

		Map<String, Object> viagem = bloco(escala, "042");
		List<String> candidatos = JsonPath.read(
				corpo(chamar(julio, "/api/escala/candidatos?campo=motorista&viagens=" + viagem.get("id"))), "$[*].id");
		assertThat(candidatos).isNotEmpty().doesNotContain(rui);

		String pedido = "{\"viagens\":[{\"id\":\"%s\",\"veiculoAtual\":%s,\"motoristaAtual\":%s}],\"motorista\":\"%s\"}"
			.formatted(viagem.get("id"), json(viagem.get("veiculoId")), json(viagem.get("motoristaId")), rui);
		MockHttpServletResponse troca = mvc.perform(julio.comSessao(post("/api/escala/trocas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(pedido)).andReturn().getResponse();
		assertThat(troca.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(troca.getContentAsString(StandardCharsets.UTF_8), "$.title"))
			.isEqualTo("Escolha um motorista.");
	}

	@Test
	void ca2_aSugestaoDeMotoristaDaViagemNaoTrazORui() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		String sugestoes = corpo(
				chamar(julio, "/api/viagens/sugestoes?campo=motorista&data=2026-10-07&saida=10:00&chegada=11:00"));
		assertThat(JsonPath.<List<String>>read(sugestoes, "$[*].id")).isNotEmpty().doesNotContain(rui);
		assertThat(sugestoes).doesNotContain("Rui Teixeira");
		String opcoes = corpo(chamar(julio, "/api/linhas/opcoes"));
		assertThat(JsonPath.<List<String>>read(opcoes, "$.motoristas[*].id")).isNotEmpty().doesNotContain(rui);
	}

	@Test
	void ca3_oPontoNaoGravaAsBatidasDoRui_eAvisaQueOCpfNaoEDeUmMotorista() throws Exception {
		ClienteDaApi patricia = entrar(PATRICIA);
		MockHttpServletResponse r = mvc.perform(comSessao(patricia, multipart("/api/ponto/importacoes")
			.file(new MockMultipartFile("arquivo", "AFD-com-o-rui.txt", "text/plain", afdComORui())))).andReturn()
			.getResponse();
		String resultado = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat(r.getStatus()).as(resultado).isEqualTo(201);
		assertThat(JsonPath.<Integer>read(resultado, "$.novas")).isEqualTo(6);
		assertThat(JsonPath.<Integer>read(resultado, "$.naoReconhecidas")).isEqualTo(2);
		assertThat(JsonPath.<List<Map<String, Object>>>read(resultado, "$.naoReconhecidos"))
			.containsExactly(Map.of("cpf", "***.***.*47-25", "batidas", 2, "outroCargo", true));

		String mes = corpo(chamar(patricia, "/api/ponto?mes=2026-09"));
		assertThat(JsonPath.<List<String>>read(mes, "$.motoristas[*].nome")).contains("Robson Bittencourt", "Kátia Dias")
			.doesNotContain("Rui Teixeira");
		assertThat(JsonPath.<Boolean>read(mes, "$.ultimaImportacao.naoReconhecidos[0].outroCargo")).isTrue();
		assertThat(chamar(patricia, "/api/ponto/motoristas/" + rui + "?mes=2026-09").getStatus()).isEqualTo(404);
	}

	@Test
	void ca4_semDocumentos_oRuiNaoGeraAlertaDeDocumento() throws Exception {
		String alertas = corpo(chamar(entrar(DIRETOR), "/api/alertas"));
		assertThat(alertas).isNotEmpty().doesNotContain("Rui Teixeira").doesNotContain(rui);
		// A aba Documentos continua para ele (RN-3): a ficha dos documentos abre.
		assertThat(chamar(entrar(MARCELA), "/api/motoristas/" + rui + "/documentos").getStatus()).isEqualTo(200);
	}

	@Test
	void ca5_oAvisoDeProblemaNaoOfereceORui_ePelaApiOAlvoERecusado() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		String alvos = corpo(chamar(julio, "/api/pendencias/alvos"));
		assertThat(JsonPath.<List<String>>read(alvos, "$[?(@.tipo == 'motorista')].id")).isNotEmpty()
			.doesNotContain(rui);
		MockHttpServletResponse aviso = mvc.perform(julio.comSessao(post("/api/pendencias")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"categoria\":\"motorista_faltou\",\"motoristaId\":\"%s\",\"observacao\":\"Teste\",\"eu\":true}"
				.formatted(rui))).andReturn().getResponse();
		assertThat(aviso.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(aviso.getContentAsString(StandardCharsets.UTF_8), "$.erros.alvo"))
			.isEqualTo("Escolha um motorista.");
	}

	@Test
	void ca6_oInicioNaoFalaDoRui() throws Exception {
		String inicio = corpo(entrar(DIRETOR).inicio());
		assertThat(inicio).doesNotContain("Rui Teixeira").doesNotContain(rui);
	}

	// --- Apoio ---

	/** Seis batidas de dois motoristas da massa no AFD fictício de setembro, e duas do CPF do Rui. */
	private byte[] afdComORui() throws Exception {
		List<String> linhas;
		try (InputStream in = getClass().getResourceAsStream("/ponto/AFD-ficticio-setembro.txt")) {
			linhas = new String(in.readAllBytes(), StandardCharsets.ISO_8859_1).lines().toList();
		}
		List<String> afd = new ArrayList<>();
		afd.add(linhas.getFirst());
		List<String> daMassa = linhas.stream()
			.filter(l -> l.length() > 46 && l.charAt(9) == '7')
			.filter(l -> CPFS_DA_MASSA.contains(l.substring(35, 46)))
			.limit(6)
			.toList();
		assertThat(daMassa).hasSize(6);
		afd.addAll(daMassa);
		String modelo = daMassa.getFirst();
		for (int i = 1; i <= 2; i++) {
			afd.add("%09d".formatted(999_990_000 + i) + modelo.substring(9, 34) + "0" + CPF_RUI + modelo.substring(46));
		}
		afd.add(linhas.getLast());
		return (String.join("\r\n", afd) + "\r\n").getBytes(StandardCharsets.ISO_8859_1);
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private static MockMultipartHttpServletRequestBuilder comSessao(ClienteDaApi api,
			MockMultipartHttpServletRequestBuilder req) {
		req.cookie(new Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		req.with(csrf());
		return req;
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		String corpo = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat(r.getStatus()).as(corpo).isEqualTo(200);
		return corpo;
	}

	private static String json(Object valor) {
		return valor == null ? "null" : "\"" + valor + "\"";
	}

	private static Map<String, Object> bloco(String corpo, String numero) {
		List<Map<String, Object>> blocos = JsonPath.read(corpo,
				"$.grupos[*].linhas[*].viagens[?(@.numero == '" + numero + "')]");
		assertThat(blocos).as(numero).hasSize(1);
		return blocos.getFirst();
	}

}
