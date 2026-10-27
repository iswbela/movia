package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.text.Collator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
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

/** Admin do sistema: marca global, todas as empresas ativas, rótulos e histórico (demanda 007). */
@AutoConfigureMockMvc
class AdminDoSistemaTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	static final String NOVO = """
			{"prefixo": "1019", "placa": "RTA4C21", "tipo": "micro", "modelo": "Volare W9 Fly", "carroceria": "",
			 "ano": 2025, "lugares": 30, "kmAtual": null, "arCondicionado": true, "acessibilidade": false}""";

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

	UUID adminDoSistema(String nome) {
		UUID id = BancoComoDono.criarUsuario(nome, email(nome.toLowerCase().replace(' ', '.')), SENHA, true);
		BancoComoDono.marcarAdminDoSistema(id, true);
		return id;
	}

	ClienteDaApi entrarNa(UUID empresa, String nome) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email(nome.toLowerCase().replace(' ', '.')), SENHA, false);
		MockHttpServletResponse r = api.escolher(empresa);
		assertThat(r.getStatus()).isEqualTo(200);
		return api;
	}

	ClienteDaApi entrarComVinculo(UUID empresa, String perfil, String nome) throws Exception {
		UUID usuario = BancoComoDono.criarUsuario(nome, email(perfil), SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email(perfil), SENHA, false);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo) throws Exception {
		req = api.comSessao(req).with(csrf());
		if (corpo != null) {
			req = req.contentType(MediaType.APPLICATION_JSON).content(corpo);
		}
		return mvc.perform(req).andReturn().getResponse();
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object v = JsonPath.read(r.getContentAsString(), caminho);
		return v == null ? null : v.toString();
	}

	static String edicaoDoKm(int versao, int km) {
		return """
				{"versao": %d, "placa": "RTA4C21", "tipo": "micro", "modelo": "Volare W9 Fly", "carroceria": "",
				 "ano": 2025, "lugares": 30, "kmAtual": %d, "arCondicionado": true, "acessibilidade": false}"""
			.formatted(versao, km);
	}

	List<Entrada> acessos(UUID empresa, UUID usuario) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("acesso", usuario, 0, 50).itens()));
	}

	// --- Entrada ---

	@Test
	void ca1_ca2_listaTodasAsEmpresasAtivasEmOrdemEEntraNumaEmpresaSemVinculo() throws Exception {
		UUID h = BancoComoDono.criarEmpresa("Hortênsia Turismo " + sufixo, true);
		UUID i = BancoComoDono.criarEmpresa("Ipanema Inativa " + sufixo, false);
		adminDoSistema("Equipe Movia");
		ClienteDaApi api = new ClienteDaApi(mvc);

		MockHttpServletResponse entrada = api.entrar(email("equipe.movia"), SENHA, false);

		assertThat(entrada.getStatus()).isEqualTo(200);
		assertThat(json(entrada, "$.empresa")).isNull();
		List<String> ids = JsonPath.read(entrada.getContentAsString(), "$.empresas[*].id");
		List<String> nomes = JsonPath.read(entrada.getContentAsString(), "$.empresas[*].nome");
		assertThat(ids).contains(h.toString()).doesNotContain(i.toString());
		// Ordem do banco (collation do Postgres), que ignora maiúsculas e acentos no primeiro nível: "Irmãos Lessa
		// fde73dfd" vem antes de "Irmãos Lessa Transportes", ao contrário da ordem natural das strings em Java.
		Collator alfabetica = Collator.getInstance(Locale.of("pt", "BR"));
		alfabetica.setStrength(Collator.PRIMARY);
		assertThat(nomes).isSortedAccordingTo(alfabetica::compare);

		MockHttpServletResponse escolha = api.escolher(h);
		assertThat(escolha.getStatus()).isEqualTo(200);
		assertThat(json(escolha, "$.empresa.id")).isEqualTo(h.toString());
		assertThat(json(escolha, "$.perfil.codigo")).isEqualTo("administrador");
		assertThat(json(escolha, "$.perfil.rotulo")).isEqualTo("Admin do sistema");

		// RLS: o ônibus cadastrado em H é o único que a sessão vê.
		assertThat(chamar(api, post("/api/onibus"), NOVO).getStatus()).isEqualTo(201);
		List<String> prefixos = JsonPath.read(chamar(api, get("/api/onibus"), null).getContentAsString(), "$[*].prefixo");
		assertThat(prefixos).containsExactly("1019");
	}

	@Test
	void ca3_empresaInativaNaoPodeSerEscolhida() throws Exception {
		UUID inativa = BancoComoDono.criarEmpresa(false);
		BancoComoDono.criarEmpresa(true);
		adminDoSistema("Equipe Movia");
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email("equipe.movia"), SENHA, false);

		MockHttpServletResponse r = api.escolher(inativa);

		assertThat(r.getStatus()).isEqualTo(403);
		assertThat(r.getContentType()).contains("application/problem+json");
		assertThat(json(r, "$.title")).isEqualTo("Você não tem acesso a esta empresa.");
		assertThat(json(api.sessao(), "$.empresa")).isNull();
	}

	@Test
	void ca5_marcaValeMaisQueVinculo() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID usuario = adminDoSistema("Suporte Movia");
		BancoComoDono.vincular(a, usuario, "trafego", true);

		ClienteDaApi api = entrarNa(a, "Suporte Movia");

		MockHttpServletResponse sessao = api.sessao();
		assertThat(json(sessao, "$.perfil.codigo")).isEqualTo("administrador");
		assertThat(json(sessao, "$.perfil.rotulo")).isEqualTo("Admin do sistema");
	}

	@Test
	void ca6_semMarcaNemVinculoContinuaSemAcesso_eAdminInativoNaoEntra() throws Exception {
		BancoComoDono.criarEmpresa(true);
		BancoComoDono.criarUsuario("Sem acesso", email("sem.acesso"), SENHA, true);
		UUID inativo = BancoComoDono.criarUsuario("Admin inativo", email("admin.inativo"), SENHA, false);
		BancoComoDono.marcarAdminDoSistema(inativo, true);

		MockHttpServletResponse semAcesso = new ClienteDaApi(mvc).entrar(email("sem.acesso"), SENHA, false);
		assertThat(semAcesso.getStatus()).isEqualTo(403);
		assertThat(json(semAcesso, "$.title")).isEqualTo("Sua conta não tem acesso a nenhuma empresa.");

		MockHttpServletResponse adminInativo = new ClienteDaApi(mvc).entrar(email("admin.inativo"), SENHA, false);
		MockHttpServletResponse senhaErrada = new ClienteDaApi(mvc).entrar(email("sem.acesso"), "Outra-senha-9", false);
		assertThat(adminInativo.getStatus()).isEqualTo(401);
		assertThat(json(adminInativo, "$.title")).isEqualTo(json(senhaErrada, "$.title"));
		assertThat(json(adminInativo, "$.detail")).isEqualTo(json(senhaErrada, "$.detail"));
	}

	// --- Permissões e isolamento ---

	@Test
	void ca7_ca13_mesmasPermissoesDoAdminDaEmpresaEIndicacaoNoHistorico() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		adminDoSistema("Equipe Movia");
		ClienteDaApi equipe = entrarNa(empresa, "Equipe Movia");
		ClienteDaApi marcela = entrarComVinculo(empresa, "administrador", "Marcela Bastos");

		MockHttpServletResponse criado = chamar(equipe, post("/api/onibus"), NOVO);
		assertThat(criado.getStatus()).isEqualTo(201);
		String id = json(criado, "$.id");
		assertThat(chamar(equipe, put("/api/onibus/" + id), edicaoDoKm(0, 1_200)).getStatus()).isEqualTo(200);
		assertThat(chamar(marcela, put("/api/onibus/" + id), edicaoDoKm(1, 1_500)).getStatus()).isEqualTo(200);
		assertThat(chamar(equipe, post("/api/onibus/" + id + "/desativar"), "{\"motivo\": \"sucata\"}").getStatus())
			.isEqualTo(200);
		assertThat(chamar(equipe, post("/api/onibus/" + id + "/reativar"), null).getStatus()).isEqualTo(204);

		MockHttpServletResponse pagina = chamar(marcela, get("/api/onibus/" + id + "/historico"), null);
		List<String> autores = JsonPath.read(pagina.getContentAsString(), "$.itens[*].autorNome");
		List<Boolean> admins = JsonPath.read(pagina.getContentAsString(), "$.itens[*].autorAdminDoSistema");
		// Do mais novo: reativação, desativação, km da Marcela, km da equipe, criação.
		assertThat(autores).containsExactly("Equipe Movia", "Equipe Movia", "Marcela Bastos", "Equipe Movia",
				"Equipe Movia");
		assertThat(admins).containsExactly(true, true, false, true, true);
	}

	@Test
	void ca8_naEmpresaEscolhidaNadaDeOutraEmpresaAparece() throws Exception {
		UUID lessa = BancoComoDono.criarEmpresa(true);
		UUID vale = BancoComoDono.criarEmpresa(true);
		ClienteDaApi adminDaLessa = entrarComVinculo(lessa, "administrador", "Admin da Lessa");
		String daLessa = json(chamar(adminDaLessa, post("/api/onibus"), NOVO), "$.id");
		adminDoSistema("Equipe Movia");
		ClienteDaApi equipe = entrarNa(vale, "Equipe Movia");

		assertThat(chamar(equipe, get("/api/onibus/" + daLessa), null).getStatus()).isEqualTo(404);
		assertThat(chamar(equipe, put("/api/onibus/" + daLessa), edicaoDoKm(0, 9)).getStatus()).isEqualTo(404);
		assertThat(chamar(equipe, get("/api/onibus/" + daLessa + "/historico"), null).getStatus()).isEqualTo(404);
		MockHttpServletResponse lista = chamar(equipe,
				get("/api/onibus").param("empresaId", lessa.toString()).header("X-Empresa", lessa.toString()), null);
		assertThat(lista.getContentAsString()).isEqualTo("[]");
	}

	/**
	 * Desde a 046, a marca é dada e retirada pela tela dos admins do sistema, só por quem já tem a marca: o admin
	 * da empresa recebe 403 nessas rotas, e um campo de marca no corpo de outra rota continua ignorado.
	 */
	@Test
	void ca9_soOAdminDoSistemaDaOuRetiraAMarca_eCampoDeMarcaNoCorpoEhIgnorado() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID marcela = BancoComoDono.criarUsuario("Marcela Bastos", email("marcela"), SENHA, true);
		BancoComoDono.vincular(empresa, marcela, "administrador", true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email("marcela"), SENHA, false);

		MockHttpServletResponse docs = chamar(api, get("/v3/api-docs"), null);
		assertThat(docs.getStatus()).isEqualTo(200);
		Map<String, Object> rotas = JsonPath.read(docs.getContentAsString(), "$.paths");
		assertThat(rotas.keySet().stream().filter(r -> r.toLowerCase().matches(".*(admin|marca|sistema).*")))
			.allMatch(r -> r.startsWith("/api/plataforma/admins"));
		assertThat(docs.getContentAsString()).doesNotContainIgnoringCase("adminSistema")
			.doesNotContainIgnoringCase("admin_sistema");
		assertThat(chamar(api, get("/api/plataforma/admins"), null).getStatus()).isEqualTo(403);
		assertThat(chamar(api, post("/api/plataforma/admins"),
				"{\"nome\": \"Marcela Bastos\", \"email\": \"%s\"}".formatted(email("marcela"))).getStatus())
			.isEqualTo(403);
		assertThat(chamar(api, post("/api/plataforma/admins/" + marcela + "/retirar"), null).getStatus()).isEqualTo(403);

		String comMarca = NOVO.replace("\"acessibilidade\": false}",
				"\"acessibilidade\": false, \"adminSistema\": true, \"admin_sistema\": true, \"adminDoSistema\": true}");
		assertThat(chamar(api, post("/api/onibus"), comMarca).getStatus()).isEqualTo(201);
		ClienteDaApi deNovo = new ClienteDaApi(mvc);
		MockHttpServletResponse entrada = deNovo.entrar(email("marcela"), SENHA, false);
		assertThat(json(entrada, "$.perfil.rotulo")).isEqualTo("Admin da empresa");
		assertThat(BancoComoDono.ehAdminDoSistema(marcela)).isFalse();
	}

	// --- Rótulos e "sem permissão" ---

	@Test
	void ca10_rotulosDoTopo() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		adminDoSistema("Equipe Movia");

		assertThat(json(entrarComVinculo(empresa, "administrador", "Marcela Bastos").sessao(), "$.perfil.rotulo"))
			.isEqualTo("Admin da empresa");
		assertThat(json(entrarComVinculo(empresa, "diretor", "Sr. Lessa").sessao(), "$.perfil.rotulo"))
			.isEqualTo("Diretor");
		assertThat(json(entrarNa(empresa, "Equipe Movia").sessao(), "$.perfil.rotulo")).isEqualTo("Admin do sistema");
	}

	@Test
	void ca11_adminDoSistemaNuncaApareceComoContato() throws Exception {
		UUID semDiretor = BancoComoDono.criarEmpresa(true);
		entrarComVinculo(semDiretor, "administrador", "Admin da empresa");
		adminDoSistema("Equipe Movia");
		entrarNa(semDiretor, "Equipe Movia");

		MockHttpServletResponse cliente = entrarComVinculo(semDiretor, "cliente", "Cliente").sessao();

		assertThat(json(cliente, "$.perfil.acessaGestao")).isEqualTo("false");
		assertThat(cliente.getContentAsString()).doesNotContain("contato").doesNotContain("Equipe Movia");
	}

	// --- Auditoria ---

	@Test
	void ca12_acessosFicamSoNaEmpresaAcessadaComAIndicacao() throws Exception {
		UUID escolhida = BancoComoDono.criarEmpresa(true);
		UUID outra = BancoComoDono.criarEmpresa(true);
		UUID equipe = adminDoSistema("Equipe Movia");

		ClienteDaApi api = entrarNa(escolhida, "Equipe Movia");
		api.sair();

		List<Entrada> entradas = acessos(escolhida, equipe);
		assertThat(entradas).extracting(Entrada::operacao).containsExactly(Operacao.SAIDA, Operacao.ESCOLHA_EMPRESA);
		assertThat(entradas).allSatisfy(e -> {
			assertThat(e.autorAdminDoSistema()).isTrue();
			assertThat(e.detalhe()).containsEntry("perfil", "administrador");
		});
		assertThat(acessos(outra, equipe)).isEmpty();
	}

}
