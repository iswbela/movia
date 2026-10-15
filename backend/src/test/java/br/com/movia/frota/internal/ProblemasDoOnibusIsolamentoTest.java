package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * Demandas 037c (CA-12) e 042 (CA-14): a rota da aba Problemas e a da aba Manutenção respeitam o isolamento entre empresas.
 * A tem um ônibus com ocorrência, aviso e OS concluída com custo; B, só um ônibus. Um usuário de B que pede
 * o ônibus de A recebe 404, e a aba Problemas do ônibus de B não traz nada de A.
 */
@AutoConfigureMockMvc
class ProblemasDoOnibusIsolamentoTest extends TesteIntegrado {

	@Autowired
	MockMvc mvc;

	private final ListaDeOnibusIsolamentoTest apoio = new ListaDeOnibusIsolamentoTest();

	@Test
	void ca12_d042_ca14_empresaBRecebe404NasRotasDoOnibusDeA_eAAbaDeBNaoTrazNadaDeA() throws Exception {
		apoio.mvc = mvc;
		ListaDeOnibusIsolamentoTest.CenarioA a = apoio.cenarioA();
		UUID ocorrencia = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(a.empresa(), """
				insert into movia.ocorrencia (id, empresa_id, numero, data_hora, tipo, gravidade, status, descricao,
				    veiculo_id, registrada_por)
				values (?, ?, 'OC-0777', now() - interval '2 hours', 'quebra', 'alta', 'aberta', 'Quebra secreta de A',
				    ?, 'tráfego')""", ocorrencia, a.empresa(), a.onibus());
		UUID os = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(a.empresa(), """
				insert into movia.ordem_servico (id, empresa_id, numero, veiculo_id, tipo, status, origem, descricao,
				    oficina_tipo, abertura, conclusao, custo_pecas, custo_mao_obra)
				values (?, ?, 902, ?, 'corretiva', 'concluida', 'tráfego', 'Conserto secreto de A', 'propria',
				    now() - interval '2 days', now() - interval '1 day', 680.00, 120.00)""", os, a.empresa(), a.onibus());
		// 042 (CA-14): a ocorrência de A ligada à OS concluída com custo.
		DocumentosDeTeste.executarNoContexto(a.empresa(), "update movia.ocorrencia set os_id = ? where id = ?", os,
				ocorrencia);
		ClienteDaApi adminDeA = apoio.entrarComo(a.empresa(), "administrador");
		MockHttpServletResponse aviso = mvc.perform(adminDeA.comSessao(post("/api/pendencias")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"categoria\": \"pneu_furado\", \"veiculoId\": \"%s\", \"impedeRodar\": false, \"eu\": true}"
				.formatted(a.onibus())))
			.andReturn()
			.getResponse();
		assertThat(aviso.getStatus()).as(aviso.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(201);
		String pendencia = JsonPath.read(aviso.getContentAsString(StandardCharsets.UTF_8), "$.id");

		// A vê o que é dela.
		ClienteDaApi diretorDeA = apoio.entrarComo(a.empresa(), "diretor");
		String deA = ListaDeOnibusIsolamentoTest.corpo(pedir(diretorDeA, "/api/onibus/" + a.onibus() + "/problemas"));
		assertThat(JsonPath.<List<String>>read(deA, "$[*].id")).containsExactlyInAnyOrder(ocorrencia.toString(),
				pendencia);
		assertThat(JsonPath.<List<String>>read(deA, "$[?(@.origem == 'ocorrencia')].os")).containsExactly(os.toString());
		String manutencaoDeA = ListaDeOnibusIsolamentoTest
			.corpo(pedir(diretorDeA, "/api/manutencao/onibus/" + a.onibus()));
		assertThat(JsonPath.<List<String>>read(manutencaoDeA, "$.os[*].id")).contains(os.toString());

		UUID b = BancoComoDono.criarEmpresa(true);
		UUID deB = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(b, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, '1001', 'BBB2B01', 'onibus', 'Modelo', 2015, 44, true, false, true)""", deB, b);
		for (String perfil : List.of("diretor", "administrador", "manutencao")) {
			ClienteDaApi deB2 = apoio.entrarComo(b, perfil);
			assertThat(pedir(deB2, "/api/onibus/" + a.onibus() + "/problemas").getStatus()).as(perfil).isEqualTo(404);
			assertThat(pedir(deB2, "/api/manutencao/onibus/" + a.onibus()).getStatus()).as(perfil).isEqualTo(404);

			String problemas = ListaDeOnibusIsolamentoTest.corpo(pedir(deB2, "/api/onibus/" + deB + "/problemas"));
			assertThat(JsonPath.<List<Object>>read(problemas, "$")).isEmpty();
			String manutencao = ListaDeOnibusIsolamentoTest.corpo(pedir(deB2, "/api/manutencao/onibus/" + deB));
			assertThat(JsonPath.<List<Object>>read(manutencao, "$.os")).isEmpty();
			for (String json : List.of(problemas, manutencao)) {
				for (String deAId : List.of(a.empresa().toString(), a.onibus().toString(), ocorrencia.toString(),
						os.toString(), pendencia)) {
					assertThat(json).doesNotContain(deAId);
				}
				assertThat(json).doesNotContain("Quebra secreta de A", "Conserto secreto de A", "OC-0777");
			}
		}
	}

	private MockHttpServletResponse pedir(ClienteDaApi api, String caminho) throws Exception {
		return mvc.perform(api.comSessao(get(caminho))).andReturn().getResponse();
	}

}
