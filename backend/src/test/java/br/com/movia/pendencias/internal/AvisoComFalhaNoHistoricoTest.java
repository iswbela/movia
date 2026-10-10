package br.com.movia.pendencias.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doCallRealMethod;
import static org.mockito.Mockito.doThrow;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * CA-17 da 016b: a pendência e o histórico vão na mesma transação. Com uma falha forçada ao gravar o
 * histórico, avisar não grava a pendência e trocar o responsável não muda nada.
 */
@AutoConfigureMockMvc
class AvisoComFalhaNoHistoricoTest extends TesteIntegrado {

	@MockitoSpyBean
	RegistroDeHistorico registro;

	@Autowired
	MockMvc mvc;

	@Test
	void ca17_falhaNoHistoricoDesfazOAvisoEATroca() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID onibus = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, '6001', 'FAL6A01', 'micro', 'Modelo', 2023, 30, true, false, true)""", onibus, empresa);
		String email = "diretor." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		BancoComoDono.vincular(empresa, BancoComoDono.criarUsuario("Diretor Falha", email, "senha-de-teste-123", true),
				"diretor", true);
		ClienteDaApi diretor = new ClienteDaApi(mvc);
		assertThat(diretor.entrar(email, "senha-de-teste-123", false).getStatus()).isEqualTo(200);
		String aviso = """
				{"categoria": "pneu_furado", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao"}"""
			.formatted(onibus);

		doThrow(new IllegalStateException("falha forçada no histórico")).when(registro)
			.registrar(eq("pendencia"), any(UUID.class), any(Operacao.class), anyList(), anyMap(), any());
		assertThatThrownBy(() -> postar(diretor, "/api/pendencias", aviso))
			.hasStackTraceContaining("falha forçada no histórico");
		assertThat(PendenciasIsolamentoTest.contar(empresa)).isZero();

		doCallRealMethod().when(registro)
			.registrar(eq("pendencia"), any(UUID.class), any(Operacao.class), anyList(), anyMap(), any());
		MockHttpServletResponse gravado = postar(diretor, "/api/pendencias", aviso);
		assertThat(gravado.getStatus()).isEqualTo(201);
		String id = JsonPath.read(gravado.getContentAsString(StandardCharsets.UTF_8), "$.id");

		doThrow(new IllegalStateException("falha forçada no histórico")).when(registro)
			.registrar(eq("pendencia"), any(UUID.class), any(Operacao.class), anyList(), anyMap(), any());
		assertThatThrownBy(() -> postar(diretor, "/api/pendencias/" + id + "/responsavel",
				"{\"versao\": 0, \"papel\": \"trafego\"}"))
			.hasStackTraceContaining("falha forçada no histórico");

		String depois = mvc.perform(diretor.comSessao(get("/api/pendencias/" + id)))
			.andReturn()
			.getResponse()
			.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<Integer>read(depois, "$.versao")).isZero();
		assertThat(JsonPath.<String>read(depois, "$.responsavel.rotulo")).isEqualTo("Oficina");
	}

	private MockHttpServletResponse postar(ClienteDaApi api, String url, String corpo) throws Exception {
		return mvc.perform(api.comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

}
