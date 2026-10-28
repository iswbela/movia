package br.com.movia.usuarios.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.List;
import java.util.Map;
import java.util.UUID;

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

/** Lista de quem acessa a empresa e cadastro em uma ou mais empresas (demanda 008). */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class UsuariosApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	@Autowired
	HistoricoDeRegistros historico;

	@Autowired
	TransactionTemplate transacao;

	String sufixo;

	@BeforeEach
	void preparar() {
		sufixo = UUID.randomUUID().toString().substring(0, 8);
	}

	String email(String nome) {
		return nome + "." + sufixo + "@exemplo.com.br";
	}

	UUID pessoa(UUID empresa, String nome, String apelido, String perfil) {
		UUID id = BancoComoDono.criarUsuario(nome, email(apelido), SENHA, true);
		BancoComoDono.vincular(empresa, id, perfil, true);
		return id;
	}

	ClienteDaApi entrar(String apelido) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email(apelido), SENHA, false);
		return api;
	}

	ClienteDaApi adminDoSistemaNa(UUID empresa) throws Exception {
		UUID id = BancoComoDono.criarUsuario("Equipe Movia", email("equipe"), SENHA, true);
		BancoComoDono.marcarAdminDoSistema(id, true);
		ClienteDaApi api = entrar("equipe");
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

	MockHttpServletResponse cadastrar(ClienteDaApi api, String nome, String email, String... acessos) throws Exception {
		return chamar(api, post("/api/usuarios"), corpo(nome, email, acessos));
	}

	/** {@code acessos} em pares: id da empresa, perfil. */
	static String corpo(String nome, String email, String... acessos) {
		StringBuilder lista = new StringBuilder();
		for (int i = 0; i < acessos.length; i += 2) {
			if (i > 0) {
				lista.append(", ");
			}
			lista.append("{\"empresaId\": \"%s\", \"perfil\": \"%s\"}".formatted(acessos[i], acessos[i + 1]));
		}
		return """
				{"nome": "%s", "email": "%s", "acessos": [%s]}""".formatted(nome, email, lista);
	}

	/** Troca da senha provisória no primeiro acesso (009), guardando o cookie renovado. */
	MockHttpServletResponse criarSenha(ClienteDaApi api, String nova) throws Exception {
		MockHttpServletResponse r = chamar(api, post("/api/sessao/senha"),
				"{\"novaSenha\": \"%s\", \"repeticao\": \"%s\"}".formatted(nova, nova));
		assertThat(r.getStatus()).isEqualTo(200);
		api.usarCookie(r.getCookie(ClienteDaApi.COOKIE).getValue());
		return r;
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object v = JsonPath.read(r.getContentAsString(), caminho);
		return v == null ? null : v.toString();
	}

	List<Entrada> historicoDe(UUID empresa, UUID usuario) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("usuario", usuario, 0, 50).itens()));
	}

	// --- Acesso ---

	@Test
	void ca2_quemNaoEhAdministradorRecebe403ENadaEhGravado() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		pessoa(empresa, "Sr. Lessa", "diretor", "diretor");
		pessoa(empresa, "Renata Duarte", "cliente", "cliente");

		for (String quem : List.of("diretor", "cliente")) {
			ClienteDaApi api = entrar(quem);
			MockHttpServletResponse lista = chamar(api, get("/api/usuarios"), null);
			MockHttpServletResponse empresas = chamar(api, get("/api/usuarios/empresas"), null);
			MockHttpServletResponse cadastro = cadastrar(api, "Rafael Toledo", email("rafael." + quem),
					empresa.toString(), "trafego");
			for (MockHttpServletResponse r : List.of(lista, empresas, cadastro)) {
				assertThat(r.getStatus()).as(quem).isEqualTo(403);
				assertThat(r.getContentType()).contains("application/problem+json");
			}
			assertThat(BancoComoDono.idDoUsuario(email("rafael." + quem))).isNull();
		}
	}

	// --- Lista ---

	@Test
	void ca3_ca21_listaSoAsPessoasComVinculoAtivoNaEmpresaDaSessao() throws Exception {
		UUID lessa = BancoComoDono.criarEmpresa(true);
		UUID outra = BancoComoDono.criarEmpresa(true);
		pessoa(lessa, "Marcela Bastos", "marcela", "administrador");
		pessoa(lessa, "Sr. Lessa", "diretor", "diretor");
		pessoa(lessa, "Edson Pires", "edson", "manutencao");
		UUID inativo = pessoa(lessa, "Vínculo Inativo", "inativo", "trafego");
		BancoComoDono.vincular(outra, BancoComoDono.idDoUsuario(email("diretor")), "trafego", true);
		pessoa(outra, "Só da Outra", "outra", "administrador");
		desativarVinculo(lessa, inativo);
		BancoComoDono.marcarAdminDoSistema(BancoComoDono.criarUsuario("Equipe", email("equipe"), SENHA, true), true);

		MockHttpServletResponse r = chamar(entrar("marcela"), get("/api/usuarios"), null);

		assertThat(r.getStatus()).isEqualTo(200);
		List<String> nomes = JsonPath.read(r.getContentAsString(), "$[*].nome");
		// A 010 (RN-1) traz também o acesso desativado, marcado como tal; a tela o esconde sem o filtro.
		assertThat(nomes).containsExactly("Edson Pires", "Marcela Bastos", "Sr. Lessa", "Vínculo Inativo");
		List<Boolean> ativos = JsonPath.read(r.getContentAsString(), "$[*].ativo");
		assertThat(ativos).containsExactly(true, true, true, false);
		List<Boolean> voce = JsonPath.read(r.getContentAsString(), "$[*].voce");
		assertThat(voce).containsExactly(false, true, false, false);
		List<String> perfis = JsonPath.read(r.getContentAsString(), "$[*].perfil");
		assertThat(perfis).containsExactly("manutencao", "administrador", "diretor", "trafego");
		List<Map<String, Object>> itens = JsonPath.read(r.getContentAsString(), "$");
		// Nada das outras empresas: só o selo, a situação nesta empresa e o que o menu "⋯" oferece
		// (009, RN-6 e RN-8; 010, RN-2 e RN-4). O cliente da linha é sempre o da sessão, sem as ações de admin
		// Movia (050c, CA-2).
		assertThat(itens).allSatisfy(item -> assertThat(item.keySet()).containsOnly("id", "nome", "email", "perfil", "voce",
				"aguardandoPrimeiroAcesso", "gerarSenha", "ativo", "desativadoEm", "podeDesativar", "perfis", "tipo",
				"cliente", "tornarAdminMovia", "retirarAdminMovia"));
		assertThat(JsonPath.<List<String>>read(r.getContentAsString(), "$[*].cliente.id")).containsOnly(lessa.toString());
		assertThat(r.getContentAsString()).doesNotContain(outra.toString());
	}

	private void desativarVinculo(UUID empresa, UUID usuario) throws Exception {
		try (var c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (var st = c.createStatement()) {
				st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
				st.execute("update movia.vinculo set ativo = false where usuario_id = '" + usuario + "'");
			}
			c.commit();
		}
	}

	@Test
	void ca21_oAdminDeBSoVeOsUsuariosDeB() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		pessoa(a, "Admin de A", "admin.a", "administrador");
		pessoa(a, "Pessoa de A", "pessoa.a", "trafego");
		pessoa(b, "Admin de B", "admin.b", "administrador");
		pessoa(b, "Pessoa de B", "pessoa.b", "diretor");

		MockHttpServletResponse r = chamar(entrar("admin.b"), get("/api/usuarios"), null);

		List<String> nomes = JsonPath.read(r.getContentAsString(), "$[*].nome");
		assertThat(nomes).containsExactly("Admin de B", "Pessoa de B");
	}

	@Test
	void ca5_empresaSemNinguemNaoTemLinhasNaListaDoAdminDoSistema() throws Exception {
		UUID vazia = BancoComoDono.criarEmpresa(true);
		ClienteDaApi equipe = adminDoSistemaNa(vazia);

		// 050c: o admin Movia vê todos os clientes; o cliente sem ninguém não tem nenhuma linha.
		String lista = chamar(equipe, get("/api/usuarios"), null).getContentAsString();
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.cliente.id == '" + vazia + "')].nome")).isEmpty();
	}

	// --- Cadastro pelo admin da empresa ---

	@Test
	void ca7_ca8_ca19_adminDaEmpresaCadastraComSenhaProvisoriaQueSoApareceUmaVez(CapturedOutput saida)
			throws Exception {
		UUID lessa = BancoComoDono.criarEmpresa("Irmãos Lessa " + sufixo, true);
		pessoa(lessa, "Marcela Bastos", "marcela", "administrador");
		ClienteDaApi marcela = entrar("marcela");

		List<String> empresas = JsonPath.read(chamar(marcela, get("/api/usuarios/empresas"), null).getContentAsString(),
				"$.empresas[*].id");
		assertThat(empresas).containsExactly(lessa.toString());
		assertThat(json(chamar(marcela, get("/api/usuarios/empresas"), null), "$.escolhe")).isEqualTo("false");

		String digitado = " Rafael.Toledo." + sufixo + "@Exemplo.com.br ";
		MockHttpServletResponse r = cadastrar(marcela, " Rafael Toledo ", digitado, lessa.toString(), "trafego");

		assertThat(r.getStatus()).isEqualTo(201);
		String email = "rafael.toledo." + sufixo + "@exemplo.com.br";
		assertThat(json(r, "$.contaNova")).isEqualTo("true");
		assertThat(json(r, "$.nome")).isEqualTo("Rafael Toledo");
		assertThat(json(r, "$.email")).isEqualTo(email);
		assertThat(json(r, "$.acessos[0].nome")).isEqualTo("Irmãos Lessa " + sufixo);
		assertThat(json(r, "$.acessos[0].perfil")).isEqualTo("trafego");
		String senha = json(r, "$.senhaProvisoria");
		assertThat(senha).hasSize(12).matches("[A-Za-z2-9]+").doesNotContain("0", "O", "1", "l", "I")
			.containsPattern("[0-9]").containsPattern("[A-Za-z]");

		assertThat(BancoComoDono.temSenhaProvisoria(BancoComoDono.idDoUsuario(email))).isTrue();

		// Entra com a senha provisória, cria a própria senha (009) e cai direto na empresa, como Tráfego.
		ClienteDaApi rafael = new ClienteDaApi(mvc);
		assertThat(json(rafael.entrar(email, senha, false), "$.criarSenha")).isEqualTo("true");
		MockHttpServletResponse entrada = criarSenha(rafael, "frota2026");
		assertThat(json(entrada, "$.empresa.id")).isEqualTo(lessa.toString());
		assertThat(json(entrada, "$.usuario.nome")).isEqualTo("Rafael Toledo");
		assertThat(json(entrada, "$.perfil.rotulo")).isEqualTo("Tráfego");

		// CA-19: só o hash no banco, marcado como provisória; nada na lista, no histórico nem no log.
		UUID id = BancoComoDono.idDoUsuario(email);
		assertThat(BancoComoDono.hashDaSenha(id)).doesNotContain(senha);
		assertThat(chamar(marcela, get("/api/usuarios"), null).getContentAsString()).doesNotContain(senha)
			.contains("Rafael Toledo");
		assertThat(historicoDe(lessa, id).toString()).doesNotContain(senha);
		assertThat(saida.getOut() + saida.getErr()).doesNotContain(senha);
	}

	@Test
	void ca9_ca11_aApiValidaComAsMensagensDaTelaENaoGravaNada() throws Exception {
		UUID lessa = BancoComoDono.criarEmpresa(true);
		pessoa(lessa, "Marcela Bastos", "marcela", "administrador");
		ClienteDaApi marcela = entrar("marcela");

		MockHttpServletResponse vazio = chamar(marcela, post("/api/usuarios"), "{\"nome\": \"\", \"email\": \"\", \"acessos\": []}");
		assertThat(vazio.getStatus()).isEqualTo(422);
		assertThat(json(vazio, "$.title")).isEqualTo("Corrija os campos marcados para continuar.");
		assertThat(json(vazio, "$.erros.nome")).isEqualTo("Informe o nome");
		assertThat(json(vazio, "$.erros.email")).isEqualTo("Informe o e-mail");
		assertThat(json(vazio, "$.erros.acessos")).isEqualTo("Escolha pelo menos uma empresa");

		assertThat(json(cadastrar(marcela, "Rafael", "rafael@", lessa.toString(), "trafego"), "$.erros.email"))
			.isEqualTo("Informe um e-mail válido.");

		for (String perfil : List.of("motorista", "cliente", "chefe", "")) {
			MockHttpServletResponse r = cadastrar(marcela, "Rafael", email("rafael"), lessa.toString(), perfil);
			assertThat(r.getStatus()).as(perfil).isEqualTo(422);
			assertThat(json(r, "$.erros['acesso." + lessa + "']")).isEqualTo("Escolha pelo menos um perfil");
		}
		assertThat(BancoComoDono.idDoUsuario(email("rafael"))).isNull();

		// Campo de marca de admin do sistema no corpo é ignorado (007, RN-8).
		String comMarca = corpo("Rafael Toledo", email("rafael"), lessa.toString(), "trafego")
			.replace("\"acessos\"", "\"adminSistema\": true, \"admin_sistema\": true, \"acessos\"");
		assertThat(chamar(marcela, post("/api/usuarios"), comMarca).getStatus()).isEqualTo(201);
		assertThat(BancoComoDono.ehAdminDoSistema(BancoComoDono.idDoUsuario(email("rafael")))).isFalse();
	}

	@Test
	void ca10_adminDaEmpresaNaoCadastraEmOutraEmpresaENadaEhGravado() throws Exception {
		UUID lessa = BancoComoDono.criarEmpresa(true);
		UUID vale = BancoComoDono.criarEmpresa(true);
		pessoa(lessa, "Marcela Bastos", "marcela", "administrador");

		MockHttpServletResponse r = cadastrar(entrar("marcela"), "Rafael Toledo", email("rafael"), lessa.toString(),
				"trafego", vale.toString(), "diretor");

		assertThat(r.getStatus()).isEqualTo(403);
		assertThat(json(r, "$.title")).isEqualTo("Você não tem acesso a esta empresa.");
		assertThat(BancoComoDono.idDoUsuario(email("rafael"))).isNull();
	}

	// --- Cadastro pelo admin do sistema ---

	@Test
	void ca12_ca22_adminDoSistemaCadastraEmVariasEmpresasComHistoricoEmCadaUma() throws Exception {
		UUID lessa = BancoComoDono.criarEmpresa("Irmãos Lessa " + sufixo, true);
		UUID vale = BancoComoDono.criarEmpresa("Expresso Vale Sereno " + sufixo, true);
		UUID ipe = BancoComoDono.criarEmpresa("Viação Ipê Dourado " + sufixo, true);
		UUID fora = BancoComoDono.criarEmpresa(true);
		ClienteDaApi equipe = adminDoSistemaNa(lessa);

		List<String> empresas = JsonPath.read(chamar(equipe, get("/api/usuarios/empresas"), null).getContentAsString(),
				"$.empresas[*].id");
		assertThat(empresas).contains(lessa.toString(), vale.toString(), ipe.toString(), fora.toString());
		assertThat(json(chamar(equipe, get("/api/usuarios/empresas"), null), "$.escolhe")).isEqualTo("true");

		MockHttpServletResponse r = cadastrar(equipe, "Bruna Quintela", email("bruna"), lessa.toString(), "manutencao",
				vale.toString(), "administrador", ipe.toString(), "trafego");

		assertThat(r.getStatus()).isEqualTo(201);
		List<String> nomes = JsonPath.read(r.getContentAsString(), "$.acessos[*].nome");
		assertThat(nomes).containsExactly("Expresso Vale Sereno " + sufixo, "Irmãos Lessa " + sufixo,
				"Viação Ipê Dourado " + sufixo);
		ClienteDaApi bruna = new ClienteDaApi(mvc);
		bruna.entrar(email("bruna"), json(r, "$.senhaProvisoria"), false);
		MockHttpServletResponse entrada = criarSenha(bruna, "frota2026");
		List<String> opcoes = JsonPath.read(entrada.getContentAsString(), "$.empresas[*].id");
		assertThat(opcoes).containsExactlyInAnyOrder(lessa.toString(), vale.toString(), ipe.toString());
		assertThat(json(bruna.escolher(vale), "$.perfil.rotulo")).isEqualTo("Administrador");

		// CA-22: uma entrada em cada empresa marcada, com o autor e a indicação gravada; nada na outra.
		UUID id = BancoComoDono.idDoUsuario(email("bruna"));
		for (UUID empresa : List.of(lessa, vale, ipe)) {
			List<Entrada> entradas = historicoDe(empresa, id).stream()
				.filter(e -> e.operacao() == Operacao.CRIACAO)
				.toList();
			assertThat(entradas).hasSize(1);
			Entrada e = entradas.getFirst();
			assertThat(e.operacao()).isEqualTo(Operacao.CRIACAO);
			assertThat(e.autorNome()).isEqualTo("Equipe Movia");
			assertThat(e.autorAdminDoSistema()).isTrue();
			assertThat(e.detalhe()).containsEntry("conta", "nova").containsEntry("evento", "cadastrou o usuário");
			assertThat(e.alteracoes()).extracting(HistoricoDeRegistros.Alteracao::depois)
				.contains("Bruna Quintela", email("bruna"));
		}
		// A entrada mais recente é "criou a própria senha" (009); a do cadastro é a mais antiga.
		assertThat(historicoDe(lessa, id).getLast().alteracoes()).extracting(HistoricoDeRegistros.Alteracao::depois)
			.contains("manutencao");
		assertThat(historicoDe(fora, id)).isEmpty();
	}

	@Test
	void ca13_semEmpresaOuSemPerfilAApiRecusa() throws Exception {
		UUID lessa = BancoComoDono.criarEmpresa(true);
		UUID rota = BancoComoDono.criarEmpresa(true);
		ClienteDaApi equipe = adminDoSistemaNa(lessa);

		assertThat(json(cadastrar(equipe, "Bruna", email("bruna")), "$.erros.acessos"))
			.isEqualTo("Escolha pelo menos uma empresa");
		MockHttpServletResponse semPerfil = chamar(equipe, post("/api/usuarios"), """
				{"nome": "Bruna", "email": "%s", "acessos": [{"empresaId": "%s"}]}""".formatted(email("bruna"), rota));
		assertThat(json(semPerfil, "$.erros['acesso." + rota + "']")).isEqualTo("Escolha pelo menos um perfil");
	}

	@Test
	void ca14_empresaInativaRecusaTudo() throws Exception {
		UUID lessa = BancoComoDono.criarEmpresa(true);
		UUID inativa = BancoComoDono.criarEmpresa(false);
		ClienteDaApi equipe = adminDoSistemaNa(lessa);

		MockHttpServletResponse r = cadastrar(equipe, "Bruna", email("bruna"), lessa.toString(), "trafego",
				inativa.toString(), "diretor");

		assertThat(r.getStatus()).isEqualTo(403);
		assertThat(json(r, "$.title")).isEqualTo("Você não tem acesso a esta empresa.");
		assertThat(BancoComoDono.idDoUsuario(email("bruna"))).isNull();
	}

	// --- E-mail que já tem conta ---

	@Test
	void ca15_ca18_ca22_contaExistenteGanhaOAcessoSemRevelarAsOutrasEmpresas() throws Exception {
		UUID lessa = BancoComoDono.criarEmpresa("Irmãos Lessa " + sufixo, true);
		UUID vale = BancoComoDono.criarEmpresa("Expresso Vale Sereno " + sufixo, true);
		UUID patricia = pessoa(lessa, "Patrícia Moura", "patricia", "administrativo");
		ClienteDaApi equipe = adminDoSistemaNa(vale);

		MockHttpServletResponse r = cadastrar(equipe, "Patricia M.", email("patricia").toUpperCase(), vale.toString(),
				"administrativo");

		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(json(r, "$.contaNova")).isEqualTo("false");
		assertThat(json(r, "$.senhaProvisoria")).isNull();
		assertThat(json(r, "$.nome")).isEqualTo("Patrícia Moura");
		assertThat(r.getContentAsString()).doesNotContain("Irmãos Lessa");
		List<String> nomes = JsonPath.read(chamar(equipe, get("/api/usuarios"), null).getContentAsString(),
				"$[?(@.cliente.id == '" + vale + "')].nome");
		assertThat(nomes).containsExactly("Patrícia Moura");
		assertThat(BancoComoDono.temSenhaProvisoria(patricia)).isFalse();
		assertThat(historicoDe(vale, patricia).getFirst().detalhe()).containsEntry("conta", "existente")
			.containsEntry("evento", "deu acesso a um usuário que já tinha conta")
			.containsEntry("perfil", "administrativo");
		assertThat(historicoDe(lessa, patricia)).isEmpty();

		// Continua entrando com a senha que já usava e passa a escolher entre as duas.
		MockHttpServletResponse entrada = new ClienteDaApi(mvc).entrar(email("patricia"), SENHA, false);
		List<String> opcoes = JsonPath.read(entrada.getContentAsString(), "$.empresas[*].id");
		assertThat(opcoes).containsExactlyInAnyOrder(lessa.toString(), vale.toString());

		// CA-18: um admin da empresa de uma terceira empresa dá acesso, sem saber das outras duas.
		UUID ipe = BancoComoDono.criarEmpresa("Viação Ipê Dourado " + sufixo, true);
		pessoa(ipe, "Admin do Ipê", "admin.ipe", "administrador");
		ClienteDaApi adminIpe = entrar("admin.ipe");
		MockHttpServletResponse terceira = cadastrar(adminIpe, "Patrícia", email("patricia"), ipe.toString(), "trafego");
		assertThat(terceira.getStatus()).isEqualTo(201);
		String lista = chamar(adminIpe, get("/api/usuarios"), null).getContentAsString();
		for (String texto : List.of(terceira.getContentAsString(), lista)) {
			assertThat(texto).doesNotContain("Irmãos Lessa").doesNotContain("Expresso Vale Sereno")
				.doesNotContain(lessa.toString()).doesNotContain(vale.toString());
		}
		List<String> perfisNoIpe = JsonPath.read(lista, "$[?(@.nome == 'Patrícia Moura')].perfil");
		assertThat(perfisNoIpe).containsExactly("trafego");

		// E a Marcela, na Irmãos Lessa, vê a Patrícia só como Administrativo, sem as outras duas.
		pessoa(lessa, "Marcela Bastos", "marcela", "administrador");
		String daLessa = chamar(entrar("marcela"), get("/api/usuarios"), null).getContentAsString();
		List<String> perfisNaLessa = JsonPath.read(daLessa, "$[?(@.nome == 'Patrícia Moura')].perfil");
		assertThat(perfisNaLessa).containsExactly("administrativo");
		assertThat(daLessa).doesNotContain("Expresso Vale Sereno").doesNotContain("Viação Ipê Dourado")
			.doesNotContain(vale.toString()).doesNotContain(ipe.toString());
	}

	@Test
	void ca16_emailQueJaTemAcessoAEmpresaEhRecusado() throws Exception {
		UUID lessa = BancoComoDono.criarEmpresa("Irmãos Lessa " + sufixo, true);
		pessoa(lessa, "Marcela Bastos", "marcela", "administrador");
		UUID julio = pessoa(lessa, "Júlio Ramos", "julio", "trafego");

		MockHttpServletResponse r = cadastrar(entrar("marcela"), "Júlio", " " + email("julio").toUpperCase() + " ",
				lessa.toString(), "diretor");

		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(json(r, "$.erros['acesso." + lessa + "']")).isEqualTo("Este e-mail já tem acesso à Irmãos Lessa " + sufixo + ".");
		assertThat(BancoComoDono.vinculosDe(julio)).containsExactly(lessa + ":trafego:true");
	}

	@Test
	void ca17_contaDesativadaEhRecusada() throws Exception {
		UUID lessa = BancoComoDono.criarEmpresa(true);
		pessoa(lessa, "Marcela Bastos", "marcela", "administrador");
		UUID desativada = BancoComoDono.criarUsuario("Conta Desativada", email("desativada"), SENHA, false);

		MockHttpServletResponse r = cadastrar(entrar("marcela"), "Conta", email("desativada"), lessa.toString(),
				"diretor");

		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(json(r, "$.erros.email")).isEqualTo("Este e-mail é de uma conta desativada. Fale com o suporte Movia.");
		assertThat(BancoComoDono.vinculosDe(desativada)).isEmpty();
	}

}
