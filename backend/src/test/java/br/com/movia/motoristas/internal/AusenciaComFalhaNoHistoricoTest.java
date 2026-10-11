package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;

import java.time.LocalDate;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/** RN-16 da 034: a ausência e o histórico vão na mesma transação; se o histórico falha, nada é gravado. */
@AutoConfigureMockMvc
class AusenciaComFalhaNoHistoricoTest extends TesteIntegrado {

	@MockitoSpyBean
	RegistroDeHistorico registro;

	@Autowired
	MockMvc mvc;

	@Test
	void rn16_falhaAoGravarOHistoricoDesfazORegistro() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID motorista = AusenciasApiTest.criarMotorista(empresa, "Motorista Épsilon", true);
		AusenciasApiTest apoio = new AusenciasApiTest();
		apoio.mvc = mvc;
		ClienteDaApi trafego = apoio.entrarComo(empresa, "trafego");
		String antes = AusenciasApiTest.estado(empresa);
		doThrow(new IllegalStateException("falha forçada no histórico")).when(registro)
			.registrar(eq("motorista"), any(UUID.class), eq(Operacao.ALTERACAO), anyList(), anyMap(), any());

		LocalDate hoje = LocalDate.now(AusenciasApiTest.FUSO);
		// Sem tratador para o erro inesperado, o MockMvc devolve a exceção (no servidor, 500).
		assertThatThrownBy(() -> apoio.registrar(trafego, motorista, "folga", hoje, hoje, null))
			.hasStackTraceContaining("falha forçada no histórico");

		assertThat(AusenciasApiTest.estado(empresa)).isEqualTo(antes);
	}

}
