package br.com.movia.importacao.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.PlanilhaDeTeste;
import br.com.movia.teste.TesteIntegrado;
import tools.jackson.databind.json.JsonMapper;

/**
 * Demanda 012 com empresas criadas no teste: arquivos recusados pela API (CA-4), o catálogo de cada
 * empresa (CA-8) e o isolamento A/B da importação e do registro (CA-22).
 */
@AutoConfigureMockMvc
class ImportacaoApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final JsonMapper JSON = JsonMapper.builder().build();

	@Autowired
	MockMvc mvc;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	RegistroDasImportacoes registro;

	UUID empresaComCatalogo() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		DocumentosDeTeste.criarCatalogo(empresa);
		return empresa;
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse enviar(ClienteDaApi api, String url, String nome, byte[] arquivo, Object ligacao)
			throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart(url);
		req.file(new MockMultipartFile("arquivo", nome, "application/octet-stream", arquivo));
		if (ligacao != null) {
			req.file(new MockMultipartFile("ligacao", "", MediaType.APPLICATION_JSON_VALUE, JSON.writeValueAsBytes(ligacao)));
		}
		req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> corpo(MockHttpServletResponse r) throws Exception {
		return JSON.readValue(r.getContentAsString(StandardCharsets.UTF_8), Map.class);
	}

	long importacoesDa(UUID empresa) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> jdbc.sql("select count(*) from movia.importacao").query(Long.class).single()));
	}

	// ===== CA-4 =====

	@Test
	void ca4_cadaArquivoRecusadoRecebe422ComAMensagemDaTela_eNadaEGravado() throws Exception {
		UUID empresa = empresaComCatalogo();
		ClienteDaApi admin = entrarComo(empresa, "administrador");
		byte[] xls = new byte[600];
		System.arraycopy(new byte[] { (byte) 0xD0, (byte) 0xCF, 0x11, (byte) 0xE0 }, 0, xls, 0, 4);
		Map<String, byte[]> arquivos = new LinkedHashMap<>();
		arquivos.put("frota.xls", xls);
		arquivos.put("frota.pdf", "%PDF-1.4\n".getBytes(StandardCharsets.US_ASCII));
		arquivos.put("texto.xlsx", "Prefixo;Placa\n1019;RTA4C21\n".getBytes(StandardCharsets.UTF_8));
		arquivos.put("grande.xlsx", new byte[6 * 1024 * 1024]);
		arquivos.put("linhas.xlsx", LeitorDePlanilhaTest.comLinhas(501).xlsx());
		arquivos.put("corrompido.xlsx", Arrays.copyOf(LeitorDePlanilhaTest.exemplo().xlsx(), 300));
		arquivos.put("cabecalho.xlsx", PlanilhaDeTeste.nova().linha("Frota", 1, "Prefixo", "Placa").xlsx());
		Map<String, String> esperado = Map.of("frota.xls", LeitorDePlanilha.FORMATO_NAO_ACEITO, "frota.pdf",
				LeitorDePlanilha.FORMATO_NAO_ACEITO, "texto.xlsx", LeitorDePlanilha.FORMATO_NAO_ACEITO, "grande.xlsx",
				"A planilha passa de 5 MB. Apague as colunas que não são da frota ou envie um CSV.", "linhas.xlsx",
				LeitorDePlanilha.LINHAS_DEMAIS, "corrompido.xlsx", LeitorDePlanilha.NAO_ABRE, "cabecalho.xlsx",
				"A planilha não tem nenhuma linha de ônibus.");
		Map<String, Object> ligacao = Map.of("colunas", List.of("prefixo", "placa"));

		for (var a : arquivos.entrySet()) {
			for (String rota : List.of("leitura", "conferencia", "")) {
				MockHttpServletResponse r = enviar(admin, "/api/importacoes/onibus" + (rota.isEmpty() ? "" : "/" + rota),
						a.getKey(), a.getValue(), rota.equals("leitura") ? null : ligacao);
				assertThat(r.getStatus()).as(a.getKey() + " " + rota).isEqualTo(422);
				assertThat(corpo(r).get("title")).as(a.getKey() + " " + rota).isEqualTo(esperado.get(a.getKey()));
			}
		}
		assertThat(importacoesDa(empresa)).isZero();
	}

	@Test
	void ca4_planilhaQueDescompactadaPassaDe1GbERecusada_eAListaDeOnibusRespondeAoMesmoTempo() throws Exception {
		UUID empresa = empresaComCatalogo();
		ClienteDaApi admin = entrarComo(empresa, "administrador");
		byte[] bomba = LeitorDePlanilhaTest.bomba();

		CompletableFuture<MockHttpServletResponse> leitura = CompletableFuture
			.supplyAsync(() -> chamarSemErro(() -> enviar(admin, "/api/importacoes/onibus/leitura", "frota.xlsx", bomba, null)));
		MockHttpServletResponse lista = chamar(admin, "/api/onibus");

		assertThat(lista.getStatus()).isEqualTo(200);
		MockHttpServletResponse r = leitura.get();
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(corpo(r).get("title")).isEqualTo(LeitorDePlanilha.NAO_ABRE);
	}

	interface Chamada {

		MockHttpServletResponse executar() throws Exception;

	}

	static MockHttpServletResponse chamarSemErro(Chamada chamada) {
		try {
			return chamada.executar();
		}
		catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	// ===== CA-8 =====

	@Test
	@SuppressWarnings("unchecked")
	void ca8_osCamposDeDocumentoVemDoCatalogoDaEmpresa() throws Exception {
		UUID b = empresaComCatalogo();
		DocumentosDeTeste.desativarTipo(b, "Aferição do cronotacógrafo");
		DocumentosDeTeste.criarTipo(b, "Vistoria do cliente", "veiculo", false, false, 5);
		ClienteDaApi admin = entrarComo(b, "administrador");

		Map<String, Object> leitura = corpo(enviar(admin, "/api/importacoes/onibus/leitura", "frota.xlsx",
				LeitorDePlanilhaTest.exemplo().xlsx(), null));

		assertThat(((List<Map<String, Object>>) leitura.get("campos")).stream()
			.map(c -> (String) c.get("rotulo"))
			.filter(r -> r.startsWith("Validade: "))).containsExactly("Validade: CRLV", "Validade: Seguro APP/RC",
					"Validade: Licença de fretamento", "Validade: Vistoria do cliente");
	}

	// ===== CA-22 =====

	@Test
	@SuppressWarnings("unchecked")
	void ca22_bImportaOMesmoPrefixoEPlacaDeA_comoNovo_eNaoVeAsImportacoesDeA() throws Exception {
		UUID a = empresaComCatalogo();
		UUID b = empresaComCatalogo();
		ClienteDaApi adminA = entrarComo(a, "administrador");
		ClienteDaApi adminB = entrarComo(b, "administrador");
		MockHttpServletResponse doA = mvc.perform(adminA.comSessao(post("/api/onibus")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"prefixo":"1001","placa":"GWK4R35","tipo":"onibus","modelo":"Volkswagen 17.230 OD","ano":2019,
					 "lugares":44,"arCondicionado":true,"acessibilidade":false}""")).andReturn().getResponse();
		assertThat(doA.getStatus()).isEqualTo(201);
		byte[] planilha = PlanilhaDeTeste.nova()
			.linha("Frota", 1, "Prefixo", "Placa", "Modelo", "Ano", "Lugares", "Vencimento CRLV")
			.linha("Frota", 2, "1001", "GWK4R35", "Volkswagen 17.230 OD", 2019, 44, LocalDate.now().plusYears(1))
			.xlsx();

		String importacaoDeA = importar(adminA, "de-a.xlsx", trocarPrefixo(planilha), a);
		Map<String, Object> conferenciaDeB = conferir(adminB, "de-b.xlsx", planilha);
		Map<String, Object> linha = ((List<Map<String, Object>>) conferenciaDeB.get("linhas")).getFirst();
		assertThat(linha).containsEntry("situacao", "NOVO");
		assertThat(JSON.writeValueAsString(conferenciaDeB)).doesNotContain("já é do ônibus");
		String importacaoDeB = importar(adminB, "de-b.xlsx", planilha, b);

		assertThat(chamar(adminB, "/api/onibus").getContentAsString()).contains("\"prefixo\":\"1001\"");
		List<Map<String, Object>> ultimasDeB = JSON.readValue(chamar(adminB, "/api/importacoes/onibus").getContentAsString(),
				List.class);
		assertThat(ultimasDeB).extracting(u -> u.get("id")).containsExactly(importacaoDeB);
		assertThat(chamar(adminB, "/api/importacoes/onibus/" + importacaoDeA).getStatus()).isEqualTo(404);
		assertThat(chamar(adminA, "/api/importacoes/onibus/" + importacaoDeA).getStatus()).isEqualTo(200);

		EmpresaContexto.executarComo(b, () -> transacao.executeWithoutResult(s -> {
			assertThat(registro.ultimas("onibus", 50)).extracting(RegistroDasImportacoes.Resumo::id)
				.containsExactly(UUID.fromString(importacaoDeB));
			assertThat(registro.detalhe("onibus", UUID.fromString(importacaoDeA))).isEmpty();
			assertThat(jdbc.sql("select empresa_id from movia.importacao").query(UUID.class).list()).containsOnly(b);
		}));
	}

	/** A planilha de A com outro prefixo, para A ter uma importação própria. */
	static byte[] trocarPrefixo(byte[] planilha) {
		return PlanilhaDeTeste.nova()
			.linha("Frota", 1, "Prefixo", "Placa", "Modelo", "Ano", "Lugares", "Vencimento CRLV")
			.linha("Frota", 2, "2001", "RTA4C21", "Volare W9 Fly", 2025, 30, LocalDate.now().plusYears(1))
			.xlsx();
	}

	Map<String, Object> ligacao() {
		Map<String, Object> ligacao = new HashMap<>();
		ligacao.put("colunas", new ArrayList<>(List.of("prefixo", "placa", "modelo", "ano", "lugares")));
		return ligacao;
	}

	Map<String, Object> conferir(ClienteDaApi api, String nome, byte[] planilha) throws Exception {
		MockHttpServletResponse r = enviar(api, "/api/importacoes/onibus/conferencia", nome, planilha, ligacao());
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
		return corpo(r);
	}

	String importar(ClienteDaApi api, String nome, byte[] planilha, UUID empresa) throws Exception {
		Map<String, Object> ligacao = ligacao();
		ligacao.put("assinatura", conferir(api, nome, planilha).get("assinatura"));
		MockHttpServletResponse r = enviar(api, "/api/importacoes/onibus", nome, planilha, ligacao);
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(201);
		return (String) corpo(r).get("id");
	}

}
