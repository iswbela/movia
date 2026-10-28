package br.com.movia.usuarios.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.HistoricoDeRegistros.Entrada;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/**
 * Troca da senha provisória no primeiro acesso e nova senha provisória (demanda 009). As pessoas e
 * as empresas são criadas no teste, com os nomes dos dados de teste da demanda.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class PrimeiroAcessoENovaSenhaTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final String NOVA = "frota2026";

	static final String CRIE_SUA_SENHA = "Crie sua senha para continuar.";
	static final String SO_PELO_SUPORTE = "Peça a nova senha desta pessoa ao suporte Movia.";

	@Autowired
	MockMvc mvc;

	@Autowired
	HistoricoDeRegistros historico;

	@Autowired
	TransactionTemplate transacao;

	String sufixo;
	UUID lessa;
	ClienteDaApi marcela;

	@BeforeEach
	void preparar() throws Exception {
		sufixo = UUID.randomUUID().toString().substring(0, 8);
		lessa = BancoComoDono.criarEmpresa("Irmãos Lessa " + sufixo, true);
		pessoa(lessa, "Marcela Bastos", "marcela", "administrador");
		marcela = entrar("marcela");
	}

	// --- Apoio ---

	String email(String apelido) {
		return apelido + "." + sufixo + "@exemplo.com.br";
	}

	UUID pessoa(UUID empresa, String nome, String apelido, String perfil) {
		UUID id = BancoComoDono.criarUsuario(nome, email(apelido), SENHA, true);
		BancoComoDono.vincular(empresa, id, perfil, true);
		return id;
	}

	ClienteDaApi entrar(String apelido) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email(apelido), SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	ClienteDaApi equipeMoviaNa(UUID empresa) throws Exception {
		UUID id = BancoComoDono.criarUsuario("Equipe Movia", email("equipe"), SENHA, true);
		BancoComoDono.marcarAdminDoSistema(id, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email("equipe"), SENHA, false);
		assertThat(api.escolher(empresa).getStatus()).isEqualTo(200);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo) throws Exception {
		req = api.comSessao(req).with(csrf());
		if (corpo != null) {
			req = req.contentType(MediaType.APPLICATION_JSON).content(corpo);
		}
		return mvc.perform(req).andReturn().getResponse();
	}

	/** Cadastra pela API da 008, como a Marcela faria, e devolve a senha provisória. */
	String cadastrarRafael() throws Exception {
		MockHttpServletResponse r = chamar(marcela, post("/api/usuarios"), """
				{"nome": "Rafael Toledo", "email": "%s", "acessos": [{"empresaId": "%s", "perfil": "trafego"}]}"""
			.formatted(email("rafael"), lessa));
		assertThat(r.getStatus()).isEqualTo(201);
		return json(r, "$.senhaProvisoria");
	}

	MockHttpServletResponse criarSenha(ClienteDaApi api, String nova, String repeticao) throws Exception {
		String corpo = "{\"novaSenha\": %s, \"repeticao\": %s}".formatted(texto(nova), texto(repeticao));
		MockHttpServletResponse r = chamar(api, post("/api/sessao/senha"), corpo);
		Cookie cookie = r.getCookie(ClienteDaApi.COOKIE);
		if (cookie != null && !cookie.getValue().isEmpty()) {
			api.usarCookie(cookie.getValue());
		}
		return r;
	}

	MockHttpServletResponse gerar(ClienteDaApi api, UUID pessoa) throws Exception {
		return chamar(api, post("/api/usuarios/" + pessoa + "/senha-provisoria"), null);
	}

	static String texto(String valor) {
		return valor == null ? "null" : "\"" + valor.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object v = JsonPath.read(r.getContentAsString(), caminho);
		return v == null ? null : v.toString();
	}

	/** A linha da pessoa num cliente: o admin Movia vê todos os clientes (050c). */
	Map<String, Object> linhaDe(ClienteDaApi api, String nome, UUID empresa) throws Exception {
		List<Map<String, Object>> linhas = JsonPath.read(chamar(api, get("/api/usuarios"), null).getContentAsString(),
				"$[?(@.nome == '" + nome + "' && @.cliente.id == '" + empresa + "')]");
		assertThat(linhas).hasSize(1);
		return linhas.getFirst();
	}

	Map<String, Object> linhaDe(ClienteDaApi api, String nome) throws Exception {
		List<Map<String, Object>> linhas = JsonPath.read(chamar(api, get("/api/usuarios"), null).getContentAsString(),
				"$[?(@.nome == '" + nome + "')]");
		assertThat(linhas).hasSize(1);
		return linhas.getFirst();
	}

	List<Entrada> historicoDe(UUID empresa, UUID usuario) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("usuario", usuario, 0, 50).itens()));
	}

	List<Entrada> comEvento(List<Entrada> entradas, String evento) {
		return entradas.stream().filter(e -> evento.equals(e.detalhe().get("evento"))).toList();
	}

	// --- Primeiro acesso ---

	@Test
	void ca1_comASenhaProvisoriaASessaoSoCriaASenhaESai() throws Exception {
		String provisoria = cadastrarRafael();
		ClienteDaApi rafael = new ClienteDaApi(mvc);

		MockHttpServletResponse entrada = rafael.entrar(email("rafael"), provisoria, false);

		assertThat(entrada.getStatus()).isEqualTo(200);
		assertThat(json(entrada, "$.criarSenha")).isEqualTo("true");
		assertThat(json(entrada, "$.empresa")).isNull();
		assertThat(json(entrada, "$.perfil")).isNull();
		assertThat(json(entrada, "$.empresas.length()")).isEqualTo("0");
		assertThat(json(entrada, "$.usuario.nome")).isEqualTo("Rafael Toledo");

		// RN-4: lista de ônibus, Início, a própria sessão, a escolha de empresa e os usuários: 403.
		List<MockHttpServletResponse> recusadas = new ArrayList<>();
		recusadas.add(chamar(rafael, get("/api/onibus"), null));
		recusadas.add(chamar(rafael, get("/api/inicio"), null));
		recusadas.add(chamar(rafael, get("/api/sessao"), null));
		recusadas.add(chamar(rafael, get("/api/usuarios"), null));
		recusadas.add(chamar(rafael, post("/api/sessao/empresa"), "{\"empresaId\": \"" + lessa + "\"}"));
		for (MockHttpServletResponse r : recusadas) {
			assertThat(r.getStatus()).isEqualTo(403);
			assertThat(r.getContentType()).contains("application/problem+json");
			assertThat(json(r, "$.title")).isEqualTo(CRIE_SUA_SENHA);
			assertThat(json(r, "$.criarSenha")).isEqualTo("true");
		}
		// A escolha de empresa não passou: a sessão continua restrita.
		assertThat(json(chamar(rafael, get("/api/onibus"), null), "$.title")).isEqualTo(CRIE_SUA_SENHA);
	}

	@Test
	void ca2_aApiValidaAsRegrasDaNovaSenhaENaoTrocaNada() throws Exception {
		String provisoria = cadastrarRafael();
		ClienteDaApi rafael = new ClienteDaApi(mvc);
		rafael.entrar(email("rafael"), provisoria, false);
		UUID id = BancoComoDono.idDoUsuario(email("rafael"));
		String hashAntes = BancoComoDono.hashDaSenha(id);

		String[][] casos = {
				{ null, null, "Informe a nova senha" },
				{ "", "", "Informe a nova senha" },
				{ "abc123", "abc123", "Use pelo menos 8 caracteres, com letras e números." },
				{ "abcdefgh", "abcdefgh", "Use pelo menos 8 caracteres, com letras e números." },
				{ "12345678", "12345678", "Use pelo menos 8 caracteres, com letras e números." },
				{ "frota2026", "frota2025", "As senhas não são iguais." },
				{ "a1".repeat(64) + "x", "a1".repeat(64) + "x", "Use no máximo 128 caracteres." },
				{ provisoria, provisoria, "A nova senha precisa ser diferente da provisória." }, };
		for (String[] caso : casos) {
			MockHttpServletResponse r = criarSenha(rafael, caso[0], caso[1]);
			assertThat(r.getStatus()).as(caso[2]).isEqualTo(422);
			assertThat(r.getContentType()).contains("application/problem+json");
			assertThat(json(r, "$.title")).isEqualTo(caso[2]);
		}
		assertThat(BancoComoDono.hashDaSenha(id)).isEqualTo(hashAntes);
		assertThat(BancoComoDono.temSenhaProvisoria(id)).isTrue();

		// 128 caracteres, mais que os 72 bytes do bcrypt, são aceitos.
		String longa = "a1".repeat(64);
		assertThat(criarSenha(rafael, longa, longa).getStatus()).isEqualTo(200);
		assertThat(new ClienteDaApi(mvc).entrar(email("rafael"), longa, false).getStatus()).isEqualTo(200);
	}

	@Test
	void ca3_ca5_aoSalvarEntraDiretoEDepoisSoComASenhaNova(CapturedOutput saida) throws Exception {
		String provisoria = cadastrarRafael();
		ClienteDaApi rafael = new ClienteDaApi(mvc);
		rafael.entrar(email("rafael"), provisoria, true);
		String cookieRestrito = rafael.cookieDaSessao();

		MockHttpServletResponse r = criarSenha(rafael, NOVA, NOVA);

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.criarSenha")).isEqualTo("false");
		assertThat(json(r, "$.empresa.id")).isEqualTo(lessa.toString());
		assertThat(json(r, "$.usuario.nome")).isEqualTo("Rafael Toledo");
		assertThat(json(r, "$.perfil.rotulo")).isEqualTo("Tráfego");
		// RN-5: o identificador da sessão é renovado, e o "Lembrar de mim" do login continua valendo.
		Cookie cookie = r.getCookie(ClienteDaApi.COOKIE);
		assertThat(cookie.getValue()).isNotEqualTo(cookieRestrito);
		assertThat(cookie.getMaxAge()).isPositive();
		assertThat(rafael.inicio().getStatus()).isEqualTo(200);
		ClienteDaApi antigo = new ClienteDaApi(mvc);
		antigo.usarCookie(cookieRestrito);
		assertThat(antigo.sessao().getStatus()).isEqualTo(401);

		UUID id = BancoComoDono.idDoUsuario(email("rafael"));
		assertThat(BancoComoDono.temSenhaProvisoria(id)).isFalse();
		assertThat(BancoComoDono.hashDaSenha(id)).startsWith("{pbkdf2@SpringSecurity_v5_8}").doesNotContain(NOVA);

		// Sai e entra de novo com a senha nova: não vê mais a tela.
		rafael.sair();
		MockHttpServletResponse deNovo = new ClienteDaApi(mvc).entrar(email("rafael"), NOVA, false);
		assertThat(json(deNovo, "$.criarSenha")).isEqualTo("false");
		assertThat(json(deNovo, "$.empresa.id")).isEqualTo(lessa.toString());
		// A provisória não entra mais (002, CA-6).
		MockHttpServletResponse velha = new ClienteDaApi(mvc).entrar(email("rafael"), provisoria, false);
		assertThat(velha.getStatus()).isEqualTo(401);
		assertThat(json(velha, "$.title") + " " + json(velha, "$.detail"))
			.isEqualTo("E-mail ou senha incorretos. Verifique seus dados e tente novamente.");

		// CA-5: "Sair" na tela encerra a sessão restrita, e a credencial antiga recebe 401.
		String outraProvisoria = json(gerar(marcela, id), "$.senhaProvisoria");
		ClienteDaApi saindo = new ClienteDaApi(mvc);
		saindo.entrar(email("rafael"), outraProvisoria, false);
		String credencial = saindo.cookieDaSessao();
		assertThat(saindo.sair().getStatus()).isEqualTo(204);
		saindo.usarCookie(credencial);
		assertThat(saindo.sessao().getStatus()).isEqualTo(401);
		assertThat(criarSenha(saindo, "outra2026", "outra2026").getStatus()).isEqualTo(401);
		assertThat(BancoComoDono.temSenhaProvisoria(id)).isTrue();

		assertThat(saida.getOut() + saida.getErr()).doesNotContain(provisoria).doesNotContain(outraProvisoria)
			.doesNotContain(NOVA);
	}

	@Test
	void ca4_comVariasEmpresasACriacaoDaSenhaLevaASelecao() throws Exception {
		UUID vale = BancoComoDono.criarEmpresa("Expresso Vale Sereno " + sufixo, true);
		UUID ipe = BancoComoDono.criarEmpresa("Viação Ipê Dourado " + sufixo, true);
		ClienteDaApi equipe = equipeMoviaNa(lessa);
		MockHttpServletResponse cadastro = chamar(equipe, post("/api/usuarios"), """
				{"nome": "Bruna Quintela", "email": "%s", "acessos": [
				  {"empresaId": "%s", "perfil": "manutencao"},
				  {"empresaId": "%s", "perfil": "administrador"},
				  {"empresaId": "%s", "perfil": "trafego"}]}""".formatted(email("bruna"), lessa, vale, ipe));
		ClienteDaApi bruna = new ClienteDaApi(mvc);
		bruna.entrar(email("bruna"), json(cadastro, "$.senhaProvisoria"), false);

		MockHttpServletResponse r = criarSenha(bruna, NOVA, NOVA);

		assertThat(json(r, "$.empresa")).isNull();
		List<String> opcoes = JsonPath.read(r.getContentAsString(), "$.empresas[*].nome");
		assertThat(opcoes).containsExactly("Expresso Vale Sereno " + sufixo, "Irmãos Lessa " + sufixo,
				"Viação Ipê Dourado " + sufixo);
		assertThat(json(bruna.escolher(vale), "$.perfil.rotulo")).isEqualTo("Administrador");

		// RN-12: "criou a própria senha" em cada empresa, com a Bruna como autora.
		UUID id = BancoComoDono.idDoUsuario(email("bruna"));
		for (UUID empresa : List.of(lessa, vale, ipe)) {
			List<Entrada> criou = comEvento(historicoDe(empresa, id), "criou a própria senha");
			assertThat(criou).hasSize(1);
			assertThat(criou.getFirst().autorNome()).isEqualTo("Bruna Quintela");
			assertThat(criou.getFirst().autorId()).isEqualTo(id);
		}
	}

	@Test
	void ca8_seloAguardandoPrimeiroAcessoAteASenhaSerCriada() throws Exception {
		String provisoria = cadastrarRafael();
		assertThat(linhaDe(marcela, "Rafael Toledo")).containsEntry("aguardandoPrimeiroAcesso", true);
		assertThat(linhaDe(marcela, "Marcela Bastos")).containsEntry("aguardandoPrimeiroAcesso", false);

		ClienteDaApi rafael = new ClienteDaApi(mvc);
		rafael.entrar(email("rafael"), provisoria, false);
		criarSenha(rafael, NOVA, NOVA);

		assertThat(linhaDe(marcela, "Rafael Toledo")).containsEntry("aguardandoPrimeiroAcesso", false);
	}

	// --- Nova senha provisória ---

	@Test
	void ca9_ca15_aMarcelaGeraNovaSenhaParaOEdsonQueSaiDeTodasAsSessoes(CapturedOutput saida) throws Exception {
		UUID edson = pessoa(lessa, "Edson Pires", "edson", "manutencao");
		ClienteDaApi sessaoDoEdson = entrar("edson");
		ClienteDaApi outraSessaoDoEdson = new ClienteDaApi(mvc);
		outraSessaoDoEdson.entrar(email("edson"), SENHA, false);
		assertThat(linhaDe(marcela, "Edson Pires")).containsEntry("gerarSenha", "liberado")
			.containsEntry("aguardandoPrimeiroAcesso", false);
		// O e-mail dele está bloqueado por tentativas: a senha nova encerra o bloqueio (021-b, RN-13).
		for (int i = 0; i < 5; i++) {
			new ClienteDaApi(mvc).entrar(email("edson"), "Errada-" + i, false);
		}
		assertThat(new ClienteDaApi(mvc).entrar(email("edson"), SENHA, false).getStatus()).isEqualTo(429);

		MockHttpServletResponse r = gerar(marcela, edson);

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.nome")).isEqualTo("Edson Pires");
		String senha = json(r, "$.senhaProvisoria");
		assertThat(senha).hasSize(12).matches("[A-Za-z2-9]+");
		assertThat(linhaDe(marcela, "Edson Pires")).containsEntry("aguardandoPrimeiroAcesso", true);
		// As sessões abertas terminaram: a próxima ação recebe 401 ("Sua sessão terminou.").
		for (ClienteDaApi aberta : List.of(sessaoDoEdson, outraSessaoDoEdson)) {
			MockHttpServletResponse acao = aberta.inicio();
			assertThat(acao.getStatus()).isEqualTo(401);
			assertThat(json(acao, "$.title")).isEqualTo("Sua sessão terminou.");
		}
		// A senha antiga não entra; a nova entra, sem bloqueio, e leva à "Crie sua senha".
		assertThat(new ClienteDaApi(mvc).entrar(email("edson"), SENHA, false).getStatus()).isEqualTo(401);
		MockHttpServletResponse nova = new ClienteDaApi(mvc).entrar(email("edson"), senha, false);
		assertThat(nova.getStatus()).isEqualTo(200);
		assertThat(json(nova, "$.criarSenha")).isEqualTo("true");
		assertThat(marcela.inicio().getStatus()).isEqualTo(200);

		// CA-15: "gerou nova senha provisória" com a Marcela como autora, sem a indicação de admin do sistema.
		List<Entrada> gerou = comEvento(historicoDe(lessa, edson), "gerou nova senha provisória");
		assertThat(gerou).hasSize(1);
		assertThat(gerou.getFirst().autorNome()).isEqualTo("Marcela Bastos");
		assertThat(gerou.getFirst().autorAdminDoSistema()).isFalse();
		assertThat(gerou.getFirst().operacao()).isEqualTo(Operacao.ALTERACAO);
		assertThat(gerou.getFirst().alteracoes()).isEmpty();
		assertThat(historicoDe(lessa, edson).toString()).doesNotContain(senha).doesNotContainIgnoringCase("senha_hash");
		assertThat(saida.getOut() + saida.getErr()).doesNotContain(senha);
	}

	@Test
	void ca11_contaDeMaisDeUmaEmpresaSoPelaEquipeMovia() throws Exception {
		UUID vale = BancoComoDono.criarEmpresa("Expresso Vale Sereno " + sufixo, true);
		UUID patricia = pessoa(lessa, "Patrícia Moura", "patricia", "administrativo");
		BancoComoDono.vincular(vale, patricia, "administrativo", true);
		String hashAntes = BancoComoDono.hashDaSenha(patricia);

		MockHttpServletResponse lista = chamar(marcela, get("/api/usuarios"), null);
		assertThat(linhaDe(marcela, "Patrícia Moura")).containsEntry("gerarSenha", "suporte");
		MockHttpServletResponse recusa = gerar(marcela, patricia);
		assertThat(recusa.getStatus()).isEqualTo(403);
		assertThat(json(recusa, "$.title")).isEqualTo(SO_PELO_SUPORTE);
		assertThat(BancoComoDono.hashDaSenha(patricia)).isEqualTo(hashAntes);
		for (MockHttpServletResponse r : List.of(lista, recusa)) {
			assertThat(r.getContentAsString()).doesNotContain("Expresso Vale Sereno").doesNotContain(vale.toString())
				.doesNotContainIgnoringCase("outra empresa");
		}

		// Também para quem tem a marca de admin do sistema e vínculo só nesta empresa.
		UUID marcado = pessoa(lessa, "Pessoa Marcada", "marcado", "diretor");
		BancoComoDono.marcarAdminDoSistema(marcado, true);
		assertThat(linhaDe(marcela, "Pessoa Marcada")).containsEntry("gerarSenha", "suporte");
		assertThat(gerar(marcela, marcado).getStatus()).isEqualTo(403);

		// A equipe Movia, na Irmãos Lessa, gera; a entrada guarda a indicação "admin do sistema" (CA-15).
		ClienteDaApi equipe = equipeMoviaNa(lessa);
		assertThat(linhaDe(equipe, "Patrícia Moura", lessa)).containsEntry("gerarSenha", "liberado");
		MockHttpServletResponse gerada = gerar(equipe, patricia);
		assertThat(gerada.getStatus()).isEqualTo(200);
		assertThat(BancoComoDono.hashDaSenha(patricia)).isNotEqualTo(hashAntes);
		List<Entrada> gerou = comEvento(historicoDe(lessa, patricia), "gerou nova senha provisória");
		assertThat(gerou).hasSize(1);
		assertThat(gerou.getFirst().autorNome()).isEqualTo("Equipe Movia");
		assertThat(gerou.getFirst().autorAdminDoSistema()).isTrue();
		assertThat(historicoDe(vale, patricia)).isEmpty();
	}

	@Test
	void ca12_aPropriaLinhaNaoTemOItem() throws Exception {
		UUID eu = BancoComoDono.idDoUsuario(email("marcela"));
		String hashAntes = BancoComoDono.hashDaSenha(eu);

		assertThat(linhaDe(marcela, "Marcela Bastos")).containsEntry("voce", true).containsEntry("gerarSenha", "nao");
		assertThat(gerar(marcela, eu).getStatus()).isEqualTo(403);
		assertThat(BancoComoDono.hashDaSenha(eu)).isEqualTo(hashAntes);
		assertThat(marcela.inicio().getStatus()).isEqualTo(200);
	}

	@Test
	void ca13_oDiretorNaoGeraENadaMuda() throws Exception {
		pessoa(lessa, "Sr. Lessa", "diretor", "diretor");
		UUID edson = pessoa(lessa, "Edson Pires", "edson", "manutencao");
		ClienteDaApi sessaoDoEdson = entrar("edson");
		String hashAntes = BancoComoDono.hashDaSenha(edson);

		MockHttpServletResponse r = gerar(entrar("diretor"), edson);

		assertThat(r.getStatus()).isEqualTo(403);
		assertThat(r.getContentType()).contains("application/problem+json");
		assertThat(BancoComoDono.hashDaSenha(edson)).isEqualTo(hashAntes);
		assertThat(sessaoDoEdson.inicio().getStatus()).isEqualTo(200);
	}

	@Test
	void ca14_oAdminDeBNaoGeraParaPessoaDeAENadaMuda() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID deA = pessoa(a, "Pessoa de A", "pessoa.a", "trafego");
		pessoa(b, "Admin de B", "admin.b", "administrador");
		ClienteDaApi sessaoDeA = entrar("pessoa.a");
		String hashAntes = BancoComoDono.hashDaSenha(deA);

		MockHttpServletResponse r = gerar(entrar("admin.b"), deA);

		assertThat(r.getStatus()).isEqualTo(404);
		assertThat(json(r, "$.title")).isEqualTo("Usuário não encontrado.");
		assertThat(BancoComoDono.hashDaSenha(deA)).isEqualTo(hashAntes);
		assertThat(BancoComoDono.temSenhaProvisoria(deA)).isFalse();
		assertThat(sessaoDeA.inicio().getStatus()).isEqualTo(200);
		assertThat(historicoDe(a, deA)).isEmpty();
		assertThat(historicoDe(b, deA)).isEmpty();
	}

	@Test
	void ca15_aTrocaRegistraCriouAPropriaSenhaSemASenha(CapturedOutput saida) throws Exception {
		String provisoria = cadastrarRafael();
		ClienteDaApi rafael = new ClienteDaApi(mvc);
		rafael.entrar(email("rafael"), provisoria, false);
		criarSenha(rafael, NOVA, NOVA);

		UUID id = BancoComoDono.idDoUsuario(email("rafael"));
		List<Entrada> criou = comEvento(historicoDe(lessa, id), "criou a própria senha");
		assertThat(criou).hasSize(1);
		assertThat(criou.getFirst().autorNome()).isEqualTo("Rafael Toledo");
		assertThat(criou.getFirst().autorAdminDoSistema()).isFalse();
		assertThat(criou.getFirst().alteracoes()).isEmpty();
		String tudo = historicoDe(lessa, id).toString();
		assertThat(tudo).doesNotContain(provisoria).doesNotContain(NOVA);
		assertThat(saida.getOut() + saida.getErr()).doesNotContain(provisoria).doesNotContain(NOVA);
	}

	@Test
	void novaSenhaGeradaDuranteOPrimeiroAcessoVenceATrocaEmAndamento() throws Exception {
		String provisoria = cadastrarRafael();
		ClienteDaApi rafael = new ClienteDaApi(mvc);
		rafael.entrar(email("rafael"), provisoria, false);
		UUID id = BancoComoDono.idDoUsuario(email("rafael"));

		String nova = json(gerar(marcela, id), "$.senhaProvisoria");

		assertThat(criarSenha(rafael, NOVA, NOVA).getStatus()).isEqualTo(401);
		assertThat(BancoComoDono.temSenhaProvisoria(id)).isTrue();
		assertThat(new ClienteDaApi(mvc).entrar(email("rafael"), nova, false).getStatus()).isEqualTo(200);
	}

	@Test
	void sessaoNormalNaoUsaATrocaDoPrimeiroAcesso() throws Exception {
		UUID eu = BancoComoDono.idDoUsuario(email("marcela"));
		String hashAntes = BancoComoDono.hashDaSenha(eu);

		MockHttpServletResponse r = criarSenha(marcela, NOVA, NOVA);

		assertThat(r.getStatus()).isEqualTo(403);
		assertThat(BancoComoDono.hashDaSenha(eu)).isEqualTo(hashAntes);
		assertThat(criarSenha(new ClienteDaApi(mvc), NOVA, NOVA).getStatus()).isEqualTo(401);
	}

}
