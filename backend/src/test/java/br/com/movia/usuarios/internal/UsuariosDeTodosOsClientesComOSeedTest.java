package br.com.movia.usuarios.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 050c com o seed (8 clientes, isolamento ligado): a lista de Usuários do admin Movia com os acessos de
 * todos os clientes e as linhas de admin Movia, as ações no cliente da linha, a marca de admin Movia dada e retirada
 * na tela de Usuários, e o Administrador do cliente preso ao próprio cliente.
 */
@SpringBootTest
@AutoConfigureMockMvc
class UsuariosDeTodosOsClientesComOSeedTest {

	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String CNV = "6f1c2a40-1e55-4a7a-9c1d-000000000007";
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000008";
	static final String PATRICIA = "7b3e9d10-5a1c-4c2e-8f00-000000000002";
	static final String JULIO = "7b3e9d10-5a1c-4c2e-8f00-000000000003";
	static final String EQUIPE = "7b3e9d10-5a1c-4c2e-8f00-000000000006";
	static final String SENHA = BancoComOSeed.SENHA_DO_SEED;

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_usuarios_050c");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	/** "Patrícia Moura com acesso também à Expresso Vale Sereno (montado no teste)". */
	@BeforeEach
	void patriciaNaEvs() throws SQLException {
		executarComoDono(EVS, """
				with v as (insert into movia.vinculo (id, empresa_id, usuario_id) values (gen_random_uuid(), '%1$s', '%2$s')
				           returning id, empresa_id)
				insert into movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id)
				select v.empresa_id, v.id, p.id from v join movia.perfil p on p.empresa_id = v.empresa_id
				   and p.codigo = 'administrativo'""".formatted(EVS, PATRICIA));
	}

	@AfterEach
	void tirarPatriciaDaEvs() throws SQLException {
		executarComoDono(EVS, "delete from movia.vinculo where usuario_id = '" + PATRICIA + "'");
		executarComoDono(HML, "update movia.usuario set admin_sistema = false where id = '" + JULIO + "'");
		executarComoDono(HML, "update movia.vinculo set ativo = true, desativado_em = null, motivo_desativacao = null where usuario_id = '" + JULIO + "'");
	}

	@Test
	void ca1_soOAdministradorEOAdminMoviaAbremUsuarios() throws Exception {
		assertThat(chamar(entrar("diretor.lessa@exemplo.com.br", HML), get("/api/usuarios")).getStatus()).isEqualTo(403);
		assertThat(chamar(entrar("julio.ramos@exemplo.com.br", HML), get("/api/usuarios")).getStatus()).isEqualTo(403);
		assertThat(chamar(entrar("marcela.bastos@exemplo.com.br", HML), get("/api/usuarios")).getStatus()).isEqualTo(200);
		assertThat(chamar(equipe(IML), get("/api/usuarios")).getStatus()).isEqualTo(200);
	}

	@Test
	void ca2_marcelaVeSoAsSeisPessoasDaHml_semNadaDeOutroCliente() throws Exception {
		String lista = ler(entrar("marcela.bastos@exemplo.com.br", HML), "/api/usuarios");
		assertThat(JsonPath.<List<String>>read(lista, "$[*].nome")).containsExactlyInAnyOrder("Sr. Lessa",
				"Patrícia Moura", "Júlio Ramos", "Edson Pires", "Renata Duarte", "Marcela Bastos");
		assertThat(JsonPath.<List<String>>read(lista, "$[*].cliente.id")).containsOnly(HML);
		assertThat(JsonPath.<List<String>>read(lista, "$[*].tipo")).containsOnly("acesso");
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[*].tornarAdminMovia")).containsOnly(false);
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[*].retirarAdminMovia")).containsOnly(false);
		// Nem a Patrícia na EVS, nem a Equipe Movia, nem o nome de outro cliente.
		assertThat(lista).doesNotContain(EVS, "Expresso Vale Sereno", "equipe.movia@exemplo.com.br", "admin_movia");
	}

	@Test
	void ca3_equipeNaImlVeTodosOsClientes_aPatriciaNaEvsEAPropriaLinhaDeAdminMovia() throws Exception {
		String lista = ler(equipe(IML), "/api/usuarios");
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.cliente.id == '" + HML + "')].nome"))
			.containsExactlyInAnyOrder("Sr. Lessa", "Patrícia Moura", "Júlio Ramos", "Edson Pires", "Renata Duarte",
					"Marcela Bastos");
		// Filtro Cliente = EVS: só a Patrícia.
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.cliente.id == '" + EVS + "')].nome"))
			.containsExactly("Patrícia Moura");
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.cliente.id == '" + EVS + "')].cliente.codigo"))
			.containsExactly("EVS");
		// CNV sem ninguém (CA-10 no backend: nenhuma linha).
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.cliente.id == '" + CNV + "')].nome")).isEmpty();
		List<Map<String, Object>> admins = JsonPath.read(lista, "$[?(@.tipo == 'admin_movia' && @.voce == true)]");
		assertThat(admins).extracting(a -> a.get("nome")).containsExactly("Equipe Movia");
		assertThat(admins.getFirst().get("cliente")).isNull();
		assertThat(admins.getFirst().get("voce")).isEqualTo(true);
		// Na própria linha não há "Retirar admin Movia" (CA-6).
		assertThat(admins.getFirst().get("retirarAdminMovia")).isEqualTo(false);
		// "Tornar admin Movia" nas linhas de quem não tem a marca.
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[?(@.tipo == 'acesso' && @.cliente.id == '" + HML
				+ "')].tornarAdminMovia")).containsOnly(true);
	}

	@Test
	void ca5_novoAdminMovia_semVinculo_comSenhaProvisoria_eEntraEmTodosOsClientesAtivos() throws Exception {
		ClienteDaApi equipe = equipe(IML);
		MockHttpServletResponse r = enviar(equipe, post("/api/usuarios"), """
				{"nome": "Bruno Teles", "email": "bruno.teles@exemplo.com.br", "adminMovia": true,
				 "acessos": [{"empresaId": "%s", "perfis": ["diretor"]}]}""".formatted(HML));
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(201);
		assertThat(JsonPath.<Boolean>read(texto(r), "$.contaNova")).isTrue();
		assertThat(JsonPath.<Boolean>read(texto(r), "$.adminMovia")).isTrue();
		assertThat(JsonPath.<List<Object>>read(texto(r), "$.acessos")).isEmpty();
		String senha = JsonPath.read(texto(r), "$.senhaProvisoria");
		assertThat(senha).isNotBlank();
		assertThat(contarComoDono("""
				select count(*) from movia.usuario u where u.email = 'bruno.teles@exemplo.com.br' and u.admin_sistema
				   and not exists (select 1 from movia.vinculo v where v.usuario_id = u.id)""")).isEqualTo(1);
		assertThat(JsonPath.<List<String>>read(ler(equipe, "/api/usuarios"), "$[?(@.tipo == 'admin_movia')].nome"))
			.contains("Bruno Teles");

		ClienteDaApi bruno = new ClienteDaApi(mvc);
		assertThat(bruno.entrar("bruno.teles@exemplo.com.br", senha, false).getStatus()).isEqualTo(200);
		MockHttpServletResponse criada = mvc.perform(bruno.comSessao(post("/api/sessao/senha")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"novaSenha\": \"Outra-senha-forte-1\", \"repeticao\": \"Outra-senha-forte-1\"}"))
			.andReturn()
			.getResponse();
		assertThat(criada.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<List<String>>read(texto(criada), "$.empresas[*].id")).hasSize(
				(int) contarComoDono("select count(*) from movia.listar_empresas() where ativa"));

		// Conta que já é admin Movia: recusado.
		MockHttpServletResponse denovo = enviar(equipe, post("/api/usuarios"), """
				{"nome": "Bruno", "email": "bruno.teles@exemplo.com.br", "adminMovia": true, "acessos": []}""");
		assertThat(denovo.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(texto(denovo), "$.erros.email")).isEqualTo("Este e-mail já é admin Movia.");
	}

	@Test
	void ca6_ca12_tornarERetirarAdminMovia_encerramAsSessoes_desativamOVinculo_eFicamNoRegistro() throws Exception {
		ClienteDaApi equipe = equipe(IML);
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br", HML);
		long antes = contarComoDono("select count(*) from movia.admin_do_sistema_registro where usuario_id = '" + JULIO + "'");

		MockHttpServletResponse tornou = enviar(equipe, post("/api/plataforma/admins/" + JULIO + "/tornar"), "{}");
		assertThat(tornou.getStatus()).as(texto(tornou)).isEqualTo(200);
		assertThat(JsonPath.<String>read(texto(tornou), "$.nome")).isEqualTo("Júlio Ramos");
		assertThat(julio.sessao().getStatus()).isEqualTo(401);
		String lista = ler(equipe, "/api/usuarios");
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.tipo == 'admin_movia')].nome")).contains("Júlio Ramos");
		assertThat(JsonPath.<List<Boolean>>read(lista,
				"$[?(@.tipo == 'admin_movia' && @.nome == 'Júlio Ramos')].retirarAdminMovia")).containsExactly(true);
		// SCRUM-6: o vínculo desativado fica guardado; enquanto admin, só aparece a linha global.
		assertThat(JsonPath.<List<Boolean>>read(lista,
				"$[?(@.tipo == 'acesso' && @.nome == 'Júlio Ramos')].tornarAdminMovia")).isEmpty();
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[?(@.tipo == 'acesso' && @.nome == 'Júlio Ramos')].ativo"))
			.isEmpty();
		assertThat(enviar(equipe, post("/api/plataforma/admins/" + JULIO + "/tornar"), "{}").getStatus()).isEqualTo(409);
		assertThat(contarNo(HML, "select count(*) from movia.historico where registro_id = '" + JULIO
				+ "' and operacao = 'desativacao' and motivo = '" + ServicoDeAdmins.MOTIVO_DOS_VINCULOS + "'"))
			.isEqualTo(1);

		ClienteDaApi julioAdmin = entrar("julio.ramos@exemplo.com.br", HML);
		MockHttpServletResponse retirou = enviar(equipe, post("/api/plataforma/admins/" + JULIO + "/retirar"), "{}");
		assertThat(retirou.getStatus()).isEqualTo(200);
		assertThat(julioAdmin.sessao().getStatus()).isEqualTo(401);
		String depois = ler(equipe, "/api/usuarios");
		assertThat(JsonPath.<List<String>>read(depois, "$[?(@.tipo == 'admin_movia')].nome")).doesNotContain("Júlio Ramos");
		assertThat(JsonPath.<List<String>>read(depois, "$[?(@.tipo == 'acesso' && @.nome == 'Júlio Ramos')].cliente.id"))
			.containsExactly(HML);
		assertThat(JsonPath.<List<Boolean>>read(depois, "$[?(@.tipo == 'acesso' && @.nome == 'Júlio Ramos')].ativo"))
			.containsExactly(false);

		// A própria marca: 422.
		MockHttpServletResponse propria = enviar(equipe, post("/api/plataforma/admins/" + EQUIPE + "/retirar"), "{}");
		assertThat(propria.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(texto(propria), "$.title"))
			.isEqualTo("Você não pode retirar a sua própria marca de admin Movia.");

		// CA-12: as duas entradas, com o autor e o instante.
		assertThat(contarComoDono("select count(*) from movia.admin_do_sistema_registro where usuario_id = '" + JULIO + "'"))
			.isEqualTo(antes + 2);
		assertThat(contarComoDono("""
				select count(*) from movia.admin_do_sistema_registro where usuario_id = '%s' and autor_id = '%s'
				   and ocorrido_em > now() - interval '5 minutes' and marca""".formatted(JULIO, EQUIPE))).isEqualTo(1);
		assertThat(contarComoDono("""
				select count(*) from movia.admin_do_sistema_registro where usuario_id = '%s' and autor_id = '%s'
				   and ocorrido_em > now() - interval '5 minutes' and not marca""".formatted(JULIO, EQUIPE))).isEqualTo(1);
	}

	@Test
	void ca6_soOAdminMoviaTornaERetira() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br", HML);
		assertThat(enviar(marcela, post("/api/plataforma/admins/" + JULIO + "/tornar"), "{}").getStatus()).isEqualTo(403);
		assertThat(contarComoDono("select count(*) from movia.usuario where id = '" + JULIO + "' and admin_sistema"))
			.isZero();
	}

	@Test
	void ca7_marcelaEnviaAMarca_eElaEIgnorada() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br", HML);
		try {
			naoDaMarca(marcela);
		}
		finally {
			// A HML volta às 6 pessoas do seed (CA-2).
			executarComoDono(HML, """
					delete from movia.vinculo where usuario_id = (select id from movia.usuario
					 where email = 'sem.marca.050c@exemplo.com.br')""");
		}
	}

	void naoDaMarca(ClienteDaApi marcela) throws Exception {
		MockHttpServletResponse r = enviar(marcela, post("/api/usuarios"), """
				{"nome": "Sem Marca", "email": "sem.marca.050c@exemplo.com.br", "adminMovia": true,
				 "acessos": [{"empresaId": "%s", "perfis": ["diretor"]}]}""".formatted(HML));
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(201);
		assertThat(JsonPath.<Boolean>read(texto(r), "$.adminMovia")).isFalse();
		assertThat(contarComoDono("""
				select count(*) from movia.usuario where email = 'sem.marca.050c@exemplo.com.br' and not admin_sistema"""))
			.isEqualTo(1);
		assertThat(contarComoDono("""
				select count(*) from movia.vinculo v join movia.usuario u on u.id = v.usuario_id
				 where u.email = 'sem.marca.050c@exemplo.com.br' and v.empresa_id = '%s'""".formatted(HML))).isEqualTo(1);
	}

	@Test
	void ca8_rn8_equipeNaImlDesativaOAcessoDaPatriciaNaEvs_comHistoricoNaEvs() throws Exception {
		ClienteDaApi equipe = equipe(IML);
		// O painel e o histórico a partir do cliente da linha.
		MockHttpServletResponse painel = chamar(equipe, get("/api/usuarios/" + PATRICIA + "?empresa=" + EVS));
		assertThat(painel.getStatus()).isEqualTo(200);
		// Sem o cliente da linha, a Patrícia não tem vínculo na IML: 404, como antes.
		assertThat(chamar(equipe, get("/api/usuarios/" + PATRICIA)).getStatus()).isEqualTo(404);

		MockHttpServletResponse r = enviar(equipe, post("/api/usuarios/" + PATRICIA + "/desativar?empresa=" + EVS),
				"{\"motivo\": \"Saiu da EVS\"}");
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(200);
		String lista = ler(equipe, "/api/usuarios");
		assertThat(JsonPath.<List<Boolean>>read(lista,
				"$[?(@.nome == 'Patrícia Moura' && @.cliente.id == '" + EVS + "')].ativo")).containsExactly(false);
		assertThat(JsonPath.<List<Boolean>>read(lista,
				"$[?(@.nome == 'Patrícia Moura' && @.cliente.id == '" + HML + "')].ativo")).containsExactly(true);
		assertThat(contarNo(EVS, """
				select count(*) from movia.historico where entidade = 'usuario' and registro_id = '%s'
				   and operacao = 'desativacao' and autor_nome = 'Equipe Movia' and motivo = 'Saiu da EVS'"""
			.formatted(PATRICIA))).isEqualTo(1);
		assertThat(contarNo(HML, """
				select count(*) from movia.historico where entidade = 'usuario' and registro_id = '%s'
				   and operacao = 'desativacao' and motivo = 'Saiu da EVS'""".formatted(PATRICIA))).isZero();
		String historico = ler(equipe, "/api/usuarios/" + PATRICIA + "/historico?empresa=" + EVS);
		assertThat(JsonPath.<List<String>>read(historico, "$.itens[?(@.operacao == 'desativacao')].autorNome"))
			.containsExactly("Equipe Movia");

		// Reativar no cliente da linha.
		assertThat(enviar(equipe, post("/api/usuarios/" + PATRICIA + "/reativar?empresa=" + EVS), "{}").getStatus())
			.isEqualTo(200);
		assertThat(JsonPath.<List<Boolean>>read(ler(equipe, "/api/usuarios"),
				"$[?(@.nome == 'Patrícia Moura' && @.cliente.id == '" + EVS + "')].ativo")).containsExactly(true);

		// Editar os perfis no cliente da linha: muda só a EVS.
		String p = texto(chamar(equipe, get("/api/usuarios/" + PATRICIA + "?empresa=" + EVS)));
		int versao = JsonPath.read(p, "$.versao");
		int versaoNaEvs = JsonPath.<List<Integer>>read(p, "$.acessos[?(@.empresaId == '" + EVS + "')].versao").getFirst();
		MockHttpServletResponse editado = enviar(equipe, put("/api/usuarios/" + PATRICIA + "?empresa=" + EVS), """
				{"versao": %d, "nome": "Patrícia Moura", "acessos": [{"empresaId": "%s", "perfis": ["trafego"], "versao": %d}]}"""
			.formatted(versao, EVS, versaoNaEvs));
		assertThat(editado.getStatus()).as(texto(editado)).isEqualTo(200);
		String depois = ler(equipe, "/api/usuarios");
		assertThat(JsonPath.<List<List<String>>>read(depois,
				"$[?(@.nome == 'Patrícia Moura' && @.cliente.id == '" + EVS + "')].perfis").getFirst())
			.containsExactly("trafego");
		assertThat(JsonPath.<List<List<String>>>read(depois,
				"$[?(@.nome == 'Patrícia Moura' && @.cliente.id == '" + HML + "')].perfis").getFirst())
			.containsExactly("administrativo");
	}

	@Test
	void ca8_marcelaNaoAgeEmOutroCliente() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br", HML);
		assertThat(enviar(marcela, post("/api/usuarios/" + PATRICIA + "/desativar?empresa=" + EVS),
				"{\"motivo\": \"Teste\"}").getStatus()).isEqualTo(403);
		assertThat(chamar(marcela, get("/api/usuarios/" + PATRICIA + "?empresa=" + EVS)).getStatus()).isEqualTo(403);
		assertThat(chamar(marcela, get("/api/usuarios/" + PATRICIA + "/historico?empresa=" + EVS)).getStatus())
			.isEqualTo(403);
		assertThat(contarNo(EVS, "select count(*) from movia.vinculo where usuario_id = '" + PATRICIA + "' and empresa_id = '" + EVS + "' and ativo"))
			.isEqualTo(1);
	}

	@Test
	void ca9_oTopoDaEquipeMoviaDizAdminMovia() throws Exception {
		assertThat(JsonPath.<String>read(texto(equipe(IML).sessao()), "$.perfil.rotulo")).isEqualTo("Admin Movia");
	}

	// --- Apoio ---

	ClienteDaApi equipe(String empresa) throws Exception {
		return entrar("equipe.movia@exemplo.com.br", empresa);
	}

	ClienteDaApi entrar(String email, String empresa) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		MockHttpServletResponse escolha = api.escolher(UUID.fromString(empresa));
		assertThat(escolha.getStatus()).isEqualTo(200);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req) throws Exception {
		return mvc.perform(api.comSessao(req)).andReturn().getResponse();
	}

	MockHttpServletResponse enviar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo) throws Exception {
		return chamar(api, req.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo));
	}

	String ler(ClienteDaApi api, String rota) throws Exception {
		MockHttpServletResponse r = chamar(api, get(rota));
		assertThat(r.getStatus()).as(rota).isEqualTo(200);
		return texto(r);
	}

	static String texto(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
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

	/** Conta no contexto de um cliente (o histórico não tem leitura sem filtro). */
	long contarNo(String empresa, String sql) throws SQLException {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			try (ResultSet rs = st.executeQuery(sql)) {
				rs.next();
				return rs.getLong(1);
			}
			finally {
				c.rollback();
			}
		}
	}

}
