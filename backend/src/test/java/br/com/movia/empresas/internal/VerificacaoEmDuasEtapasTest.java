package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/**
 * Verificação em duas etapas no login (SCRUM-7): sugestão do cadastro a quem não tem, cadastro pelo primeiro código,
 * pedido do código a quem tem, código repetido recusado e bloqueio por códigos errados. As pessoas e as empresas são
 * criadas no teste.
 */
@AutoConfigureMockMvc
class VerificacaoEmDuasEtapasTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	String email;
	UUID lessa;

	@BeforeEach
	void preparar() {
		String sufixo = UUID.randomUUID().toString().substring(0, 8);
		email = "marcela." + sufixo + "@exemplo.com.br";
		lessa = BancoComoDono.criarEmpresa("Irmãos Lessa " + sufixo, true);
		UUID marcela = BancoComoDono.criarUsuario("Marcela Bastos", email, SENHA, true);
		BancoComoDono.vincular(lessa, marcela, "administrador", true);
	}

	// --- Apoio ---

	MockHttpServletResponse postar(ClienteDaApi api, String rota, String corpo) throws Exception {
		var req = api.comSessao(post(rota)).with(csrf());
		if (corpo != null) {
			req = req.contentType(MediaType.APPLICATION_JSON).content(corpo);
		}
		MockHttpServletResponse r = mvc.perform(req).andReturn().getResponse();
		var cookie = r.getCookie(ClienteDaApi.COOKIE);
		if (cookie != null && !cookie.getValue().isEmpty()) {
			api.usarCookie(cookie.getValue());
		}
		return r;
	}

	MockHttpServletResponse informar(ClienteDaApi api, String codigo) throws Exception {
		return postar(api, "/api/sessao/codigo", "{\"codigo\": \"" + codigo + "\"}");
	}

	static Object json(MockHttpServletResponse r, String caminho) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), caminho);
	}

	static String codigoEm(String segredo, int passosAFrente) {
		return VerificacaoEmDuasEtapas.codigo(segredo, VerificacaoEmDuasEtapas.passo(Instant.now()) + passosAFrente);
	}

	/** Um código que não confere com o segredo em nenhum passo aceito agora. */
	static String codigoErrado(String segredo) {
		for (int i = 0;; i++) {
			String tentativa = String.format("%06d", i);
			if (VerificacaoEmDuasEtapas.conferir(segredo, tentativa, Instant.now()).isEmpty()) {
				return tentativa;
			}
		}
	}

	/** Entra sem a verificação e cadastra pelo primeiro código; devolve a chave. */
	String cadastrar() throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		MockHttpServletResponse inicio = postar(api, "/api/sessao/dois-fatores/inicio", null);
		assertThat(inicio.getStatus()).isEqualTo(200);
		String chave = (String) json(inicio, "$.chave");
		assertThat(postar(api, "/api/sessao/dois-fatores", "{\"codigo\": \"" + codigoEm(chave, 0) + "\"}").getStatus())
			.isEqualTo(204);
		return chave;
	}

	// --- Códigos (RFC 6238, apêndice B, com 6 dígitos) ---

	@Test
	void codigosDaRfc() {
		String segredo = VerificacaoEmDuasEtapas.base32("12345678901234567890".getBytes(StandardCharsets.US_ASCII));
		assertThat(segredo).isEqualTo("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
		assertThat(VerificacaoEmDuasEtapas.codigo(segredo, 59 / 30)).isEqualTo("287082");
		assertThat(VerificacaoEmDuasEtapas.codigo(segredo, 1111111109L / 30)).isEqualTo("081804");
		assertThat(VerificacaoEmDuasEtapas.codigo(segredo, 20000000000L / 30)).isEqualTo("353130");
		assertThat(VerificacaoEmDuasEtapas.conferir(segredo, "081 804", Instant.ofEpochSecond(1111111109L + 30)))
			.hasValue(1111111109L / 30);
		assertThat(VerificacaoEmDuasEtapas.conferir(segredo, "081804", Instant.ofEpochSecond(1111111109L + 90)))
			.isEmpty();
		assertThat(VerificacaoEmDuasEtapas.conferir(segredo, "08180", Instant.ofEpochSecond(1111111109L))).isEmpty();
	}

	// --- Sem a verificação ---

	@Test
	void semCadastroEntraESugereEmTodoLogin() throws Exception {
		for (int vez = 0; vez < 2; vez++) {
			ClienteDaApi api = new ClienteDaApi(mvc);
			MockHttpServletResponse r = api.entrar(email, SENHA, false);
			assertThat(r.getStatus()).isEqualTo(200);
			assertThat(json(r, "$.sugerirDoisFatores")).isEqualTo(true);
			assertThat(json(r, "$.informarCodigo")).isEqualTo(false);
			assertThat(json(r, "$.empresa.id")).isEqualTo(lessa.toString());
			// A sugestão vem só na resposta da entrada.
			assertThat(json(api.sessao(), "$.sugerirDoisFatores")).isEqualTo(false);
		}
	}

	@Test
	void cadastroPeloPrimeiroCodigo() throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		assertThat(postar(api, "/api/sessao/dois-fatores", "{\"codigo\": \"123456\"}").getStatus()).isEqualTo(409);

		MockHttpServletResponse inicio = postar(api, "/api/sessao/dois-fatores/inicio", null);
		assertThat(inicio.getStatus()).isEqualTo(200);
		String chave = (String) json(inicio, "$.chave");
		assertThat(chave).matches("[A-Z2-7]{32}");
		assertThat((String) json(inicio, "$.endereco")).startsWith("otpauth://totp/Movia%3A")
			.contains("secret=" + chave, "issuer=Movia");
		assertThat((String) json(inicio, "$.qrCode")).startsWith("data:image/svg+xml;base64,");

		MockHttpServletResponse errado = postar(api, "/api/sessao/dois-fatores",
				"{\"codigo\": \"" + codigoErrado(chave) + "\"}");
		assertThat(errado.getStatus()).isEqualTo(422);
		assertThat(json(errado, "$.title")).isEqualTo("Código incorreto.");

		assertThat(postar(api, "/api/sessao/dois-fatores", "{\"codigo\": \"" + codigoEm(chave, 0) + "\"}").getStatus())
			.isEqualTo(204);
		assertThat(postar(api, "/api/sessao/dois-fatores/inicio", null).getStatus()).isEqualTo(409);
	}

	@Test
	void cadastroPrecisaDaSessaoCompleta() throws Exception {
		ClienteDaApi anonimo = new ClienteDaApi(mvc);
		assertThat(postar(anonimo, "/api/sessao/dois-fatores/inicio", null).getStatus()).isEqualTo(401);
	}

	// --- Com a verificação ---

	@Test
	void comCadastroPedeOCodigoEmTodoLogin() throws Exception {
		String chave = cadastrar();

		ClienteDaApi api = new ClienteDaApi(mvc);
		MockHttpServletResponse r = api.entrar(email, SENHA, false);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.informarCodigo")).isEqualTo(true);
		assertThat(json(r, "$.sugerirDoisFatores")).isEqualTo(false);
		assertThat(json(r, "$.empresa")).isNull();
		assertThat(json(r, "$.empresas")).asList().isEmpty();

		// Antes do código, a sessão não lê nada nem escolhe empresa.
		MockHttpServletResponse sessao = api.sessao();
		assertThat(sessao.getStatus()).isEqualTo(403);
		assertThat(json(sessao, "$.informarCodigo")).isEqualTo(true);
		assertThat(api.inicio().getStatus()).isEqualTo(403);
		assertThat(api.escolher(lessa).getStatus()).isEqualTo(403);
		assertThat(postar(api, "/api/sessao/dois-fatores/inicio", null).getStatus()).isEqualTo(403);

		assertThat(informar(api, codigoErrado(chave)).getStatus()).isEqualTo(422);
		// O código do cadastro já foi usado; o seguinte, ainda não.
		assertThat(informar(api, codigoEm(chave, 0)).getStatus()).isEqualTo(422);
		MockHttpServletResponse certo = informar(api, codigoEm(chave, 1));
		assertThat(certo.getStatus()).isEqualTo(200);
		assertThat(json(certo, "$.empresa.id")).isEqualTo(lessa.toString());
		assertThat(json(certo, "$.sugerirDoisFatores")).isEqualTo(false);
		assertThat(api.sessao().getStatus()).isEqualTo(200);
		assertThat(api.inicio().getStatus()).isEqualTo(200);

		// A sessão completa não volta a informar código.
		assertThat(informar(api, codigoEm(chave, 1)).getStatus()).isEqualTo(403);

		// No próximo login, o mesmo código não vale de novo.
		ClienteDaApi outra = new ClienteDaApi(mvc);
		outra.entrar(email, SENHA, false);
		assertThat(informar(outra, codigoEm(chave, 1)).getStatus()).isEqualTo(422);
	}

	@Test
	void codigosErradosBloqueiamComoSenhasErradas() throws Exception {
		String chave = cadastrar();
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		String errado = codigoErrado(chave);
		for (int i = 1; i < 5; i++) {
			assertThat(informar(api, errado).getStatus()).isEqualTo(422);
		}
		MockHttpServletResponse quinto = informar(api, errado);
		assertThat(quinto.getStatus()).isEqualTo(429);

		// A sessão terminou e a senha certa também fica bloqueada.
		assertThat(informar(api, codigoEm(chave, 1)).getStatus()).isEqualTo(401);
		assertThat(new ClienteDaApi(mvc).entrar(email, SENHA, false).getStatus()).isEqualTo(429);
	}

	@Test
	void semSessaoNaoInformaCodigo() throws Exception {
		assertThat(informar(new ClienteDaApi(mvc), "123456").getStatus()).isEqualTo(401);
	}

}
