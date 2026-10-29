package br.com.movia.usuarios.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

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
 * Demanda 046: o admin do sistema dá e retira a marca de outras pessoas, e vincula usuários a um cliente pelo
 * cadastro do cliente. O admin da empresa e os outros perfis recebem 403.
 */
@AutoConfigureMockMvc
class AdminsEUsuariosDoClienteTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	String sufixo;

	UUID empresa;

	UUID equipeId;

	ClienteDaApi equipe;

	@BeforeEach
	void preparar() throws Exception {
		sufixo = UUID.randomUUID().toString().substring(0, 8);
		empresa = BancoComoDono.criarEmpresa("Irmãos Lessa", true);
		equipeId = BancoComoDono.criarUsuario("Fulano da Equipe", email("equipe"), SENHA, true);
		BancoComoDono.marcarAdminDoSistema(equipeId, true);
		equipe = entrarNa(empresa, "equipe", SENHA);
	}

	// --- Admins do sistema ---

	@Test
	void daAMarcaAUmaContaNova_queEntraComASenhaProvisoriaEVeTodasAsEmpresas() throws Exception {
		UUID outra = BancoComoDono.criarEmpresa(true);
		MockHttpServletResponse r = chamar(equipe, post("/api/plataforma/admins"),
				"{\"nome\": \" Beatriz Nova \", \"email\": \"%s\"}".formatted(email("beatriz").toUpperCase()));
		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(json(r, "$.contaNova")).isEqualTo("true");
		assertThat(json(r, "$.nome")).isEqualTo("Beatriz Nova");
		String senha = json(r, "$.senhaProvisoria");
		assertThat(senha).isNotBlank();
		UUID beatriz = BancoComoDono.idDoUsuario(email("beatriz"));
		assertThat(BancoComoDono.ehAdminDoSistema(beatriz)).isTrue();
		assertThat(BancoComoDono.temSenhaProvisoria(beatriz)).isTrue();

		String lista = ler(equipe, "/api/plataforma/admins");
		assertThat(JsonPath.<List<String>>read(lista, "$[*].email")).contains(email("beatriz"), email("equipe"));
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[?(@.email == '%s')].voce".formatted(email("equipe"))))
			.containsExactly(true);
		assertThat(JsonPath.<List<Boolean>>read(lista,
				"$[?(@.email == '%s')].aguardandoPrimeiroAcesso".formatted(email("beatriz")))).containsExactly(true);

		// Já é admin: recusado sem mudar nada.
		assertThat(erro(chamar(equipe, post("/api/plataforma/admins"),
				"{\"nome\": \"Beatriz\", \"email\": \"%s\"}".formatted(email("beatriz"))), "email"))
			.isEqualTo("Este e-mail já é admin Movia.");

		// Ela troca a senha provisória e vê as duas empresas, sem vínculo com nenhuma.
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email("beatriz"), senha, false).getStatus()).isEqualTo(200);
		MockHttpServletResponse criada = mvc.perform(api.comSessao(post("/api/sessao/senha")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"novaSenha\": \"Outra-senha-forte-1\", \"repeticao\": \"Outra-senha-forte-1\"}"))
			.andReturn()
			.getResponse();
		assertThat(criada.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<List<String>>read(criada.getContentAsString(), "$.empresas[*].id"))
			.contains(empresa.toString(), outra.toString());
	}

	@Test
	void daAMarcaAUmaContaQueJaExiste_semMudarONome_eRetiraDepois_encerrandoAsSessoes() throws Exception {
		UUID marcela = BancoComoDono.criarUsuario("Marcela Bastos", email("marcela"), SENHA, true);
		BancoComoDono.vincular(empresa, marcela, "diretor", true);
		ClienteDaApi sessaoDela = new ClienteDaApi(mvc);
		assertThat(sessaoDela.entrar(email("marcela"), SENHA, false).getStatus()).isEqualTo(200);

		MockHttpServletResponse r = chamar(equipe, post("/api/plataforma/admins"),
				"{\"nome\": \"Outro nome\", \"email\": \"%s\"}".formatted(email("marcela")));
		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(json(r, "$.contaNova")).isEqualTo("false");
		assertThat(json(r, "$.nome")).isEqualTo("Marcela Bastos");
		assertThat(JsonPath.<Object>read(r.getContentAsString(), "$.senhaProvisoria")).isNull();
		assertThat(BancoComoDono.ehAdminDoSistema(marcela)).isTrue();
		// A sessão aberta antes da marca termina: a marca vale a partir da próxima entrada.
		assertThat(sessaoDela.sessao().getStatus()).isEqualTo(401);
		ClienteDaApi comMarca = entrarNa(empresa, "marcela", SENHA);
		assertThat(json(comMarca.sessao(), "$.perfil.rotulo")).isEqualTo("Admin Movia");

		// A própria marca não sai; a de outra pessoa sai, e a sessão dela termina.
		MockHttpServletResponse propria = chamar(equipe, post("/api/plataforma/admins/" + equipeId + "/retirar"), null);
		assertThat(propria.getStatus()).isEqualTo(422);
		assertThat(json(propria, "$.title")).isEqualTo("Você não pode retirar a sua própria marca de admin Movia.");
		MockHttpServletResponse retirada = chamar(equipe, post("/api/plataforma/admins/" + marcela + "/retirar"), null);
		assertThat(retirada.getStatus()).isEqualTo(200);
		assertThat(json(retirada, "$.nome")).isEqualTo("Marcela Bastos");
		assertThat(BancoComoDono.ehAdminDoSistema(marcela)).isFalse();
		assertThat(comMarca.sessao().getStatus()).isEqualTo(401);
		assertThat(chamar(equipe, post("/api/plataforma/admins/" + marcela + "/retirar"), null).getStatus())
			.isEqualTo(404);
		// SCRUM-6: sem a marca, os vínculos anteriores continuam desativados.
		ClienteDaApi semMarca = new ClienteDaApi(mvc);
		assertThat(semMarca.entrar(email("marcela"), SENHA, false).getStatus()).isEqualTo(403);
		assertThat(BancoComoDono.vinculosDe(marcela)).containsExactly(empresa + ":diretor:false");
	}

	@Test
	void scrum6_checkboxDesativaTodosOsVinculos_eImpedeNovosAcessosEnquantoAdmin() throws Exception {
		UUID outra = BancoComoDono.criarEmpresa(true);
		UUID inativa = BancoComoDono.criarEmpresa(false);
		UUID pessoa = BancoComoDono.criarUsuario("Pessoa dos clientes", email("pessoa"), SENHA, true);
		BancoComoDono.vincular(empresa, pessoa, "trafego", true);
		BancoComoDono.vincular(outra, pessoa, "diretor", true);
		BancoComoDono.vincular(inativa, pessoa, "manutencao", true);
		String hash = BancoComoDono.hashDaSenha(pessoa);
		MockHttpServletResponse promoveu = chamar(equipe, post("/api/usuarios"), """
				{"nome":"Outro nome", "email":"%s", "adminMovia":true, "acessos":[]}
				""".formatted(email("pessoa")));
		assertThat(promoveu.getStatus()).as(json(promoveu, "$")).isEqualTo(201);
		assertThat(BancoComoDono.vinculosDe(pessoa)).containsExactlyInAnyOrder(
				empresa + ":trafego:false", outra + ":diretor:false", inativa + ":manutencao:false");
		assertThat(BancoComoDono.hashDaSenha(pessoa)).isEqualTo(hash);
		assertThat(json(promoveu, "$.nome")).isEqualTo("Pessoa dos clientes");
		ClienteDaApi admin = entrarNa(outra, "pessoa", SENHA);
		assertThat(json(admin.sessao(), "$.perfil.rotulo")).isEqualTo("Admin Movia");
		assertThat(chamar(equipe, post("/api/usuarios/" + pessoa + "/reativar"), null).getStatus()).isEqualTo(404);
		UUID novoCliente = BancoComoDono.criarEmpresa(true);
		assertThat(chamar(equipe, post("/api/plataforma/clientes/" + novoCliente + "/usuarios"),
				"{\"nome\":\"Pessoa\",\"email\":\"%s\",\"perfil\":\"diretor\"}".formatted(email("pessoa")))
			.getStatus()).isEqualTo(422);
		assertThat(chamar(equipe, post("/api/plataforma/admins/" + pessoa + "/retirar"), null).getStatus()).isEqualTo(200);
		assertThat(admin.sessao().getStatus()).isEqualTo(401);
		assertThat(BancoComoDono.vinculosDe(pessoa)).allMatch(v -> v.endsWith(":false"));
		assertThat(chamar(equipe, post("/api/usuarios/" + pessoa + "/reativar"), null).getStatus()).isEqualTo(200);
		assertThat(json(entrarNa(empresa, "pessoa", SENHA).sessao(), "$.perfil.rotulo")).isEqualTo("Tráfego");
	}

	@Test
	void contaDesativadaEEmailInvalido_saoRecusados() throws Exception {
		BancoComoDono.criarUsuario("Conta Antiga", email("antiga"), SENHA, false);
		assertThat(erro(chamar(equipe, post("/api/plataforma/admins"),
				"{\"nome\": \"Conta Antiga\", \"email\": \"%s\"}".formatted(email("antiga"))), "email"))
			.isEqualTo("Este e-mail é de uma conta desativada. Fale com o suporte Movia.");
		MockHttpServletResponse r = chamar(equipe, post("/api/plataforma/admins"), "{\"nome\": \"\", \"email\": \"x@\"}");
		assertThat(erro(r, "nome")).isEqualTo("Informe o nome");
		assertThat(erro(r, "email")).isEqualTo("Informe um e-mail válido.");
	}

	// --- Usuários do cliente ---

	@Test
	void vinculaUmaPessoaAoCliente_comOPerfil_eElaAparecaNaListaDoCliente() throws Exception {
		UUID cliente = BancoComoDono.criarEmpresa("Viação Serra Azul", true);
		MockHttpServletResponse r = chamar(equipe, post("/api/plataforma/clientes/" + cliente + "/usuarios"),
				"{\"nome\": \"Renata Duarte\", \"email\": \"%s\", \"perfil\": \"trafego\"}".formatted(email("renata")));
		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(json(r, "$.contaNova")).isEqualTo("true");
		assertThat(json(r, "$.acessos[0].empresaId")).isEqualTo(cliente.toString());
		assertThat(json(r, "$.senhaProvisoria")).isNotBlank();

		String lista = ler(equipe, "/api/plataforma/clientes/" + cliente + "/usuarios");
		assertThat(JsonPath.<List<String>>read(lista, "$[*].email")).containsExactly(email("renata"));
		assertThat(JsonPath.<List<String>>read(lista, "$[*].perfil")).containsExactly("trafego");
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[*].aguardandoPrimeiroAcesso")).containsExactly(true);
		// A empresa da sessão da equipe não ganhou ninguém.
		assertThat(JsonPath.<List<String>>read(ler(equipe, "/api/plataforma/clientes/" + empresa + "/usuarios"),
				"$[*].email")).doesNotContain(email("renata"));

		// Perfil fora da lista: recusado.
		MockHttpServletResponse semPerfil = chamar(equipe, post("/api/plataforma/clientes/" + cliente + "/usuarios"),
				"{\"nome\": \"Outra\", \"email\": \"%s\", \"perfil\": \"motorista\"}".formatted(email("outra")));
		assertThat(semPerfil.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(semPerfil.getContentAsString(StandardCharsets.UTF_8),
				"$.erros['acesso." + cliente + "']")).isEqualTo("Escolha pelo menos um perfil");
	}

	@Test
	void osOutrosPerfisInclusiveOAdminDaEmpresaRecebem403() throws Exception {
		for (String perfil : List.of("administrador", "diretor", "trafego")) {
			UUID id = BancoComoDono.criarUsuario("Pessoa " + perfil, email(perfil), SENHA, true);
			BancoComoDono.vincular(empresa, id, perfil, true);
			ClienteDaApi api = new ClienteDaApi(mvc);
			assertThat(api.entrar(email(perfil), SENHA, false).getStatus()).isEqualTo(200);
			assertThat(chamar(api, get("/api/plataforma/admins"), null).getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, post("/api/plataforma/admins"),
					"{\"nome\": \"Eu\", \"email\": \"%s\"}".formatted(email(perfil))).getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, get("/api/plataforma/clientes/" + empresa + "/usuarios"), null).getStatus()).as(perfil)
				.isEqualTo(403);
			assertThat(chamar(api, post("/api/plataforma/clientes/" + empresa + "/usuarios"),
					"{\"nome\": \"X\", \"email\": \"%s\", \"perfil\": \"diretor\"}".formatted(email("x" + perfil)))
				.getStatus()).as(perfil)
				.isEqualTo(403);
			assertThat(BancoComoDono.ehAdminDoSistema(id)).isFalse();
		}
	}

	// --- apoio ---

	String email(String apelido) {
		return apelido + "." + sufixo + "@exemplo.com.br";
	}

	ClienteDaApi entrarNa(UUID e, String apelido, String senha) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email(apelido), senha, false).getStatus()).isEqualTo(200);
		assertThat(api.escolher(e).getStatus()).isEqualTo(200);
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

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object v = JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), caminho);
		return v == null ? null : v.toString();
	}

	static String erro(MockHttpServletResponse r, String campo) throws Exception {
		assertThat(r.getStatus()).isEqualTo(422);
		return json(r, "$.erros." + campo);
	}

}
