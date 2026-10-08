package br.com.movia.sessao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.util.List;
import java.util.UUID;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/** API de entrada, escolha de empresa e sessão (demanda 002). */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class SessaoApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	ClienteDaApi api;
	String sufixo;

	@BeforeEach
	void preparar() {
		api = new ClienteDaApi(mvc);
		sufixo = UUID.randomUUID().toString().substring(0, 8);
	}

	String email(String nome) {
		return nome + "." + sufixo + "@exemplo.com.br";
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object valor = JsonPath.read(r.getContentAsString(), caminho);
		return valor == null ? null : valor.toString();
	}

	// --- Login: credenciais ---

	@Test
	void ca6_senhaErradaResponde401EmProblemDetailPtBr() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID diretor = BancoComoDono.criarUsuario("Diretor", email("diretor"), SENHA, true);
		BancoComoDono.vincular(empresa, diretor, "diretor", true);

		MockHttpServletResponse r = api.entrar(email("diretor"), "senha-errada", false);

		assertThat(r.getStatus()).isEqualTo(401);
		assertThat(r.getContentType()).startsWith("application/problem+json");
		assertThat(json(r, "$.title")).isEqualTo("E-mail ou senha incorretos.");
		assertThat(json(r, "$.detail")).isEqualTo("Verifique seus dados e tente novamente.");
		assertThat(r.getCookie(ClienteDaApi.COOKIE)).isNull();
	}

	@Test
	void ca7_emailInexistenteEUsuarioInativoRespondemIgualASenhaErrada() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID ativo = BancoComoDono.criarUsuario("Ativo", email("ativo"), SENHA, true);
		UUID inativo = BancoComoDono.criarUsuario("Inativo", email("inativo"), SENHA, false);
		BancoComoDono.vincular(empresa, ativo, "diretor", true);
		BancoComoDono.vincular(empresa, inativo, "diretor", true);

		MockHttpServletResponse senhaErrada = api.entrar(email("ativo"), "senha-errada", false);
		MockHttpServletResponse naoExiste = api.entrar("naoexiste." + sufixo + "@exemplo.com.br", SENHA, false);
		MockHttpServletResponse usuarioInativo = api.entrar(email("inativo"), SENHA, false);

		assertThat(naoExiste.getStatus()).isEqualTo(senhaErrada.getStatus());
		assertThat(usuarioInativo.getStatus()).isEqualTo(senhaErrada.getStatus());
		assertThat(naoExiste.getContentAsString()).isEqualTo(senhaErrada.getContentAsString());
		assertThat(usuarioInativo.getContentAsString()).isEqualTo(senhaErrada.getContentAsString());
	}

	@Test
	void ca9_emailComEspacosEMaiusculasEntra() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID diretor = BancoComoDono.criarUsuario("Diretor", email("diretor"), SENHA, true);
		BancoComoDono.vincular(empresa, diretor, "diretor", true);

		MockHttpServletResponse r = api.entrar("  " + email("diretor").toUpperCase() + " ", SENHA, false);

		assertThat(r.getStatus()).isEqualTo(200);
	}

	// --- Entrada direta e sem empresa ---

	@Test
	void ca12_comUmaEmpresaEntraDiretoNelaComNomeEPerfil() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa("Viação Direta", true);
		UUID diretor = BancoComoDono.criarUsuario("Sr. Teste", email("diretor"), SENHA, true);
		BancoComoDono.vincular(empresa, diretor, "diretor", true);

		MockHttpServletResponse r = api.entrar(email("diretor"), SENHA, false);

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.usuario.nome")).isEqualTo("Sr. Teste");
		assertThat(json(r, "$.empresa.nome")).isEqualTo("Viação Direta");
		assertThat(json(r, "$.perfil.rotulo")).isEqualTo("Diretor");
		assertThat(json(r, "$.perfil.acessaGestao")).isEqualTo("true");
		assertThat(JsonPath.<List<?>>read(r.getContentAsString(), "$.empresas")).isEmpty();

		MockHttpServletResponse inicio = api.inicio();
		assertThat(inicio.getStatus()).isEqualTo(200);
		assertThat(json(inicio, "$.empresa.codigo")).isEqualTo(BancoComoDono.codigoDa(empresa));
	}

	@Test
	void ca13_semEmpresaAtivaOuSemVinculoAtivoRecusaSemAbrirSessao() throws Exception {
		UUID ativa = BancoComoDono.criarEmpresa(true);
		UUID inativa = BancoComoDono.criarEmpresa(false);
		UUID comVinculoInativo = BancoComoDono.criarUsuario("Vínculo inativo", email("vinculo"), SENHA, true);
		UUID comEmpresaInativa = BancoComoDono.criarUsuario("Empresa inativa", email("empresa"), SENHA, true);
		BancoComoDono.vincular(ativa, comVinculoInativo, "diretor", false);
		BancoComoDono.vincular(inativa, comEmpresaInativa, "diretor", true);

		for (String quem : List.of(email("vinculo"), email("empresa"))) {
			MockHttpServletResponse r = api.entrar(quem, SENHA, false);
			assertThat(r.getStatus()).isEqualTo(403);
			assertThat(json(r, "$.title")).isEqualTo("Sua conta não tem acesso a nenhuma empresa.");
			assertThat(json(r, "$.detail")).isEqualTo("Fale com o suporte Movia.");
			assertThat(r.getCookie(ClienteDaApi.COOKIE)).isNull();
		}
	}

	// --- Seleção de empresa ---

	@Test
	void ca14_ca31_comVariasEmpresasRecebeSoAsDeleEmOrdemAlfabetica() throws Exception {
		UUID outra = BancoComoDono.criarEmpresa("Aaa Outra Empresa", true);
		UUID b = BancoComoDono.criarEmpresa("Zeta Fretamento", true);
		UUID c = BancoComoDono.criarEmpresa("Beta Viagens", true);
		UUID equipe = BancoComoDono.criarUsuario("Equipe", email("equipe"), SENHA, true);
		BancoComoDono.vincular(b, equipe, "administrador", true);
		BancoComoDono.vincular(c, equipe, "administrador", true);

		MockHttpServletResponse r = api.entrar(email("equipe"), SENHA, false);

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.empresa")).isNull();
		assertThat(JsonPath.<List<String>>read(r.getContentAsString(), "$.empresas[*].nome"))
			.containsExactly("Beta Viagens", "Zeta Fretamento");
		assertThat(JsonPath.<List<String>>read(r.getContentAsString(), "$.empresas[*].id"))
			.doesNotContain(outra.toString());
		assertThat(api.inicio().getStatus()).as("sem empresa escolhida, a gestão fica fechada").isEqualTo(403);
	}

	@Test
	void ca16_escolherEmpresaAbreOInicioNela() throws Exception {
		UUID b = BancoComoDono.criarEmpresa("Expresso Teste", true);
		UUID c = BancoComoDono.criarEmpresa("Outra Teste", true);
		UUID equipe = BancoComoDono.criarUsuario("Equipe", email("equipe"), SENHA, true);
		BancoComoDono.vincular(b, equipe, "administrador", true);
		BancoComoDono.vincular(c, equipe, "administrador", true);
		api.entrar(email("equipe"), SENHA, false);

		MockHttpServletResponse r = api.escolher(b);

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.empresa.nome")).isEqualTo("Expresso Teste");
		assertThat(json(r, "$.perfil.rotulo")).isEqualTo("Admin da empresa");
		assertThat(json(api.inicio(), "$.empresa.codigo")).isEqualTo(BancoComoDono.codigoDa(b));
	}

	// --- Sessão ---

	@Test
	void ca22_depoisDeSairACredencialAntigaNaoValeMais() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID diretor = BancoComoDono.criarUsuario("Diretor", email("diretor"), SENHA, true);
		BancoComoDono.vincular(empresa, diretor, "diretor", true);
		api.entrar(email("diretor"), SENHA, false);
		String antiga = api.cookieDaSessao();

		assertThat(api.sair().getStatus()).isEqualTo(204);

		api.usarCookie(antiga);
		assertThat(api.sessao().getStatus()).isEqualTo(401);
		assertThat(api.inicio().getStatus()).isEqualTo(401);
	}

	@Test
	void ca25_semSessaoAApiResponde401EmProblemDetail() throws Exception {
		MockHttpServletResponse r = api.inicio();

		assertThat(r.getStatus()).isEqualTo(401);
		assertThat(r.getContentType()).startsWith("application/problem+json");
		assertThat(json(r, "$.title")).isEqualTo("Sua sessão terminou.");
		assertThat(api.sessao().getStatus()).isEqualTo(401);
	}

	@Test
	void ca26_identificadorDaSessaoMudaAoEntrarEAoEscolherAEmpresa() throws Exception {
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID c = BancoComoDono.criarEmpresa(true);
		UUID equipe = BancoComoDono.criarUsuario("Equipe", email("equipe"), SENHA, true);
		BancoComoDono.vincular(b, equipe, "administrador", true);
		BancoComoDono.vincular(c, equipe, "administrador", true);

		api.entrar(email("equipe"), SENHA, false);
		String primeira = api.cookieDaSessao();
		api.entrar(email("equipe"), SENHA, false);
		String segunda = api.cookieDaSessao();
		api.escolher(b);
		String terceira = api.cookieDaSessao();

		assertThat(primeira).isNotNull();
		assertThat(segunda).isNotEqualTo(primeira);
		assertThat(terceira).isNotEqualTo(segunda);
		api.usarCookie(segunda);
		assertThat(api.sessao().getStatus()).as("o identificador anterior deixa de valer").isEqualTo(401);
	}

	@Test
	void ca26_requisicaoQueAlteraEstadoSemTokenCsrfEhRecusada() throws Exception {
		MockHttpServletResponse r = mvc
			.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/sessao/sair"))
			.andReturn()
			.getResponse();

		assertThat(r.getStatus()).isEqualTo(403);
		assertThat(json(r, "$.title")).isEqualTo("Requisição recusada.");
	}

	@Test
	void ca26_corsSoAceitaAOrigemConfigurada() throws Exception {
		MockHttpServletResponse estranha = mvc.perform(get("/api/sessao").header("Origin", "http://intruso.exemplo"))
			.andReturn()
			.getResponse();
		MockHttpServletResponse permitida = mvc.perform(get("/api/sessao").header("Origin", "http://localhost:4200"))
			.andReturn()
			.getResponse();

		assertThat(estranha.getStatus()).isEqualTo(403);
		assertThat(estranha.getHeader("Access-Control-Allow-Origin")).isNull();
		assertThat(permitida.getHeader("Access-Control-Allow-Origin")).isEqualTo("http://localhost:4200");
	}

	@Test
	void ca27_senhaNaoFicaEmTextoPuroNemNoLog(CapturedOutput saida) throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID diretor = BancoComoDono.criarUsuario("Diretor", email("diretor"), SENHA, true);
		BancoComoDono.vincular(empresa, diretor, "diretor", true);

		api.entrar(email("diretor"), "Outra-Senha-Errada-9", false);
		api.entrar(email("diretor"), SENHA, false);

		String hash = BancoComoDono.hashDaSenha(diretor);
		assertThat(hash).startsWith("{bcrypt}").doesNotContain(SENHA);
		assertThat(saida.getOut() + saida.getErr()).doesNotContain(SENHA).doesNotContain("Outra-Senha-Errada-9");
	}

	// --- Isolamento ---

	@Test
	void ca28_escolherEmpresaSemVinculoResponde403EAEmpresaNaoMuda() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID c = BancoComoDono.criarEmpresa(true);
		UUID soB = BancoComoDono.criarUsuario("Só B", email("sob"), SENHA, true);
		UUID bEc = BancoComoDono.criarUsuario("B e C", email("bec"), SENHA, true);
		BancoComoDono.vincular(b, soB, "diretor", true);
		BancoComoDono.vincular(b, bEc, "diretor", true);
		BancoComoDono.vincular(c, bEc, "diretor", true);

		api.entrar(email("sob"), SENHA, false);
		MockHttpServletResponse r = api.escolher(a);
		assertThat(r.getStatus()).isEqualTo(403);
		assertThat(json(r, "$.title")).isEqualTo("Você não tem acesso a esta empresa.");
		assertThat(json(api.inicio(), "$.empresa.codigo")).isEqualTo(BancoComoDono.codigoDa(b));

		ClienteDaApi outro = new ClienteDaApi(mvc);
		outro.entrar(email("bec"), SENHA, false);
		assertThat(outro.escolher(a).getStatus()).isEqualTo(403);
		assertThat(json(outro.sessao(), "$.empresa")).isNull();
	}

	@Test
	void ca29_idDeOutraEmpresaEnviadoNaRequisicaoEhIgnorado() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID diretorB = BancoComoDono.criarUsuario("Diretor B", email("diretorb"), SENHA, true);
		BancoComoDono.vincular(b, diretorB, "diretor", true);
		api.entrar(email("diretorb"), SENHA, false);

		MockHttpServletResponse r = mvc.perform(api.comSessao(get("/api/inicio"))
			.param("empresaId", a.toString())
			.header("X-Empresa-Id", a.toString())
			.cookie(new Cookie("app.empresa_id", a.toString()))).andReturn().getResponse();

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.empresa.codigo")).isEqualTo(BancoComoDono.codigoDa(b));
	}

	// --- Perfis sem acesso à gestão ---

	@Test
	void ca33_clienteEMotoristaEntramMasNaoAcessamAGestaoESabemQuemProcurar() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID bruno = BancoComoDono.criarUsuario("Bruno Diretor", email("bruno"), SENHA, true);
		UUID ana = BancoComoDono.criarUsuario("Ana Diretora", email("ana"), SENHA, true);
		UUID cliente = BancoComoDono.criarUsuario("Cliente", email("cliente"), SENHA, true);
		UUID motorista = BancoComoDono.criarUsuario("Motorista", email("motorista"), SENHA, true);
		BancoComoDono.vincular(empresa, bruno, "diretor", true);
		BancoComoDono.vincular(empresa, ana, "diretor", true);
		BancoComoDono.vincular(empresa, cliente, "cliente", true);
		BancoComoDono.vincular(empresa, motorista, "motorista", true);

		for (String quem : List.of(email("cliente"), email("motorista"))) {
			ClienteDaApi sessao = new ClienteDaApi(mvc);
			MockHttpServletResponse r = sessao.entrar(quem, SENHA, false);
			assertThat(r.getStatus()).isEqualTo(200);
			assertThat(json(r, "$.perfil.acessaGestao")).isEqualTo("false");
			assertThat(r.getContentAsString()).doesNotContain("contato").doesNotContain("Ana Diretora");
			MockHttpServletResponse gestao = sessao.inicio();
			assertThat(gestao.getStatus()).isEqualTo(403);
			assertThat(json(gestao, "$.title")).isEqualTo("Seu perfil não tem acesso a esta área.");
		}
	}

	@Test
	void ca34_sessaoNaoIndicaContatoNaEmpresa() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = BancoComoDono.criarUsuario("Cliente", email("cliente"), SENHA, true);
		BancoComoDono.vincular(empresa, cliente, "cliente", true);

		MockHttpServletResponse r = api.entrar(email("cliente"), SENHA, false);

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(r.getContentAsString()).doesNotContain("contato");
	}

}
