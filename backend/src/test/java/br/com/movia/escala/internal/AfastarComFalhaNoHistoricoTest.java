package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;

import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.escala.internal.AfastarPeloAlertaApiTest.Cenario;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/**
 * CA-9 da 044 (tudo ou nada): a confirmação grava as trocas e o afastamento numa transação só. Com uma falha
 * forçada ao gravar o histórico do motorista (o afastamento, gravado depois da troca), nada fica: nem a troca da
 * 042, nem as alterações da escala, nem o histórico da viagem.
 */
@AutoConfigureMockMvc
@Import(AfastarPeloAlertaApiTest.ComRelogio.class)
class AfastarComFalhaNoHistoricoTest extends TesteIntegrado {

	@MockitoSpyBean
	RegistroDeHistorico registro;

	@Autowired
	MockMvc mvc;

	@Test
	void ca9_falhaAoGravarOHistoricoDoMotoristaDesfazAfastamentoETroca() throws Exception {
		Cenario a = AfastarPeloAlertaApiTest.cenario("Falha 044");
		ClienteDaApi trafego = AfastarPeloAlertaApiTest.entrarComo(mvc, a.empresa(), "trafego");
		doThrow(new IllegalStateException("falha forçada no histórico do motorista")).when(registro)
			.registrar(eq("motorista"), any(UUID.class), eq(Operacao.ALTERACAO), anyList(), anyMap(), anyString());

		// Sem tratador para o erro inesperado, o MockMvc devolve a exceção (no servidor, 500).
		assertThatThrownBy(() -> AfastarPeloAlertaApiTest.postar(mvc, trafego,
				AfastarPeloAlertaComOSeedTest.rota(a.motorista().toString()),
				AfastarPeloAlertaApiTest.pedido(a, a.programada(), a.folguista())))
			.hasStackTraceContaining("falha forçada no histórico do motorista");

		assertThat(AfastarPeloAlertaApiTest.estado(a)).containsEntry("motorista", a.motorista())
			.containsEntry("alteracoes", 0L)
			.containsEntry("historico", 0L);
	}

}
