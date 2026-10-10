package br.com.movia.manutencao.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.manutencao.AberturaDeOs;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * Demanda 024c com Postgres real e RLS: as empresas A e B, criadas no teste, não abrem OS com o ônibus
 * ou o item do plano uma da outra, não editam nem corrigem as OS uma da outra, e cada uma tem a sua
 * numeração (CA-6 e CA-12).
 */
@AutoConfigureMockMvc
class AberturaDaOsApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	@Autowired
	AberturaDeOs aberturaDeOs;

	/** Uma empresa com um ônibus, um item do plano e uma OS concluída com o número dado. */
	record Cenario(UUID empresa, UUID onibus, UUID item, UUID os, String prefixo) {
	}

	Cenario cenario(String prefixo, int numero) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID onibus = UUID.randomUUID();
		UUID item = UUID.randomUUID();
		UUID os = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, km_atual,
				    ar_condicionado, acessibilidade, ativo)
				values (?, ?, ?, ?, 'onibus', 'Modelo', 2020, 44, 10000, true, false, true)""", onibus, empresa, prefixo,
				"ABR" + prefixo);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.plano_preventivo (id, empresa_id, veiculo_id, item, intervalo_km, ultimo_km)
				values (?, ?, ?, 'Lubrificação geral', 10000, 5000)""", item, empresa, onibus);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ordem_servico (id, empresa_id, numero, veiculo_id, tipo, status, origem, descricao,
				    oficina_tipo, abertura, conclusao, custo_pecas, custo_mao_obra)
				values (?, ?, ?, ?, 'corretiva', 'concluida', 'tráfego', 'Retrovisor do ' || ?, 'propria',
				    now() - interval '2 days', now() - interval '1 day', 100.00, 50.00)""", os, empresa, numero, onibus,
				prefixo);
		return new Cenario(empresa, onibus, item, os, prefixo);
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

	static String preventivaDo(UUID onibus, UUID item) {
		return """
				{"onibus": "%s", "tipo": "preventiva", "itensDoPlano": ["%s"], "descricao": "Lubrificação geral",
				 "origem": "plano", "impedeRodar": false, "oficina": "propria"}""".formatted(onibus, item);
	}

	/** Quantas OS a empresa tem e os custos da OS do cenário, lidos como dono na empresa. */
	static String estado(Cenario c) throws SQLException {
		try (Connection con = BancoComoDono.conectar()) {
			con.setAutoCommit(false);
			try (PreparedStatement ctx = con.prepareStatement("select set_config('app.empresa_id', ?, true)")) {
				ctx.setString(1, c.empresa().toString());
				ctx.execute();
			}
			try (PreparedStatement st = con.prepareStatement("""
					select (select count(*) from movia.ordem_servico) || ' OS; ' ||
					       (select descricao || ' ' || custo_pecas || ' ' || versao from movia.ordem_servico where id = ?) ||
					       '; ' || (select count(*) from movia.ordem_servico_plano) || ' ligações'""")) {
				st.setObject(1, c.os());
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					String e = rs.getString(1);
					con.commit();
					return e;
				}
			}
		}
	}

	@Test
	void ca12_bNaoAbreComOOnibusNemComOItemDeA_naoEditaNemCorrigeAsOsDeA_eANaoMuda() throws Exception {
		Cenario a = cenario("9831", 5);
		Cenario b = cenario("9832", 50);
		ClienteDaApi deB = entrarComo(b.empresa(), "manutencao");
		String aAntes = estado(a);
		String bAntes = estado(b);

		MockHttpServletResponse comOOnibusDeA = postar(deB, "/api/manutencao/os", preventivaDo(a.onibus(), a.item()));
		assertThat(comOOnibusDeA.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(comOOnibusDeA.getContentAsString(StandardCharsets.UTF_8), "$.erros.onibus"))
			.isEqualTo("Escolha um ônibus ativo da empresa");
		assertThat(comOOnibusDeA.getContentAsString(StandardCharsets.UTF_8)).doesNotContain(a.prefixo());

		MockHttpServletResponse comOItemDeA = postar(deB, "/api/manutencao/os", preventivaDo(b.onibus(), a.item()));
		assertThat(comOItemDeA.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(comOItemDeA.getContentAsString(StandardCharsets.UTF_8),
				"$.erros.itensDoPlano")).isEqualTo("Escolha itens do plano deste ônibus");

		MockHttpServletResponse editar = mvc
			.perform(deB.comSessao(put("/api/manutencao/os/" + a.os()))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"descricao\": \"Intrusa\", \"impedeRodar\": false, \"oficina\": \"propria\"}"))
			.andReturn()
			.getResponse();
		assertThat(editar.getStatus()).isEqualTo(404);
		MockHttpServletResponse custos = postar(deB, "/api/manutencao/os/" + a.os() + "/custos",
				"{\"custoPecas\": 1, \"custoMaoObra\": 1, \"motivo\": \"Intrusa.\"}");
		assertThat(custos.getStatus()).isEqualTo(404);
		assertThat(custos.getContentAsString(StandardCharsets.UTF_8)).doesNotContain(a.prefixo());

		assertThat(estado(a)).isEqualTo(aAntes);
		assertThat(estado(b)).isEqualTo(bAntes);
	}

	@Test
	void ca6_aNumeracaoDeCadaEmpresaEIndependente_eAAberturaEstaNaApiPublicaDoModulo() throws Exception {
		Cenario a = cenario("9841", 5);
		Cenario b = cenario("9842", 50);
		ClienteDaApi deA = entrarComo(a.empresa(), "diretor");
		ClienteDaApi deB = entrarComo(b.empresa(), "manutencao");

		MockHttpServletResponse emA = postar(deA, "/api/manutencao/os", preventivaDo(a.onibus(), a.item()));
		MockHttpServletResponse emB = postar(deB, "/api/manutencao/os", preventivaDo(b.onibus(), b.item()));

		assertThat(emA.getStatus()).as(emA.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		assertThat(JsonPath.<String>read(emA.getContentAsString(StandardCharsets.UTF_8), "$.numero")).isEqualTo("OS-0006");
		assertThat(emB.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<String>read(emB.getContentAsString(StandardCharsets.UTF_8), "$.numero")).isEqualTo("OS-0051");
		assertThat(estado(a)).startsWith("2 OS;").endsWith("; 1 ligações");
		assertThat(estado(b)).startsWith("2 OS;").endsWith("; 1 ligações");

		// A API pública do módulo (para a 016c): mesma numeração e mesmo isolamento.
		AberturaDeOs.OsAberta pelaApi = EmpresaContexto.executarComo(a.empresa(),
				() -> aberturaDeOs.abrir(new AberturaDeOs.NovaOs(a.onibus(), "corretiva", List.of(), "Pneu furado.",
						"trafego", null, null, true, "propria", null, null, null)));
		assertThat(pelaApi.numero()).isEqualTo("OS-0007");
		assertThat(pelaApi.prefixo()).isEqualTo("9841");
		assertThatThrownBy(() -> EmpresaContexto.executarComo(a.empresa(),
				() -> aberturaDeOs.abrir(new AberturaDeOs.NovaOs(b.onibus(), "corretiva", List.of(), "Intrusa.",
						"trafego", null, null, true, "propria", null, null, null))))
			.isInstanceOfSatisfying(ProblemaDaManutencao.class,
					p -> assertThat(p.erros()).containsEntry("onibus", "Escolha um ônibus ativo da empresa"));
		assertThat(estado(b)).startsWith("2 OS;");
	}

}
