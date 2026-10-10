package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
import br.com.movia.teste.TesteIntegrado;

/**
 * Prévia, envio e desfazer da escala (015c) com Postgres real e RLS: perfis (CA-7, com o motorista criado
 * no teste) e isolamento entre empresas (CA-8). O cenário é o da 015b ({@link TrocasNaEscalaApiTest}).
 */
@AutoConfigureMockMvc
class EnvioDasAlteracoesApiTest extends TesteIntegrado {

	@Autowired
	MockMvc mvc;

	/** O tráfego troca o 1009 pelo 1007 na viagem de hoje: uma alteração pendente. @return o id da ação */
	String trocaPendente(TrocasNaEscalaApiTest.Cenario c, ClienteDaApi trafego) throws Exception {
		MockHttpServletResponse r = TrocasNaEscalaApiTest.trocar(mvc, trafego, c.viagem(), c.onibus(), c.motorista(),
				c.livre(), null);
		return JsonPath.read(TrocasNaEscalaApiTest.corpo(r), "$.acao");
	}

	MockHttpServletResponse previa(ClienteDaApi api) throws Exception {
		return mvc.perform(api.comSessao(get("/api/escala/previa"))).andReturn().getResponse();
	}

	MockHttpServletResponse marcar(ClienteDaApi api, List<String> alteracoes) throws Exception {
		String corpo = "{\"alteracoes\":[" + String.join(",", alteracoes.stream().map(a -> "\"" + a + "\"").toList())
				+ "]}";
		return mvc.perform(api.comSessao(post("/api/escala/envios")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	MockHttpServletResponse desfazer(ClienteDaApi api, String acao) throws Exception {
		return mvc.perform(api.comSessao(post("/api/escala/acoes/" + acao + "/desfazer")).with(csrf()))
			.andReturn()
			.getResponse();
	}

	/** As alterações da empresa e quantas foram enviadas ou desfeitas, mais os envios, como o dono vê. */
	static Map<String, Long> situacao(UUID empresa) {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement("""
							select (select count(*) from movia.escala_alteracao) as alteracoes,
							       (select count(*) from movia.escala_alteracao where enviada_em is not null) as enviadas,
							       (select count(*) from movia.escala_alteracao where desfeita_em is not null) as desfeitas,
							       (select count(*) from movia.escala_envio) as envios""")) {
				contexto.setString(1, empresa.toString());
				contexto.execute();
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					Map<String, Long> s = new HashMap<>();
					for (String coluna : List.of("alteracoes", "enviadas", "desfeitas", "envios")) {
						s.put(coluna, rs.getLong(coluna));
					}
					c.commit();
					return s;
				}
			}
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	@Test
	void ca7_motoristaManutencaoClienteEAdministrativo403_trafegoVeAPreviaEnviaEDesfaz() throws Exception {
		TrocasNaEscalaApiTest.Cenario a = TrocasNaEscalaApiTest.cenario("Perfis do envio");
		ClienteDaApi trafego = TrocasNaEscalaApiTest.entrarComo(mvc, a.empresa(), "trafego");
		String acao = trocaPendente(a, trafego);
		List<String> alteracoes = JsonPath.read(TrocasNaEscalaApiTest.corpo(previa(trafego)), "$.alteracoes");

		for (String perfil : List.of("motorista", "manutencao", "cliente", "administrativo")) {
			ClienteDaApi api = TrocasNaEscalaApiTest.entrarComo(mvc, a.empresa(), perfil);
			assertThat(previa(api).getStatus()).as(perfil).isEqualTo(403);
			assertThat(marcar(api, alteracoes).getStatus()).as(perfil).isEqualTo(403);
			assertThat(desfazer(api, acao).getStatus()).as(perfil).isEqualTo(403);
		}
		// O administrativo vê a situação no cabeçalho e o tracejado.
		ClienteDaApi administrativo = TrocasNaEscalaApiTest.entrarComo(mvc, a.empresa(), "administrativo");
		String escala = TrocasNaEscalaApiTest.corpo(
				mvc.perform(administrativo.comSessao(get("/api/escala"))).andReturn().getResponse());
		assertThat(JsonPath.<Integer>read(escala, "$.naoEnviadas")).isEqualTo(1);
		assertThat(JsonPath.<List<Boolean>>read(escala, "$.grupos[*].linhas[*].viagens[*].alterada")).containsOnly(true);
		assertThat(situacao(a.empresa())).containsEntry("enviadas", 0L)
			.containsEntry("desfeitas", 0L)
			.containsEntry("envios", 0L);

		// O tráfego desfaz; depois troca de novo e marca como enviada.
		assertThat(desfazer(trafego, acao).getStatus()).isEqualTo(200);
		assertThat(TrocasNaEscalaApiTest.estado(a.empresa(), a.viagem())).containsEntry("veiculo", a.onibus());
		trocaPendente(a, trafego);
		List<String> novas = JsonPath.read(TrocasNaEscalaApiTest.corpo(previa(trafego)), "$.alteracoes");
		assertThat(marcar(trafego, novas).getStatus()).isEqualTo(200);
		assertThat(situacao(a.empresa())).containsEntry("alteracoes", 2L)
			.containsEntry("enviadas", 1L)
			.containsEntry("desfeitas", 1L)
			.containsEntry("envios", 1L);
	}

	@Test
	void ca8_trafegoDeBNaoVeNemMarcaNemDesfazOQueEDeA() throws Exception {
		TrocasNaEscalaApiTest.Cenario a = TrocasNaEscalaApiTest.cenario("Alfa Isolada");
		TrocasNaEscalaApiTest.Cenario b = TrocasNaEscalaApiTest.cenario("Beta");
		ClienteDaApi trafegoA = TrocasNaEscalaApiTest.entrarComo(mvc, a.empresa(), "trafego");
		String acaoDeA = trocaPendente(a, trafegoA);
		String previaDeA = TrocasNaEscalaApiTest.corpo(previa(trafegoA));
		List<String> alteracoesDeA = JsonPath.read(previaDeA, "$.alteracoes");
		assertThat(JsonPath.<String>read(previaDeA, "$.texto")).contains("Motorista Alfa Isolada");

		ClienteDaApi trafegoB = TrocasNaEscalaApiTest.entrarComo(mvc, b.empresa(), "trafego");
		String escalaDeB = TrocasNaEscalaApiTest.corpo(
				mvc.perform(trafegoB.comSessao(get("/api/escala"))).andReturn().getResponse());
		assertThat(JsonPath.<Integer>read(escalaDeB, "$.naoEnviadas")).isZero();
		assertThat(JsonPath.<List<Object>>read(escalaDeB, "$.acoes")).isEmpty();
		assertThat(escalaDeB).doesNotContain("Alfa Isolada");

		String previaDeB = TrocasNaEscalaApiTest.corpo(previa(trafegoB));
		assertThat(JsonPath.<Integer>read(previaDeB, "$.quantidade")).isZero();
		assertThat(JsonPath.<List<Object>>read(previaDeB, "$.motoristas")).isEmpty();
		assertThat(JsonPath.<List<Object>>read(previaDeB, "$.alteracoes")).isEmpty();
		assertThat(previaDeB).doesNotContain("Alfa Isolada").doesNotContain("31900001001");

		assertThat(marcar(trafegoB, alteracoesDeA).getStatus()).isEqualTo(404);
		assertThat(desfazer(trafegoB, acaoDeA).getStatus()).isEqualTo(404);

		assertThat(situacao(a.empresa())).containsEntry("alteracoes", 1L)
			.containsEntry("enviadas", 0L)
			.containsEntry("desfeitas", 0L)
			.containsEntry("envios", 0L);
		assertThat(TrocasNaEscalaApiTest.estado(a.empresa(), a.viagem())).containsEntry("veiculo", a.livre());
		assertThat(situacao(b.empresa())).containsEntry("alteracoes", 0L).containsEntry("envios", 0L);
		assertThat(JsonPath.<Integer>read(TrocasNaEscalaApiTest.corpo(previa(trafegoA)), "$.quantidade")).isEqualTo(1);
	}

}
