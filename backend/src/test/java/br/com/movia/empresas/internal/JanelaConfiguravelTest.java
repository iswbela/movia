package br.com.movia.empresas.internal;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.RelogioDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * CA-5 da 021-b: a janela vem da configuração, como o limite e o prazo. Os valores inválidos estão
 * em {@link ConfiguracaoDoLoginTest}.
 */
@AutoConfigureMockMvc
@Import(JanelaEDesbloqueioTest.Relogio.class)
@TestPropertySource(properties = { "movia.login.limite-de-falhas=2", "movia.login.bloqueio=1m",
		"movia.login.janela=1m" })
class JanelaConfiguravelTest extends TesteIntegrado {

	@Autowired
	MockMvc mvc;

	@Autowired
	RelogioDeTeste relogio;

	@Test
	void ca5_comJanelaDe1MinutoAFalhaDepoisDeleRecomecaAContagem() throws Exception {
		String email = "diretor.lessa." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		BancoComoDono.vincular(BancoComoDono.criarEmpresa(true),
				BancoComoDono.criarUsuario("Ronaldo Lessa", email, JanelaEDesbloqueioTest.SENHA, true), "diretor", true);
		ClienteDaApi api = new ClienteDaApi(mvc);

		relogio.ajustar(JanelaEDesbloqueioTest.DEZ_HORAS);
		JanelaEDesbloqueioTest.assertRecusado(api.entrar(email, JanelaEDesbloqueioTest.ERRADA, false));

		relogio.ajustar(RelogioDeTeste.brasilia(2026, 10, 8, 10, 1, 1));
		JanelaEDesbloqueioTest.assertRecusado(api.entrar(email, JanelaEDesbloqueioTest.ERRADA, false));

		relogio.ajustar(RelogioDeTeste.brasilia(2026, 10, 8, 10, 1, 30));
		JanelaEDesbloqueioTest.assertBloqueado(api.entrar(email, JanelaEDesbloqueioTest.ERRADA, false), "10:03", 60);
	}

}
