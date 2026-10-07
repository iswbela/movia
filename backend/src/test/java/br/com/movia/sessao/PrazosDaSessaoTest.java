package br.com.movia.sessao;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/** CA-23: "Lembrar de mim" e expiração por inatividade, com prazos reduzidos por configuração. */
@AutoConfigureMockMvc
@TestPropertySource(properties = { "movia.sessao.inatividade=2s", "movia.sessao.lembrar=90s" })
class PrazosDaSessaoTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	@Test
	void ca23_semLembrarOCookieNaoEhPersistenteEASessaoExpiraPorInatividade() throws Exception {
		String email = criarDiretor();
		ClienteDaApi api = new ClienteDaApi(mvc);

		Cookie cookie = api.entrar(email, SENHA, false).getCookie(ClienteDaApi.COOKIE);

		assertThat(cookie.getMaxAge()).as("cookie de sessão, some ao fechar o navegador").isNegative();
		assertThat(cookie.isHttpOnly()).isTrue();
		assertThat(api.sessao().getStatus()).isEqualTo(200);
		Thread.sleep(3_000);
		assertThat(api.sessao().getStatus()).as("expirou após 2s sem uso").isEqualTo(401);
	}

	@Test
	void ca23_comLembrarOCookieEhPersistenteComAValidadeConfigurada() throws Exception {
		String email = criarDiretor();
		ClienteDaApi api = new ClienteDaApi(mvc);

		Cookie cookie = api.entrar(email, SENHA, true).getCookie(ClienteDaApi.COOKIE);

		assertThat(cookie.getMaxAge()).isEqualTo(90);
		Thread.sleep(3_000);
		assertThat(api.sessao().getStatus()).as("não expira pela inatividade curta").isEqualTo(200);
	}

	private String criarDiretor() {
		String email = "prazo." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID diretor = BancoComoDono.criarUsuario("Diretor", email, SENHA, true);
		BancoComoDono.vincular(empresa, diretor, "diretor", true);
		return email;
	}

}
