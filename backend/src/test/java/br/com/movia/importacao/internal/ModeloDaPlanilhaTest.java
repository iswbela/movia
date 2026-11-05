package br.com.movia.importacao.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.dhatim.fastexcel.reader.ReadableWorkbook;
import org.dhatim.fastexcel.reader.Row;
import org.dhatim.fastexcel.reader.Sheet;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.PlanilhaDeTeste;
import br.com.movia.teste.TesteIntegrado;
import tools.jackson.databind.json.JsonMapper;

/**
 * Demanda 060a: o modelo da planilha de cada importação, com os campos da empresa (CA-3), preenchido com os exemplos
 * das instruções e importado sem escolher nenhuma coluna (CA-2), e a permissão (CA-4).
 */
@AutoConfigureMockMvc
class ModeloDaPlanilhaTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final JsonMapper JSON = JsonMapper.builder().build();

	/** A linha da tabela da aba Instruções, contada a partir de 1 como no Excel, com os títulos dela. */
	static final int TITULOS_DAS_INSTRUCOES = 4;

	@Autowired
	MockMvc mvc;

	/** O que o modelo baixado traz: os títulos da aba Dados e o exemplo de cada coluna, nas Instruções. */
	record Modelo(List<String> abas, List<String> titulos, int linhasDeDados, Map<String, String> exemplos) {
	}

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

	MockHttpServletResponse baixar(ClienteDaApi api, String oQue) throws Exception {
		return mvc.perform(api.comSessao(get("/api/importacoes/" + oQue + "/modelo"))).andReturn().getResponse();
	}

	MockHttpServletResponse enviar(ClienteDaApi api, String url, byte[] arquivo, Object ligacao) throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart(url);
		req.file(new MockMultipartFile("arquivo", "modelo.xlsx", "application/octet-stream", arquivo));
		if (ligacao != null) {
			req.file(new MockMultipartFile("ligacao", "", MediaType.APPLICATION_JSON_VALUE, JSON.writeValueAsBytes(ligacao)));
		}
		req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> corpo(MockHttpServletResponse r) throws Exception {
		return JSON.readValue(r.getContentAsString(StandardCharsets.UTF_8), Map.class);
	}

	static Modelo ler(byte[] xlsx) throws Exception {
		try (ReadableWorkbook livro = new ReadableWorkbook(new ByteArrayInputStream(xlsx))) {
			List<String> abas = livro.getSheets().map(Sheet::getName).toList();
			List<Row> dados = livro.findSheet(ModeloDaPlanilha.DADOS).orElseThrow().read();
			List<String> titulos = new ArrayList<>();
			for (int c = 0; c < dados.getFirst().getCellCount(); c++) {
				titulos.add(dados.getFirst().getCellText(c));
			}
			Map<String, String> exemplos = new LinkedHashMap<>();
			List<Row> instrucoes = livro.findSheet(ModeloDaPlanilha.INSTRUCOES).orElseThrow().read();
			// O leitor pula as linhas vazias: a tabela é achada pelo número da linha, não pela posição na lista.
			for (Row r : instrucoes) {
				if (r.getRowNum() > TITULOS_DAS_INSTRUCOES) {
					exemplos.put(r.getCellText(0), r.getCellText(3));
				}
			}
			return new Modelo(abas, titulos, dados.size() - 1, exemplos);
		}
	}

	/**
	 * CA-2: o modelo com uma linha dos exemplos liga cada coluna ao seu campo, na ordem, e a conferência aceita a linha
	 * como nova, sem erro.
	 */
	@SuppressWarnings("unchecked")
	void preenchidoComOsExemplosEntraSemEscolherColunas(ClienteDaApi admin, String oQue) throws Exception {
		MockHttpServletResponse r = baixar(admin, oQue);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(r.getContentType()).isEqualTo(ModeloDaPlanilha.TIPO);
		assertThat(r.getHeader("Content-Disposition")).isEqualTo("attachment; filename=\"modelo-" + oQue + ".xlsx\"");
		Modelo modelo = ler(r.getContentAsByteArray());
		assertThat(modelo.abas()).containsExactly(ModeloDaPlanilha.DADOS, ModeloDaPlanilha.INSTRUCOES);
		assertThat(modelo.linhasDeDados()).as("RN-3: a aba Dados só tem os títulos").isZero();
		assertThat(modelo.exemplos().keySet()).containsExactlyElementsOf(modelo.titulos());

		// Enviado sem preencher, a aba Instruções não é lida no lugar da Dados.
		MockHttpServletResponse vazio = enviar(admin, "/api/importacoes/" + oQue + "/leitura", r.getContentAsByteArray(),
				null);
		assertThat(vazio.getStatus()).isEqualTo(422);

		byte[] preenchido = PlanilhaDeTeste.nova()
			.linha(ModeloDaPlanilha.DADOS, 1, modelo.titulos().toArray())
			.linha(ModeloDaPlanilha.DADOS, 2, modelo.titulos().stream().map(t -> modelo.exemplos().get(t)).toArray())
			.xlsx();
		Map<String, Object> leitura = corpo(enviar(admin, "/api/importacoes/" + oQue + "/leitura", preenchido, null));
		List<String> campos = ((List<Map<String, Object>>) leitura.get("campos")).stream()
			.map(c -> (String) c.get("chave"))
			.toList();
		List<String> sugestoes = ((List<Map<String, Object>>) leitura.get("colunas")).stream()
			.map(c -> (String) c.get("sugestao"))
			.toList();
		assertThat(sugestoes).containsExactlyElementsOf(campos);

		Map<String, Object> conferencia = corpo(enviar(admin, "/api/importacoes/" + oQue + "/conferencia", preenchido,
				Map.of("colunas", sugestoes)));
		assertThat(conferencia.get("comErro")).as(String.valueOf(conferencia.get("linhas"))).isEqualTo(0);
		assertThat(conferencia.get("novos")).isEqualTo(1);
	}

	@Test
	void ca2_oModeloDosOnibusPreenchidoComOsExemplosEntraSemEscolherColunas() throws Exception {
		preenchidoComOsExemplosEntraSemEscolherColunas(entrarComo(empresaComCatalogo(), "administrador"), "onibus");
	}

	@Test
	void ca2_oModeloDosMotoristasPreenchidoComOsExemplosEntraSemEscolherColunas() throws Exception {
		preenchidoComOsExemplosEntraSemEscolherColunas(entrarComo(empresaComCatalogo(), "administrador"),
				"motoristas");
	}

	@Test
	void ca3_oModeloTemOsDocumentosDaEmpresa_eBNaoVeOsDeA() throws Exception {
		UUID a = empresaComCatalogo();
		UUID b = empresaComCatalogo();
		DocumentosDeTeste.criarTipo(a, "Vistoria do cliente", "veiculo", false, false, 5);

		Modelo doA = ler(baixar(entrarComo(a, "administrador"), "onibus").getContentAsByteArray());
		Modelo doB = ler(baixar(entrarComo(b, "administrador"), "onibus").getContentAsByteArray());

		assertThat(doA.titulos()).contains("Validade: CRLV", "Validade: Vistoria do cliente");
		assertThat(doB.titulos()).contains("Validade: CRLV").doesNotContain("Validade: Vistoria do cliente");
	}

	@Test
	void ca4_semImportarPlanilhasOModeloRecebe403() throws Exception {
		ClienteDaApi trafego = entrarComo(empresaComCatalogo(), "trafego");

		assertThat(baixar(trafego, "onibus").getStatus()).isEqualTo(403);
		assertThat(baixar(trafego, "motoristas").getStatus()).isEqualTo(403);
	}

}
