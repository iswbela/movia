package br.com.movia.teste;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.UUID;

import jakarta.servlet.http.Cookie;

import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Chamadas à API de sessão como o navegador faria: guarda o cookie da sessão entre as chamadas e
 * envia o token CSRF nos POST.
 */
public final class ClienteDaApi {

	public static final String COOKIE = "MOVIA_SESSAO";

	private final MockMvc mvc;
	private String sessao;

	public ClienteDaApi(MockMvc mvc) {
		this.mvc = mvc;
	}

	public MockHttpServletResponse entrar(String email, String senha, boolean lembrar) throws Exception {
		String corpo = """
				{"email": "%s", "senha": "%s", "lembrar": %s}""".formatted(email, senha, lembrar);
		return guardar(mvc.perform(comSessao(post("/api/sessao/entrar")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse());
	}

	public MockHttpServletResponse escolher(UUID empresa) throws Exception {
		return guardar(mvc.perform(comSessao(post("/api/sessao/empresa")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"empresaId\": \"" + empresa + "\"}")).andReturn().getResponse());
	}

	public MockHttpServletResponse sessao() throws Exception {
		return mvc.perform(comSessao(get("/api/sessao"))).andReturn().getResponse();
	}

	public MockHttpServletResponse inicio() throws Exception {
		return mvc.perform(comSessao(get("/api/inicio"))).andReturn().getResponse();
	}

	public MockHttpServletResponse sair() throws Exception {
		return mvc.perform(comSessao(post("/api/sessao/sair")).with(csrf())).andReturn().getResponse();
	}

	public String cookieDaSessao() {
		return sessao;
	}

	public void usarCookie(String valor) {
		this.sessao = valor;
	}

	public <B extends org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder> B comSessao(B req) {
		if (sessao != null) {
			req.cookie(new Cookie(COOKIE, sessao));
		}
		return req;
	}

	private MockHttpServletResponse guardar(MockHttpServletResponse resposta) {
		Cookie cookie = resposta.getCookie(COOKIE);
		if (cookie != null) {
			sessao = cookie.getValue().isEmpty() ? null : cookie.getValue();
		}
		return resposta;
	}

}
