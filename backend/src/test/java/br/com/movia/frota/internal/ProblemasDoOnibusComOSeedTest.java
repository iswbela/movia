package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 037c: a rota da aba Problemas ({@code GET /api/onibus/{id}/problemas}) e a da aba Manutenção da
 * 024 ({@code GET /api/manutencao/onibus/{id}}) com a massa da HML (seed do perfil local, isolamento
 * ligado), D = 06/10/2026 e o relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(ProblemasDoOnibusComOSeedTest.ComRelogio.class)
class ProblemasDoOnibusComOSeedTest {

	static final String BANCO = "movia_problemas_onibus_seed";
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String DIRETOR = ListaDeOnibusComOSeedTest.DIRETOR;
	static final String ADMIN = ListaDeOnibusComOSeedTest.ADMIN;
	static final String EDSON = ListaDeOnibusComOSeedTest.MANUTENCAO;
	static final String JULIO = "julio.ramos@exemplo.com.br";
	static final String RENATA = "renata.duarte@exemplo.com.br";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(ListaDeOnibusComOSeedTest.DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, BANCO);
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca1_1009ComAQuebraOc0405EmAndamento_oAvisoLigadoNaoRepete() throws Exception {
		List<Map<String, Object>> itens = problemas(entrar(DIRETOR), "1009");
		assertThat(itens).hasSize(1);
		assertThat(itens.getFirst()).containsEntry("origem", "ocorrencia")
			.containsEntry("data", "2026-10-06")
			.containsEntry("hora", "05:28")
			.containsEntry("tipo", "quebra")
			.containsEntry("numero", "OC-0405")
			.containsEntry("situacao", "andamento");
		assertThat((String) itens.getFirst().get("descricao"))
			.startsWith("Pane elétrica: ônibus 1009 não ligou após a parada no ponto 2");
		assertThat(emAberto(itens)).isEqualTo(1);
	}

	@Test
	void ca2_1006AvariaResolvida_e1003ObjetoEsquecidoResolvido() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		List<Map<String, Object>> i1006 = problemas(diretor, "1006");
		assertThat(i1006).hasSize(1);
		assertThat(i1006.getFirst()).containsEntry("data", "2026-10-03")
			.containsEntry("hora", "14:12")
			.containsEntry("tipo", "avaria")
			.containsEntry("numero", "OC-0402")
			.containsEntry("situacao", "resolvido");
		assertThat(emAberto(i1006)).isZero();

		List<Map<String, Object>> i1003 = problemas(diretor, "1003");
		assertThat(i1003).hasSize(1);
		assertThat(i1003.getFirst()).containsEntry("data", "2026-10-05")
			.containsEntry("hora", "22:41")
			.containsEntry("tipo", "objeto_esquecido")
			.containsEntry("numero", "OC-0403")
			.containsEntry("situacao", "resolvido");
	}

	@Test
	void ca3_avisoPneuFuradoNo1004EmAbertoNoTopo_eResolvidoDepois() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		String id1004 = id(admin, "1004");
		int antes = problemas(admin, "1004").size();
		MockHttpServletResponse aviso = mvc.perform(admin.comSessao(post("/api/pendencias")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"categoria\": \"pneu_furado\", \"veiculoId\": \"%s\", \"impedeRodar\": true, \"papel\": \"manutencao\"}"
				.formatted(id1004)))
			.andReturn()
			.getResponse();
		assertThat(aviso.getStatus()).as(aviso.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(201);
		String pendencia = JsonPath.read(aviso.getContentAsString(StandardCharsets.UTF_8), "$.id");

		List<Map<String, Object>> itens = problemas(entrar(DIRETOR), "1004");
		assertThat(itens).hasSize(antes + 1);
		assertThat(itens.getFirst()).containsEntry("origem", "aviso")
			.containsEntry("id", pendencia)
			.containsEntry("categoria", "Pneu furado")
			.containsEntry("situacao", "aberto")
			.containsEntry("data", "2026-10-06");
		assertThat(emAberto(itens)).isEqualTo(1);

		MockHttpServletResponse resolvido = mvc
			.perform(admin.comSessao(post("/api/pendencias/" + pendencia + "/resolver"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"texto\": \"Pneu trocado na garagem.\"}"))
			.andReturn()
			.getResponse();
		assertThat(resolvido.getStatus()).as(resolvido.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		List<Map<String, Object>> depois = problemas(entrar(DIRETOR), "1004");
		assertThat(depois.getFirst()).containsEntry("id", pendencia).containsEntry("situacao", "resolvido");
		assertThat(emAberto(depois)).isZero();
	}

	@Test
	void d042_rn12_ca8_ca9_cadaProblemaTrazAOsLigadaEAGravidade() throws Exception {
		ClienteDaApi edson = entrar(EDSON);
		Map<String, Object> oc0405 = problemas(edson, "1009").getFirst();
		assertThat(oc0405).containsEntry("numero", "OC-0405")
			.containsEntry("gravidade", "alta")
			.containsEntry("os", idDaOs(edson, "1009", "OS-0241"));

		ClienteDaApi diretor = entrar(DIRETOR);
		assertThat(problemas(diretor, "1006").getFirst()).containsEntry("numero", "OC-0402")
			.containsEntry("os", idDaOs(diretor, "1006", "OS-0235"));
		// Sem OS ligada: nula (OC-0403, objeto esquecido no 1003).
		assertThat(problemas(diretor, "1003").getFirst()).containsEntry("numero", "OC-0403").containsEntry("os", null);
	}

	@Test
	void d042_rn12_semOsNaOcorrencia_valeADoAvisoLigado_eNoAvisoSemOcorrenciaADele() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String id1013 = id(diretor, "1013");
		String os = idDaOs(diretor, "1009", "OS-0241");
		UUID ocorrencia = UUID.randomUUID();
		UUID avisoLigado = UUID.randomUUID();
		UUID avisoSolto = UUID.randomUUID();
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (PreparedStatement st = c.prepareStatement("""
					insert into movia.ocorrencia (id, empresa_id, numero, data_hora, tipo, gravidade, status, descricao,
					    veiculo_id, registrada_por)
					values (?, ?, 'OC-9980', timestamptz '2026-10-05 10:00-03', 'avaria', 'baixa', 'aberta',
					    'Avaria do teste.', ?, 'tráfego')""")) {
				st.setObject(1, ocorrencia);
				st.setObject(2, UUID.fromString(HML));
				st.setObject(3, UUID.fromString(id1013));
				st.executeUpdate();
			}
			for (UUID aviso : List.of(avisoLigado, avisoSolto)) {
				try (PreparedStatement st = c.prepareStatement("""
						insert into movia.pendencia (id, empresa_id, tipo, origem, categoria, veiculo_id, impede_rodar,
						    responsavel_papel, status, avisada_por, avisada_por_nome, avisada_em, ocorrencia_id, os_id)
						values (?, ?, 'problema', 'manual', 'outro', ?, false, 'manutencao', 'aberta', ?, 'Teste',
						    timestamptz '2026-10-05 11:00-03', ?, ?)""")) {
					st.setObject(1, aviso);
					st.setObject(2, UUID.fromString(HML));
					st.setObject(3, UUID.fromString(id1013));
					st.setObject(4, UUID.randomUUID());
					st.setObject(5, aviso.equals(avisoLigado) ? ocorrencia : null);
					st.setObject(6, UUID.fromString(os));
					st.executeUpdate();
				}
			}
			c.commit();
		}

		List<Map<String, Object>> itens = problemas(diretor, "1013");
		assertThat(itens).filteredOn(i -> ocorrencia.toString().equals(i.get("id")))
			.singleElement()
			.satisfies(i -> assertThat(i).containsEntry("os", os).containsEntry("gravidade", "baixa"));
		assertThat(itens).filteredOn(i -> avisoSolto.toString().equals(i.get("id")))
			.singleElement()
			.satisfies(i -> assertThat(i).containsEntry("os", os).containsEntry("gravidade", null));
		// O aviso ligado à ocorrência não repete (037c).
		assertThat(itens).noneMatch(i -> avisoLigado.toString().equals(i.get("id")));
	}

	private String idDaOs(ClienteDaApi api, String prefixo, String numero) throws Exception {
		List<String> ids = JsonPath.read(ler(api, "/api/manutencao/onibus/" + id(api, prefixo)),
				"$.os[?(@.numero == '" + numero + "')].id");
		assertThat(ids).as(numero).hasSize(1);
		return ids.getFirst();
	}

	@Test
	void ca4_1010SemProblemas_eAOcorrenciaDe91DiasNaoEntra() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		assertThat(problemas(diretor, "1010")).isEmpty();
		String id1010 = id(diretor, "1010");
		// 91 dias antes de 06/10/2026 é 07/07; 90 dias, 08/07 (ainda entra).
		inserirOcorrencia("OC-9991", "2026-07-07 10:00", id1010);
		assertThat(problemas(diretor, "1010")).isEmpty();
		inserirOcorrencia("OC-9990", "2026-07-08 10:00", id1010);
		assertThat(problemas(diretor, "1010")).extracting(i -> i.get("numero")).containsExactly("OC-9990");
	}

	@Test
	void ca5_ca6_manutencaoDo1009_1006E1012() throws Exception {
		ClienteDaApi edson = entrar(EDSON);
		String m1009 = ler(edson, "/api/manutencao/onibus/" + id(edson, "1009"));
		assertThat(JsonPath.<List<Object>>read(m1009, "$.plano")).hasSize(5);
		assertThat(JsonPath.<List<String>>read(m1009, "$.os[?(@.numero == 'OS-0241')].status"))
			.containsExactly("em_diagnostico");
		assertThat(JsonPath.<List<Boolean>>read(m1009, "$.os[?(@.numero == 'OS-0241')].impedeRodar"))
			.containsExactly(true);
		assertThat(JsonPath.<List<String>>read(m1009, "$.os[?(@.status == 'concluida')].numero")).isEmpty();

		String m1006 = ler(edson, "/api/manutencao/onibus/" + id(edson, "1006"));
		List<Map<String, Object>> concluidas = JsonPath.read(m1006, "$.os[?(@.status == 'concluida')]");
		assertThat(concluidas).hasSize(1);
		assertThat(concluidas.getFirst()).containsEntry("numero", "OS-0235")
			.containsEntry("descricao", "Troca do retrovisor direito.");
		assertThat(new BigDecimal(concluidas.getFirst().get("custoPecas").toString())
			.add(new BigDecimal(concluidas.getFirst().get("custoMaoObra").toString()))).isEqualByComparingTo("800");

		String m1012 = ler(edson, "/api/manutencao/onibus/" + id(edson, "1012"));
		assertThat(JsonPath.<List<String>>read(m1012, "$.os[?(@.numero == 'OS-0230')].status"))
			.containsExactly("cancelada");
	}

	@Test
	void ca11_trafegoEManutencaoVeemComoODiretor_clienteEMotorista403() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		List<Map<String, Object>> doDiretor = problemas(diretor, "1009");
		assertThat(problemas(entrar(JULIO), "1009")).isEqualTo(doDiretor);
		assertThat(problemas(entrar(EDSON), "1009")).isEqualTo(doDiretor);

		String id1009 = id(diretor, "1009");
		assertThat(pedir(entrar(RENATA), "/api/onibus/" + id1009 + "/problemas").getStatus()).isEqualTo(403);
		assertThat(pedir(entrar(criarUsuarioNaHml("motorista")), "/api/onibus/" + id1009 + "/problemas").getStatus())
			.isEqualTo(403);
	}

	@Test
	void ca11_aManutencaoNaoVeOcorrenciaQueNaoEDeVeiculo() throws Exception {
		// OC-0403 (objeto esquecido) no 1003: a manutenção só vê quebra e avaria (023, RN-4).
		assertThat(problemas(entrar(DIRETOR), "1003")).hasSize(1);
		assertThat(problemas(entrar(EDSON), "1003")).isEmpty();
	}

	private static long emAberto(List<Map<String, Object>> itens) {
		return itens.stream().filter(i -> !"resolvido".equals(i.get("situacao"))).count();
	}

	private List<Map<String, Object>> problemas(ClienteDaApi api, String prefixo) throws Exception {
		return JsonPath.read(ler(api, "/api/onibus/" + id(api, prefixo) + "/problemas"), "$");
	}

	private String id(ClienteDaApi api, String prefixo) throws Exception {
		List<String> ids = JsonPath.read(ler(api, "/api/onibus"), "$[?(@.prefixo == '" + prefixo + "')].id");
		assertThat(ids).as(prefixo).hasSize(1);
		return ids.getFirst();
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse pedir(ClienteDaApi api, String caminho) throws Exception {
		return mvc.perform(api.comSessao(get(caminho))).andReturn().getResponse();
	}

	private String ler(ClienteDaApi api, String caminho) throws Exception {
		MockHttpServletResponse r = pedir(api, caminho);
		assertThat(r.getStatus()).as(caminho).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static void inserirOcorrencia(String numero, String quando, String veiculo) throws SQLException {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (PreparedStatement st = c.prepareStatement("""
					insert into movia.ocorrencia (id, empresa_id, numero, data_hora, tipo, gravidade, status, descricao,
					    veiculo_id, registrada_por)
					values (?, ?, ?, (?::timestamp) at time zone 'America/Sao_Paulo', 'quebra', 'media', 'resolvida',
					    'Ocorrência antiga do teste.', ?, 'tráfego')""")) {
				st.setObject(1, UUID.randomUUID());
				st.setObject(2, UUID.fromString(HML));
				st.setString(3, numero);
				st.setString(4, quando);
				st.setObject(5, UUID.fromString(veiculo));
				st.executeUpdate();
			}
			c.commit();
		}
	}

	/** Um usuário da HML criado no teste, com o perfil dado; devolve o e-mail. */
	private static String criarUsuarioNaHml(String perfil) throws SQLException {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = UUID.randomUUID();
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement st = c.prepareStatement(
					"insert into movia.usuario (id, nome, email, senha_hash, ativo) values (?, ?, ?, ?, true)")) {
				st.setObject(1, usuario);
				st.setString(2, "Usuário " + perfil);
				st.setString(3, email);
				st.setString(4,
						PasswordEncoderFactories.createDelegatingPasswordEncoder().encode(BancoComOSeed.SENHA_DO_SEED));
				st.executeUpdate();
			}
			contexto(c);
			try (PreparedStatement st = c.prepareStatement(
					"with d (id, empresa_id, usuario_id, perfil, ativo) as (values (?::uuid, ?::uuid, ?::uuid, ?::text, true)), v as (insert into movia.vinculo (id, empresa_id, usuario_id, ativo) select id, empresa_id, usuario_id, ativo from d returning id, empresa_id) insert into movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id) select v.empresa_id, v.id, p.id from v join d on true join movia.perfil p on p.empresa_id = v.empresa_id and p.codigo = d.perfil")) {
				st.setObject(1, UUID.randomUUID());
				st.setObject(2, UUID.fromString(HML));
				st.setObject(3, usuario);
				st.setString(4, perfil);
				st.executeUpdate();
			}
			c.commit();
		}
		return email;
	}

	private static void contexto(Connection c) throws SQLException {
		try (Statement st = c.createStatement()) {
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
		}
	}

	/** O banco do seed, com o papel dono (que também passa pelo RLS forçado). */
	private static Connection conectar() throws SQLException {
		String url = PostgresDeTeste.container().getJdbcUrl().replace("/movia", "/" + BANCO);
		return DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

}
