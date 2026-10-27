package br.com.movia.documentos.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.ArmazenamentoDeTeste;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;

/**
 * Demanda 033a: "Anexar" na linha de documento da tela de Alertas, com a massa da HML, o MinIO de teste
 * e o relógio em 06/10/2026, 06:40. A tela usa a API de renovação da 011a/011b com o {@code tipoId} e o
 * {@code documentoId} que o alerta traz; aqui se confere que, pela API, o alerta sai (ou fica), o total
 * do sino e do menu acompanha, o histórico é o da renovação e os outros perfis recebem 403.
 *
 * <p>Os testes rodam em ordem, sobre a mesma massa: com o aviso do 1009 (016c), o resumo começa em
 * 5 · 2 · 4 · 0 (11 no sino), passa a 5 · 1 · 4 · 0 (10) com o seguro do 1003 renovado e a 4 · 1 · 4 · 0
 * (9) com o toxicológico de Rogério Campos.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AnexarNosAlertasComOSeedTest.ComRelogio.class)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class AnexarNosAlertasComOSeedTest {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");

	static final String SEGURO_1003 = "Seguro APP/RC — ônibus 1003";
	static final String TOXICOLOGICO = "Exame toxicológico — Rogério Campos";
	static final String AFERICAO_1006 = "Aferição do cronotacógrafo — ônibus 1006";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, FUSO);
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_anexar_alertas_seed");
		// Os PDFs fictícios vão para o MinIO de teste (o seed não tem arquivo).
		ArmazenamentoDeTeste.registrar(registro);
	}

	@Autowired
	MockMvc mvc;

	@Test
	@Order(1)
	void ca5_soOAdministradorRenova_osOutrosPerfisRecebem403EAManutencaoVe4_1_3_0() throws Exception {
		Map<String, Object> seguro = alerta(entrar("marcela.bastos@exemplo.com.br"), SEGURO_1003);
		for (String email : List.of("patricia.moura@exemplo.com.br", "julio.ramos@exemplo.com.br",
				"edson.pires@exemplo.com.br", "diretor.lessa@exemplo.com.br")) {
			MockHttpServletResponse r = renovar(entrar(email), seguro, LocalDate.of(2027, 10, 15), null);
			assertThat(r.getStatus()).as(email).isEqualTo(403);
			assertThat(r.getContentType()).as(email).startsWith("application/problem+json");
		}
		// Nada mudou: o seguro continua em Crítico.
		assertThat(alerta(entrar("diretor.lessa@exemplo.com.br"), SEGURO_1003).get("prazo")).isEqualTo("9 dias");

		// O Edson (manutenção) vê só os ônibus: 3 · 1 · 3 · 0 da 017a, mais o aviso do 1009 (016c) em Vencido.
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		assertThat(resumo(edson)).containsExactly(4L, 1L, 3L, 0L);
		assertThat(total(edson)).isEqualTo(8);
		assertThat(JsonPath.<List<String>>read(alertas(edson), "$.alertas[*].donoTipo")).containsOnly("veiculo");
	}

	@Test
	@Order(2)
	void ca4_dataPassadaERecusadaENadaEGravado() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		Map<String, Object> seguro = alerta(marcela, SEGURO_1003);

		MockHttpServletResponse r = renovar(marcela, seguro, LocalDate.of(2026, 10, 1), null);

		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(r.getContentAsString(StandardCharsets.UTF_8), "$.erros.validade"))
			.isEqualTo("A nova validade precisa ser depois de hoje (06/10/2026).");
		assertThat(alerta(marcela, SEGURO_1003)).isEqualTo(seguro);
		assertThat(total(marcela)).isEqualTo(11);
	}

	@Test
	@Order(3)
	void ca3_ca4_anexarOSeguroDo1003EncerraOAlerta_eARenovacaoSimultaneaRecebe409() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		Map<String, Object> seguro = alerta(marcela, SEGURO_1003);
		assertThat(resumo(diretor)).containsExactly(5L, 2L, 4L, 0L);

		MockHttpServletResponse r = renovar(marcela, seguro, LocalDate.of(2027, 10, 15), pdf("seguro-1003.pdf"));

		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		assertThat(JsonPath.<Boolean>read(r.getContentAsString(StandardCharsets.UTF_8), "$.renovacao")).isTrue();
		// A linha sai: o resumo passa a 5 · 1 · 4 · 0 e o sino (e o número do menu) a 10.
		assertThat(textos(diretor)).doesNotContain(SEGURO_1003);
		assertThat(resumo(diretor)).containsExactly(5L, 1L, 4L, 0L);
		assertThat(total(diretor)).isEqualTo(10);
		// O cartão Vencimentos do Início (031) bate com a tela: 5 vencidos (com o aviso do 1009) e 1 crítico.
		String inicio = diretor.inicio().getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<List<Integer>>read(inicio,
				"$.cartoes[*].blocos[?(@.chave == 'vencimentos')].principal.valor"))
			.containsExactly(5);
		assertThat(JsonPath.<List<Integer>>read(inicio,
				"$.cartoes[*].blocos[?(@.chave == 'vencimentos')].detalhes[*].valor"))
			.containsExactly(1);

		// O histórico é o da renovação pela ficha (011a, RN-29), com a autora da sessão.
		String donoId = (String) seguro.get("donoId");
		String historico = historico(marcela, "/api/onibus/" + donoId + "/historico");
		List<Map<String, Object>> doSeguro = JsonPath.read(historico,
				"$.itens[?(@.detalhe.documento == 'Seguro APP/RC')]");
		assertThat(doSeguro).as(historico).isNotEmpty();
		Map<String, Object> entrada = doSeguro.getFirst();
		assertThat(entrada.get("autorNome")).isEqualTo("Marcela Bastos");
		assertThat(JsonPath.<List<String>>read(entrada, "$.alteracoes[*].campo")).contains("validade", "arquivo");
		assertThat(JsonPath.<List<String>>read(entrada, "$.alteracoes[?(@.campo == 'validade')].antes"))
			.containsExactly("2026-10-15");
		assertThat(JsonPath.<List<String>>read(entrada, "$.alteracoes[?(@.campo == 'validade')].depois"))
			.containsExactly("2027-10-15");

		// Outra pessoa já renovou: quem ainda tem o modal aberto com o documento antigo recebe 409.
		MockHttpServletResponse atrasado = renovar(marcela, seguro, LocalDate.of(2027, 9, 1), null);
		assertThat(atrasado.getStatus()).isEqualTo(409);
		assertThat(JsonPath.<String>read(atrasado.getContentAsString(StandardCharsets.UTF_8), "$.title")).isEqualTo(
				"Este documento foi atualizado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.");
		assertThat(total(diretor)).isEqualTo(10);
		String aba = mvc.perform(marcela.comSessao(get("/api/onibus/" + donoId + "/documentos")))
			.andReturn()
			.getResponse()
			.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<List<String>>read(aba, "$.linhas[?(@.tipo == 'Seguro APP/RC')].validade"))
			.containsExactly("2027-10-15");
	}

	@Test
	@Order(4)
	void ca4_novaValidadeAindaNaFaixa_aLinhaContinuaEmAlerta() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		Map<String, Object> afericao = alerta(marcela, AFERICAO_1006);

		MockHttpServletResponse r = renovar(marcela, afericao, LocalDate.of(2026, 11, 4), null);

		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		Map<String, Object> depois = alerta(marcela, AFERICAO_1006);
		assertThat(depois.get("severidade")).isEqualTo("atencao");
		assertThat(depois.get("prazo")).isEqualTo("29 dias");
		assertThat(depois.get("validade")).isEqualTo("2026-11-04");
		assertThat(total(marcela)).isEqualTo(10);
	}

	@Test
	@Order(5)
	void ca4_anexarOToxicologicoDeRogerioCampos_oArquivoESensivelNoHistorico() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		Map<String, Object> exame = alerta(marcela, TOXICOLOGICO);
		assertThat(exame.get("donoTipo")).isEqualTo("motorista");

		MockHttpServletResponse r = renovar(marcela, exame, LocalDate.of(2027, 10, 5), pdf("toxicologico.pdf"));

		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		assertThat(textos(diretor)).doesNotContain(TOXICOLOGICO);
		assertThat(resumo(diretor)).containsExactly(4L, 1L, 4L, 0L);
		assertThat(total(diretor)).isEqualTo(9);

		String historico = historico(marcela, "/api/motoristas/" + exame.get("donoId") + "/historico");
		List<Map<String, Object>> arquivo = JsonPath.read(historico,
				"$.itens[?(@.detalhe.documento == 'Exame toxicológico')].alteracoes[?(@.campo == 'arquivo')]");
		assertThat(arquivo).as(historico).isNotEmpty().allSatisfy(a -> assertThat(a.get("sensivel")).isEqualTo(true));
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

	private Map<String, Object> alerta(ClienteDaApi api, String texto) throws Exception {
		List<Map<String, Object>> achados = JsonPath.read(alertas(api), "$.alertas[?(@.texto == '" + texto + "')]");
		assertThat(achados).as(texto).hasSize(1);
		return achados.getFirst();
	}

	private List<String> textos(ClienteDaApi api) throws Exception {
		return JsonPath.read(alertas(api), "$.alertas[*].texto");
	}

	/** Vencido · Crítico · Atenção · Planejamento, como os cartões do resumo. */
	private List<Long> resumo(ClienteDaApi api) throws Exception {
		List<String> severidades = JsonPath.read(alertas(api), "$.alertas[*].severidade");
		return List.of("vencido", "critico", "atencao", "planejamento")
			.stream()
			.map(s -> severidades.stream().filter(s::equals).count())
			.toList();
	}

	private int total(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get("/api/alertas/total"))).andReturn().getResponse();
		assertThat(r.getStatus()).isEqualTo(200);
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.total");
	}

	private String historico(ClienteDaApi api, String rota) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get(rota).param("tamanho", "50")))
			.andReturn()
			.getResponse();
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	/** O que a tela manda ao salvar o modal aberto pela linha: o tipo e o documento atual do alerta. */
	private MockHttpServletResponse renovar(ClienteDaApi api, Map<String, Object> alerta, LocalDate validade,
			MockMultipartFile arquivo) throws Exception {
		Map<?, ?> detalhe = (Map<?, ?>) alerta.get("detalhe");
		String base = "veiculo".equals(alerta.get("donoTipo")) ? "/api/onibus/" : "/api/motoristas/";
		MockMultipartHttpServletRequestBuilder req = multipart(base + alerta.get("donoId") + "/documentos");
		req.param("tipoId", (String) detalhe.get("tipoId"));
		if (detalhe.get("documentoId") != null) {
			req.param("documentoAtual", (String) detalhe.get("documentoId"));
		}
		req.param("validade", validade.toString());
		if (arquivo != null) {
			req.file(arquivo);
		}
		if (api.cookieDaSessao() != null) {
			req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		}
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	static MockMultipartFile pdf(String nome) {
		byte[] c = new byte[4096];
		Arrays.fill(c, (byte) ' ');
		byte[] cabecalho = "%PDF-1.4\n".getBytes(StandardCharsets.US_ASCII);
		System.arraycopy(cabecalho, 0, c, 0, cabecalho.length);
		return new MockMultipartFile("arquivo", nome, "application/pdf", c);
	}

}
