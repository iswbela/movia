package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.PlatformTransactionManager;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.Acesso;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.Permissao;
import br.com.movia.teste.AcessosDeTeste;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 050a com o seed da HML (o isolamento ligado): a sessão traz os perfis e as permissões, a API recusa com 403
 * o que a permissão não libera, o Administrador e o admin Movia têm o catálogo inteiro, o vínculo pode ter vários
 * perfis e nunca nenhum.
 */
@SpringBootTest
@AutoConfigureMockMvc
class PermissoesComOSeedTest {

	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000008";
	static final String VINCULO_DO_JULIO = "9c5a2f00-0000-4000-8000-000000000103";
	static final String MARCELA = "7b3e9d10-5a1c-4c2e-8f00-000000000007";

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_permissoes_seed");
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	PlatformTransactionManager transacoes;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	// --- Os perfis padrão (RN-1 e RN-4) ---

	@Test
	void rn4_osPerfisPadraoDoBancoSaoOsDaMatriz() throws SQLException {
		Map<String, Set<String>> doBanco = new java.util.LinkedHashMap<>();
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			ResultSet rs = st.executeQuery("""
					select p.codigo, coalesce(string_agg(pp.permissao, ',' order by pp.permissao), '') as permissoes
					  from movia.perfil p left join movia.perfil_permissao pp on pp.perfil_id = p.id
					 where p.empresa_id = movia.empresa_atual()
					 group by p.codigo, p.ordem order by p.ordem""");
			while (rs.next()) {
				String lista = rs.getString(2);
				doBanco.put(rs.getString(1), lista.isEmpty() ? Set.of() : Set.of(lista.split(",")));
			}
			c.rollback();
		}
		assertThat(doBanco).isEqualTo(AcessosDeTeste.PERMISSOES_PADRAO);
		// Toda permissão gravada existe no catálogo do código (RN-1).
		Set<String> gravadas = new TreeSet<>();
		doBanco.values().forEach(gravadas::addAll);
		assertThat(Permissao.catalogo()).containsAll(gravadas);
	}

	// --- CA-4: a API recusa sem a permissão, e nada é gravado ---

	@Test
	void ca4_julioRecebe403AoAbrirOsImportarOnibusEAjustarPonto() throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		long osAntes = contar("select count(*) from movia.ordem_servico");
		long importacoesAntes = contar("select count(*) from movia.importacao");
		long ajustesAntes = contar("select count(*) from movia.ponto_ajuste");
		String onibus = valor("select id::text from movia.veiculo where prefixo = '1005'");
		String motorista = valor("select id::text from movia.motorista order by nome limit 1");

		MockHttpServletResponse os = postar(julio, "/api/manutencao/os", """
				{"onibus": "%s", "tipo": "corretiva", "descricao": "Revisão", "origem": "trafego",
				 "impedeRodar": false, "oficina": "propria"}""".formatted(onibus));
		assertThat(os.getStatus()).isEqualTo(403);
		assertThat(JsonPath.<String>read(os.getContentAsString(StandardCharsets.UTF_8), "$.title"))
			.isEqualTo("Seu perfil não tem acesso a esta área.");
		assertThat(os.getContentType()).startsWith(MediaType.APPLICATION_PROBLEM_JSON_VALUE);

		MockMultipartFile planilha = new MockMultipartFile("arquivo", "frota.csv", "text/csv",
				"Prefixo;Placa\n9001;ABC1D23\n".getBytes(StandardCharsets.UTF_8));
		MockHttpServletResponse importacao = mvc
			.perform(multipart("/api/importacoes/onibus").file(planilha)
				.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, julio.cookieDaSessao()))
				.with(csrf()))
			.andReturn()
			.getResponse();
		assertThat(importacao.getStatus()).isEqualTo(403);

		MockHttpServletResponse ajuste = postar(julio, "/api/ponto/motoristas/" + motorista + "/ajustes", """
				{"tipo": "inclusao", "dia": "2026-09-11", "hora": "08:00", "motivo": "Papeleta"}""");
		assertThat(ajuste.getStatus()).isEqualTo(403);
		assertThat(JsonPath.<String>read(ajuste.getContentAsString(StandardCharsets.UTF_8), "$.title"))
			.isEqualTo("Seu perfil não tem acesso a esta área.");

		assertThat(contar("select count(*) from movia.ordem_servico")).isEqualTo(osAntes);
		assertThat(contar("select count(*) from movia.importacao")).isEqualTo(importacoesAntes);
		assertThat(contar("select count(*) from movia.ponto_ajuste")).isEqualTo(ajustesAntes);
	}

	// --- CA-5: vários perfis no vínculo ---

	@Test
	void ca5_julioComTrafegoEManutencao_veOsDoisNoTopo_eTrocaNaEscalaEAbreOs() throws Exception {
		executarComoDono(HML, """
				insert into movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id)
				select p.empresa_id, '%s', p.id from movia.perfil p
				 where p.codigo = 'manutencao' and p.empresa_id = movia.empresa_atual()"""
			.formatted(VINCULO_DO_JULIO));
		try {
			ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
			String sessao = julio.sessao().getContentAsString(StandardCharsets.UTF_8);
			assertThat(JsonPath.<String>read(sessao, "$.perfil.rotulo")).isEqualTo("Tráfego · Manutenção");
			assertThat(JsonPath.<List<String>>read(sessao, "$.perfis[*].codigo")).containsExactly("trafego",
					"manutencao");
			assertThat(JsonPath.<List<String>>read(sessao, "$.permissoes")).contains("alterar_escala", "gerar_os");

			// Passa da autorização nas duas (o corpo vazio é recusado depois, pela validação).
			assertThat(postar(julio, "/api/escala/trocas", "{}").getStatus()).isNotEqualTo(403);
			assertThat(postar(julio, "/api/manutencao/os", "{}").getStatus()).isNotEqualTo(403);
		}
		finally {
			executarComoDono(HML, """
					delete from movia.vinculo_perfil vp using movia.perfil p
					 where vp.perfil_id = p.id and p.codigo = 'manutencao' and vp.vinculo_id = '%s'"""
				.formatted(VINCULO_DO_JULIO));
		}
	}

	// --- CA-6: nunca zero perfis ---

	@Test
	void ca6_vinculoSemPerfilRecusadoPelaApiEPeloBanco() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		String email = "sem.perfil." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		MockHttpServletResponse r = postar(marcela, "/api/usuarios", """
				{"nome": "Sem Perfil", "email": "%s", "acessos": [{"empresaId": "%s", "perfil": null}]}"""
			.formatted(email, HML));
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(contar("select count(*) from movia.vinculo v where not exists "
				+ "(select 1 from movia.vinculo_perfil vp where vp.vinculo_id = v.id)")).isZero();

		// Direto no banco: o vínculo sem nenhum perfil não passa do fim da transação.
		Throwable erro = catchThrowable(() -> executarComoDono(HML, """
				insert into movia.vinculo (id, empresa_id, usuario_id)
				values (gen_random_uuid(), '%s', '7b3e9d10-5a1c-4c2e-8f00-000000000006')""".formatted(HML)));
		assertThat(erro).hasStackTraceContaining("pelo menos um perfil");
		// Tirar o último perfil de um vínculo também não passa.
		Throwable semOUltimo = catchThrowable(() -> executarComoDono(HML,
				"delete from movia.vinculo_perfil where vinculo_id = '%s'".formatted(VINCULO_DO_JULIO)));
		assertThat(semOUltimo).hasStackTraceContaining("pelo menos um perfil");
	}

	// --- CA-7: Administrador ---

	@Test
	void ca7_marcelaAdministradora_veUsuariosEConfiguracoes_eTemOCatalogoInteiro() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		String sessao = marcela.sessao().getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<String>read(sessao, "$.perfil.rotulo")).isEqualTo("Administrador");
		assertThat(JsonPath.<Boolean>read(sessao, "$.administrador")).isTrue();
		assertThat(JsonPath.<Boolean>read(sessao, "$.adminDoSistema")).isFalse();
		assertThat(JsonPath.<List<String>>read(sessao, "$.permissoes"))
			.containsExactlyInAnyOrderElementsOf(Permissao.catalogo());
		assertThat(chamar(marcela, get("/api/usuarios")).getStatus()).isEqualTo(200);
		assertThat(chamar(marcela, get("/api/configuracoes")).getStatus()).isEqualTo(200);
		assertThat(chamar(marcela, get("/api/plataforma/clientes")).getStatus()).isEqualTo(403);
	}

	@Test
	void ca7_umaPermissaoNovaNoCatalogoChegaAoAdministradorSemMaisNada() {
		List<String> comANova = new ArrayList<>(Permissao.catalogo());
		comANova.add("permissao_nova_de_teste");
		AcessosJdbc comCatalogoNovo = new AcessosJdbc(jdbc, transacoes, comANova);

		Acesso daMarcela = EmpresaContexto.executarComo(UUID.fromString(HML),
				() -> comCatalogoNovo.daPessoa(UUID.fromString(MARCELA), false));
		assertThat(daMarcela.permissoes()).contains("permissao_nova_de_teste");
		// O diretor não ganha: o perfil dele guarda a lista dele.
		Acesso doDiretor = EmpresaContexto.executarComo(UUID.fromString(HML),
				() -> comCatalogoNovo.daPessoa(UUID.fromString("7b3e9d10-5a1c-4c2e-8f00-000000000001"), false));
		assertThat(doDiretor.permissoes()).doesNotContain("permissao_nova_de_teste");
	}

	// --- CA-8: admin Movia ---

	@Test
	void ca8_equipeMovia_naHmlENaIml_temAsPermissoesDoAdministradorEAPlataforma() throws Exception {
		ClienteDaApi equipe = new ClienteDaApi(mvc);
		assertThat(equipe.entrar("equipe.movia@exemplo.com.br", BancoComOSeed.SENHA_DO_SEED, false).getStatus())
			.isEqualTo(200);
		for (String empresa : List.of(HML, IML)) {
			assertThat(equipe.escolher(UUID.fromString(empresa)).getStatus()).isEqualTo(200);
			String sessao = equipe.sessao().getContentAsString(StandardCharsets.UTF_8);
			assertThat(JsonPath.<String>read(sessao, "$.perfil.rotulo")).as(empresa).isEqualTo("Admin do sistema");
			assertThat(JsonPath.<Boolean>read(sessao, "$.adminDoSistema")).isTrue();
			assertThat(JsonPath.<Boolean>read(sessao, "$.administrador")).isTrue();
			assertThat(JsonPath.<List<String>>read(sessao, "$.permissoes"))
				.containsExactlyInAnyOrderElementsOf(Permissao.catalogo());
			assertThat(chamar(equipe, get("/api/plataforma/clientes")).getStatus()).isEqualTo(200);
			assertThat(chamar(equipe, get("/api/usuarios")).getStatus()).isEqualTo(200);
		}
	}

	// --- CA-11: Cliente continua sem a gestão ---

	@Test
	void ca11_renataClienteContinuaSemPermissao() throws Exception {
		ClienteDaApi renata = entrar("renata.duarte@exemplo.com.br");
		String sessao = renata.sessao().getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<Boolean>read(sessao, "$.perfil.acessaGestao")).isFalse();
		assertThat(JsonPath.<String>read(sessao, "$.perfil.rotulo")).isEqualTo("Cliente");
		assertThat(JsonPath.<List<String>>read(sessao, "$.permissoes")).isEmpty();
		assertThat(renata.inicio().getStatus()).isEqualTo(403);
	}

	// --- Apoio ---

	ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req) throws Exception {
		return mvc.perform(api.comSessao(req)).andReturn().getResponse();
	}

	MockHttpServletResponse postar(ClienteDaApi api, String url, String corpo) throws Exception {
		return mvc.perform(api.comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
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

	long contar(String sql) throws SQLException {
		return Long.parseLong(valor(sql));
	}

	String valor(String sql) throws SQLException {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			ResultSet rs = st.executeQuery(sql);
			rs.next();
			String v = rs.getString(1);
			c.rollback();
			return v;
		}
	}

}
