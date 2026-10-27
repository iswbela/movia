package br.com.movia.ponto.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import jakarta.servlet.http.Cookie;
import tools.jackson.databind.json.JsonMapper;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 047b com a massa da HML e o AFD fictício de setembro da 047a (ver {@link PontoComOSeedTest}): o dia
 * incompleto do Caio Barros (05/09), a dupla pegada do Cícero Valadares (01/09) e a jornada noturna do Bruno Carvalho
 * (05/09). Os testes rodam pelo nome: a importação (a00) vem antes do resto.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.MethodName.class)
class AjustesDoPontoComOSeedTest {

	static final String HML = PontoComOSeedTest.HML;
	static final String EVS = PontoComOSeedTest.EVS;
	static final String SETEMBRO = PontoComOSeedTest.SETEMBRO;

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_ponto_ajuste_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	final JsonMapper json = JsonMapper.builder().build();

	ClienteDaApi patricia;

	/** A correção do CA-2, desfeita no CA-9. */
	String correcaoDoCicero;

	@BeforeAll
	void entrar() throws Exception {
		patricia = entrar(PontoComOSeedTest.ADMINISTRATIVO);
	}

	@Test
	void a00_importaOAfdDeSetembro() throws Exception {
		byte[] afd;
		try (InputStream in = getClass().getResourceAsStream("/ponto/AFD-ficticio-setembro.txt")) {
			afd = in.readAllBytes();
		}
		MockMultipartFile arquivo = new MockMultipartFile("arquivo", "AFD.txt", "text/plain", afd);
		MockHttpServletResponse r = mvc.perform(multipart("/api/ponto/importacoes").file(arquivo)
			.cookie(new Cookie(ClienteDaApi.COOKIE, patricia.cookieDaSessao()))
			.with(csrf())).andReturn().getResponse();
		assertThat(r.getStatus()).isEqualTo(201);
	}

	// --- CA-1 ---

	@Test
	void ca01_incluiABatidaQueFalta_oDiaFicaCompleto_eOsTotaisMudam() throws Exception {
		String caio = idDo("Caio Barros");
		Map<String, Object> antes = linha(ler(SETEMBRO), "Caio Barros");
		assertThat(antes.get("incompletos")).isEqualTo(1);
		String gaveta = ler(dia(caio, "2026-09-05"));
		assertThat(JsonPath.<Boolean>read(gaveta, "$.dia.incompleto")).isTrue();
		List<Integer> minutos = JsonPath.read(gaveta, "$.lancamentos[*].minuto");
		assertThat(minutos).hasSize(3);
		int falta = (minutos.get(0) + minutos.get(1)) / 2;

		String depois = ajustar(caio, Map.of("tipo", "inclusao", "dia", "2026-09-05", "hora", hhmm(falta), "motivo",
				"Esqueceu de bater"), 201);
		assertThat(JsonPath.<Boolean>read(depois, "$.dia.incompleto")).isFalse();
		assertThat(JsonPath.<Integer>read(depois, "$.dia.trabalhado")).isPositive();
		List<Map<String, Object>> incluida = JsonPath.read(depois, "$.lancamentos[?(@.origem == 'ajuste')]");
		assertThat(incluida).hasSize(1);
		assertThat(incluida.getFirst()).containsEntry("autor", "Patrícia Moura")
			.containsEntry("motivo", "Esqueceu de bater")
			.containsEntry("situacao", "valida")
			.containsEntry("hora", hhmm(falta));

		Map<String, Object> mes = linha(ler(SETEMBRO), "Caio Barros");
		assertThat(mes.get("incompletos")).isEqualTo(0);
		assertThat((Integer) mes.get("trabalhado")).isGreaterThan((Integer) antes.get("trabalhado"));
		List<Map<String, Object>> noEspelho = JsonPath.read(ler("/api/ponto/motoristas/" + caio + "?mes=2026-09"),
				"$.dias[?(@.data == '2026-09-05')].batidas[?(@.ajuste == true)]");
		assertThat(noEspelho).hasSize(1);
	}

	// --- CA-2 ---

	@Test
	void ca02_corrigeABatidaImportada_aOriginalFicaRiscadaAoLadoDaNova() throws Exception {
		String cicero = idDo("Cícero Valadares");
		String gaveta = ler(dia(cicero, "2026-09-01"));
		Map<String, Object> primeira = JsonPath.<List<Map<String, Object>>>read(gaveta, "$.lancamentos").getFirst();
		assertThat(primeira.get("origem")).isEqualTo("relogio");
		assertThat(primeira.get("nsr")).isNotNull();
		int nova = (Integer) primeira.get("minuto") + 5;
		long importadasAntes = contar("select count(*) from movia.ponto_batida");

		String depois = ajustar(cicero, Map.of("tipo", "correcao", "dia", "2026-09-01", "alvo", primeira.get("chave"),
				"hora", hhmm(nova), "motivo", "Relógio com defeito"), 201);
		List<Map<String, Object>> lancamentos = JsonPath.read(depois, "$.lancamentos");
		assertThat(lancamentos).hasSize(5);
		Map<String, Object> riscada = lancamentos.get(0);
		assertThat(riscada).containsEntry("chave", primeira.get("chave"))
			.containsEntry("situacao", "corrigida")
			.containsEntry("corrigidaPara", hhmm(nova))
			.containsEntry("hora", primeira.get("hora"));
		assertThat(lancamentos.get(1)).containsEntry("hora", hhmm(nova)).containsEntry("origem", "ajuste");
		correcaoDoCicero = (String) lancamentos.get(1).get("desfazer");
		assertThat(JsonPath.<List<String>>read(depois, "$.dia.riscadas")).containsExactly((String) primeira.get("hora"));

		// RN-1: a importada continua lá, igual.
		assertThat(contar("select count(*) from movia.ponto_batida")).isEqualTo(importadasAntes);
		String id = ((String) primeira.get("chave")).substring(2);
		assertThat(contar("select count(*) from movia.ponto_batida where id = '" + id
				+ "' and to_char(marcada_em at time zone 'America/Sao_Paulo', 'HH24:MI') = '" + primeira.get("hora") + "'"))
			.isEqualTo(1);
		// Não se corrige de novo o que já foi corrigido.
		ajustar(cicero, Map.of("tipo", "desconsideracao", "dia", "2026-09-01", "alvo", primeira.get("chave"), "motivo",
				"Batida duplicada"), 409);
	}

	// --- CA-3 ---

	@Test
	void ca03_desconsideraABatidaDuplicada_saiDoCalculo_eContinuaVisivel() throws Exception {
		String bruno = idDo("Bruno Carvalho");
		String gaveta = ler(dia(bruno, "2026-09-05"));
		assertThat(JsonPath.<Integer>read(gaveta, "$.dia.trabalhado")).isEqualTo(8 * 60 + 30);
		String saida = JsonPath.<List<String>>read(gaveta, "$.lancamentos[?(@.hora == '05:30')].chave").getFirst();
		// A duplicada: uma batida a mais, um minuto depois; o dia fica incompleto.
		String comDuplicada = ajustar(bruno, Map.of("tipo", "inclusao", "dia", "2026-09-05", "hora", "05:31",
				"diaSeguinte", true, "motivo", "Papeleta"), 201);
		assertThat(JsonPath.<Boolean>read(comDuplicada, "$.dia.incompleto")).isTrue();

		String depois = ajustar(bruno, Map.of("tipo", "desconsideracao", "dia", "2026-09-05", "alvo", saida, "motivo",
				"Batida duplicada"), 201);
		assertThat(JsonPath.<Boolean>read(depois, "$.dia.incompleto")).isFalse();
		assertThat(JsonPath.<Integer>read(depois, "$.dia.trabalhado")).isEqualTo(8 * 60 + 31);
		assertThat(JsonPath.<List<String>>read(depois, "$.dia.batidas[*].hora")).containsExactly("21:00", "05:31");
		Map<String, Object> riscada = JsonPath.<List<Map<String, Object>>>read(depois,
				"$.lancamentos[?(@.chave == '" + saida + "')]").getFirst();
		assertThat(riscada).containsEntry("situacao", "desconsiderada")
			.containsEntry("motivoDoRisco", "Batida duplicada")
			.containsEntry("riscadaPor", "Patrícia Moura");
		assertThat(riscada.get("desfazer")).isNotNull();
	}

	// --- CA-4 e RN-5 ---

	@Test
	void ca04_semMotivoOuOutroSemTexto_recusa_eHorarioForaDoDia() throws Exception {
		String caio = idDo("Caio Barros");
		ajustar(caio, Map.of("tipo", "inclusao", "dia", "2026-09-10", "hora", "08:00"), 422);
		ajustar(caio, Map.of("tipo", "inclusao", "dia", "2026-09-10", "hora", "08:00", "motivo", "Preguiça"), 422);
		ajustar(caio, Map.of("tipo", "inclusao", "dia", "2026-09-10", "hora", "08:00", "motivo", "Outro"), 422);
		ajustar(caio, Map.of("tipo", "inclusao", "dia", "2026-09-10", "hora", "08:00", "motivo", "Outro", "texto",
				"x".repeat(201)), 422);
		// RN-5: até 12 h depois da meia-noite.
		ajustar(caio, Map.of("tipo", "inclusao", "dia", "2026-09-10", "hora", "12:00", "diaSeguinte", true, "motivo",
				"Papeleta"), 422);
		ajustar(caio, Map.of("tipo", "inclusao", "dia", "2026-09-10", "motivo", "Papeleta"), 422);
		assertThat(contar("select count(*) from movia.ponto_ajuste where dia = '2026-09-10'")).isZero();
	}

	// --- CA-5 ---

	@Test
	void ca05_quatroBatidasLancadasNumDiaSemBatida_calculaComoORelogio() throws Exception {
		String motorista = null;
		LocalDate livre = null;
		for (String nome : JsonPath.<List<String>>read(ler(SETEMBRO), "$.motoristas[*].nome")) {
			String espelho = ler("/api/ponto/motoristas/" + idDo(nome) + "?mes=2026-09");
			for (int d = 2; d <= 28 && livre == null; d++) {
				LocalDate dia = LocalDate.of(2026, 9, d);
				if (semBatida(espelho, dia.minusDays(1)) && semBatida(espelho, dia)
						&& semBatida(espelho, dia.plusDays(1))) {
					livre = dia;
					motorista = idDo(nome);
				}
			}
			if (livre != null) {
				break;
			}
		}
		assertThat(livre).as("um dia sem batida, entre dois dias sem batida").isNotNull();
		String depois = null;
		for (String h : List.of("08:00", "12:00", "13:00", "17:00")) {
			depois = ajustar(motorista, Map.of("tipo", "inclusao", "dia", livre.toString(), "hora", h, "motivo", "Outro",
					"texto", "Lançado da papeleta do motorista"), 201);
		}
		assertThat(JsonPath.<Boolean>read(depois, "$.dia.incompleto")).isFalse();
		assertThat(JsonPath.<Integer>read(depois, "$.dia.trabalhado")).isEqualTo(8 * 60);
		assertThat(JsonPath.<List<Map<String, Integer>>>read(depois, "$.dia.pares")).hasSize(2);
		assertThat(JsonPath.<List<String>>read(depois, "$.lancamentos[*].motivo"))
			.containsOnly("Lançado da papeleta do motorista");
	}

	// --- CA-6 ---

	@Test
	void ca06_diretorVeOsAjustesMasRecebe403AoAjustar() throws Exception {
		ClienteDaApi diretor = entrar(PontoComOSeedTest.DIRETOR);
		String caio = idDo("Caio Barros");
		MockHttpServletResponse r = chamar(diretor, get(dia(caio, "2026-09-05")));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<List<Object>>read(r.getContentAsString(StandardCharsets.UTF_8),
				"$.lancamentos[?(@.origem == 'ajuste')]")).hasSize(1);
		assertThat(chamar(diretor, post("/api/ponto/motoristas/" + caio + "/ajustes")
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(Map.of("tipo", "inclusao", "dia", "2026-09-11", "hora", "08:00", "motivo",
					"Papeleta"))))
			.getStatus()).isEqualTo(403);
		ClienteDaApi julio = entrar(PontoComOSeedTest.TRAFEGO);
		assertThat(chamar(julio, get(dia(caio, "2026-09-05"))).getStatus()).isEqualTo(403);
		assertThat(contar("select count(*) from movia.ponto_ajuste where dia = '2026-09-11'")).isZero();
	}

	// --- CA-7 ---

	@Test
	void ca07_ajusteEmBatidaDeOutraEmpresa_404() throws Exception {
		String caio = idDo("Caio Barros");
		String chave = JsonPath.<String>read(ler(dia(caio, "2026-09-05")), "$.lancamentos[0].chave");
		ClienteDaApi equipe = new ClienteDaApi(mvc);
		assertThat(equipe.entrar("equipe.movia@exemplo.com.br", BancoComOSeed.SENHA_DO_SEED, false).getStatus())
			.isEqualTo(200);
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		// O motorista da A, visto da B.
		assertThat(chamar(equipe, get(dia(caio, "2026-09-05"))).getStatus()).isEqualTo(404);
		assertThat(chamar(equipe, post("/api/ponto/motoristas/" + caio + "/ajustes").contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(Map.of("tipo", "desconsideracao", "dia", "2026-09-05", "alvo", chave,
					"motivo", "Batida duplicada"))))
			.getStatus()).isEqualTo(404);
		// A batida da A, num motorista da B (se a B tiver motorista na massa).
		String daB = umMotoristaDe(EVS);
		assertThat(daB == null ? 404 : chamar(equipe, post("/api/ponto/motoristas/" + daB + "/ajustes").contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(Map.of("tipo", "desconsideracao", "dia", "2026-09-05", "alvo", chave,
					"motivo", "Batida duplicada"))))
			.getStatus()).isEqualTo(404);
		// No banco: com a empresa B no contexto, não se lê nem se grava ajuste da A (RLS).
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_APP,
				PostgresDeTeste.SENHA_APP); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + EVS + "', true)");
			try (ResultSet rs = st.executeQuery("select count(*) from movia.ponto_ajuste")) {
				rs.next();
				assertThat(rs.getInt(1)).isZero();
			}
			assertThatThrownBy(() -> st.execute("insert into movia.ponto_ajuste (id, empresa_id, motorista_id, dia, tipo,"
					+ " batida_id, motivo, feito_por, feito_por_nome) values (gen_random_uuid(), '" + HML + "', '" + caio
					+ "', '2026-09-05', 'desconsideracao', '" + chave.substring(2) + "', 'Batida duplicada', gen_random_uuid(),"
					+ " 'Intruso')")).isInstanceOf(SQLException.class);
			c.rollback();
		}
	}

	// --- CA-8 ---

	@Test
	void ca08_cadaAjusteVaiParaOHistorico_comOAntesEODepois() throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			try (ResultSet rs = st.executeQuery("""
					select autor_nome, motivo, alteracoes::text, detalhe->>'tipo'
					  from movia.historico where entidade = 'ponto_ajuste' and detalhe->>'tipo' = 'correcao'""")) {
				assertThat(rs.next()).isTrue();
				assertThat(rs.getString(1)).isEqualTo("Patrícia Moura");
				assertThat(rs.getString(2)).isEqualTo("Relógio com defeito");
				assertThat(rs.getString(3)).contains("\"antes\": \"01/09").contains("\"depois\": \"01/09");
			}
			try (ResultSet rs = st.executeQuery(
					"select count(*) from movia.historico where entidade = 'ponto_ajuste'")) {
				rs.next();
				assertThat(rs.getInt(1)).isEqualTo(contar("select count(*) from movia.ponto_ajuste"));
			}
			c.rollback();
		}
		String gaveta = ler(dia(idDo("Cícero Valadares"), "2026-09-01"));
		List<String> textos = JsonPath.read(gaveta, "$.historico[*].texto");
		assertThat(textos).anyMatch(t -> t.startsWith("corrigiu ") && t.endsWith("(Relógio com defeito)"))
			.contains("importou o arquivo do relógio");
	}

	// --- CA-9 ---

	@Test
	void ca09_desfazerTambemEUmAjusteComMotivo_eNadaSome() throws Exception {
		String cicero = idDo("Cícero Valadares");
		long ajustes = contar("select count(*) from movia.ponto_ajuste");
		ajustar(cicero, Map.of("tipo", "desfazer", "ajuste", correcaoDoCicero), 422);
		String depois = ajustar(cicero, Map.of("tipo", "desfazer", "ajuste", correcaoDoCicero, "motivo", "Outro", "texto",
				"Corrigi o dia errado"), 201);
		List<Map<String, Object>> lancamentos = JsonPath.read(depois, "$.lancamentos");
		assertThat(lancamentos).hasSize(5);
		assertThat(lancamentos.get(0)).containsEntry("situacao", "valida").containsEntry("origem", "relogio");
		assertThat(lancamentos.get(1)).containsEntry("situacao", "desfeita")
			.containsEntry("motivoDoRisco", "Corrigi o dia errado");
		assertThat(JsonPath.<List<String>>read(depois, "$.historico[*].texto"))
			.anyMatch(t -> t.startsWith("desfez: corrigiu "));
		assertThat(contar("select count(*) from movia.ponto_ajuste")).isEqualTo(ajustes + 1);
		ajustar(cicero, Map.of("tipo", "desfazer", "ajuste", correcaoDoCicero, "motivo", "Papeleta"), 409);
		// A aplicação não apaga nem altera um ajuste.
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_APP,
				PostgresDeTeste.SENHA_APP); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			assertThatThrownBy(() -> st.execute("delete from movia.ponto_ajuste")).isInstanceOf(SQLException.class);
			c.rollback();
		}
	}

	// --- Apoio ---

	private boolean semBatida(String espelho, LocalDate dia) {
		List<List<Object>> batidas = JsonPath.read(espelho, "$.dias[?(@.data == '" + dia + "')].batidas");
		return batidas.isEmpty() || batidas.getFirst().isEmpty();
	}

	private static String dia(String motorista, String data) {
		return "/api/ponto/motoristas/" + motorista + "/dias/" + data;
	}

	private static String hhmm(int minutos) {
		return "%02d:%02d".formatted(minutos / 60 % 24, minutos % 60);
	}

	private String ajustar(String motorista, Map<String, Object> pedido, int status) throws Exception {
		MockHttpServletResponse r = chamar(patricia, post("/api/ponto/motoristas/" + motorista + "/ajustes")
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(new LinkedHashMap<>(pedido))));
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(status);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private String idDo(String motorista) throws Exception {
		return (String) linha(ler(SETEMBRO), motorista).get("id");
	}

	private static Map<String, Object> linha(String mes, String motorista) {
		List<Map<String, Object>> achados = JsonPath.read(mes, "$.motoristas[?(@.nome == '" + motorista + "')]");
		assertThat(achados).as(motorista).hasSize(1);
		return achados.getFirst();
	}

	private long contar(String sql) throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			try (ResultSet rs = st.executeQuery(sql)) {
				rs.next();
				return rs.getLong(1);
			}
			finally {
				c.rollback();
			}
		}
	}

	private String umMotoristaDe(String empresa) throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			try (ResultSet rs = st.executeQuery("select id from movia.motorista limit 1")) {
				return rs.next() ? rs.getString(1) : null;
			}
			finally {
				c.rollback();
			}
		}
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req) throws Exception {
		return mvc.perform(api.comSessao(req).with(csrf())).andReturn().getResponse();
	}

	private String ler(String rota) throws Exception {
		MockHttpServletResponse r = chamar(patricia, get(rota));
		assertThat(r.getStatus()).as(rota).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
