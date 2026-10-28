package br.com.movia.usuarios.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/**
 * Demanda 050c, CA-11: com as empresas A e B e um Administrador em cada, o Administrador de B só lista as linhas de
 * B e não edita, desativa, reativa nem gera senha para quem é de A, nem pelo cliente da linha ({@code ?empresa=}).
 * RN-4: o admin Movia vê também os acessos de um cliente inativo, sem gravar nele.
 */
@AutoConfigureMockMvc
class UsuariosEntreClientesIsolamentoTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	String sufixo;

	UUID a;

	UUID b;

	UUID pessoaDeA;

	@BeforeEach
	void preparar() {
		sufixo = UUID.randomUUID().toString().substring(0, 8);
		a = BancoComoDono.criarEmpresa("Empresa A " + sufixo, true);
		b = BancoComoDono.criarEmpresa("Empresa B " + sufixo, true);
		BancoComoDono.vincular(a, BancoComoDono.criarUsuario("Admin de A", email("admin.a"), SENHA, true), "administrador",
				true);
		BancoComoDono.vincular(b, BancoComoDono.criarUsuario("Admin de B", email("admin.b"), SENHA, true), "administrador",
				true);
		pessoaDeA = BancoComoDono.criarUsuario("Pessoa de A", email("pessoa.a"), SENHA, true);
		BancoComoDono.vincular(a, pessoaDeA, "trafego", true);
	}

	@Test
	void ca11_oAdministradorDeBSoListaBENaoMexeEmQuemEDeA() throws Exception {
		ClienteDaApi adminDeB = entrar("admin.b");
		String lista = ler(adminDeB, "/api/usuarios");
		assertThat(JsonPath.<List<String>>read(lista, "$[*].email")).containsExactly(email("admin.b"));
		assertThat(JsonPath.<List<String>>read(lista, "$[*].cliente.id")).containsOnly(b.toString());
		assertThat(lista).doesNotContain(a.toString(), email("pessoa.a"), email("admin.a"));

		for (String sufixoDaRota : List.of("", "?empresa=" + a)) {
			assertThat(chamar(adminDeB, get("/api/usuarios/" + pessoaDeA + sufixoDaRota), null).getStatus())
				.as(sufixoDaRota).isIn(403, 404);
			assertThat(chamar(adminDeB, get("/api/usuarios/" + pessoaDeA + "/historico" + sufixoDaRota), null)
				.getStatus()).as(sufixoDaRota).isIn(403, 404);
			assertThat(chamar(adminDeB, put("/api/usuarios/" + pessoaDeA + sufixoDaRota), """
					{"versao": 0, "nome": "Mudado", "acessos": [{"empresaId": "%s", "perfis": ["diretor"], "versao": 0}]}"""
				.formatted(a)).getStatus()).as(sufixoDaRota).isIn(403, 404);
			assertThat(chamar(adminDeB, post("/api/usuarios/" + pessoaDeA + "/desativar" + sufixoDaRota),
					"{\"motivo\": \"Tentativa\"}").getStatus()).as(sufixoDaRota).isIn(403, 404);
			assertThat(chamar(adminDeB, post("/api/usuarios/" + pessoaDeA + "/reativar" + sufixoDaRota), "{}")
				.getStatus()).as(sufixoDaRota).isIn(403, 404);
			assertThat(chamar(adminDeB, post("/api/usuarios/" + pessoaDeA + "/senha-provisoria" + sufixoDaRota), "{}")
				.getStatus()).as(sufixoDaRota).isIn(403, 404);
		}
		// Nada mudou em A.
		assertThat(BancoComoDono.vinculosDe(pessoaDeA)).containsExactly(a + ":trafego:true");
		assertThat(BancoComoDono.temSenhaProvisoria(pessoaDeA)).isFalse();
		assertThat(JsonPath.<List<String>>read(ler(entrar("admin.a"), "/api/usuarios"),
				"$[?(@.email == '" + email("pessoa.a") + "')].nome")).containsExactly("Pessoa de A");
	}

	@Test
	void rn4_oAdminMoviaVeOClienteInativoSemGravarNele() throws Exception {
		UUID inativo = BancoComoDono.criarEmpresa("Cliente inativo " + sufixo, false);
		UUID pessoa = BancoComoDono.criarUsuario("Pessoa do inativo", email("inativo"), SENHA, true);
		BancoComoDono.vincular(inativo, pessoa, "diretor", true);
		UUID equipe = BancoComoDono.criarUsuario("Equipe", email("equipe"), SENHA, true);
		BancoComoDono.marcarAdminDoSistema(equipe, true);
		ClienteDaApi admin = new ClienteDaApi(mvc);
		assertThat(admin.entrar(email("equipe"), SENHA, false).getStatus()).isEqualTo(200);
		assertThat(admin.escolher(b).getStatus()).isEqualTo(200);

		String lista = ler(admin, "/api/usuarios");
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[?(@.email == '" + email("inativo") + "')].cliente.ativo"))
			.containsExactly(false);
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.email == '" + email("pessoa.a") + "')].cliente.id"))
			.containsExactly(a.toString());
		assertThat(chamar(admin, post("/api/usuarios/" + pessoa + "/desativar?empresa=" + inativo),
				"{\"motivo\": \"Tentativa\"}").getStatus()).isEqualTo(403);
		assertThat(BancoComoDono.vinculosDe(pessoa)).containsExactly(inativo + ":diretor:true");
	}

	// --- apoio ---

	String email(String apelido) {
		return apelido + "." + sufixo + "@exemplo.com.br";
	}

	ClienteDaApi entrar(String apelido) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email(apelido), SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo) throws Exception {
		req = api.comSessao(req).with(csrf());
		if (corpo != null) {
			req = req.contentType(MediaType.APPLICATION_JSON).content(corpo);
		}
		return mvc.perform(req).andReturn().getResponse();
	}

	String ler(ClienteDaApi api, String rota) throws Exception {
		MockHttpServletResponse r = chamar(api, get(rota), null);
		assertThat(r.getStatus()).as(rota).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
