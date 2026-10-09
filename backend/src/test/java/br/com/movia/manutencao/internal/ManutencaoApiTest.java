package br.com.movia.manutencao.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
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

/** Manutenção só para ver (demanda 024), com Postgres real e RLS: perfis (CA-6) e isolamento (CA-7). */
@AutoConfigureMockMvc
class ManutencaoApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	/** Uma empresa com um ônibus, uma OS em diagnóstico que impede rodar e um item de plano. */
	record Cenario(UUID empresa, UUID onibus, UUID os, String prefixo) {
	}

	Cenario cenario(String prefixo, int numero) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID onibus = UUID.randomUUID();
		UUID os = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, km_atual,
				    ar_condicionado, acessibilidade, ativo)
				values (?, ?, ?, ?, 'onibus', 'Modelo', 2020, 44, 10000, true, false, true)""", onibus, empresa, prefixo,
				"ISO" + prefixo);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ordem_servico (id, empresa_id, numero, veiculo_id, tipo, status, origem, descricao,
				    oficina_tipo, responsavel, abertura, impede_rodar)
				values (?, ?, ?, ?, 'corretiva', 'em_diagnostico', 'tráfego', 'Pane do ' || ?, 'propria', 'Mecânico',
				    now() - interval '3 hours', true)""", os, empresa, numero, onibus, prefixo);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.plano_preventivo (id, empresa_id, veiculo_id, item, intervalo_km, ultimo_km)
				values (?, ?, ?, 'Lubrificação do ' || ?, 10000, 5000)""", UUID.randomUUID(), empresa, onibus, prefixo);
		return new Cenario(empresa, onibus, os, prefixo);
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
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
	void ca6_osCincoPerfisDaGestaoVeem_clienteEMotoristaRecebem403() throws Exception {
		Cenario c = cenario("9601", 501);
		for (String perfil : List.of("administrador", "diretor", "administrativo", "trafego", "manutencao")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(JsonPath.<List<String>>read(corpo(chamar(api, "/api/manutencao/os")), "$[*].numero")).as(perfil)
				.containsExactly("OS-0501");
			assertThat(chamar(api, "/api/manutencao/os/" + c.os()).getStatus()).as(perfil).isEqualTo(200);
			assertThat(JsonPath.<List<String>>read(corpo(chamar(api, "/api/manutencao/plano")), "$[*].veiculo"))
				.as(perfil)
				.containsExactly("9601");
			assertThat(chamar(api, "/api/manutencao/onibus/" + c.onibus()).getStatus()).as(perfil).isEqualTo(200);
		}
		for (String perfil : List.of("cliente", "motorista")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			for (String url : List.of("/api/manutencao/os", "/api/manutencao/os/" + c.os(), "/api/manutencao/plano",
					"/api/manutencao/onibus/" + c.onibus())) {
				MockHttpServletResponse r = chamar(api, url);
				assertThat(r.getStatus()).as(perfil + " " + url).isEqualTo(403);
				assertThat(r.getContentType()).as(perfil + " " + url).startsWith("application/problem+json");
				assertThat(r.getContentAsString(StandardCharsets.UTF_8)).doesNotContain("9601", "Pane");
			}
		}
	}

	@Test
	void ca7_usuarioDeBSoVeAsDeB_recebe404NasDeA_eAHomeDeBNaoContaOOnibusDeA() throws Exception {
		Cenario a = cenario("9701", 701);
		Cenario b = cenario("9702", 702);
		ClienteDaApi deB = entrarComo(b.empresa(), "diretor");

		String os = corpo(chamar(deB, "/api/manutencao/os"));
		assertThat(JsonPath.<List<String>>read(os, "$[*].numero")).containsExactly("OS-0702");
		assertThat(os).doesNotContain("9701", a.os().toString());
		String plano = corpo(chamar(deB, "/api/manutencao/plano"));
		assertThat(JsonPath.<List<String>>read(plano, "$[*].veiculo")).containsExactly("9702");
		assertThat(chamar(deB, "/api/manutencao/os/" + a.os()).getStatus()).isEqualTo(404);
		assertThat(chamar(deB, "/api/manutencao/onibus/" + a.onibus()).getStatus()).isEqualTo(404);
		assertThat(chamar(deB, "/api/onibus/" + a.onibus()).getStatus()).isEqualTo(404);

		// A ficha de B mostra a OS de B; a Home de B conta só o ônibus de B na oficina.
		assertThat(JsonPath.<String>read(corpo(chamar(deB, "/api/onibus/" + b.onibus())), "$.oficina.numero"))
			.isEqualTo("OS-0702");
		String inicio = corpo(deB.inicio());
		String frota = "$.cartoes[*].blocos[?(@.chave == 'frota')]";
		assertThat(JsonPath.<List<Integer>>read(inicio, frota + ".principal.valor")).containsExactly(0);
		assertThat(JsonPath.<List<Integer>>read(inicio, frota + ".detalhes[0].valor")).containsExactly(1);
		assertThat(inicio).doesNotContain("9701");

		// Na A, só a de A; e o banco recusa gravar uma OS de A no contexto de B (RLS, falha fechada).
		ClienteDaApi deA = entrarComo(a.empresa(), "diretor");
		assertThat(JsonPath.<List<String>>read(corpo(chamar(deA, "/api/manutencao/os")), "$[*].numero"))
			.containsExactly("OS-0701");
		assertThatThrownBy(() -> DocumentosDeTeste.executarNoContexto(b.empresa(), """
				insert into movia.ordem_servico (id, empresa_id, numero, veiculo_id, tipo, status, origem, descricao,
				    oficina_tipo, abertura)
				values (?, ?, 799, ?, 'corretiva', 'aberta', 'tráfego', 'Intrusa', 'propria', now())""",
				UUID.randomUUID(), a.empresa(), a.onibus())).isInstanceOf(RuntimeException.class);
	}

}
