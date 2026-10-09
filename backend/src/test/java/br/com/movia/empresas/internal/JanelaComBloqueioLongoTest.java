package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.RelogioDeTeste;
import br.com.movia.teste.TesteIntegrado;

/** CA-4 da 021-b: com um prazo maior que a janela, a janela não encerra o bloqueio (RN-2). */
@AutoConfigureMockMvc
@Import(JanelaEDesbloqueioTest.Relogio.class)
@TestPropertySource(properties = "movia.login.bloqueio=48h")
class JanelaComBloqueioLongoTest extends TesteIntegrado {

	@Autowired
	MockMvc mvc;

	@Autowired
	RelogioDeTeste relogio;

	@Test
	void ca4_aJanelaNaoEncerraUmBloqueioQueAindaVale() throws Exception {
		String email = "diretor.lessa." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		BancoComoDono.vincular(BancoComoDono.criarEmpresa(true),
				BancoComoDono.criarUsuario("Ronaldo Lessa", email, JanelaEDesbloqueioTest.SENHA, true), "diretor", true);
		relogio.ajustar(JanelaEDesbloqueioTest.DEZ_HORAS);
		ClienteDaApi api = new ClienteDaApi(mvc);
		for (int i = 0; i < 4; i++) {
			JanelaEDesbloqueioTest.assertRecusado(api.entrar(email, JanelaEDesbloqueioTest.ERRADA, false));
		}
		JanelaEDesbloqueioTest.assertBloqueado(api.entrar(email, JanelaEDesbloqueioTest.ERRADA, false), "10:00",
				48 * 3600);

		relogio.ajustar(RelogioDeTeste.brasilia(2026, 10, 9, 10, 1, 0));
		MockHttpServletResponse certa = api.entrar(email, JanelaEDesbloqueioTest.SENHA, false);
		JanelaEDesbloqueioTest.assertBloqueado(certa, "10:00", 86340);
		assertThat(api.sessao().getStatus()).isEqualTo(401);

		relogio.ajustar(RelogioDeTeste.brasilia(2026, 10, 10, 10, 0, 0));
		assertThat(api.entrar(email, JanelaEDesbloqueioTest.SENHA, false).getStatus()).isEqualTo(200);
	}

}
