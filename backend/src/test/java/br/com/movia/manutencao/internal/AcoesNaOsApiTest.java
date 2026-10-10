package br.com.movia.manutencao.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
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
 * Demanda 024b com Postgres real e RLS: a conclusão é tudo ou nada (CA-11) e as empresas não mexem
 * nas OS umas das outras (CA-21).
 */
@AutoConfigureMockMvc
class AcoesNaOsApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	/** Uma empresa com um ônibus (km 10.000), uma OS preventiva em execução e um item do plano ligado. */
	record Cenario(UUID empresa, UUID onibus, UUID os, UUID item) {
	}

	Cenario cenario(String prefixo, int numero) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID onibus = UUID.randomUUID();
		UUID os = UUID.randomUUID();
		UUID item = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, km_atual,
				    ar_condicionado, acessibilidade, ativo)
				values (?, ?, ?, ?, 'onibus', 'Modelo', 2020, 44, 10000, true, false, true)""", onibus, empresa, prefixo,
				"ACO" + prefixo);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ordem_servico (id, empresa_id, numero, veiculo_id, tipo, status, origem, descricao,
				    oficina_tipo, responsavel, abertura, impede_rodar)
				values (?, ?, ?, ?, 'preventiva', 'em_execucao', 'plano', 'Lubrificação do ' || ?, 'propria',
				    'Mecânico', now() - interval '3 hours', true)""", os, empresa, numero, onibus, prefixo);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.plano_preventivo (id, empresa_id, veiculo_id, item, intervalo_km, ultimo_km)
				values (?, ?, ?, 'Lubrificação geral', 10000, 5000)""", item, empresa, onibus);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ordem_servico_plano (empresa_id, ordem_servico_id, plano_preventivo_id, veiculo_id)
				values (?, ?, ?, ?)""", empresa, os, item, onibus);
		return new Cenario(empresa, onibus, os, item);
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	MockHttpServletResponse postar(ClienteDaApi api, String url, String corpo) throws Exception {
		return mvc
			.perform(api.comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	MockHttpServletResponse concluir(ClienteDaApi api, UUID os, int km) throws Exception {
		return postar(api, "/api/manutencao/os/" + os + "/concluir",
				"{\"de\": \"em_execucao\", \"custoPecas\": 100.00, \"custoMaoObra\": 50.00, \"km\": " + km + "}");
	}

	/** Status da OS, km do ônibus, último km do item e entradas no histórico, lidos como dono na empresa. */
	record Estado(String status, Integer km, Integer ultimoKm, long historico) {
	}

	static Estado estado(Cenario c) throws SQLException {
		try (Connection con = BancoComoDono.conectar()) {
			con.setAutoCommit(false);
			try (PreparedStatement ctx = con.prepareStatement("select set_config('app.empresa_id', ?, true)")) {
				ctx.setString(1, c.empresa().toString());
				ctx.execute();
			}
			try (PreparedStatement st = con.prepareStatement("""
					select (select status from movia.ordem_servico where id = ?),
					       (select km_atual from movia.veiculo where id = ?),
					       (select ultimo_km from movia.plano_preventivo where id = ?),
					       (select count(*) from movia.historico where registro_id in (?, ?, ?))""")) {
				st.setObject(1, c.os());
				st.setObject(2, c.onibus());
				st.setObject(3, c.item());
				st.setObject(4, c.os());
				st.setObject(5, c.onibus());
				st.setObject(6, c.item());
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					Estado e = new Estado(rs.getString(1), (Integer) rs.getObject(2), (Integer) rs.getObject(3),
							rs.getLong(4));
					con.commit();
					return e;
				}
			}
		}
	}

	@Test
	void ca11_falhaAoGravarOItemDoPlanoDesfazAConclusaoInteira() throws Exception {
		Cenario c = cenario("9811", 811);
		ClienteDaApi manutencao = entrarComo(c.empresa(), "manutencao");
		Estado antes = estado(c);
		String funcao = "movia.falha_no_item_" + c.item().toString().replace("-", "");
		try (Connection con = BancoComoDono.conectar(); Statement st = con.createStatement()) {
			st.execute("create function " + funcao + "() returns trigger language plpgsql as $$ begin "
					+ "if new.id = '" + c.item() + "' then raise exception 'falha simulada no plano'; end if; "
					+ "return new; end $$");
			st.execute("create trigger falha_no_item before update on movia.plano_preventivo for each row execute "
					+ "function " + funcao + "()");
		}
		try {
			// Sem tratamento próprio, o erro do banco chega ao MockMvc como exceção (500 no servidor).
			assertThatThrownBy(() -> concluir(manutencao, c.os(), 12000)).rootCause()
				.hasMessageContaining("falha simulada no plano");
		}
		finally {
			try (Connection con = BancoComoDono.conectar(); Statement st = con.createStatement()) {
				st.execute("drop trigger falha_no_item on movia.plano_preventivo");
				st.execute("drop function " + funcao + "()");
			}
		}

		assertThat(estado(c)).isEqualTo(antes);
		assertThat(antes).isEqualTo(new Estado("em_execucao", 10000, 5000, 0));
	}

	@Test
	void ca21_empresaBNaoMexeNaOsDeA_eConcluirAPropriaSoMudaB() throws Exception {
		Cenario a = cenario("9821", 821);
		Cenario b = cenario("9822", 822);
		ClienteDaApi deB = entrarComo(b.empresa(), "manutencao");
		Estado aAntes = estado(a);

		String base = "/api/manutencao/os/" + a.os();
		assertThat(postar(deB, base + "/mover", "{\"de\": \"em_execucao\", \"para\": \"aguardando_peca\"}").getStatus())
			.isEqualTo(404);
		assertThat(concluir(deB, a.os(), 12000).getStatus()).isEqualTo(404);
		assertThat(postar(deB, base + "/cancelar", "{\"motivo\": \"Intrusa.\"}").getStatus()).isEqualTo(404);
		assertThat(postar(deB, base + "/reabrir", "{\"motivo\": \"Intrusa.\"}").getStatus()).isEqualTo(404);
		MockHttpServletResponse historico = mvc.perform(deB.comSessao(get(base + "/historico"))).andReturn().getResponse();
		assertThat(historico.getStatus()).isEqualTo(404);
		assertThat(historico.getContentAsString(StandardCharsets.UTF_8)).doesNotContain("9821");
		assertThat(estado(a)).isEqualTo(aAntes);

		Estado bAntes = estado(b);
		MockHttpServletResponse r = concluir(deB, b.os(), 12000);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<Boolean>read(r.getContentAsString(StandardCharsets.UTF_8), "$.voltouParaAFrota")).isTrue();
		Estado bDepois = estado(b);
		assertThat(bDepois.status()).isEqualTo("concluida");
		assertThat(bDepois.km()).isEqualTo(12000);
		assertThat(bDepois.ultimoKm()).isEqualTo(12000);
		// OS, item do plano e ônibus: uma entrada cada.
		assertThat(bDepois.historico()).isEqualTo(bAntes.historico() + 3);
		assertThat(estado(a)).isEqualTo(aAntes);

		// A ligação com a OS de B e o item do plano de A é recusada pelo banco, com qualquer empresa_id.
		assertThatThrownBy(() -> DocumentosDeTeste.executarNoContexto(b.empresa(), """
				insert into movia.ordem_servico_plano (empresa_id, ordem_servico_id, plano_preventivo_id, veiculo_id)
				values (?, ?, ?, ?)""", b.empresa(), b.os(), a.item(), b.onibus())).isInstanceOf(RuntimeException.class);
		assertThatThrownBy(() -> DocumentosDeTeste.executarNoContexto(b.empresa(), """
				insert into movia.ordem_servico_plano (empresa_id, ordem_servico_id, plano_preventivo_id, veiculo_id)
				values (?, ?, ?, ?)""", a.empresa(), b.os(), a.item(), a.onibus())).isInstanceOf(RuntimeException.class);
	}

}
