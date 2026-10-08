package br.com.movia.sessao;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;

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

/** CA-14 da 021: o limite e o prazo do bloqueio vêm da configuração. */
@AutoConfigureMockMvc
@Import(BloqueioDeLoginTest.Relogio.class)
@TestPropertySource(properties = { "movia.login.limite-de-falhas=2", "movia.login.bloqueio=1m" })
class BloqueioConfiguravelTest extends TesteIntegrado {

	@Autowired
	MockMvc mvc;

	@Autowired
	RelogioDeTeste relogio;

	@Test
	void ca14_comLimite2EPrazoDe1MinutoBloqueiaNaSegundaFalha() throws Exception {
		relogio.ajustar(BloqueioDeLoginTest.DEZ_HORAS);
		String email = "configuravel." + System.nanoTime() + "@exemplo.com.br";
		BancoComoDono.vincular(BancoComoDono.criarEmpresa(true),
				BancoComoDono.criarUsuario("Configurável", email, BloqueioDeLoginTest.SENHA, true), "diretor", true);
		ClienteDaApi api = new ClienteDaApi(mvc);

		BloqueioDeLoginTest.assertRecusado(api.entrar(email, BloqueioDeLoginTest.ERRADA, false));
		BloqueioDeLoginTest.assertBloqueado(api.entrar(email, BloqueioDeLoginTest.ERRADA, false), "10:01", 60);

		relogio.avancar(Duration.ofMinutes(1));
		assertThat(api.entrar(email, BloqueioDeLoginTest.SENHA, false).getStatus()).isEqualTo(200);
	}

}
