package br.com.movia.plataforma.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.documentos.ArquivosDaEmpresa;
import br.com.movia.documentos.FaixasDosPrazos;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/**
 * Clientes do Movia (demanda 046): o admin do sistema cadastra e edita nome, sigla, telefone e logo; os outros
 * perfis recebem 403; cada cliente continua isolado dos outros. Os casos de nome, telefone e logo vieram das
 * Configurações (035, CA-2 e CA-4).
 */
@AutoConfigureMockMvc
class ClientesApiTest extends TesteIntegrado {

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
	HistoricoDeRegistros historico;

	@Autowired
	br.com.movia.empresas.AcessosDaEmpresa acessos;

	String sufixo;

	/** Empresa em que a equipe entra; os clientes cadastrados no teste são outros. */
	UUID casa;

	ClienteDaApi equipe;

	@BeforeEach
	void preparar() throws Exception {
		sufixo = UUID.randomUUID().toString().substring(0, 8);
		casa = BancoComoDono.criarEmpresa("Irmãos Lessa", true);
		UUID id = BancoComoDono.criarUsuario("Fulano da Equipe", email("equipe"), SENHA, true);
		BancoComoDono.marcarAdminDoSistema(id, true);
		equipe = new ClienteDaApi(mvc);
		assertThat(equipe.entrar(email("equipe"), SENHA, false).getStatus()).isEqualTo(200);
		assertThat(equipe.escolher(casa).getStatus()).isEqualTo(200);
	}

	// --- Cadastro ---

	/** 050a, CA-9: o cliente novo nasce com os 7 perfis padrão, e o Administrador tem todas as permissões. */
	@Test
	void ca9_050a_clienteNovoNasceComOsPerfisPadrao() throws Exception {
		MockHttpServletResponse r = cadastrar(equipe, "Viação Serra Azul", siglaLivre(), "", null);
		assertThat(r.getStatus()).isEqualTo(201);
		UUID id = UUID.fromString(json(r, "$.id"));

		List<String> perfis = br.com.movia.empresas.EmpresaContexto.executarComo(id,
				() -> transacao.execute(s -> jdbc.sql("""
						select p.codigo || ':' || p.administrador || ':' || p.acessa_gestao || ':'
						       || (select count(*) from movia.perfil_permissao pp where pp.perfil_id = p.id)
						  from movia.perfil p order by p.ordem""").query(String.class).list()));
		assertThat(perfis).containsExactly("administrador:true:true:0", "diretor:false:true:30",
				"administrativo:false:true:24", "trafego:false:true:20", "manutencao:false:true:9",
				"motorista:false:false:0", "cliente:false:false:0");

		// Uma pessoa com o Administrador neste cliente tem o catálogo inteiro, sem lista própria (RN-6).
		UUID pessoa = BancoComoDono.criarUsuario("Admin Serra", email("admin-serra"), SENHA, true);
		BancoComoDono.vincular(id, pessoa, "administrador", true);
		br.com.movia.empresas.Acesso acesso = br.com.movia.empresas.EmpresaContexto.executarComo(id,
				() -> acessos.daPessoa(pessoa, false));
		assertThat(acesso.administrador()).isTrue();
		// 050e (RN-8 e RN-13): o cliente novo nasce no plano principal (Profissional), e o Administrador tem todas as
		// permissões que o plano libera.
		var foraDoProfissional = java.util.Set.of(br.com.movia.empresas.Funcionalidade.FINANCEIRO,
				br.com.movia.empresas.Funcionalidade.RENTABILIDADE, br.com.movia.empresas.Funcionalidade.FADIGA,
				br.com.movia.empresas.Funcionalidade.PONTO);
		assertThat(acesso.permissoes()).containsExactlyInAnyOrderElementsOf(
				java.util.Arrays.stream(br.com.movia.empresas.Permissao.values())
					.filter(p -> !foraDoProfissional.contains(p.funcionalidade()))
					.map(br.com.movia.empresas.Permissao::codigo)
					.toList());
	}


	@Test
	void cadastra_comNomeSiglaTelefoneELogo_eAEmpresaNasceAtivaComOCatalogoPadrao() throws Exception {
		String sigla = siglaLivre();
		byte[] png = png(2000);
		MockHttpServletResponse r = cadastrar(equipe, " Viação Serra Azul ", sigla.toLowerCase(), "(31) 3333-4444",
				new MockMultipartFile("arquivo", "logo.png", "image/png", png));
		assertThat(r.getStatus()).isEqualTo(201);
		UUID id = UUID.fromString(json(r, "$.id"));
		assertThat(json(r, "$.nome")).isEqualTo("Viação Serra Azul");
		assertThat(json(r, "$.sigla")).isEqualTo(sigla);
		assertThat(json(r, "$.telefone")).isEqualTo("3133334444");
		assertThat(json(r, "$.ativo")).isEqualTo("true");
		assertThat(json(r, "$.logo")).isNotBlank();

		// Aparece na lista, entre as empresas que a equipe escolhe, e com o catálogo de documentos da V16.
		List<String> ids = JsonPath.read(ler(equipe, "/api/plataforma/clientes"), "$[*].id");
		assertThat(ids).contains(id.toString(), casa.toString());
		ClienteDaApi deNovo = new ClienteDaApi(mvc);
		deNovo.entrar(email("equipe"), SENHA, false);
		assertThat(JsonPath.<List<String>>read(deNovo.sessao().getContentAsString(), "$.empresas[*].id"))
			.contains(id.toString());
		FaixasDosPrazos.Faixas faixasDoCliente = EmpresaContexto.executarComo(id, () -> transacao.execute(s -> faixas.ler()));
		assertThat(faixasDoCliente).isEqualTo(new FaixasDosPrazos.Faixas(15, 30, 0));
		Long tipos = EmpresaContexto.executarComo(id, () -> transacao
			.execute(s -> jdbc.sql("select count(*) from movia.tipo_documento").query(Long.class).single()));
		assertThat(tipos).isEqualTo(7);

		// O logo sai pela rota do cliente, e a sessão de quem entra no cliente mostra a sigla e o logo.
		MockHttpServletResponse imagem = mvc.perform(equipe.comSessao(get("/api/plataforma/clientes/" + id + "/logo")))
			.andReturn()
			.getResponse();
		assertThat(imagem.getStatus()).isEqualTo(200);
		assertThat(imagem.getContentAsByteArray()).isEqualTo(png);
		assertThat(deNovo.escolher(id).getStatus()).isEqualTo(200);
		String sessao = deNovo.sessao().getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<String>read(sessao, "$.empresa.codigo")).isEqualTo(sigla);
		assertThat(JsonPath.<String>read(sessao, "$.logo")).isEqualTo(json(r, "$.logo"));
		assertThat(JsonPath.<Boolean>read(sessao, "$.adminDoSistema")).isTrue();

		// O cadastro entra no histórico do próprio cliente, com a indicação de admin do sistema.
		List<HistoricoDeRegistros.Entrada> entradas = EmpresaContexto.executarComo(id,
				() -> transacao.execute(s -> historico.consultar("empresa", id, 0, 10).itens()));
		assertThat(entradas).hasSize(1);
		assertThat(entradas.getFirst().autorAdminDoSistema()).isTrue();
	}

	@Test
	void cadastro_recusaCamposInvalidosESiglaEmUso_semCriarNada() throws Exception {
		int antes = JsonPath.<List<Object>>read(ler(equipe, "/api/plataforma/clientes"), "$").size();
		String daCasa = BancoComoDono.codigoDa(casa);
		Map<String, String> casos = Map.of("nome", "Informe o nome do cliente.", "sigla", "Use 3 letras, sem acento.",
				"telefone", "Informe o telefone com DDD.");
		MockHttpServletResponse r = cadastrar(equipe, " ", "AB", "(31) 3333-444", null);
		casos.forEach((campo, mensagem) -> assertThat(erro(r, campo)).as(campo).isEqualTo(mensagem));
		assertThat(erro(cadastrar(equipe, "Viação Nova", "ÁBC", "", null), "sigla")).isEqualTo("Use 3 letras, sem acento.");
		assertThat(erro(cadastrar(equipe, "Viação Nova", daCasa, "", null), "sigla"))
			.isEqualTo("Esta sigla já é de outro cliente.");
		byte[] svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>".getBytes(StandardCharsets.UTF_8);
		assertThat(erro(cadastrar(equipe, "Viação Nova", siglaLivre(), "",
				new MockMultipartFile("arquivo", "logo.svg", "image/svg+xml", svg)), "logo"))
			.isEqualTo("Envie uma imagem PNG ou JPG de até 1 MB.");
		assertThat(JsonPath.<List<Object>>read(ler(equipe, "/api/plataforma/clientes"), "$")).hasSize(antes);
	}

	// --- Edição (vinda da 035, CA-2 e CA-4) ---

	@Test
	void edicao_nomeSiglaETelefone_mudamNaSessaoENoHistoricoDasConfiguracoes() throws Exception {
		ClienteDaApi marcela = pessoa(casa, "Marcela Bastos", "marcela", "administrador");
		String nova = siglaLivre();
		MockHttpServletResponse r = salvar(equipe, casa, "  Irmãos Lessa Transportes ", nova, "(31) 3333-4444",
				"manter", 0, null);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.nome")).isEqualTo("Irmãos Lessa Transportes");
		assertThat(json(r, "$.sigla")).isEqualTo(nova);
		assertThat(json(r, "$.telefone")).isEqualTo("3133334444");
		assertThat(json(r, "$.versao")).isEqualTo("1");
		// O menu de quem está na empresa lê a sigla e o nome vigentes.
		String sessao = marcela.sessao().getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<String>read(sessao, "$.empresa.nome")).isEqualTo("Irmãos Lessa Transportes");
		assertThat(JsonPath.<String>read(sessao, "$.empresa.codigo")).isEqualTo(nova);
		// O administrador da empresa vê a mudança no histórico das Configurações, feita pela equipe Movia.
		String hist = ler(marcela, "/api/configuracoes/historico");
		assertThat(JsonPath.<String>read(hist, "$.itens[0].autor")).isEqualTo("Equipe Movia");
		assertThat(JsonPath.<List<String>>read(hist, "$.itens[0].linhas")).contains(
				"Nome: Irmãos Lessa → Irmãos Lessa Transportes", "Telefone: — → (31) 3333-4444");

		// Sem mudança: nada é gravado; versão velha com mudança: 409.
		assertThat(salvar(equipe, casa, "Irmãos Lessa Transportes", nova, "3133334444", "manter", 1, null).getStatus())
			.isEqualTo(200);
		assertThat(JsonPath.<Integer>read(ler(equipe, "/api/plataforma/clientes/" + casa), "$.versao")).isEqualTo(1);
		MockHttpServletResponse velho = salvar(equipe, casa, "Outro nome", nova, "", "manter", 0, null);
		assertThat(velho.getStatus()).isEqualTo(409);
		assertThat(json(velho, "$.title")).isEqualTo("Este cliente foi alterado por outra pessoa. Atualize e tente de novo.");
	}

	@Test
	void edicao_logo_enviaRecusaERemove_eOArquivoAnteriorContinuaNoStorage() throws Exception {
		String sigla = BancoComoDono.codigoDa(casa);
		byte[] png = png(200 * 1024);
		MockHttpServletResponse r = salvar(equipe, casa, "Irmãos Lessa", sigla, "", "trocar", 0,
				new MockMultipartFile("arquivo", "logo.png", "image/png", png));
		assertThat(r.getStatus()).isEqualTo(200);
		String logo = json(r, "$.logo");
		assertThat(logo).isNotBlank();

		byte[] pdf = "%PDF-1.4 logo".getBytes(StandardCharsets.US_ASCII);
		for (MockMultipartFile ruim : List.of(new MockMultipartFile("arquivo", "logo.png", "image/png", pdf),
				new MockMultipartFile("arquivo", "logo.jpg", "image/jpeg", jpg(1536 * 1024)))) {
			assertThat(erro(salvar(equipe, casa, "Irmãos Lessa", sigla, "", "trocar", 1, ruim), "logo"))
				.as(ruim.getOriginalFilename())
				.isEqualTo("Envie uma imagem PNG ou JPG de até 1 MB.");
		}
		assertThat(JsonPath.<String>read(ler(equipe, "/api/plataforma/clientes/" + casa), "$.logo")).isEqualTo(logo);

		r = salvar(equipe, casa, "Irmãos Lessa", sigla, "", "remover", 1, null);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<Object>read(r.getContentAsString(), "$.logo")).isNull();
		assertThat(mvc.perform(equipe.comSessao(get("/api/plataforma/clientes/" + casa + "/logo")))
			.andReturn()
			.getResponse()
			.getStatus()).isEqualTo(404);
		String chave = EmpresaContexto.executarComo(casa, () -> transacao
			.execute(s -> jdbc.sql("select chave from movia.empresa_logo").query(String.class).single()));
		assertThat(chave).startsWith(casa + "/logo/");
		assertThat(EmpresaContexto.executarComo(casa, () -> arquivos.ler(chave))).isEqualTo(png);
	}

	// --- Perfis e isolamento ---

	@Test
	void soOAdminDoSistema_osOutrosPerfisInclusiveOAdminDaEmpresaRecebem403() throws Exception {
		for (String perfil : List.of("administrador", "diretor", "administrativo", "trafego", "manutencao")) {
			ClienteDaApi api = pessoa(casa, "Pessoa " + perfil, perfil, perfil);
			assertThat(chamar(api, get("/api/plataforma/clientes")).getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, get("/api/plataforma/clientes/" + casa)).getStatus()).as(perfil).isEqualTo(403);
			assertThat(cadastrar(api, "Viação Nova", siglaLivre(), "", null).getStatus()).as(perfil).isEqualTo(403);
			assertThat(salvar(api, casa, "Outro nome", BancoComoDono.codigoDa(casa), "", "manter", 0, null).getStatus())
				.as(perfil)
				.isEqualTo(403);
		}
		assertThat(JsonPath.<String>read(ler(equipe, "/api/plataforma/clientes/" + casa), "$.nome"))
			.isEqualTo("Irmãos Lessa");
	}

	@Test
	void editarUmCliente_naoMudaOutro_eClienteInexistenteDa404() throws Exception {
		UUID outra = BancoComoDono.criarEmpresa("Empresa B", true);
		assertThat(salvar(equipe, outra, "Empresa B Nova", BancoComoDono.codigoDa(outra), "1144445555", "trocar", 0,
				new MockMultipartFile("arquivo", "b.png", "image/png", png(400))).getStatus()).isEqualTo(200);
		String daCasa = ler(equipe, "/api/plataforma/clientes/" + casa);
		assertThat(JsonPath.<String>read(daCasa, "$.nome")).isEqualTo("Irmãos Lessa");
		assertThat(JsonPath.<Object>read(daCasa, "$.telefone")).isNull();
		assertThat(JsonPath.<Object>read(daCasa, "$.logo")).isNull();
		assertThat(chamar(equipe, get("/api/plataforma/clientes/" + UUID.randomUUID())).getStatus()).isEqualTo(404);
	}

	// --- apoio ---

	String email(String apelido) {
		return apelido + "." + sufixo + "@exemplo.com.br";
	}

	ClienteDaApi pessoa(UUID empresa, String nome, String apelido, String perfil) throws Exception {
		UUID id = BancoComoDono.criarUsuario(nome, email(apelido), SENHA, true);
		BancoComoDono.vincular(empresa, id, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email(apelido), SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	/** Uma sigla de 3 letras que nenhuma empresa usa. */
	String siglaLivre() {
		while (true) {
			ThreadLocalRandom r = ThreadLocalRandom.current();
			String sigla = "Z" + (char) ('A' + r.nextInt(26)) + (char) ('A' + r.nextInt(26));
			long usadas = jdbc.sql("select count(*) from movia.listar_empresas() where codigo = ?")
				.param(sigla)
				.query(Long.class)
				.single();
			if (usadas == 0) {
				return sigla;
			}
		}
	}

	MockHttpServletResponse chamar(ClienteDaApi api, org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder req)
			throws Exception {
		return mvc.perform(api.comSessao(req).with(csrf())).andReturn().getResponse();
	}

	String ler(ClienteDaApi api, String rota) throws Exception {
		MockHttpServletResponse r = chamar(api, get(rota));
		assertThat(r.getStatus()).as(rota).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	MockHttpServletResponse cadastrar(ClienteDaApi api, String nome, String sigla, String telefone,
			MockMultipartFile arquivo) throws Exception {
		String dados = """
				{"nome": "%s", "sigla": "%s", "telefone": "%s"}""".formatted(nome, sigla, telefone);
		return enviar(api, multipart("/api/plataforma/clientes"), dados, arquivo);
	}

	MockHttpServletResponse salvar(ClienteDaApi api, UUID id, String nome, String sigla, String telefone, String logo,
			int versao, MockMultipartFile arquivo) throws Exception {
		String dados = """
				{"nome": "%s", "sigla": "%s", "telefone": "%s", "logo": "%s", "versao": %d}""".formatted(nome, sigla,
				telefone, logo, versao);
		return enviar(api, multipart("/api/plataforma/clientes/" + id), dados, arquivo);
	}

	MockHttpServletResponse enviar(ClienteDaApi api, MockMultipartHttpServletRequestBuilder req, String dados,
			MockMultipartFile arquivo) throws Exception {
		req.file(new MockMultipartFile("dados", "", MediaType.APPLICATION_JSON_VALUE, dados.getBytes(StandardCharsets.UTF_8)));
		if (arquivo != null) {
			req.file(arquivo);
		}
		return mvc.perform(req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao())).with(csrf())).andReturn().getResponse();
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object v = JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), caminho);
		return v == null ? null : v.toString();
	}

	static String erro(MockHttpServletResponse r, String campo) {
		try {
			assertThat(r.getStatus()).isEqualTo(422);
			return json(r, "$.erros." + campo);
		}
		catch (Exception e) {
			throw new IllegalStateException(e);
		}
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
