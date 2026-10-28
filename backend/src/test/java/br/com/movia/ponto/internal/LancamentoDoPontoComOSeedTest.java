package br.com.movia.ponto.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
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
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import jakarta.servlet.http.Cookie;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 052 com a massa da HML (seed do perfil local, com o isolamento ligado), o relógio em 06/10/2026, 06:40, e o
 * AFD fictício de setembro da 047a importado antes dos testes: lançar o ponto à mão, o arquivo de exemplo e o
 * isolamento. Os testes rodam pelo nome.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.MethodName.class)
@Import(LancamentoDoPontoComOSeedTest.ComRelogio.class)
class LancamentoDoPontoComOSeedTest {

	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String CAIO = "27d99f70-6211-52a2-97ea-d02f502bf9c9";
	static final String PATRICIA = "patricia.moura@exemplo.com.br";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String MARCELA = "marcela.bastos@exemplo.com.br";
	static final String LANCAR = "/api/ponto/lancamentos";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_ponto_lancamento_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeAll
	void importarSetembro() throws Exception {
		byte[] afd;
		try (InputStream in = getClass().getResourceAsStream("/ponto/AFD-ficticio-setembro.txt")) {
			afd = in.readAllBytes();
		}
		MockHttpServletResponse r = enviarArquivo(entrar(PATRICIA), "/api/ponto/importacoes", "AFD.txt", afd);
		assertThat(r.getStatus()).isEqualTo(201);
	}

	// --- CA-1 e CA-12 ---

	@Test
	void ca01_lancaQuatroBatidasNumDiaVazio_eODiaFicaCompletoComOitoHoras_eOHistorico() throws Exception {
		ClienteDaApi patricia = entrar(PATRICIA);
		String dia = diaSemBatidaDoCaio(patricia);
		MockHttpServletResponse r = lancar(patricia, CAIO, dia, List.of("07:00", "11:00", "12:00", "16:00"), "Papeleta",
				null);
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(201);
		assertThat(JsonPath.<String>read(corpo(r), "$.nome")).isEqualTo("Caio Barros");
		assertThat(JsonPath.<Integer>read(corpo(r), "$.batidas")).isEqualTo(4);

		String gaveta = ler(patricia, "/api/ponto/motoristas/" + CAIO + "/dias/" + dia);
		assertThat(JsonPath.<Boolean>read(gaveta, "$.dia.incompleto")).as(dia + ": " + gaveta).isFalse();
		assertThat(JsonPath.<Integer>read(gaveta, "$.dia.trabalhado")).isEqualTo(480);
		assertThat(JsonPath.<List<String>>read(gaveta, "$.lancamentos[*].hora"))
			.containsExactly("07:00", "11:00", "12:00", "16:00");
		assertThat(JsonPath.<List<String>>read(gaveta, "$.lancamentos[*].origem")).containsOnly("ajuste");
		assertThat(JsonPath.<List<String>>read(gaveta, "$.lancamentos[*].autor")).containsOnly("Patrícia Moura");
		assertThat(JsonPath.<List<String>>read(gaveta, "$.lancamentos[*].motivo")).containsOnly("Papeleta");

		// CA-12: as 4 inclusões no histórico do dia, com quem, quando, o motivo e o "lançamento manual".
		List<String> textos = JsonPath.read(gaveta, "$.historico[*].texto");
		// Gravadas na mesma transação, as quatro têm o mesmo instante: a ordem entre elas não importa.
		assertThat(textos).containsExactlyInAnyOrder("incluiu 07:00 · lançamento manual (Papeleta)",
				"incluiu 11:00 · lançamento manual (Papeleta)", "incluiu 12:00 · lançamento manual (Papeleta)",
				"incluiu 16:00 · lançamento manual (Papeleta)");
		assertThat(JsonPath.<List<String>>read(gaveta, "$.historico[*].autor")).containsOnly("Patrícia Moura");
		assertThat(JsonPath.<List<String>>read(gaveta, "$.historico[*].quando")).doesNotContainNull();
		assertThat(contar("select count(*) from movia.historico where entidade = 'ponto_ajuste'"
				+ " and detalhe->>'lancamento' = 'manual' and detalhe->>'dia' = '" + dia + "'"
				+ " and motivo = 'Papeleta' and autor_nome = 'Patrícia Moura'")).isEqualTo(4);
	}

	// --- CA-2 ---

	@Test
	void ca02_noMesSemBatida_lancarFazOMotoristaAparecerNaLista() throws Exception {
		// Agosto não tem batida (o AFD de setembro tem uma jornada noturna que termina em 01/10, então outubro tem).
		ClienteDaApi patricia = entrar(PATRICIA);
		assertThat(JsonPath.<Boolean>read(ler(patricia, "/api/ponto?mes=2026-08"), "$.temBatidas")).isFalse();
		assertThat(lancar(patricia, CAIO, "2026-08-20", List.of("05:00", "13:00"), "Esqueceu de bater", null)
			.getStatus()).isEqualTo(201);
		String agosto = ler(patricia, "/api/ponto?mes=2026-08");
		assertThat(JsonPath.<Boolean>read(agosto, "$.temBatidas")).isTrue();
		assertThat(JsonPath.<List<String>>read(agosto, "$.motoristas[*].nome")).containsExactly("Caio Barros");
	}

	// --- CA-3 ---

	@Test
	void ca03_noDiaIncompleto_oHorarioRepetidoERecusadoNaLinha_eOQueFaltaCompletaODia() throws Exception {
		ClienteDaApi patricia = entrar(PATRICIA);
		String antes = ler(patricia, "/api/ponto/motoristas/" + CAIO + "/dias/2026-09-05");
		assertThat(JsonPath.<Boolean>read(antes, "$.dia.incompleto")).as(antes).isTrue();
		List<String> horas = JsonPath.read(antes, "$.lancamentos[?(@.situacao == 'valida')].hora");
		assertThat(horas).hasSize(3);

		MockHttpServletResponse repetida = lancar(patricia, CAIO, "2026-09-05", List.of(horas.get(1)), "Papeleta",
				null);
		assertThat(repetida.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(corpo(repetida), "$.erros['batidas.0']"))
			.isEqualTo("Já há uma batida às " + horas.get(1) + " neste dia.");

		// A que falta: duas horas depois da primeira (entre a entrada e a segunda pegada).
		String primeira = horas.getFirst();
		int minutos = Integer.parseInt(primeira.substring(0, 2)) * 60 + Integer.parseInt(primeira.substring(3)) + 120;
		String falta = "%02d:%02d".formatted(minutos / 60, minutos % 60);
		assertThat(lancar(patricia, CAIO, "2026-09-05", List.of(falta), "Esqueceu de bater", null).getStatus())
			.isEqualTo(201);
		String depois = ler(patricia, "/api/ponto/motoristas/" + CAIO + "/dias/2026-09-05");
		assertThat(JsonPath.<Boolean>read(depois, "$.dia.incompleto")).isFalse();
	}

	// --- CA-4 e CA-5 ---

	@Test
	void ca04_semMotoristaMotivoNemHorario_comOutroSemTexto_eDiaFuturo_sao422ComCadaCampo() throws Exception {
		ClienteDaApi patricia = entrar(PATRICIA);
		MockHttpServletResponse vazio = mvc.perform(patricia.comSessao(post(LANCAR)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{}")).andReturn().getResponse();
		assertThat(vazio.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<Map<String, String>>read(corpo(vazio), "$.erros")).containsExactlyInAnyOrderEntriesOf(
				Map.of("motorista", "Escolha o motorista.", "dia", "Informe o dia.", "batidas",
						"Informe pelo menos um horário.", "motivo", "Escolha o motivo."));
		assertThat(JsonPath.<String>read(corpo(lancar(patricia, CAIO, "2026-09-10", List.of("07:00"), "Outro", " ")),
				"$.erros.texto")).isEqualTo("Descreva o motivo.");
		assertThat(JsonPath.<String>read(corpo(lancar(patricia, CAIO, "2026-10-07", List.of("07:00"), "Papeleta", null)),
				"$.erros.dia")).isEqualTo("Não dá para lançar ponto de um dia que ainda não chegou.");
		assertThat(JsonPath.<String>read(corpo(lancar(patricia, CAIO, "2026-09-10", List.of("07:00", "07:00"),
				"Papeleta", null)), "$.erros['batidas.1']")).isEqualTo("Este horário já está no lançamento.");
	}

	@Test
	void ca05_tudoOuNada_oTerceiroHorarioRepetido_eNenhumaDasTresEGravada() throws Exception {
		ClienteDaApi patricia = entrar(PATRICIA);
		String antes = ler(patricia, "/api/ponto/motoristas/" + CAIO + "/dias/2026-09-05");
		List<String> horas = JsonPath.read(antes, "$.lancamentos[?(@.situacao == 'valida')].hora");
		int ajustes = contar("select count(*) from movia.ponto_ajuste");
		MockHttpServletResponse r = lancar(patricia, CAIO, "2026-09-05", List.of("20:10", "20:40", horas.getFirst()),
				"Papeleta", null);
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<Map<String, String>>read(corpo(r), "$.erros")).containsOnlyKeys("batidas.2");
		assertThat(contar("select count(*) from movia.ponto_ajuste")).isEqualTo(ajustes);
	}

	// --- CA-6 ---

	@Test
	void ca06_noMesFechado_lancarE409ComAMensagem() throws Exception {
		ClienteDaApi patricia = entrar(PATRICIA);
		MockHttpServletResponse fechar = mvc.perform(patricia.comSessao(post("/api/ponto/meses/2026-08/fechamento"))
			.with(csrf())).andReturn().getResponse();
		assertThat(fechar.getStatus()).as(corpo(fechar)).isEqualTo(200);
		MockHttpServletResponse r = lancar(patricia, CAIO, "2026-08-10", List.of("07:00", "16:00"), "Papeleta", null);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(JsonPath.<String>read(corpo(r), "$.title"))
			.isEqualTo("O mês está fechado. Para lançar, o administrador precisa reabrir.");
	}

	// --- CA-7 ---

	@Test
	void ca07_oDiretorNaoLanca_eOTrafegoNaoVeOPonto() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		assertThat(lancar(diretor, CAIO, "2026-09-10", List.of("07:00"), "Papeleta", null).getStatus()).isEqualTo(403);
		assertThat(mvc.perform(diretor.comSessao(get("/api/ponto/lancamentos/motoristas?busca=caio"))).andReturn()
			.getResponse()
			.getStatus()).isEqualTo(403);
		assertThat(mvc.perform(entrar("julio.ramos@exemplo.com.br").comSessao(get("/api/ponto"))).andReturn()
			.getResponse()
			.getStatus()).isEqualTo(403);
	}

	// --- CA-8 ---

	@Test
	void ca08_soMotoristas_oMecanicoNaoApareceNaBusca_ePelaApiE422() throws Exception {
		ClienteDaApi marcela = entrar(MARCELA);
		List<String> mecanico = JsonPath.read(ler(marcela, "/api/motoristas/cargos"),
				"$[?(@.codigoPadrao == 'mecanico')].id");
		MockHttpServletResponse criado = mvc.perform(marcela.comSessao(post("/api/motoristas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"nome\":\"Rui Teixeira\",\"cpf\":\"52998224725\",\"telefone\":\"31987654321\",\"cargoId\":\"%s\"}"
				.formatted(mecanico.getFirst()))).andReturn().getResponse();
		assertThat(criado.getStatus()).isEqualTo(201);
		String rui = JsonPath.read(corpo(criado), "$.id");

		ClienteDaApi patricia = entrar(PATRICIA);
		assertThat(JsonPath.<List<String>>read(ler(patricia, "/api/ponto/lancamentos/motoristas?busca=Rui"), "$"))
			.isEmpty();
		assertThat(JsonPath.<List<String>>read(ler(patricia, "/api/ponto/lancamentos/motoristas?busca=caio"),
				"$[*].nome")).containsExactly("Caio Barros");
		// Pelos números do CPF (01411329228), e o CPF sai mascarado.
		String porCpf = ler(patricia, "/api/ponto/lancamentos/motoristas?busca=113292");
		assertThat(JsonPath.<List<String>>read(porCpf, "$[*].nome")).containsExactly("Caio Barros");
		assertThat(porCpf).doesNotContain("01411329228");

		MockHttpServletResponse r = lancar(patricia, rui, "2026-09-10", List.of("07:00"), "Papeleta", null);
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(corpo(r), "$.erros.motorista")).isEqualTo("Escolha um motorista.");
	}

	// --- CA-9 ---

	@Test
	void ca09_oArquivoDeExemploPassaNaLeitura_comOsDoisCpfsNaoReconhecidos_eNadaEGravado() throws Exception {
		byte[] exemplo = Files.readAllBytes(Path.of("..", "frontend", "public", "exemplo-arquivo-do-relogio.txt"));
		ClienteDaApi patricia = entrar(PATRICIA);
		MockHttpServletResponse previa = enviarArquivo(patricia, "/api/ponto/importacoes/previa",
				"exemplo-arquivo-do-relogio.txt", exemplo);
		assertThat(previa.getStatus()).as(corpo(previa)).isEqualTo(200);
		assertThat(JsonPath.<Integer>read(corpo(previa), "$.lidas")).isEqualTo(8);
		assertThat(JsonPath.<Integer>read(corpo(previa), "$.novas")).isZero();
		assertThat(JsonPath.<Integer>read(corpo(previa), "$.naoReconhecidas")).isEqualTo(8);
		assertThat(JsonPath.<List<String>>read(corpo(previa), "$.naoReconhecidos[*].cpf"))
			.containsExactlyInAnyOrder("***.***.*01-59", "***.***.*02-30");

		int batidas = contar("select count(*) from movia.ponto_batida");
		MockHttpServletResponse importado = enviarArquivo(patricia, "/api/ponto/importacoes",
				"exemplo-arquivo-do-relogio.txt", exemplo);
		assertThat(importado.getStatus()).isEqualTo(201);
		assertThat(JsonPath.<Integer>read(corpo(importado), "$.novas")).isZero();
		assertThat(contar("select count(*) from movia.ponto_batida")).isEqualTo(batidas);
	}

	// --- CA-11 ---

	@Test
	void ca11_oAdministrativoDeOutroClienteNaoLancaParaOCaio_404_eNadaEGravado() throws Exception {
		ClienteDaApi equipe = new ClienteDaApi(mvc);
		assertThat(equipe.entrar("equipe.movia@exemplo.com.br", BancoComOSeed.SENHA_DO_SEED, false).getStatus())
			.isEqualTo(200);
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		int ajustes = contar("select count(*) from movia.ponto_ajuste");
		MockHttpServletResponse r = lancar(equipe, CAIO, "2026-09-11", List.of("07:00"), "Papeleta", null);
		assertThat(r.getStatus()).isEqualTo(404);
		assertThat(contar("select count(*) from movia.ponto_ajuste")).isEqualTo(ajustes);
	}

	// --- Apoio ---

	/** Um dia de setembro em que o Caio não tem batida nem viagem. */
	private String diaSemBatidaDoCaio(ClienteDaApi api) throws Exception {
		List<Map<String, Object>> dias = JsonPath.read(ler(api, "/api/ponto/motoristas/" + CAIO + "?mes=2026-09"),
				"$.dias");
		// A véspera completa: uma batida de manhã cedo fecharia a jornada que ficou aberta na véspera.
		for (int i = 1; i < dias.size(); i++) {
			if (!Boolean.TRUE.equals(dias.get(i - 1).get("incompleto")) && vazio(dias.get(i))) {
				return (String) dias.get(i).get("data");
			}
		}
		throw new AssertionError("Sem dia vazio do Caio em setembro");
	}

	private static boolean vazio(Map<String, Object> dia) {
		return ((List<?>) dia.get("batidas")).isEmpty() && ((List<?>) dia.get("viagens")).isEmpty();
	}

	private MockHttpServletResponse lancar(ClienteDaApi api, String motorista, String dia, List<String> horas,
			String motivo, String texto) throws Exception {
		StringBuilder batidas = new StringBuilder();
		for (String h : horas) {
			if (!batidas.isEmpty()) {
				batidas.append(',');
			}
			batidas.append("{\"hora\":\"").append(h).append("\",\"diaSeguinte\":false}");
		}
		String corpo = "{\"motoristaId\":\"%s\",\"dia\":\"%s\",\"batidas\":[%s],\"motivo\":\"%s\",\"texto\":%s}"
			.formatted(motorista, dia, batidas, motivo, texto == null ? "null" : "\"" + texto + "\"");
		return mvc.perform(api.comSessao(post(LANCAR)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private String ler(ClienteDaApi api, String url) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
		assertThat(r.getStatus()).as(url + ": " + corpo(r)).isEqualTo(200);
		return corpo(r);
	}

	private MockHttpServletResponse enviarArquivo(ClienteDaApi api, String rota, String nome, byte[] conteudo)
			throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart(rota)
			.file(new MockMultipartFile("arquivo", nome, "text/plain", conteudo));
		req.cookie(new Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private int contar(String sql) throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			try (ResultSet rs = st.executeQuery(sql)) {
				rs.next();
				int n = rs.getInt(1);
				c.rollback();
				return n;
			}
		}
	}

}
