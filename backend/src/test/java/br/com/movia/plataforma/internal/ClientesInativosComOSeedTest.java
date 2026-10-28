package br.com.movia.plataforma.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.EmpresaResumo;
import br.com.movia.empresas.ExecutorPorEmpresa;
import br.com.movia.empresas.ListagemPrivilegiadaDeEmpresas;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 050d com o seed (8 clientes, isolamento ligado): só o admin Movia inativa e reativa um cliente; a
 * inativação termina as sessões abertas nele, tira o cliente da escolha do login, para as tarefas e a integração da
 * fadiga, e não apaga nada; a reativação devolve tudo como estava.
 */
@SpringBootTest
@AutoConfigureMockMvc
class ClientesInativosComOSeedTest {

	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String TLG = "6f1c2a40-1e55-4a7a-9c1d-000000000006";
	static final String PATRICIA = "7b3e9d10-5a1c-4c2e-8f00-000000000002";
	static final String SENHA = BancoComOSeed.SENHA_DO_SEED;
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_clientes_inativos");
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	ExecutorPorEmpresa executor;

	@Autowired
	ListagemPrivilegiadaDeEmpresas listagem;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@Test
	void ca1_soOAdminMoviaUsaAsRotas_eNaoHaExclusao() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		assertThat(chamar(marcela, get("/api/plataforma/clientes")).getStatus()).isEqualTo(403);
		assertThat(enviar(marcela, post("/api/plataforma/clientes/" + TLG + "/inativar"), "{\"motivo\": \"x\"}")
			.getStatus()).isEqualTo(403);
		assertThat(chamar(marcela, post("/api/plataforma/clientes/" + TLG + "/reativar").with(csrf())).getStatus())
			.isEqualTo(403);

		for (ClienteDaApi quem : List.of(marcela, equipe())) {
			int status = chamar(quem, delete("/api/plataforma/clientes/" + TLG).with(csrf())).getStatus();
			assertThat(status).isIn(403, 404, 405);
		}
		assertThat(contarComoDono("select count(*) from movia.listar_empresas() where id = '" + TLG + "' and ativa"))
			.isEqualTo(1);
	}

	@Test
	void ca3_ca4_ca7_ca8_ca11_inativaSemApagar_eReativaComoEstava() throws Exception {
		executarComoDono(EVS, """
				with v as (insert into movia.vinculo (id, empresa_id, usuario_id) values (gen_random_uuid(), '%1$s', '%2$s')
				           returning id, empresa_id)
				insert into movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id)
				select v.empresa_id, v.id, p.id from v join movia.perfil p on p.empresa_id = v.empresa_id
				 where p.codigo = 'administrativo'""".formatted(EVS, PATRICIA));
		String soDaEvs = "so.evs." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		vincularPessoaNova(EVS, soDaEvs, "trafego");
		Map<String, Long> antes = retratoDa(EVS);

		ClienteDaApi patricia = new ClienteDaApi(mvc);
		assertThat(patricia.entrar("patricia.moura@exemplo.com.br", SENHA, false).getStatus()).isEqualTo(200);
		assertThat(patricia.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		assertThat(patricia.inicio().getStatus()).isEqualTo(200);

		ClienteDaApi equipe = equipe();
		MockHttpServletResponse inativado = enviar(equipe, post("/api/plataforma/clientes/" + EVS + "/inativar"),
				"{\"motivo\": \" Contrato encerrado \"}");
		assertThat(inativado.getStatus()).as(texto(inativado)).isEqualTo(200);
		assertThat(JsonPath.<Boolean>read(texto(inativado), "$.ativo")).isFalse();
		assertThat(JsonPath.<String>read(texto(inativado), "$.inativadoPor")).isEqualTo("Equipe Movia");
		assertThat(JsonPath.<String>read(texto(inativado), "$.motivo")).isEqualTo("Contrato encerrado");

		// CA-3: a próxima ação da Patrícia na EVS recebe 401 "Sua sessão terminou."; ao entrar de novo, a EVS não
		// aparece (só a HML fica, e ela entra direto).
		MockHttpServletResponse depois = patricia.inicio();
		assertThat(depois.getStatus()).isEqualTo(401);
		assertThat(JsonPath.<String>read(texto(depois), "$.title")).isEqualTo("Sua sessão terminou.");
		ClienteDaApi deNovo = new ClienteDaApi(mvc);
		MockHttpServletResponse entrada = deNovo.entrar("patricia.moura@exemplo.com.br", SENHA, false);
		assertThat(JsonPath.<String>read(texto(entrada), "$.empresa.id")).isEqualTo(HML);
		assertThat(deNovo.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(403);
		// A Equipe Movia também não vê a EVS na escolha (RN-6).
		ClienteDaApi equipeDeNovo = new ClienteDaApi(mvc);
		MockHttpServletResponse daEquipe = equipeDeNovo.entrar("equipe.movia@exemplo.com.br", SENHA, false);
		assertThat(JsonPath.<List<String>>read(texto(daEquipe), "$.empresas[*].id")).doesNotContain(EVS).contains(HML);

		// A lista mostra a EVS como "Inativo desde <hoje>".
		String lista = texto(chamar(equipe, get("/api/plataforma/clientes")));
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[?(@.id == '" + EVS + "')].ativo")).containsExactly(false);
		String desde = JsonPath.<List<String>>read(lista, "$[?(@.id == '" + EVS + "')].inativoDesde").getFirst();
		assertThat(OffsetDateTime.parse(desde).atZoneSameInstant(FUSO).toLocalDate()).isEqualTo(LocalDate.now(FUSO));

		// CA-4: quem só tinha a EVS recebe a recusa de quem não tem empresa.
		MockHttpServletResponse semEmpresa = new ClienteDaApi(mvc).entrar(soDaEvs, SENHA, false);
		assertThat(semEmpresa.getStatus()).isEqualTo(403);
		assertThat(JsonPath.<String>read(texto(semEmpresa), "$.title"))
			.isEqualTo("Sua conta não tem acesso a nenhuma empresa.");
		assertThat(JsonPath.<String>read(texto(semEmpresa), "$.detail")).isEqualTo("Fale com o suporte Movia.");

		// CA-8: o cadastro abre, só para ver; editar recebe 422.
		MockHttpServletResponse ficha = chamar(equipe, get("/api/plataforma/clientes/" + EVS));
		assertThat(ficha.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<String>read(texto(ficha), "$.inativadoPor")).isEqualTo("Equipe Movia");
		MockHttpServletResponse edicao = salvar(equipe, EVS, "Expresso Vale Sereno Novo", "EVS");
		assertThat(edicao.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(texto(edicao), "$.title")).isEqualTo("Reative o cliente para editar.");
		// Os usuários continuam visíveis, só para ver (RN-7); vincular alguém ao inativo é recusado.
		MockHttpServletResponse usuarios = chamar(equipe, get("/api/plataforma/clientes/" + EVS + "/usuarios"));
		assertThat(usuarios.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<List<String>>read(texto(usuarios), "$[*].nome")).contains("Patrícia Moura");
		assertThat(enviar(equipe, post("/api/plataforma/clientes/" + EVS + "/usuarios"),
				"{\"nome\": \"Nova\", \"email\": \"nova.evs@exemplo.com.br\", \"perfil\": \"trafego\"}").getStatus())
			.isGreaterThanOrEqualTo(400);

		// CA-7: nada mudou nos dados da EVS.
		assertThat(retratoDa(EVS)).isEqualTo(antes);

		MockHttpServletResponse reativado = chamar(equipe, post("/api/plataforma/clientes/" + EVS + "/reativar").with(csrf()));
		assertThat(reativado.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<Boolean>read(texto(reativado), "$.ativo")).isTrue();
		assertThat(JsonPath.<Object>read(texto(reativado), "$.inativoDesde")).isNull();
		assertThat(retratoDa(EVS)).isEqualTo(antes);

		// A Patrícia volta a ver a EVS na escolha, com o mesmo perfil.
		ClienteDaApi volta = new ClienteDaApi(mvc);
		MockHttpServletResponse escolha = volta.entrar("patricia.moura@exemplo.com.br", SENHA, false);
		assertThat(JsonPath.<List<String>>read(texto(escolha), "$.empresas[*].id")).contains(EVS, HML);
		MockHttpServletResponse naEvs = volta.escolher(UUID.fromString(EVS));
		assertThat(JsonPath.<List<String>>read(texto(naEvs), "$.perfis[*].codigo")).containsExactly("administrativo");

		// CA-11: o histórico da EVS tem a inativação (com autor e motivo), a sessão encerrada e a reativação.
		assertThat(contarNoContexto(EVS, """
				select count(*) from movia.historico
				 where entidade = 'empresa' and registro_id = '%s' and operacao = 'desativacao'
				   and autor_nome = 'Equipe Movia' and autor_admin_sistema and motivo = 'Contrato encerrado'
				   and detalhe ->> 'evento' = 'inativou o cliente'""".formatted(EVS))).isEqualTo(1);
		assertThat(contarNoContexto(EVS, """
				select count(*) from movia.historico
				 where entidade = 'empresa' and registro_id = '%s' and operacao = 'reativacao'
				   and autor_nome = 'Equipe Movia' and detalhe ->> 'evento' = 'reativou o cliente'""".formatted(EVS)))
			.isEqualTo(1);
		assertThat(contarNoContexto(EVS, """
				select count(*) from movia.historico
				 where entidade = 'acesso' and operacao = 'sessao_expirada' and registro_id = '%s'""".formatted(PATRICIA)))
			.isEqualTo(1);
	}

	@Test
	void ca5_naoInativaOClienteDaSessaoNemOUltimoAtivo() throws Exception {
		ClienteDaApi equipe = equipe();
		String hml = texto(chamar(equipe, get("/api/plataforma/clientes/" + HML)));
		assertThat(JsonPath.<String>read(hml, "$.recusaDaInativacao")).isEqualTo("Entre em outro cliente para inativar este.");
		MockHttpServletResponse recusa = enviar(equipe, post("/api/plataforma/clientes/" + HML + "/inativar"),
				"{\"motivo\": \"Teste\"}");
		assertThat(recusa.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(texto(recusa), "$.title")).isEqualTo("Entre em outro cliente para inativar este.");
		assertThat(JsonPath.<Object>read(texto(chamar(equipe, get("/api/plataforma/clientes/" + TLG))),
				"$.recusaDaInativacao")).isNull();

		// Só a TLG ativa (as outras inativadas direto no banco, sem encerrar a sessão da equipe): é a última.
		List<String> outras = new ArrayList<>();
		try (Connection c = dono(); Statement st = c.createStatement();
				ResultSet rs = st.executeQuery("select id from movia.listar_empresas() where ativa and id <> '" + TLG + "'")) {
			while (rs.next()) {
				outras.add(rs.getString(1));
			}
		}
		try {
			for (String outra : outras) {
				executarComoDono(outra, "update movia.empresa set ativa = false where id = '" + outra + "'");
			}
			assertThat(JsonPath.<String>read(texto(chamar(equipe, get("/api/plataforma/clientes/" + TLG))),
					"$.recusaDaInativacao")).isEqualTo("O Movia precisa de pelo menos um cliente ativo.");
			MockHttpServletResponse ultima = enviar(equipe, post("/api/plataforma/clientes/" + TLG + "/inativar"),
					"{\"motivo\": \"Teste\"}");
			assertThat(ultima.getStatus()).isEqualTo(422);
			assertThat(JsonPath.<String>read(texto(ultima), "$.title"))
				.isEqualTo("O Movia precisa de pelo menos um cliente ativo.");
		}
		finally {
			for (String outra : outras) {
				executarComoDono(outra, "update movia.empresa set ativa = true where id = '" + outra + "'");
			}
		}
		assertThat(contarComoDono("select count(*) from movia.listar_empresas() where ativa")).isEqualTo(8);
	}

	@Test
	void ca6_semMotivo422() throws Exception {
		ClienteDaApi equipe = equipe();
		for (String corpo : List.of("{}", "{\"motivo\": \"   \"}")) {
			MockHttpServletResponse r = enviar(equipe, post("/api/plataforma/clientes/" + TLG + "/inativar"), corpo);
			assertThat(r.getStatus()).isEqualTo(422);
			assertThat(JsonPath.<String>read(texto(r), "$.title")).isEqualTo("Informe o motivo.");
		}
		MockHttpServletResponse longo = enviar(equipe, post("/api/plataforma/clientes/" + TLG + "/inativar"),
				"{\"motivo\": \"" + "x".repeat(201) + "\"}");
		assertThat(longo.getStatus()).isEqualTo(422);
		assertThat(contarComoDono("select count(*) from movia.listar_empresas() where id = '" + TLG + "' and ativa"))
			.isEqualTo(1);
	}

	@Test
	void ca9_clienteInativoForaDasTarefasEDaIntegracaoDaFadiga() throws Exception {
		String chave = "chave-ficticia-050d-" + UUID.randomUUID();
		executarComoDono(TLG, "insert into movia.fadiga_integracao (id, empresa_id, nome, chave_hash) values ('"
				+ UUID.randomUUID() + "', '" + TLG + "', 'Fornecedor de teste', '" + sha256(chave) + "')");
		assertThat(integracaoDaFadiga(chave).getStatus()).isNotEqualTo(401);

		ClienteDaApi equipe = equipe();
		assertThat(enviar(equipe, post("/api/plataforma/clientes/" + TLG + "/inativar"), "{\"motivo\": \"Teste 050d\"}")
			.getStatus()).isEqualTo(200);
		try {
			assertThat(integracaoDaFadiga(chave).getStatus()).isEqualTo(401);
			// O resumo diário roda pelo executor; a conferência de prazos, pelas empresas ativas.
			List<UUID> visitadas = new ArrayList<>();
			executor.executarEmCadaEmpresaAtiva("teste 050d", visitadas::add);
			assertThat(visitadas).contains(UUID.fromString(HML)).doesNotContain(UUID.fromString(TLG));
			assertThat(listagem.listarAtivas()).extracting(EmpresaResumo::id).doesNotContain(UUID.fromString(TLG));
		}
		finally {
			assertThat(chamar(equipe, post("/api/plataforma/clientes/" + TLG + "/reativar").with(csrf())).getStatus())
				.isEqualTo(200);
		}
		assertThat(integracaoDaFadiga(chave).getStatus()).isNotEqualTo(401);
	}

	@Test
	void ca10_clienteNovoNasceAtivo_comOAdministradorTravado() throws Exception {
		ClienteDaApi equipe = equipe();
		MockMultipartFile dados = new MockMultipartFile("dados", "", MediaType.APPLICATION_JSON_VALUE,
				"{\"nome\": \"Viação Serra Azul\", \"sigla\": \"VSA\", \"telefone\": \"\"}".getBytes(StandardCharsets.UTF_8));
		MockHttpServletResponse r = mvc.perform(multipart("/api/plataforma/clientes").file(dados)
			.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, equipe.cookieDaSessao()))
			.with(csrf())).andReturn().getResponse();
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(201);
		String id = JsonPath.read(texto(r), "$.id");
		assertThat(JsonPath.<Boolean>read(texto(r), "$.ativo")).isTrue();
		assertThat(JsonPath.<Object>read(texto(r), "$.inativoDesde")).isNull();
		assertThat(JsonPath.<Object>read(texto(r), "$.recusaDaInativacao")).isNull();
		assertThat(contarNoContexto(id, "select count(*) from movia.perfil where codigo = 'administrador' and administrador"
				+ " and empresa_id = '" + id + "'")).isEqualTo(1);
		// O Administrador continua travado na Plataforma › Perfis (050b, RN-6).
		MockHttpServletResponse editar = enviar(equipe,
				org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/plataforma/perfis/administrador"),
				"{\"nome\": \"Administrador\", \"permissoes\": [\"acessar_onibus\"], \"versao\": 1}");
		assertThat(editar.getStatus()).isEqualTo(422);
		// Sai do caminho dos outros testes: inativada, a Serra Azul não entra nas contagens de ativos.
		assertThat(enviar(equipe, post("/api/plataforma/clientes/" + id + "/inativar"), "{\"motivo\": \"Teste\"}")
			.getStatus()).isEqualTo(200);
	}

	// --- Apoio ---

	ClienteDaApi equipe() throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar("equipe.movia@exemplo.com.br", SENHA, false).getStatus()).isEqualTo(200);
		assertThat(api.escolher(UUID.fromString(HML)).getStatus()).isEqualTo(200);
		return api;
	}

	ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req) throws Exception {
		return mvc.perform(api.comSessao(req)).andReturn().getResponse();
	}

	MockHttpServletResponse enviar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo) throws Exception {
		return chamar(api, req.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo));
	}

	MockHttpServletResponse salvar(ClienteDaApi api, String id, String nome, String sigla) throws Exception {
		MockMultipartFile dados = new MockMultipartFile("dados", "", MediaType.APPLICATION_JSON_VALUE,
				"{\"nome\": \"%s\", \"sigla\": \"%s\", \"telefone\": \"\", \"versao\": 0}".formatted(nome, sigla)
					.getBytes(StandardCharsets.UTF_8));
		return mvc.perform(multipart("/api/plataforma/clientes/" + id).file(dados)
			.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()))
			.with(csrf())).andReturn().getResponse();
	}

	MockHttpServletResponse integracaoDaFadiga(String chave) throws Exception {
		return mvc.perform(post("/api/integracao/fadiga/eventos").header("Authorization", "Bearer " + chave)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{}")).andReturn().getResponse();
	}

	static String texto(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	static String sha256(String texto) throws Exception {
		return HexFormat.of()
			.formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(texto.getBytes(StandardCharsets.UTF_8)));
	}

	/** Quantas linhas a EVS tem em cada tabela que a inativação não pode tocar (CA-7). */
	Map<String, Long> retratoDa(String empresa) throws SQLException {
		Map<String, Long> retrato = new LinkedHashMap<>();
		for (String tabela : List.of("vinculo", "vinculo_perfil", "perfil", "perfil_permissao", "veiculo",
				"tipo_documento", "motorista", "linha")) {
			retrato.put(tabela, contarNoContexto(empresa, "select count(*) from movia." + tabela));
		}
		retrato.put("vinculos ativos", contarNoContexto(empresa, "select count(*) from movia.vinculo where ativo"));
		return retrato;
	}

	Connection dono() throws SQLException {
		return DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

	void executarComoDono(String empresa, String sql) throws SQLException {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			st.execute(sql);
			c.commit();
		}
	}

	long contarComoDono(String sql) throws SQLException {
		try (Connection c = dono(); Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
			rs.next();
			return rs.getLong(1);
		}
	}

	long contarNoContexto(String empresa, String sql) throws SQLException {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			try (ResultSet rs = st.executeQuery(sql)) {
				rs.next();
				long n = rs.getLong(1);
				c.rollback();
				return n;
			}
		}
	}

	/** Uma pessoa nova com vínculo só no cliente dado, com o perfil dado. */
	void vincularPessoaNova(String empresa, String email, String perfil) throws SQLException {
		UUID id = UUID.randomUUID();
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("insert into movia.usuario (id, nome, email, senha_hash) values ('%s', 'Pessoa da EVS', '%s', '%s')"
				.formatted(id, email, PasswordEncoderFactories.createDelegatingPasswordEncoder().encode(SENHA)));
			st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			st.execute("""
					with v as (insert into movia.vinculo (id, empresa_id, usuario_id) values (gen_random_uuid(), '%1$s', '%2$s')
					           returning id, empresa_id)
					insert into movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id)
					select v.empresa_id, v.id, p.id from v join movia.perfil p on p.empresa_id = v.empresa_id and p.codigo = '%3$s'"""
				.formatted(empresa, id, perfil));
			c.commit();
		}
	}

}
