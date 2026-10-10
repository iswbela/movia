package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.escala.internal.TrocasNaEscalaApiTest.Cenario;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/**
 * CA-6 da 015b: a troca e o histórico vão na mesma transação. Com uma falha forçada ao gravar o histórico
 * da viagem, nada muda: nem a viagem nem as alterações da escala.
 */
@AutoConfigureMockMvc
class TrocaComFalhaNoHistoricoTest extends TesteIntegrado {

	@MockitoSpyBean
	RegistroDeHistorico registro;

	@Autowired
	MockMvc mvc;

	@Test
	void ca6_falhaAoGravarOHistoricoDesfazATroca() throws Exception {
		Cenario a = TrocasNaEscalaApiTest.cenario("Falha");
		ClienteDaApi trafego = TrocasNaEscalaApiTest.entrarComo(mvc, a.empresa(), "trafego");
		doThrow(new IllegalStateException("falha forçada no histórico")).when(registro)
			.registrar(eq("viagem"), any(UUID.class), eq(Operacao.ALTERACAO), anyList(), anyMap(), any());

		// Sem tratador para o erro inesperado, o MockMvc devolve a exceção (no servidor, 500).
		assertThatThrownBy(() -> TrocasNaEscalaApiTest.trocar(mvc, trafego, a.viagem(), a.onibus(), a.motorista(),
				a.livre(), null)).hasStackTraceContaining("falha forçada no histórico");

		assertThat(TrocasNaEscalaApiTest.estado(a.empresa(), a.viagem())).containsEntry("veiculo", a.onibus())
			.containsEntry("alteracoes", 0L)
			.containsEntry("historico", 0L);
	}

}
