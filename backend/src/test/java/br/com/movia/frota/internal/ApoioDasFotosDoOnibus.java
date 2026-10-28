package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;
import tools.jackson.databind.json.JsonMapper;

/** O apoio dos testes das fotos do ônibus (demanda 054): o cenário, as chamadas da API e as fotos de teste. */
@AutoConfigureMockMvc
abstract class ApoioDasFotosDoOnibus extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final JsonMapper JSON = JsonMapper.builder().build();

	@Autowired
	MockMvc mvc;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	HistoricoDeRegistros historico;

	record Cenario(UUID empresa, ClienteDaApi admin, UUID onibus) {
	}

	Cenario cenario() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador", "Marcela Bastos");
		Map<String, Object> d = dados("1005", "FTO1A05");
		MockHttpServletResponse r = enviar(admin, "/api/onibus/cadastro", d);
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(201);
		return new Cenario(empresa, admin, UUID.fromString(JsonPath.read(r.getContentAsString(), "$.id")));
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil, String nome) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario(nome, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	static Map<String, Object> dados(String prefixo, String placa) {
		Map<String, Object> d = new HashMap<>(Map.of("prefixo", prefixo, "placa", placa, "tipo", "onibus", "modelo",
				"Mercedes-Benz OF-1721", "ano", 2018, "lugares", 46, "arCondicionado", true, "acessibilidade", false));
		d.put("documentos", List.of());
		return d;
	}

	MockHttpServletResponse enviar(ClienteDaApi api, String url, Map<String, Object> dados,
			MockMultipartFile... arquivos) throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart(url);
		req.file(new MockMultipartFile("dados", "", "application/json", JSON.writeValueAsBytes(dados)));
		for (MockMultipartFile a : arquivos) {
			req.file(a);
		}
		req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	/** Os dados de edição a partir da ficha atual. */
	Map<String, Object> edicao(ClienteDaApi api, UUID onibus) throws Exception {
		String ficha = ficha(api, onibus).getContentAsString();
		Map<String, Object> d = dados(JsonPath.read(ficha, "$.prefixo"), JsonPath.read(ficha, "$.placa"));
		d.put("versao", JsonPath.<Integer>read(ficha, "$.versao"));
		return d;
	}

	MockHttpServletResponse editar(Cenario c, Map<String, Object> dados, MockMultipartFile... fotos) throws Exception {
		return enviar(c.admin(), "/api/onibus/" + c.onibus() + "/cadastro", dados, fotos);
	}

	MockHttpServletResponse ficha(ClienteDaApi api, UUID onibus) throws Exception {
		return mvc.perform(api.comSessao(get("/api/onibus/" + onibus))).andReturn().getResponse();
	}

	MockHttpServletResponse foto(ClienteDaApi api, UUID onibus, String foto) throws Exception {
		return mvc.perform(api.comSessao(get("/api/onibus/" + onibus + "/fotos/" + foto))).andReturn().getResponse();
	}

	/** Uma foto JPG fictícia, gerada aqui: só o cabeçalho do formato e bytes de enchimento. */
	static MockMultipartFile jpg(String posicao, int tamanho) {
		byte[] c = new byte[tamanho];
		Arrays.fill(c, (byte) 7);
		c[0] = (byte) 0xFF;
		c[1] = (byte) 0xD8;
		c[2] = (byte) 0xFF;
		c[3] = (byte) 0xE0;
		return new MockMultipartFile("foto." + posicao, posicao + ".jpg", "image/jpeg", c);
	}

	static MockMultipartFile png(String posicao) {
		byte[] c = new byte[4096];
		byte[] assinatura = { (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
		System.arraycopy(assinatura, 0, c, 0, assinatura.length);
		return new MockMultipartFile("foto." + posicao, posicao + ".png", "image/png", c);
	}

	List<HistoricoDeRegistros.Entrada> historicoDo(UUID empresa, UUID onibus) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("onibus", onibus, 0, 50).itens()));
	}

	long fotosGravadas(UUID empresa) {
		return EmpresaContexto.executarComo(empresa, () -> transacao
			.execute(s -> jdbc.sql("select count(*) from movia.veiculo_foto").query(Long.class).single()));
	}

}
