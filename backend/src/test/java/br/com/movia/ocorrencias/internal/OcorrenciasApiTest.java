package br.com.movia.ocorrencias.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/** Ocorrências só para ver (demanda 023), com Postgres real e RLS: perfis e isolamento. */
@AutoConfigureMockMvc
class OcorrenciasApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	record Cenario(UUID empresa, UUID ocorrencia) {
	}

	/** Uma empresa com um ônibus e uma quebra aberta dele, com um evento no histórico. */
	Cenario cenario(String prefixo, String descricao) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID veiculo = UUID.randomUUID();
		UUID ocorrencia = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, ?, ?, 'onibus', 'Modelo', 2020, 44, true, false, true)""", veiculo, empresa, prefixo,
				"OCO" + prefixo.substring(0, 1) + "A" + prefixo.substring(1, 3));
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ocorrencia (id, empresa_id, numero, data_hora, tipo, gravidade, status, descricao,
				    veiculo_id, registrada_por, responsavel)
				values (?, ?, 'OC-0001', now(), 'quebra', 'alta', 'aberta', ?, ?, 'tráfego', 'Responsável')""",
				ocorrencia, empresa, descricao, veiculo);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ocorrencia_evento (id, empresa_id, ocorrencia_id, quando, quem, o_que)
				values (?, ?, ?, now(), 'tráfego', 'Ocorrência registrada')""", UUID.randomUUID(), empresa, ocorrencia);
		return new Cenario(empresa, ocorrencia);
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	@Test
	void ca5_motoristaEClienteRecebem403NaListaENoDetalhe_manutencaoVeAQuebra() throws Exception {
		Cenario c = cenario("2009", "Pane elétrica");
		for (String perfil : List.of("motorista", "cliente")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(chamar(api, "/api/ocorrencias").getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, "/api/ocorrencias/" + c.ocorrencia()).getStatus()).as(perfil).isEqualTo(403);
		}
		ClienteDaApi manutencao = entrarComo(c.empresa(), "manutencao");
		assertThat(chamar(manutencao, "/api/ocorrencias/" + c.ocorrencia()).getStatus()).isEqualTo(200);
	}

	@Test
	void ca6_empresaBNaoVeAOcorrenciaDeA_naListaNoDetalheNoCartaoNemEmPrecisaDeVoce() throws Exception {
		Cenario a = cenario("3101", "Pane exclusiva da Alfa");
		Cenario b = cenario("3202", "Pane da Beta");
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");

		assertThat(chamar(diretorB, "/api/ocorrencias/" + a.ocorrencia()).getStatus()).isEqualTo(404);
		String listaDeB = corpo(chamar(diretorB, "/api/ocorrencias"));
		assertThat(JsonPath.<List<String>>read(listaDeB, "$[*].id")).containsExactly(b.ocorrencia().toString());
		assertThat(listaDeB).doesNotContain("3101");
		assertThat(corpo(chamar(diretorB, "/api/ocorrencias/" + b.ocorrencia()))).contains("Pane da Beta")
			.doesNotContain("Alfa");

		String inicioDeB = corpo(diretorB.inicio());
		String bloco = "$.cartoes[*].blocos[?(@.chave == 'ocorrencias')]";
		assertThat(JsonPath.<List<Integer>>read(inicioDeB, bloco + ".detalhes[*].valor")).containsExactly(1);
		assertThat(JsonPath.<List<String>>read(inicioDeB, "$.cartoes[0].itens[*].rota"))
			.contains("/ocorrencias/" + b.ocorrencia());
		assertThat(inicioDeB).doesNotContain("3101", a.ocorrencia().toString());
	}

}
