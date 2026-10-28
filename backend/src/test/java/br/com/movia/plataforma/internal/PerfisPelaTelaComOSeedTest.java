package br.com.movia.plataforma.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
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
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 050b com o seed (8 clientes, isolamento ligado): Plataforma › Perfis só para o admin Movia, o conjunto
 * aplicado a todos os clientes, a mudança valendo na próxima requisição e vários perfis por pessoa em Usuários.
 */
@SpringBootTest
@AutoConfigureMockMvc
class PerfisPelaTelaComOSeedTest {

	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000008";
	static final String JULIO = "7b3e9d10-5a1c-4c2e-8f00-000000000003";
	static final String MARCELA = "7b3e9d10-5a1c-4c2e-8f00-000000000007";
	static final String SENHA = BancoComOSeed.SENHA_DO_SEED;

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_perfis_pela_tela");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@Test
	void ca1_soOAdminMoviaUsaPerfis() throws Exception {
		assertThat(chamar(entrar("marcela.bastos@exemplo.com.br"), get("/api/plataforma/perfis")).getStatus())
			.isEqualTo(403);
		ClienteDaApi lessa = entrar("diretor.lessa@exemplo.com.br");
		assertThat(chamar(lessa, get("/api/plataforma/perfis")).getStatus()).isEqualTo(403);
		assertThat(enviar(lessa, post("/api/plataforma/perfis"), "{}").getStatus()).isEqualTo(403);
		assertThat(chamar(equipe(), get("/api/plataforma/perfis")).getStatus()).isEqualTo(200);
	}

	@Test
	void ca2_listaNaOrdem_comTipoEUsuariosDeTodosOsClientes() throws Exception {
		String lista = chamar(equipe(), get("/api/plataforma/perfis")).getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<List<String>>read(lista, "$[*].nome")).startsWith("Administrador", "Diretor",
				"Administrativo", "Tráfego", "Manutenção");
		assertThat(JsonPath.<List<String>>read(lista, "$[*].codigo")).doesNotContain("motorista", "cliente");
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[0:5].padrao")).containsOnly(true);
		assertThat(JsonPath.<List<Integer>>read(lista, "$[0:5].usuarios")).containsOnly(1);
		assertThat(JsonPath.<List<String>>read(lista, "$[0].permissoes")).hasSize(
				br.com.movia.empresas.Permissao.values().length);
	}

	@Test
	void ca3_ca15_criaEmTodosOsClientes_eQuemSoTemElePodeOQueEleLibera() throws Exception {
		ClienteDaApi equipe = equipe();
		MockHttpServletResponse criado = enviar(equipe, post("/api/plataforma/perfis"), """
				{"nome": "Encarregado de garagem", "descricao": "Pátio e oficina",
				 "permissoes": ["acessar_onibus", "acessar_manutencao", "gerar_os"]}""");
		assertThat(criado.getStatus()).as(criado.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(201);
		String codigo = JsonPath.read(criado.getContentAsString(StandardCharsets.UTF_8), "$.codigo");
		try {
			assertThat(contarComoDono("select count(distinct empresa_id) from movia.perfil where codigo = '" + codigo + "'"))
				.isEqualTo(8);
			assertThat(contarNoHistorico("""
					select count(*) from movia.historico
					 where entidade = 'perfil' and operacao = 'criacao' and autor_nome = 'Equipe Movia'
					   and detalhe ->> 'perfil' = '%s'""".formatted(codigo))).isEqualTo(8);
			// Oferecido nos painéis de Usuários.
			String doCadastro = chamar(entrar("marcela.bastos@exemplo.com.br"), get("/api/usuarios/perfis"))
				.getContentAsString(StandardCharsets.UTF_8);
			assertThat(JsonPath.<List<String>>read(doCadastro, "$[*].nome")).contains("Encarregado de garagem");

			// Uma pessoa da IML só com ele.
			String email = "encarregado." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
			vincularComoDono(IML, email, codigo);
			ClienteDaApi encarregado = entrar(email);
			String sessao = encarregado.sessao().getContentAsString(StandardCharsets.UTF_8);
			assertThat(JsonPath.<List<String>>read(sessao, "$.permissoes"))
				.containsExactlyInAnyOrder("acessar_onibus", "acessar_manutencao", "gerar_os");
			assertThat(chamar(encarregado, get("/api/onibus")).getStatus()).isEqualTo(200);
			assertThat(chamar(encarregado, get("/api/escala")).getStatus()).isEqualTo(403);
			assertThat(chamar(encarregado, get("/api/viagens")).getStatus()).isEqualTo(403);
			assertThat(enviar(encarregado, post("/api/manutencao/os"), "{}").getStatus()).isNotEqualTo(403);

			// CA-7: com vínculo, não exclui.
			MockHttpServletResponse recusa = chamar(equipe, delete("/api/plataforma/perfis/" + codigo).with(csrf()));
			assertThat(recusa.getStatus()).isEqualTo(422);
			assertThat(JsonPath.<String>read(recusa.getContentAsString(StandardCharsets.UTF_8), "$.title"))
				.isEqualTo("1 usuário tem este perfil. Troque o perfil deles antes de excluir.");
			executarComoDono(IML, "delete from movia.vinculo where usuario_id = (select id from movia.usuario where email = '"
					+ email + "')");
		}
		finally {
			MockHttpServletResponse excluido = chamar(equipe, delete("/api/plataforma/perfis/" + codigo).with(csrf()));
			assertThat(excluido.getStatus()).isEqualTo(204);
		}
		assertThat(contarComoDono("select count(*) from movia.perfil where codigo = '" + codigo + "'")).isZero();
	}

	@Test
	void ca4_validacoes() throws Exception {
		ClienteDaApi equipe = equipe();
		assertThat(erro(enviar(equipe, post("/api/plataforma/perfis"), "{\"nome\": \" \", \"permissoes\": [\"acessar_onibus\"]}"),
				"nome")).isEqualTo("Informe o nome");
		assertThat(erro(enviar(equipe, post("/api/plataforma/perfis"), "{\"nome\": \"tráfego\", \"permissoes\": [\"acessar_onibus\"]}"),
				"nome")).isEqualTo("Já existe um perfil com este nome.");
		assertThat(erro(enviar(equipe, post("/api/plataforma/perfis"), "{\"nome\": \"Sem nada\", \"permissoes\": []}"),
				"permissoes")).isEqualTo("Escolha pelo menos uma permissão.");
		assertThat(erro(enviar(equipe, post("/api/plataforma/perfis"), "{\"nome\": \"Só OS\", \"permissoes\": [\"gerar_os\"]}"),
				"permissoes")).isEqualTo("Marque também o acesso a Manutenção.");
		assertThat(contarComoDono("select count(*) from movia.perfil where nome in ('Sem nada', 'Só OS')")).isZero();
	}

	@Test
	void ca5_administradorEPadraoNaoMudamNemSaem() throws Exception {
		ClienteDaApi equipe = equipe();
		assertThat(enviar(equipe, put("/api/plataforma/perfis/administrador"),
				"{\"nome\": \"Administrador\", \"permissoes\": [\"acessar_onibus\"], \"versao\": 0}").getStatus())
			.isEqualTo(422);
		assertThat(chamar(equipe, delete("/api/plataforma/perfis/trafego").with(csrf())).getStatus()).isEqualTo(422);
		int versao = versao(equipe, "trafego");
		assertThat(enviar(equipe, put("/api/plataforma/perfis/trafego"),
				"{\"nome\": \"Trânsito\", \"permissoes\": [\"acessar_onibus\"], \"versao\": %d}".formatted(versao))
			.getStatus()).isEqualTo(422);
	}

	@Test
	void ca6_ca13_tirarAlterarEscalaDoTrafegoValeNaProximaRequisicao_eAVersaoVelhaRecebe409() throws Exception {
		ClienteDaApi equipe = equipe();
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		assertThat(enviar(julio, post("/api/escala/trocas"), "{}").getStatus()).isNotEqualTo(403);
		String trafego = chamar(equipe, get("/api/plataforma/perfis/trafego")).getContentAsString(StandardCharsets.UTF_8);
		List<String> antes = JsonPath.read(trafego, "$.permissoes");
		int versao = JsonPath.read(trafego, "$.versao");
		List<String> sem = antes.stream().filter(p -> !p.equals("alterar_escala")).toList();
		try {
			assertThat(enviar(equipe, put("/api/plataforma/perfis/trafego"), corpo("Tráfego", sem, versao)).getStatus())
				.isEqualTo(200);
			// A próxima troca do Júlio, na mesma sessão, já recebe 403.
			assertThat(enviar(julio, post("/api/escala/trocas"), "{}").getStatus()).isEqualTo(403);
			assertThat(JsonPath.<List<String>>read(julio.sessao().getContentAsString(StandardCharsets.UTF_8),
					"$.permissoes")).doesNotContain("alterar_escala");
			// CA-13: quem salva com a versão velha recebe 409, e nada é gravado.
			MockHttpServletResponse velha = enviar(equipe, put("/api/plataforma/perfis/trafego"), corpo("Tráfego", antes, versao));
			assertThat(velha.getStatus()).isEqualTo(409);
			assertThat(JsonPath.<String>read(velha.getContentAsString(StandardCharsets.UTF_8), "$.title"))
				.isEqualTo("Este perfil mudou enquanto você editava. Abra de novo para ver a versão atual.");
		}
		finally {
			assertThat(enviar(equipe, put("/api/plataforma/perfis/trafego"),
					corpo("Tráfego", antes, versao(equipe, "trafego"))).getStatus()).isEqualTo(200);
		}
		assertThat(enviar(julio, post("/api/escala/trocas"), "{}").getStatus()).isNotEqualTo(403);
	}

	@Test
	void ca8_ca9_ca11_variosPerfisPeloPainel_eOAdministradorFicaSozinho() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		try {
			assertThat(editarPerfis(marcela, JULIO, "\"trafego\", \"manutencao\"").getStatus()).isEqualTo(200);
			String lista = chamar(marcela, get("/api/usuarios")).getContentAsString(StandardCharsets.UTF_8);
			assertThat(JsonPath.<List<List<String>>>read(lista, "$[?(@.nome == 'Júlio Ramos')].perfis").getFirst())
				.containsExactly("trafego", "manutencao");
			assertThat(contarNoHistorico("""
					select count(*) from movia.historico
					 where entidade = 'usuario' and registro_id = '%s' and alteracoes @> '[{"campo": "perfil", "antes": "trafego",
					       "depois": "trafego,manutencao"}]'""".formatted(JULIO))).isEqualTo(1);
			ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
			assertThat(JsonPath.<String>read(julio.sessao().getContentAsString(StandardCharsets.UTF_8), "$.perfil.rotulo"))
				.isEqualTo("Tráfego · Manutenção");

			// CA-9: Administrador + Tráfego grava só o Administrador.
			assertThat(editarPerfis(marcela, JULIO, "\"administrador\", \"trafego\"").getStatus()).isEqualTo(200);
			String depois = chamar(marcela, get("/api/usuarios")).getContentAsString(StandardCharsets.UTF_8);
			assertThat(JsonPath.<List<List<String>>>read(depois, "$[?(@.nome == 'Júlio Ramos')].perfis").getFirst())
				.containsExactly("administrador");
		}
		finally {
			assertThat(editarPerfis(marcela, JULIO, "\"trafego\"").getStatus()).isEqualTo(200);
		}
		// CA-11: a Marcela não tira o próprio Administrador; o Sr. Lessa nem edita.
		assertThat(editarPerfis(marcela, MARCELA, "\"diretor\"").getStatus()).isEqualTo(422);
		assertThat(editarPerfis(entrar("diretor.lessa@exemplo.com.br"), JULIO, "\"diretor\"").getStatus()).isEqualTo(403);
	}

	@Test
	void ca10_novoUsuarioSemPerfilRecebe422() throws Exception {
		MockHttpServletResponse r = enviar(entrar("marcela.bastos@exemplo.com.br"), post("/api/usuarios"), """
				{"nome": "Sem Perfil", "email": "sem.perfil.050b@exemplo.com.br",
				 "acessos": [{"empresaId": "%s", "perfis": []}]}""".formatted(HML));
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(r.getContentAsString(StandardCharsets.UTF_8), "$.erros['acesso." + HML + "']"))
			.isEqualTo("Escolha pelo menos um perfil");
	}

	@Test
	void ca14_falhaNumClienteNaoDeixaOPerfilEmNenhum() throws Exception {
		executarComoDono(HML, """
				create function movia.falha_simulada_050b() returns trigger language plpgsql as $$
				begin raise exception 'falha simulada'; end $$;
				create trigger falha_simulada_050b before insert on movia.perfil
				    for each row when (new.codigo = 'falha_no_quinto') execute function movia.falha_simulada_050b();""");
		try {
			try {
				enviar(equipe(), post("/api/plataforma/perfis"),
						"{\"nome\": \"Falha no quinto\", \"permissoes\": [\"acessar_onibus\"]}");
			}
			catch (Exception esperado) {
				// A falha no banco sobe como erro da requisição.
			}
			assertThat(contarComoDono("select count(*) from movia.perfil where codigo = 'falha_no_quinto'")).isZero();
		}
		finally {
			executarComoDono(HML, "drop trigger falha_simulada_050b on movia.perfil; drop function movia.falha_simulada_050b();");
		}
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

	static String erro(MockHttpServletResponse r, String campo) throws Exception {
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(422);
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.erros." + campo);
	}

	int versao(ClienteDaApi equipe, String codigo) throws Exception {
		return JsonPath.read(chamar(equipe, get("/api/plataforma/perfis/" + codigo)).getContentAsString(
				StandardCharsets.UTF_8), "$.versao");
	}

	static String corpo(String nome, List<String> permissoes, int versao) {
		return "{\"nome\": \"%s\", \"permissoes\": [%s], \"versao\": %d}".formatted(nome,
				String.join(", ", permissoes.stream().map(p -> "\"" + p + "\"").toList()), versao);
	}

	MockHttpServletResponse editarPerfis(ClienteDaApi api, String pessoa, String perfis) throws Exception {
		MockHttpServletResponse painel = chamar(api, get("/api/usuarios/" + pessoa));
		if (painel.getStatus() != 200) {
			return painel;
		}
		String p = painel.getContentAsString(StandardCharsets.UTF_8);
		int versao = JsonPath.read(p, "$.versao");
		String nome = JsonPath.read(p, "$.nome");
		int versaoDoVinculo = JsonPath.<List<Integer>>read(p, "$.acessos[?(@.empresaId == '" + HML + "')].versao").getFirst();
		return enviar(api, put("/api/usuarios/" + pessoa), """
				{"versao": %d, "nome": "%s", "acessos": [{"empresaId": "%s", "perfis": [%s], "versao": %d}]}"""
			.formatted(versao, nome, HML, perfis, versaoDoVinculo));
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

	/** Soma a contagem em cada cliente, no contexto de cada um (o histórico não tem leitura sem filtro). */
	long contarNoHistorico(String sql) throws SQLException {
		long total = 0;
		List<String> empresas = new java.util.ArrayList<>();
		try (Connection c = dono(); Statement st = c.createStatement();
				ResultSet rs = st.executeQuery("select id from movia.listar_empresas()")) {
			while (rs.next()) {
				empresas.add(rs.getString(1));
			}
		}
		for (String empresa : empresas) {
			try (Connection c = dono(); Statement st = c.createStatement()) {
				c.setAutoCommit(false);
				st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
				ResultSet rs = st.executeQuery(sql);
				rs.next();
				total += rs.getLong(1);
				c.rollback();
			}
		}
		return total;
	}

	/** Uma pessoa nova com vínculo no cliente, só com o perfil dado (o dono lê sem filtro e grava no contexto). */
	void vincularComoDono(String empresa, String email, String perfil) throws SQLException {
		UUID id = UUID.randomUUID();
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("insert into movia.usuario (id, nome, email, senha_hash) values ('%s', 'Encarregado', '%s', '%s')"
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
