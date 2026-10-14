package br.com.movia.configuracoes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.documentos.ArquivosDaEmpresa;
import br.com.movia.documentos.FaixasDosPrazos;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.manutencao.LimitesDaPreventiva;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/**
 * Demanda 035 com empresas criadas no teste: nome e telefone (CA-2), logo (CA-4), perfis (CA-7), isolamento
 * (CA-8), concorrência e "sem mudança" (CA-9). Os números da massa (CA-1, CA-5 a CA-7) estão em
 * {@link ConfiguracoesComOSeedTest}.
 */
@AutoConfigureMockMvc
class ConfiguracoesApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	ArquivosDaEmpresa arquivos;

	@Autowired
	FaixasDosPrazos faixas;

	@Autowired
	LimitesDaPreventiva limites;

	String sufixo;

	UUID empresa;

	@BeforeEach
	void preparar() {
		sufixo = UUID.randomUUID().toString().substring(0, 8);
		empresa = BancoComoDono.criarEmpresa("Irmãos Lessa", true);
	}

	// --- CA-2: nome e telefone ---

	@Test
	void ca2_nomeETelefone_mudamNaSessaoENoHistorico_eOsInvalidosSaoRecusadosSemGravar() throws Exception {
		ClienteDaApi marcela = pessoa(empresa, "Marcela Bastos", "marcela", "administrador");
		String antes = ler(marcela);
		assertThat(JsonPath.<String>read(antes, "$.empresa.nome")).isEqualTo("Irmãos Lessa");
		assertThat(JsonPath.<Object>read(antes, "$.empresa.telefone")).isNull();

		MockHttpServletResponse r = salvarEmpresa(marcela, "  Irmãos Lessa Transportes ", "(31) 3333-4444", "manter",
				0, null);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.empresa.nome")).isEqualTo("Irmãos Lessa Transportes");
		assertThat(json(r, "$.empresa.telefone")).isEqualTo("3133334444");
		assertThat(json(r, "$.empresa.versao")).isEqualTo("1");
		// O menu lê o nome vigente da sessão.
		assertThat(JsonPath.<String>read(marcela.sessao().getContentAsString(StandardCharsets.UTF_8),
				"$.empresa.nome")).isEqualTo("Irmãos Lessa Transportes");

		String historico = historico(marcela, 0);
		assertThat(JsonPath.<String>read(historico, "$.itens[0].autor")).isEqualTo("Marcela Bastos");
		assertThat(JsonPath.<String>read(historico, "$.itens[0].quando")).isNotBlank();
		assertThat(JsonPath.<List<String>>read(historico, "$.itens[0].linhas")).containsExactly(
				"Nome: Irmãos Lessa → Irmãos Lessa Transportes", "Telefone: — → (31) 3333-4444");

		// Recusas, com as mensagens da RN-3 e da RN-4, sem gravar nada.
		assertThat(erro(salvarEmpresa(marcela, "  ", "", "manter", 1, null), "nome"))
			.isEqualTo("Informe o nome da empresa.");
		assertThat(erro(salvarEmpresa(marcela, "x".repeat(121), "", "manter", 1, null), "nome"))
			.isEqualTo("Use até 120 caracteres.");
		assertThat(erro(salvarEmpresa(marcela, "Irmãos Lessa", "(31) 3333-444", "manter", 1, null), "telefone"))
			.isEqualTo("Informe o telefone com DDD.");
		String depois = ler(marcela);
		assertThat(JsonPath.<String>read(depois, "$.empresa.nome")).isEqualTo("Irmãos Lessa Transportes");
		assertThat(JsonPath.<String>read(depois, "$.empresa.telefone")).isEqualTo("3133334444");
		assertThat(JsonPath.<List<Object>>read(historico(marcela, 0), "$.itens")).hasSize(1);
	}

	// --- CA-4: logo ---

	@Test
	void ca4_logo_enviaRecusaERemove_eOArquivoAnteriorContinuaNoStorage() throws Exception {
		ClienteDaApi marcela = pessoa(empresa, "Marcela Bastos", "marcela", "administrador");
		ClienteDaApi julio = pessoa(empresa, "Júlio Ramos", "julio", "trafego");
		byte[] png = png(200 * 1024);

		MockHttpServletResponse r = salvarEmpresa(marcela, "Irmãos Lessa", "", "trocar", 0,
				new MockMultipartFile("arquivo", "logo.png", "image/png", png));
		assertThat(r.getStatus()).isEqualTo(200);
		String logo = json(r, "$.empresa.logo");
		assertThat(logo).isNotBlank();
		// O menu de quem está na mesma empresa, qualquer perfil da gestão, mostra o logo.
		assertThat(JsonPath.<String>read(julio.sessao().getContentAsString(), "$.logo")).isEqualTo(logo);
		MockHttpServletResponse imagem = mvc.perform(julio.comSessao(get("/api/configuracoes/logo"))).andReturn()
			.getResponse();
		assertThat(imagem.getStatus()).isEqualTo(200);
		assertThat(imagem.getContentType()).isEqualTo("image/png");
		assertThat(imagem.getContentAsByteArray()).isEqualTo(png);
		assertThat(imagem.getHeader("Cache-Control")).contains("private");
		assertThat(imagem.getHeader("X-Content-Type-Options")).isEqualTo("nosniff");
		assertThat(JsonPath.<List<String>>read(historico(marcela, 0), "$.itens[0].linhas"))
			.containsExactly("Logo: enviado");

		// SVG, PDF renomeado e JPG de 1,5 MB: recusados, nada muda.
		byte[] svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>".getBytes(StandardCharsets.UTF_8);
		byte[] pdf = "%PDF-1.4 logo".getBytes(StandardCharsets.US_ASCII);
		byte[] jpgGrande = jpg(1536 * 1024);
		for (MockMultipartFile ruim : List.of(new MockMultipartFile("arquivo", "logo.svg", "image/svg+xml", svg),
				new MockMultipartFile("arquivo", "logo.png", "image/png", pdf),
				new MockMultipartFile("arquivo", "logo.jpg", "image/jpeg", jpgGrande))) {
			assertThat(erro(salvarEmpresa(marcela, "Irmãos Lessa", "", "trocar", 1, ruim), "logo"))
				.as(ruim.getOriginalFilename())
				.isEqualTo("Envie uma imagem PNG ou JPG de até 1 MB.");
		}
		assertThat(JsonPath.<String>read(ler(marcela), "$.empresa.logo")).isEqualTo(logo);

		// Remover: o menu volta ao selo, o histórico registra, o arquivo continua no storage.
		r = salvarEmpresa(marcela, "Irmãos Lessa", "", "remover", 1, null);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<Object>read(r.getContentAsString(), "$.empresa.logo")).isNull();
		assertThat(JsonPath.<Object>read(julio.sessao().getContentAsString(), "$.logo")).isNull();
		assertThat(mvc.perform(julio.comSessao(get("/api/configuracoes/logo"))).andReturn().getResponse().getStatus())
			.isEqualTo(404);
		assertThat(JsonPath.<List<String>>read(historico(marcela, 0), "$.itens[0].linhas"))
			.containsExactly("Logo: removido");
		String chave = EmpresaContexto.executarComo(empresa, () -> transacao
			.execute(s -> jdbc.sql("select chave from movia.empresa_logo").query(String.class).single()));
		assertThat(chave).startsWith(empresa + "/logo/").doesNotContain("logo.png");
		assertThat(EmpresaContexto.executarComo(empresa, () -> arquivos.ler(chave))).isEqualTo(png);

		// Trocar um logo por outro: "Logo: trocado".
		salvarEmpresa(marcela, "Irmãos Lessa", "", "trocar", 2, new MockMultipartFile("arquivo", "a.jpg", "image/jpeg", jpg(1000)));
		salvarEmpresa(marcela, "Irmãos Lessa", "", "trocar", 3, new MockMultipartFile("arquivo", "b.png", "image/png", png(1000)));
		assertThat(JsonPath.<List<String>>read(historico(marcela, 0), "$.itens[*].linhas[0]")).startsWith("Logo: trocado",
				"Logo: enviado");
	}

	// --- CA-7: perfis ---

	@Test
	void ca7_soOAdministradorLeEGrava_osOutrosRecebem403_eOLogoSaiParaAGestao() throws Exception {
		ClienteDaApi marcela = pessoa(empresa, "Marcela Bastos", "marcela", "administrador");
		salvarEmpresa(marcela, "Irmãos Lessa", "", "trocar", 0, new MockMultipartFile("arquivo", "l.png", "image/png", png(500)));
		for (String perfil : List.of("diretor", "administrativo", "trafego", "manutencao", "cliente", "motorista")) {
			ClienteDaApi api = pessoa(empresa, "Pessoa " + perfil, perfil, perfil);
			assertThat(chamar(api, get("/api/configuracoes"), null).getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, get("/api/configuracoes/historico"), null).getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, put("/api/configuracoes/prazos"), "{\"criticoDias\": 7, \"atencaoDias\": 20, \"versao\": 0}")
				.getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, put("/api/configuracoes/preventiva"), "{\"km\": 500, \"dias\": 10, \"versao\": 0}")
				.getStatus()).as(perfil).isEqualTo(403);
			assertThat(salvarEmpresa(api, "Outro nome", "", "manter", 1, null).getStatus()).as(perfil).isEqualTo(403);
			int logo = chamar(api, get("/api/configuracoes/logo"), null).getStatus();
			// O logo do menu: toda a gestão vê; cliente e motorista não entram na gestão.
			assertThat(logo).as(perfil).isEqualTo(List.of("cliente", "motorista").contains(perfil) ? 403 : 200);
		}
		assertThat(JsonPath.<String>read(ler(marcela), "$.empresa.nome")).isEqualTo("Irmãos Lessa");
		assertThat(faixasDe(empresa).versao()).isZero();
	}

	@Test
	void ca7_adminDoSistemaMudaOTelefone_eOHistoricoMostraEquipeMovia() throws Exception {
		UUID id = BancoComoDono.criarUsuario("Fulano da Equipe", email("equipe"), SENHA, true);
		BancoComoDono.marcarAdminDoSistema(id, true);
		ClienteDaApi equipe = entrar("equipe");
		assertThat(equipe.escolher(empresa).getStatus()).isEqualTo(200);

		assertThat(salvarEmpresa(equipe, "Irmãos Lessa", "31999990000", "manter", 0, null).getStatus()).isEqualTo(200);
		String historico = historico(equipe, 0);
		assertThat(JsonPath.<String>read(historico, "$.itens[0].autor")).isEqualTo("Equipe Movia");
		assertThat(JsonPath.<List<String>>read(historico, "$.itens[0].linhas"))
			.containsExactly("Telefone: — → (31) 99999-0000");
	}

	// --- CA-8: isolamento ---

	@Test
	void ca8_oAdministradorDeBMudaTudo_eNadaMudaEmA() throws Exception {
		UUID b = BancoComoDono.criarEmpresa("Empresa B", true);
		ClienteDaApi adminA = pessoa(empresa, "Admin A", "admina", "administrador");
		salvarEmpresa(adminA, "Irmãos Lessa", "3133334444", "trocar", 0,
				new MockMultipartFile("arquivo", "a.png", "image/png", png(300)));
		byte[] logoDeA = mvc.perform(adminA.comSessao(get("/api/configuracoes/logo"))).andReturn().getResponse()
			.getContentAsByteArray();
		ClienteDaApi adminB = pessoa(b, "Admin B", "adminb", "administrador");

		// O corpo com o id de A é ignorado: vale a empresa da sessão.
		MockHttpServletResponse r = chamar(adminB, put("/api/configuracoes/prazos"),
				"{\"empresaId\": \"%s\", \"criticoDias\": 7, \"atencaoDias\": 20, \"versao\": 0}".formatted(empresa));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(chamar(adminB, put("/api/configuracoes/preventiva"),
				"{\"empresaId\": \"%s\", \"km\": 400, \"dias\": 10, \"versao\": 0}".formatted(empresa)).getStatus())
			.isEqualTo(200);
		assertThat(salvarEmpresa(adminB, "Empresa B Nova", "1144445555", "trocar", 0,
				new MockMultipartFile("arquivo", "b.png", "image/png", png(400))).getStatus()).isEqualTo(200);

		String deA = ler(adminA);
		assertThat(JsonPath.<String>read(deA, "$.empresa.nome")).isEqualTo("Irmãos Lessa");
		assertThat(JsonPath.<String>read(deA, "$.empresa.telefone")).isEqualTo("3133334444");
		assertThat(JsonPath.<Integer>read(deA, "$.prazos.criticoDias")).isEqualTo(15);
		assertThat(JsonPath.<Integer>read(deA, "$.prazos.atencaoDias")).isEqualTo(30);
		assertThat(JsonPath.<Integer>read(deA, "$.preventiva.km")).isEqualTo(1000);
		assertThat(JsonPath.<Integer>read(deA, "$.preventiva.dias")).isEqualTo(15);
		assertThat(faixasDe(empresa)).isEqualTo(new FaixasDosPrazos.Faixas(15, 30, 0));
		assertThat(EmpresaContexto.<LimitesDaPreventiva.Limites>executarComo(empresa, () -> transacao.execute(s -> limites.ler())))
			.isEqualTo(new LimitesDaPreventiva.Limites(1000, 15, 0));
		// Os alertas de A continuam com as faixas dela.
		String alertas = chamar(adminA, get("/api/alertas"), null).getContentAsString();
		assertThat(JsonPath.<Integer>read(alertas, "$.criticoDias")).isEqualTo(15);
		// A rota do logo, na sessão de A, devolve o de A.
		assertThat(mvc.perform(adminA.comSessao(get("/api/configuracoes/logo"))).andReturn().getResponse()
			.getContentAsByteArray()).isEqualTo(logoDeA);
		// O histórico de A não tem as entradas de B.
		assertThat(JsonPath.<List<String>>read(historico(adminA, 0), "$.itens[*].autor")).containsOnly("Admin A");
		assertThat(JsonPath.<String>read(ler(adminB), "$.empresa.nome")).isEqualTo("Empresa B Nova");
	}

	// --- CA-9: concorrência e sem mudança ---

	@Test
	void ca9_quemSalvaDepoisComATelaVelhaRecebe409_masSalvaOutraSecao_eSemMudancaNadaGrava() throws Exception {
		ClienteDaApi primeira = pessoa(empresa, "Marcela Bastos", "marcela", "administrador");
		ClienteDaApi segunda = pessoa(empresa, "Outra Admin", "outra", "administrador");
		int versao = JsonPath.read(ler(segunda), "$.prazos.versao");

		assertThat(chamar(primeira, put("/api/configuracoes/prazos"),
				"{\"criticoDias\": 7, \"atencaoDias\": 20, \"versao\": %d}".formatted(versao)).getStatus())
			.isEqualTo(200);
		MockHttpServletResponse r = chamar(segunda, put("/api/configuracoes/prazos"),
				"{\"criticoDias\": 10, \"atencaoDias\": 40, \"versao\": %d}".formatted(versao));
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(json(r, "$.title"))
			.isEqualTo("Estas configurações foram alteradas por outra pessoa. Atualize e tente de novo.");
		assertThat(faixasDe(empresa)).isEqualTo(new FaixasDosPrazos.Faixas(7, 20, 1));
		// A seção Dados da empresa continua livre para a segunda.
		assertThat(salvarEmpresa(segunda, "Irmãos Lessa", "3133334444", "manter", 0, null).getStatus()).isEqualTo(200);

		// Sem mudança, pela API: nada é gravado e o histórico não ganha linha.
		long entradas = JsonPath.<List<Object>>read(historico(primeira, 0), "$.itens").size();
		assertThat(chamar(primeira, put("/api/configuracoes/prazos"), "{\"criticoDias\": 7, \"atencaoDias\": 20, \"versao\": 1}")
			.getStatus()).isEqualTo(200);
		assertThat(chamar(primeira, put("/api/configuracoes/preventiva"), "{\"km\": 1000, \"dias\": 15, \"versao\": 0}")
			.getStatus()).isEqualTo(200);
		assertThat(salvarEmpresa(primeira, "Irmãos Lessa", "(31) 3333-4444", "manter", 1, null).getStatus())
			.isEqualTo(200);
		assertThat(faixasDe(empresa).versao()).isEqualTo(1);
		assertThat(JsonPath.<Integer>read(ler(primeira), "$.empresa.versao")).isEqualTo(1);
		assertThat(JsonPath.<Integer>read(ler(primeira), "$.preventiva.versao")).isZero();
		assertThat(JsonPath.<List<Object>>read(historico(primeira, 0), "$.itens")).hasSize((int) entradas);
	}

	@Test
	void historico_dezPorVez_comVerMaisAntigas() throws Exception {
		ClienteDaApi marcela = pessoa(empresa, "Marcela Bastos", "marcela", "administrador");
		for (int i = 0; i < 11; i++) {
			assertThat(chamar(marcela, put("/api/configuracoes/preventiva"),
					"{\"km\": %d, \"dias\": 15, \"versao\": %d}".formatted(200 + i * 100, i)).getStatus()).isEqualTo(200);
		}
		String primeira = historico(marcela, 0);
		assertThat(JsonPath.<List<Object>>read(primeira, "$.itens")).hasSize(10);
		assertThat(JsonPath.<Boolean>read(primeira, "$.temMais")).isTrue();
		assertThat(JsonPath.<List<String>>read(primeira, "$.itens[0].linhas"))
			.containsExactly("Preventiva próxima: 1.100 → 1.200 km");
		String segunda = historico(marcela, 1);
		assertThat(JsonPath.<List<String>>read(segunda, "$.itens[*].linhas[0]"))
			.containsExactly("Preventiva próxima: 1.000 → 200 km");
		assertThat(JsonPath.<Boolean>read(segunda, "$.temMais")).isFalse();
	}

	// --- apoio ---

	String email(String apelido) {
		return apelido + "." + sufixo + "@exemplo.com.br";
	}

	ClienteDaApi pessoa(UUID empresa, String nome, String apelido, String perfil) throws Exception {
		UUID id = BancoComoDono.criarUsuario(nome, email(apelido), SENHA, true);
		BancoComoDono.vincular(empresa, id, perfil, true);
		return entrar(apelido);
	}

	ClienteDaApi entrar(String apelido) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email(apelido), SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	FaixasDosPrazos.Faixas faixasDe(UUID e) {
		return EmpresaContexto.executarComo(e, () -> transacao.execute(s -> faixas.ler()));
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo) throws Exception {
		req = api.comSessao(req).with(csrf());
		if (corpo != null) {
			req = req.contentType(MediaType.APPLICATION_JSON).content(corpo);
		}
		return mvc.perform(req).andReturn().getResponse();
	}

	String ler(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = chamar(api, get("/api/configuracoes"), null);
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	String historico(ClienteDaApi api, int pagina) throws Exception {
		MockHttpServletResponse r = chamar(api, get("/api/configuracoes/historico").param("pagina", "" + pagina), null);
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	MockHttpServletResponse salvarEmpresa(ClienteDaApi api, String nome, String telefone, String logo, int versao,
			MockMultipartFile arquivo) throws Exception {
		String dados = """
				{"nome": "%s", "telefone": "%s", "logo": "%s", "versao": %d}""".formatted(nome, telefone, logo, versao);
		var req = multipart("/api/configuracoes/empresa")
			.file(new MockMultipartFile("dados", "", MediaType.APPLICATION_JSON_VALUE, dados.getBytes(StandardCharsets.UTF_8)));
		if (arquivo != null) {
			req.file(arquivo);
		}
		return mvc.perform(req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao())).with(csrf())).andReturn().getResponse();
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object v = JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), caminho);
		return v == null ? null : v.toString();
	}

	static String erro(MockHttpServletResponse r, String campo) throws Exception {
		assertThat(r.getStatus()).isEqualTo(422);
		return json(r, "$.erros." + campo);
	}

	/** Um PNG fictício do tamanho dado: a assinatura e bytes de enchimento. */
	static byte[] png(int tamanho) {
		byte[] c = new byte[tamanho];
		Arrays.fill(c, (byte) 7);
		byte[] assinatura = { (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
		System.arraycopy(assinatura, 0, c, 0, assinatura.length);
		return c;
	}

	static byte[] jpg(int tamanho) {
		byte[] c = new byte[tamanho];
		Arrays.fill(c, (byte) 7);
		c[0] = (byte) 0xFF;
		c[1] = (byte) 0xD8;
		c[2] = (byte) 0xFF;
		return c;
	}

}
