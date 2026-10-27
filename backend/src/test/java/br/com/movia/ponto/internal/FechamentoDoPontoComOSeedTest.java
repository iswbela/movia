package br.com.movia.ponto.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.dhatim.fastexcel.reader.ReadableWorkbook;
import org.dhatim.fastexcel.reader.ReadingOptions;
import org.dhatim.fastexcel.reader.Row;
import org.dhatim.fastexcel.reader.Sheet;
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
 * Demanda 047d com a massa da HML e o AFD fictício de setembro da 047a (ver {@link PontoComOSeedTest}): setembro tem
 * um dia incompleto (Caio Barros, 05/09) e infrações (047c). Os testes rodam pelo nome: a importação (a00) vem antes;
 * o mês fecha no ca02 e reabre no ca04.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.MethodName.class)
class FechamentoDoPontoComOSeedTest {

	static final String HML = PontoComOSeedTest.HML;
	static final String EVS = PontoComOSeedTest.EVS;
	static final String SETEMBRO = PontoComOSeedTest.SETEMBRO;
	static final String FECHAR = "/api/ponto/meses/2026-09/fechamento";
	static final String REABRIR = "/api/ponto/meses/2026-09/reabertura";
	static final String PLANILHA = "/api/ponto/meses/2026-09/planilha";
	/** Com o formato de cada célula, para conferir o [hh]:mm das horas. */
	static final ReadingOptions COM_FORMATOS = new ReadingOptions(true, false);

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_ponto_fechamento_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	final JsonMapper json = JsonMapper.builder().build();

	byte[] afd;
	ClienteDaApi patricia;
	ClienteDaApi marcela;
	ClienteDaApi diretor;

	/** A desconsideração que completa o dia do Caio (ca02), desfeita depois da reabertura (ca04). */
	String desconsideracao;

	@BeforeAll
	void preparar() throws Exception {
		try (InputStream in = getClass().getResourceAsStream("/ponto/AFD-ficticio-setembro.txt")) {
			afd = in.readAllBytes();
		}
		patricia = entrar(PontoComOSeedTest.ADMINISTRATIVO);
		marcela = entrar(PontoComOSeedTest.ADMINISTRADOR);
		diretor = entrar(PontoComOSeedTest.DIRETOR);
	}

	@Test
	void a00_importaOAfdDeSetembro() throws Exception {
		String r = enviar(patricia, "/api/ponto/importacoes", afd, 201);
		assertThat(JsonPath.<Integer>read(r, "$.novas")).isEqualTo(PontoComOSeedTest.RECONHECIDAS);
		assertThat(JsonPath.<Integer>read(r, "$.emMesFechado")).isZero();
		assertThat(JsonPath.<Boolean>read(ler(patricia, SETEMBRO), "$.situacao.fechado")).isFalse();
	}

	// --- CA-1 ---

	@Test
	void ca01_comDiaIncompleto_fecharMostraOsDiasIncompletos_eNadaMuda() throws Exception {
		String mes = ler(patricia, SETEMBRO);
		List<Integer> incompletos = JsonPath.read(mes, "$.motoristas[*].incompletos");
		int total = incompletos.stream().mapToInt(Integer::intValue).sum();
		assertThat(total).isEqualTo(1);

		MockHttpServletResponse r = chamar(patricia, post(FECHAR));
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(titulo(r)).isEqualTo("Ainda há 1 dia incompleto. Complete ou desconsidere antes de fechar.");
		assertThat(FechamentoDoPonto.incompletosNaFrase(3))
			.isEqualTo("Ainda há 3 dias incompletos. Complete ou desconsidere antes de fechar.");
		assertThat(JsonPath.<Boolean>read(ler(patricia, SETEMBRO), "$.situacao.fechado")).isFalse();
		assertThat(contar("select count(*) from movia.ponto_fechamento")).isZero();
	}

	// --- CA-2 ---

	@Test
	void ca02_semPendencia_fecha_osAjustesSaem_eApareceOSelo() throws Exception {
		String caio = idDo("Caio Barros");
		String chave = JsonPath.read(ler(patricia, dia(caio, "2026-09-05")), "$.lancamentos[2].chave");
		String depois = ajustar(patricia, caio, Map.of("tipo", "desconsideracao", "dia", "2026-09-05", "alvo", chave,
				"motivo", "Batida duplicada"), 201);
		assertThat(JsonPath.<Boolean>read(depois, "$.dia.incompleto")).isFalse();
		desconsideracao = JsonPath.<List<String>>read(depois, "$.lancamentos[?(@.situacao == 'desconsiderada')].desfazer")
			.getFirst();

		// Infrações não impedem o fechamento (RN-1).
		List<Integer> infracoes = JsonPath.read(ler(patricia, SETEMBRO), "$.motoristas[*].infracoes");
		assertThat(infracoes.stream().mapToInt(Integer::intValue).sum()).isPositive();

		MockHttpServletResponse r = chamar(patricia, post(FECHAR));
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		String situacao = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<Boolean>read(situacao, "$.fechado")).isTrue();
		assertThat(JsonPath.<String>read(situacao, "$.fechadoPor")).isEqualTo("Patrícia Moura");
		assertThat(JsonPath.<String>read(situacao, "$.fechadoEm")).isNotBlank();

		// O selo no topo da lista e do espelho.
		String mes = ler(diretor, SETEMBRO);
		assertThat(JsonPath.<Boolean>read(mes, "$.situacao.fechado")).isTrue();
		assertThat(JsonPath.<String>read(mes, "$.situacao.fechadoPor")).isEqualTo("Patrícia Moura");
		assertThat(JsonPath.<Boolean>read(ler(diretor, "/api/ponto/motoristas/" + caio + "?mes=2026-09"),
				"$.situacao.fechado")).isTrue();
		assertThat(JsonPath.<Boolean>read(ler(diretor, "/api/ponto?mes=2026-10"), "$.situacao.fechado")).isFalse();

		// Os botões de ajuste somem (a gaveta diz que não pode ajustar) e a API recusa o ajuste.
		assertThat(JsonPath.<Boolean>read(ler(patricia, dia(caio, "2026-09-05")), "$.podeAjustar")).isFalse();
		MockHttpServletResponse ajuste = chamar(patricia, post("/api/ponto/motoristas/" + caio + "/ajustes")
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(Map.of("tipo", "inclusao", "dia", "2026-09-04", "hora", "12:00",
					"motivo", "Esqueceu de bater"))));
		assertThat(ajuste.getStatus()).isEqualTo(409);
		assertThat(titulo(ajuste)).isEqualTo("O mês está fechado. Para ajustar, o administrador precisa reabrir.");
		MockHttpServletResponse desfazer = chamar(patricia, post("/api/ponto/motoristas/" + caio + "/ajustes")
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(Map.of("tipo", "desfazer", "ajuste", desconsideracao, "motivo",
					"Batida duplicada"))));
		assertThat(desfazer.getStatus()).isEqualTo(409);

		// Fechar de novo: 409.
		assertThat(chamar(marcela, post(FECHAR)).getStatus()).isEqualTo(409);
	}

	// --- CA-5 (mês fechado) ---

	@Test
	void ca02b_planilhaDoMesFechado_semPrevia_eBateComATela() throws Exception {
		MockHttpServletResponse r = chamar(diretor, get(PLANILHA));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(r.getContentType()).isEqualTo(PlanilhaDoPonto.TIPO);
		assertThat(r.getHeader("Content-Disposition")).isEqualTo("attachment; filename=\"ponto-2026-09.xlsx\"");
		conferirComATela(r.getContentAsByteArray(), ler(diretor, SETEMBRO));
	}

	// --- CA-3 ---

	@Test
	void ca03_afdComBatidasDoMesFechado_contaEmMesFechado_eNaoMudaNada() throws Exception {
		String antes = ler(patricia, SETEMBRO);
		// O mesmo arquivo: tudo repetido, nada em mês fechado (o que já estava gravado não é novo).
		String repetido = enviar(patricia, "/api/ponto/importacoes/previa", afd, 200);
		assertThat(JsonPath.<Integer>read(repetido, "$.repetidas")).isEqualTo(PontoComOSeedTest.RECONHECIDAS);
		assertThat(JsonPath.<Integer>read(repetido, "$.emMesFechado")).isZero();

		// Outro relógio (outro nº de série): as marcações de setembro viram novas e caem no mês fechado; duas
		// marcações de outubro (aberto) entram.
		long deSetembro = contar("select count(*) from movia.ponto_batida where marcada_em >= '2026-09-01T03:00:00Z'"
				+ " and marcada_em < '2026-10-01T03:00:00Z'");
		assertThat(deSetembro).isPositive();
		byte[] outro = afdDeOutroRelogio();
		String previa = enviar(patricia, "/api/ponto/importacoes/previa", outro, 200);
		assertThat(JsonPath.<Integer>read(previa, "$.emMesFechado")).isEqualTo((int) deSetembro);
		assertThat(JsonPath.<Integer>read(previa, "$.novas")).isEqualTo(2);

		String r = enviar(patricia, "/api/ponto/importacoes", outro, 201);
		assertThat(JsonPath.<Integer>read(r, "$.emMesFechado")).isEqualTo((int) deSetembro);
		assertThat(JsonPath.<Integer>read(r, "$.novas")).isEqualTo(2);
		assertThat(JsonPath.<Integer>read(r, "$.repetidas")).isZero();
		assertThat(JsonPath.<Integer>read(r, "$.naoReconhecidas")).isPositive();
		assertThat(contar("select count(*) from movia.ponto_batida where relogio_serie = '99999999999999999'"
				+ " and marcada_em < '2026-10-01T03:00:00Z'")).isZero();
		assertThat(contar("select em_mes_fechado from movia.ponto_importacao where relogio_serie = '99999999999999999'"))
			.isEqualTo(deSetembro);

		String depois = ler(patricia, SETEMBRO);
		assertThat(JsonPath.<Object>read(depois, "$.motoristas")).isEqualTo(JsonPath.read(antes, "$.motoristas"));
	}

	// --- CA-4 ---

	@Test
	void ca04_reabrirSemMotivoFicaBloqueado_comMotivoVoltaAAceitarAjustes() throws Exception {
		assertThat(chamar(marcela, reabrir(null)).getStatus()).isEqualTo(422);
		MockHttpServletResponse vazio = chamar(marcela, reabrir("   "));
		assertThat(vazio.getStatus()).isEqualTo(422);
		assertThat(titulo(vazio)).isEqualTo("Informe o motivo para reabrir o mês.");
		assertThat(chamar(marcela, reabrir("x".repeat(201))).getStatus()).isEqualTo(422);
		assertThat(JsonPath.<Boolean>read(ler(marcela, SETEMBRO), "$.situacao.fechado")).isTrue();

		MockHttpServletResponse r = chamar(marcela, reabrir("A contabilidade pediu a correção de um dia"));
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		assertThat(JsonPath.<Boolean>read(r.getContentAsString(StandardCharsets.UTF_8), "$.fechado")).isFalse();
		assertThat(JsonPath.<Boolean>read(ler(marcela, SETEMBRO), "$.situacao.fechado")).isFalse();
		assertThat(chamar(marcela, reabrir("De novo")).getStatus()).as("já está aberto").isEqualTo(409);

		// Volta a aceitar ajustes: desfaz a desconsideração do ca02, e o dia do Caio volta a ficar incompleto.
		String caio = idDo("Caio Barros");
		assertThat(JsonPath.<Boolean>read(ler(patricia, dia(caio, "2026-09-05")), "$.podeAjustar")).isTrue();
		String depois = ajustar(patricia, caio, Map.of("tipo", "desfazer", "ajuste", desconsideracao, "motivo",
				"Outro", "texto", "Era a batida certa"), 201);
		assertThat(JsonPath.<Boolean>read(depois, "$.dia.incompleto")).isTrue();
	}

	// --- CA-5 (mês aberto) ---

	@Test
	void ca05_planilhaDoMesAberto_comPreviaNoNome_eBateComATela() throws Exception {
		MockHttpServletResponse r = chamar(patricia, get(PLANILHA));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(r.getHeader("Content-Disposition")).isEqualTo("attachment; filename=\"ponto-2026-09-PREVIA.xlsx\"");
		String mes = ler(patricia, SETEMBRO);
		conferirComATela(r.getContentAsByteArray(), mes);

		// A segunda aba: o espelho dia a dia, com o dia incompleto do Caio e as horas em HH:MM.
		try (ReadableWorkbook livro = new ReadableWorkbook(new ByteArrayInputStream(r.getContentAsByteArray()), COM_FORMATOS)) {
			Sheet espelho = livro.findSheet(PlanilhaDoPonto.ESPELHO).orElseThrow();
			List<Row> linhas = espelho.read();
			assertThat(linhas.getFirst().getCellText(0)).isEqualTo("Motorista");
			assertThat(linhas.getFirst().getCellText(5)).isEqualTo("Trabalhado");
			Row caio = linhas.stream()
				.filter(l -> "Caio Barros".equals(l.getCellText(0)) && l.getCellText(9).contains("Incompleto"))
				.findFirst()
				.orElseThrow();
			assertThat(caio.getCellText(4).split(" · ")).hasSize(3);
			assertThat(caio.getCellText(5)).isEmpty();
			assertThat(caio.getCellAsDate(2).orElseThrow().toLocalDate()).hasToString("2026-09-05");
			Row bruno = linhas.stream()
				.filter(l -> "Bruno Carvalho".equals(l.getCellText(0)) && l.getCellText(4).equals("21:00 · 05:30"))
				.findFirst()
				.orElseThrow();
			assertThat(minutos(bruno, 5)).isEqualTo(8 * 60 + 30);
			assertThat(bruno.getCell(5).getDataFormatString()).isEqualTo("[hh]:mm");
			assertThat(linhas.stream().filter(l -> !l.getCellText(10).isEmpty()).count())
				.as("as infrações do dia").isPositive();
		}
	}

	// --- CA-6 ---

	@Test
	void ca06_diretorSoExporta_administrativoFechaMasNaoReabre() throws Exception {
		assertThat(chamar(diretor, post(FECHAR)).getStatus()).isEqualTo(403);
		assertThat(chamar(diretor, reabrir("Teste")).getStatus()).isEqualTo(403);
		assertThat(chamar(diretor, get(PLANILHA)).getStatus()).isEqualTo(200);
		assertThat(chamar(patricia, reabrir("Teste")).getStatus()).isEqualTo(403);
		ClienteDaApi julio = entrar(PontoComOSeedTest.TRAFEGO);
		assertThat(chamar(julio, get(PLANILHA)).getStatus()).isEqualTo(403);
		assertThat(chamar(julio, post(FECHAR)).getStatus()).isEqualTo(403);
		// O administrativo fecha (o mês com dia incompleto recusa com 422, não 403).
		assertThat(chamar(patricia, post(FECHAR)).getStatus()).isEqualTo(422);
		assertThat(chamar(patricia, post("/api/ponto/meses/setembro/fechamento")).getStatus()).isEqualTo(400);
	}

	// --- CA-7 ---

	@Test
	void ca07_aPlanilhaSoTemMotoristasDaPropriaEmpresa_eOFechamentoNaoCruza() throws Exception {
		ClienteDaApi equipe = new ClienteDaApi(mvc);
		assertThat(equipe.entrar("equipe.movia@exemplo.com.br", BancoComOSeed.SENHA_DO_SEED, false).getStatus())
			.isEqualTo(200);
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		MockHttpServletResponse r = chamar(equipe, get(PLANILHA));
		assertThat(r.getStatus()).isEqualTo(200);
		List<String> nomesDaA = JsonPath.read(ler(patricia, SETEMBRO), "$.motoristas[*].nome");
		try (ReadableWorkbook livro = new ReadableWorkbook(new ByteArrayInputStream(r.getContentAsByteArray()), COM_FORMATOS)) {
			for (Sheet aba : livro.getSheets().toList()) {
				List<String> nomes = aba.read().stream().skip(1).map(l -> l.getCellText(0)).toList();
				assertThat(nomes).as(aba.getName()).doesNotContainAnyElementsOf(nomesDaA);
			}
		}

		// A empresa B fecha o setembro dela; o da A continua aberto.
		assertThat(chamar(equipe, post(FECHAR)).getStatus()).isEqualTo(200);
		assertThat(JsonPath.<Boolean>read(ler(equipe, SETEMBRO), "$.situacao.fechado")).isTrue();
		assertThat(JsonPath.<Boolean>read(ler(patricia, SETEMBRO), "$.situacao.fechado")).isFalse();

		// No banco: com a empresa B no contexto, não se lê nem se grava fechamento da A (RLS).
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_APP,
				PostgresDeTeste.SENHA_APP); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + EVS + "', true)");
			try (ResultSet rs = st.executeQuery("select count(*) from movia.ponto_fechamento where empresa_id <> '"
					+ EVS + "'")) {
				rs.next();
				assertThat(rs.getInt(1)).isZero();
			}
			assertThatThrownBy(() -> st.execute("insert into movia.ponto_fechamento (id, empresa_id, mes, acao,"
					+ " feito_por, feito_por_nome) values (gen_random_uuid(), '" + HML + "', '2026-09-01', 'fechamento',"
					+ " gen_random_uuid(), 'Intruso')")).isInstanceOf(SQLException.class);
			c.rollback();
		}
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_APP,
				PostgresDeTeste.SENHA_APP); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			// A aplicação não apaga nem muda o registro: reabrir é outro registro.
			assertThatThrownBy(() -> st.execute("delete from movia.ponto_fechamento")).isInstanceOf(SQLException.class);
			c.rollback();
		}
	}

	// --- CA-8 ---

	@Test
	void ca08_fecharReabrirEExportarVaoParaOHistorico() throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			List<String> eventos = new ArrayList<>();
			try (ResultSet rs = st.executeQuery("""
					select detalhe->>'acao', autor_nome, motivo, alteracoes::text, detalhe->>'mes'
					  from movia.historico where entidade = 'ponto_fechamento' order by sequencia""")) {
				while (rs.next()) {
					eventos.add(rs.getString(1) + " · " + rs.getString(2) + " · " + rs.getString(3));
					assertThat(rs.getString(5)).isEqualTo("2026-09");
					assertThat(rs.getString(4)).contains("situacao");
				}
			}
			assertThat(eventos).containsExactly("fechamento · Patrícia Moura · null",
					"reabertura · Marcela Bastos · A contabilidade pediu a correção de um dia");
			try (ResultSet rs = st.executeQuery("""
					select autor_nome, detalhe->>'arquivo', detalhe->>'previa'
					  from movia.historico where entidade = 'ponto_exportacao' order by sequencia""")) {
				assertThat(rs.next()).isTrue();
				assertThat(rs.getString(1)).as("o diretor exporta (ca02b)").isNotBlank().isNotEqualTo("Patrícia Moura");
				assertThat(rs.getString(2)).isEqualTo("ponto-2026-09.xlsx");
				assertThat(rs.getString(3)).isEqualTo("false");
				assertThat(rs.next()).isTrue();
				assertThat(rs.getString(1)).isEqualTo("Patrícia Moura");
				assertThat(rs.getString(2)).isEqualTo("ponto-2026-09-PREVIA.xlsx");
				assertThat(rs.getString(3)).isEqualTo("true");
			}
			c.rollback();
		}
	}

	// --- Apoio ---

	/** CA-5: uma linha por motorista, com os mesmos números da lista do mês. */
	private void conferirComATela(byte[] planilha, String mes) throws Exception {
		List<Map<String, Object>> motoristas = JsonPath.read(mes, "$.motoristas");
		assertThat(motoristas).isNotEmpty();
		try (ReadableWorkbook livro = new ReadableWorkbook(new ByteArrayInputStream(planilha), COM_FORMATOS)) {
			assertThat(livro.getSheets().map(Sheet::getName).toList()).containsExactly(PlanilhaDoPonto.RESUMO,
					PlanilhaDoPonto.ESPELHO);
			List<Row> linhas = livro.getFirstSheet().read();
			List<String> cabecalho = new ArrayList<>();
			for (int i = 0; i < linhas.getFirst().getCellCount(); i++) {
				cabecalho.add(linhas.getFirst().getCellText(i));
			}
			assertThat(cabecalho).containsExactly("Motorista", "CPF", "Matrícula", "Dias trabalhados",
					"Horas trabalhadas", "Extras 50%", "Extras 100%", "Noturnas (reduzidas)", "Dias incompletos",
					"Infrações");
			assertThat(linhas).hasSize(motoristas.size() + 1);
			Map<String, Row> porNome = new LinkedHashMap<>();
			linhas.stream().skip(1).forEach(l -> porNome.put(l.getCellText(0), l));
			for (Map<String, Object> m : motoristas) {
				Row l = porNome.get((String) m.get("nome"));
				assertThat(l).as((String) m.get("nome")).isNotNull();
				assertThat(l.getCellText(1)).isEqualTo(m.get("cpf")).matches("\\*\\*\\*\\.\\*\\*\\*\\.\\*\\d{2}-\\d{2}");
				assertThat(numero(l, 3)).isEqualTo(m.get("dias"));
				assertThat(minutos(l, 4)).isEqualTo(m.get("trabalhado"));
				assertThat(minutos(l, 5)).isEqualTo(m.get("extraUtil"));
				assertThat(minutos(l, 6)).isEqualTo(m.get("extraDomingo"));
				assertThat(minutos(l, 7)).isEqualTo(m.get("noturno"));
				assertThat(numero(l, 8)).isEqualTo(m.get("incompletos"));
				assertThat(numero(l, 9)).isEqualTo(m.get("infracoes"));
				assertThat(l.getCell(4).getDataFormatString()).isEqualTo("[hh]:mm");
			}
		}
	}

	/** As horas são frações do dia com o formato [hh]:mm. */
	private static int minutos(Row linha, int coluna) {
		BigDecimal dias = linha.getCellAsNumber(coluna).orElseThrow();
		return dias.multiply(BigDecimal.valueOf(1440)).setScale(0, java.math.RoundingMode.HALF_UP).intValueExact();
	}

	private static int numero(Row linha, int coluna) {
		return linha.getCellAsNumber(coluna).orElseThrow().intValueExact();
	}

	/**
	 * O AFD de setembro com outro nº de série do relógio (as marcações viram novas), só com as marcações de setembro
	 * (as dos primeiros dias de outubro mudariam o fim da jornada de 30/09), e duas a mais no meio de outubro, de um
	 * motorista do cadastro, com NSR novos.
	 */
	private byte[] afdDeOutroRelogio() throws Exception {
		String cpf = cpfDoBanco("Cícero Valadares");
		List<String> linhas = new ArrayList<>(List.of(new String(afd, StandardCharsets.ISO_8859_1).split("\r?\n")));
		String cabecalho = linhas.getFirst();
		linhas.set(0, cabecalho.substring(0, 189) + "99999999999999999" + cabecalho.substring(206));
		linhas.removeIf(l -> l.length() > 46 && l.charAt(9) == '7' && !l.startsWith("2026-09-", 10));
		List<String> doCicero = linhas.stream()
			.filter(l -> l.length() > 46 && l.charAt(9) == '7' && l.substring(34, 46).endsWith(cpf)
					&& l.substring(10, 20).compareTo("2026-09-10") >= 0 && l.substring(10, 20).compareTo("2026-09-20") <= 0)
			.limit(2)
			.toList();
		assertThat(doCicero).hasSize(2);
		int fim = linhas.size() - 1;
		while (!linhas.get(fim).startsWith("999999999")) {
			fim--;
		}
		for (int i = 0; i < 2; i++) {
			String l = doCicero.get(i);
			linhas.add(fim + i, "%09d".formatted(900_000_001 + i) + l.substring(9, 10)
					+ l.substring(10, 34).replace("2026-09-", "2026-10-") + l.substring(34));
		}
		return String.join("\r\n", linhas).getBytes(StandardCharsets.ISO_8859_1);
	}

	private MockHttpServletRequestBuilder reabrir(String motivo) throws Exception {
		Map<String, Object> corpo = new LinkedHashMap<>();
		corpo.put("motivo", motivo);
		return post(REABRIR).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(corpo));
	}

	private static String dia(String motorista, String data) {
		return "/api/ponto/motoristas/" + motorista + "/dias/" + data;
	}

	private String ajustar(ClienteDaApi api, String motorista, Map<String, Object> pedido, int status)
			throws Exception {
		MockHttpServletResponse r = chamar(api, post("/api/ponto/motoristas/" + motorista + "/ajustes")
			.contentType(MediaType.APPLICATION_JSON)
			.content(json.writeValueAsString(new LinkedHashMap<>(pedido))));
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(status);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private String idDo(String motorista) throws Exception {
		List<Map<String, Object>> achados = JsonPath.read(ler(patricia, SETEMBRO),
				"$.motoristas[?(@.nome == '" + motorista + "')]");
		assertThat(achados).as(motorista).hasSize(1);
		return (String) achados.getFirst().get("id");
	}

	private static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.title");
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

	private String cpfDoBanco(String motorista) throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			try (ResultSet rs = st.executeQuery("select cpf from movia.motorista where nome = '" + motorista + "'")) {
				assertThat(rs.next()).isTrue();
				return rs.getString(1);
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

	private String enviar(ClienteDaApi api, String rota, byte[] conteudo, int status) throws Exception {
		MockMultipartFile arquivo = new MockMultipartFile("arquivo", "AFD-ficticio-setembro.txt", "text/plain",
				conteudo);
		MockHttpServletResponse r = mvc.perform(multipart(rota).file(arquivo)
			.cookie(new Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()))
			.with(csrf())).andReturn().getResponse();
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(status);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req) throws Exception {
		return mvc.perform(api.comSessao(req).with(csrf())).andReturn().getResponse();
	}

	private String ler(ClienteDaApi api, String rota) throws Exception {
		MockHttpServletResponse r = chamar(api, get(rota));
		assertThat(r.getStatus()).as(rota).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
