package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

/** Listagem de ônibus (demanda 005): permissões e isolamento. */
@AutoConfigureMockMvc
class OnibusApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	@Autowired
	Veiculos veiculos;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	UUID criarOnibus(UUID empresa, String prefixo, String placa) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> veiculos
			.save(new Veiculo(empresa, prefixo, placa, "onibus", "Mercedes-Benz OF-1721", "Caio Apache Vip", 2019, 46,
					500_000, true, false))
			.getId()));
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse listar(ClienteDaApi api) throws Exception {
		return mvc.perform(api.comSessao(get("/api/onibus"))).andReturn().getResponse();
	}

	@Test
	void ca21_perfisDaGestaoVeemAMesmaLista() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		criarOnibus(empresa, "1001", "AAA1A11");
		criarOnibus(empresa, "1002", "AAA1A12");

		for (String perfil : List.of("administrador", "diretor", "administrativo", "trafego", "manutencao")) {
			MockHttpServletResponse r = listar(entrarComo(empresa, perfil));
			assertThat(r.getStatus()).as(perfil).isEqualTo(200);
			assertThat(JsonPath.<List<String>>read(r.getContentAsString(), "$[*].prefixo")).as(perfil)
				.containsExactly("1001", "1002");
		}
	}

	@Test
	void ca22_clienteEMotoristaRecebem403() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		criarOnibus(empresa, "1001", "AAA1A11");

		for (String perfil : List.of("cliente", "motorista")) {
			MockHttpServletResponse r = listar(entrarComo(empresa, perfil));
			assertThat(r.getStatus()).as(perfil).isEqualTo(403);
			assertThat(r.getContentType()).startsWith("application/problem+json");
			assertThat((String) JsonPath.read(r.getContentAsString(), "$.title"))
				.isEqualTo("Seu perfil não tem acesso a esta área.");
		}
	}

	@Test
	void ca23_cadaEmpresaSoVeOsProprios_mesmoComOMesmoPrefixo() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID deA = criarOnibus(a, "1001", "AAA1A11");
		UUID deB = criarOnibus(b, "1001", "BBB2B22");

		MockHttpServletResponse r = listar(entrarComo(b, "diretor"));
		assertThat(JsonPath.<List<String>>read(r.getContentAsString(), "$[*].id")).containsExactly(deB.toString());
		assertThat(JsonPath.<List<String>>read(r.getContentAsString(), "$[*].placa")).containsExactly("BBB2B22");

		EmpresaContexto.executarComo(b, () -> transacao.executeWithoutResult(s -> {
			assertThat(veiculos.findAll()).extracting(Veiculo::getEmpresaId).containsOnly(b);
			assertThat(veiculos.findById(deA)).isEmpty();
			List<UUID> nativos = jdbc.sql("select empresa_id from movia.veiculo").query(UUID.class).list();
			assertThat(nativos).containsOnly(b);
		}));
	}

	@Test
	void respostaTrazOsCamposDaLista() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		criarOnibus(empresa, "1009", "HDP0R23");

		String json = listar(entrarComo(empresa, "diretor")).getContentAsString();
		assertThat((String) JsonPath.read(json, "$[0].placa")).isEqualTo("HDP0R23");
		assertThat((String) JsonPath.read(json, "$[0].tipo")).isEqualTo("onibus");
		assertThat((String) JsonPath.read(json, "$[0].modelo")).isEqualTo("Mercedes-Benz OF-1721");
		assertThat((String) JsonPath.read(json, "$[0].carroceria")).isEqualTo("Caio Apache Vip");
		assertThat((Integer) JsonPath.read(json, "$[0].ano")).isEqualTo(2019);
		assertThat((Integer) JsonPath.read(json, "$[0].lugares")).isEqualTo(46);
		assertThat((Integer) JsonPath.read(json, "$[0].kmAtual")).isEqualTo(500_000);
		assertThat((Boolean) JsonPath.read(json, "$[0].arCondicionado")).isTrue();
		assertThat((Boolean) JsonPath.read(json, "$[0].ativo")).isTrue();
	}

}
