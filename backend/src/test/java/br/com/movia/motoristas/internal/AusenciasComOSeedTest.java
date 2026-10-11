package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 034 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo. Antes de cada teste, o seed das viagens e o das ausências são reaplicados
 * com o papel dono, no contexto da IML (como na virada do dia, ADR-030): as ausências registradas pela tela
 * saem, com as entradas delas no histórico dos motoristas, e as alterações da escala são apagadas.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AusenciasComOSeedTest.ComRelogio.class)
class AusenciasComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final LocalDate D = BancoComOSeed.DIA_DA_MASSA;
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String JULIO = "julio.ramos@exemplo.com.br";
	static final String PATRICIA = "patricia.moura@exemplo.com.br";
	static final String MARCELA = "marcela.bastos@exemplo.com.br";
	static final String EDSON = "edson.pires@exemplo.com.br";
	static final String RENATA = "renata.duarte@exemplo.com.br";

	static final String THIAGO = "ab56faff-d69e-5121-b0b2-a078d63f05ec";
	static final String RAFAEL = "b97519ed-086e-5145-a213-c6f3c4898aad";
	static final String LUIZ = "0cf5ef05-c1db-5fdb-9067-37818c43d9d2";
	static final String ADRIANO = "c6adea1a-8788-5d49-9551-e559478801d9";
	static final String ANDERSON = "2eb0dd24-3eda-5436-8ced-220aeede45b3";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_ausencias_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeEach
	void massaOriginal() throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			st.execute("delete from movia.escala_alteracao");
			st.execute(seed("R__viagens_ficticias.sql"));
			st.execute(seed("R__motoristas_ficticios_ausencias.sql"));
			c.commit();
		}
	}

	// --- CA-1: a aba com a massa ---

	@Test
	void ca1_rafaelEmFerias_luizDeFolga_thiagoSemAusencia_eOChipDaFicha() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);

		List<Map<String, Object>> doRafael = listar(diretor, RAFAEL);
		assertThat(doRafael).hasSize(1);
		assertThat(doRafael.getFirst()).containsEntry("tipo", "ferias")
			.containsEntry("rotulo", "Férias")
			.containsEntry("inicio", "2026-09-21")
			.containsEntry("fim", "2026-10-20")
			.containsEntry("dias", 30)
			.containsEntry("situacao", "EM_CURSO")
			.containsEntry("registradaPor", "Sistema");
		assertThat(ficha(diretor, RAFAEL)).containsEntry("texto", "Férias até 20/10/2026");

		List<Map<String, Object>> doLuiz = listar(diretor, LUIZ);
		assertThat(doLuiz.getFirst()).containsEntry("tipo", "folga")
			.containsEntry("inicio", "2026-10-06")
			.containsEntry("fim", "2026-10-06")
			.containsEntry("dias", 1)
			.containsEntry("situacao", "EM_CURSO");
		assertThat(ficha(diretor, LUIZ)).containsEntry("texto", "Folga hoje");

		assertThat(listar(diretor, THIAGO)).isEmpty();
		assertThat(ficha(diretor, THIAGO)).isNull();
	}

	// --- CA-2: registrar a folga de Thiago Santos, com o aviso das viagens ---

	@Test
	void ca2_julioRegistraAFolgaDeThiago_avisoAntes_viagensContinuam_eOHistorico() throws Exception {
		ClienteDaApi julio = entrar(JULIO);

		String aviso = corpo(chamar(julio,
				"/api/motoristas/" + THIAGO + "/ausencias/viagens?inicio=2026-10-06&fim=2026-10-06"));
		assertThat(JsonPath.<String>read(aviso, "$.texto")).isEqualTo(
				"Thiago Santos está escalado em 2 viagens nesse período: 015 (06/10, 07:05) e 036 (06/10, 18:05). "
						+ "Depois de salvar, troque o motorista na escala do dia.");
		assertThat(JsonPath.<List<String>>read(aviso, "$.viagens[*].numero")).containsExactly("015", "036");

		MockHttpServletResponse r = registrar(julio, THIAGO, "folga", "2026-10-06", "2026-10-06", null);
		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(JsonPath.<String>read(texto(r), "$.situacao")).isEqualTo("EM_CURSO");
		assertThat(JsonPath.<String>read(texto(r), "$.registradaPor")).isEqualTo("Júlio Ramos");

		String escala = corpo(chamar(julio, "/api/escala"));
		assertThat(bloco(escala, "015")).containsEntry("motorista", "Thiago Santos");
		assertThat(bloco(escala, "036")).containsEntry("motorista", "Thiago Santos");

		Map<String, Object> entrada = historico(julio, THIAGO).getFirst();
		assertThat(entrada).containsEntry("autorNome", "Júlio Ramos").containsEntry("operacao", "alteracao");
		assertThat(entrada.get("ocorridoEm")).isNotNull();
		assertThat(detalhe(entrada)).containsEntry("acao", "ausencia_registrada")
			.containsEntry("resumo", "Registrou folga: 06/10/2026");
	}

	// --- CA-3: o conflito, a sugestão e aplicar ---

	@Test
	@SuppressWarnings("unchecked")
	void ca3_conflitoDoAusente_sugestaoAnderson_aplicarTrocaAsDuasViagens_eOConflitoSome() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		assertThat(registrar(julio, THIAGO, "folga", "2026-10-06", "2026-10-06", null).getStatus()).isEqualTo(201);

		String escala = corpo(chamar(julio, "/api/escala"));
		assertThat(JsonPath.<Integer>read(escala, "$.resumo.bloqueantes")).isEqualTo(4);
		assertThat(JsonPath.<List<String>>read(escala, "$.conflitos[*].tipo")).containsExactly(
				"MOTORISTA_NAO_PODE_DIRIGIR", "MOTORISTA_AUSENTE", "VEICULO_INDISPONIVEL", "SOBREPOSICAO");
		Map<String, Object> doThiago = conflito(escala, "MOTORISTA_AUSENTE");
		assertThat(doThiago).containsEntry("texto",
				"Thiago Santos está de folga e está escalado em 2 viagens: 015 (07:05) e 036 (18:05).")
			.containsEntry("rotulo", "Bloqueante · motorista ausente");
		assertThat((List<Object>) bloco(escala, "015").get("conflitos")).contains(doThiago.get("id"));
		assertThat((List<Object>) bloco(escala, "036").get("conflitos")).contains(doThiago.get("id"));
		Map<String, Object> sugestao = mapa(doThiago.get("sugestao"));
		assertThat(sugestao).containsEntry("texto",
				"Nas viagens 015 (07:05) e 036 (18:05), escalar Anderson Rodrigues: pode dirigir e está livre nos 2 horários.")
			.containsEntry("botao", "Aplicar sugestão nas 2 viagens");
		// Adriano Gomes já é a sugestão do conflito de Rogério Campos, às 06:05.
		assertThat(mapa(mapa(conflito(escala, "MOTORISTA_NAO_PODE_DIRIGIR").get("sugestao")).get("motorista")))
			.containsEntry("rotulo", "Adriano Gomes");
		// Thiago Santos fica em "Fora hoje".
		assertThat(JsonPath.<List<String>>read(escala, "$.livres.foraHoje[*].nome")).contains("Thiago Santos");

		List<String> inicio = JsonPath.read(corpo(julio.inicio()),
				"$.cartoes[0].itens[?(@.texto =~ /Thiago Santos.*/)].rotulo");
		assertThat(inicio).containsExactly("Bloqueante · escala");

		MockHttpServletResponse r = trocar(julio, List.of("015", "036"), escala,
				(String) mapa(sugestao.get("motorista")).get("id"), "MOTORISTA_AUSENTE");
		assertThat(r.getStatus()).isEqualTo(200);

		String depois = corpo(chamar(julio, "/api/escala"));
		assertThat(bloco(depois, "015")).containsEntry("motorista", "Anderson Rodrigues");
		assertThat(bloco(depois, "036")).containsEntry("motorista", "Anderson Rodrigues");
		assertThat(JsonPath.<List<String>>read(depois, "$.conflitos[*].tipo")).doesNotContain("MOTORISTA_AUSENTE");
		assertThat(JsonPath.<Integer>read(depois, "$.resumo.bloqueantes")).isEqualTo(3);
		for (String numero : List.of("015", "036")) {
			List<Map<String, Object>> doHistorico = JsonPath
				.read(corpo(chamar(julio, "/api/viagens/" + bloco(escala, numero).get("id") + "/historico")), "$");
			assertThat(doHistorico.getFirst()).as(numero).containsEntry("motivo", "Escala: motorista ausente");
		}
	}

	// --- CA-4: quem pode substituir ---

	@Test
	void ca4_osAusentesNaoPodemNa042_eOAfastamentoDeAdriano() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String escala = corpo(chamar(diretor, "/api/escala"));
		String v042 = (String) bloco(escala, "042").get("id");

		List<Map<String, Object>> antes = candidatos(diretor, v042);
		assertThat(candidato(antes, "Luiz Batista")).containsEntry("grupo", "NAO_PODE").containsEntry("motivo", "Folga");
		assertThat(candidato(antes, "Sérgio Quintino")).containsEntry("grupo", "NAO_PODE")
			.containsEntry("motivo", "Folga");
		assertThat(candidato(antes, "Rafael Freitas")).containsEntry("grupo", "NAO_PODE")
			.containsEntry("motivo", "Férias até 20/10/2026");

		assertThat(registrar(diretor, ADRIANO, "afastamento", "2026-10-06", "2026-10-08", "Licença")
			.getStatus()).isEqualTo(201);

		List<Map<String, Object>> depois = candidatos(diretor, v042);
		assertThat(candidato(depois, "Adriano Gomes")).containsEntry("grupo", "NAO_PODE")
			.containsEntry("motivo", "Afastamento até 08/10/2026");
		String escalaDepois = corpo(chamar(diretor, "/api/escala"));
		assertThat(JsonPath.<List<String>>read(escalaDepois, "$.conflitos[*].sugestao.motorista.rotulo"))
			.doesNotContain("Adriano Gomes");
		assertThat(JsonPath.<List<String>>read(escalaDepois, "$.livres.foraHoje[*].texto"))
			.contains("Afastamento até 08/10/2026");
		assertThat(JsonPath.<List<String>>read(escalaDepois, "$.livres.motoristas[*].nome"))
			.doesNotContain("Adriano Gomes");

		MockHttpServletResponse r = trocar(diretor, List.of("042"), escalaDepois, ADRIANO, null);
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(titulo(r)).isEqualTo("Afastamento até 08/10/2026");
	}

	// --- CA-5: o seed não muda a escala ---

	@Test
	void ca5_semAusenciaNovaOsConflitosSaoOsDa015b() throws Exception {
		String escala = corpo(chamar(entrar(DIRETOR), "/api/escala"));
		assertThat(JsonPath.<List<String>>read(escala, "$.conflitos[*].tipo"))
			.containsExactly("MOTORISTA_NAO_PODE_DIRIGIR", "VEICULO_INDISPONIVEL", "SOBREPOSICAO");
		assertThat(JsonPath.<Integer>read(escala, "$.resumo.bloqueantes")).isEqualTo(3);
		assertThat(JsonPath.<List<String>>read(escala, "$.conflitos[*].sugestao.texto")).containsExactly(
				"Às 21:05, escalar Adriano Gomes: pode dirigir e está livre o dia todo.",
				"Trocar pelo ônibus 1007: 46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.",
				"Fazer a extra 053 com a van 1018 e o folguista Anderson Rodrigues.");
	}

	// --- CA-6: editar e cancelar ---

	@Test
	void ca6_editarAsFeriasEmCurso_soOFimEOMotivo() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		Map<String, Object> ferias = listar(diretor, RAFAEL).getFirst();
		String id = (String) ferias.get("id");
		int versao = (Integer) ferias.get("versao");

		MockHttpServletResponse antesDeHoje = editar(diretor, RAFAEL, id, versao, "ferias", "2026-09-21", "2026-10-05",
				(String) ferias.get("observacao"));
		assertThat(antesDeHoje.getStatus()).isEqualTo(422);
		assertThat(titulo(antesDeHoje)).isEqualTo("O fim não pode ser antes de hoje.");
		MockHttpServletResponse outroTipo = editar(diretor, RAFAEL, id, versao, "folga", "2026-09-21", "2026-10-20",
				(String) ferias.get("observacao"));
		assertThat(outroTipo.getStatus()).isEqualTo(422);
		MockHttpServletResponse outroInicio = editar(diretor, RAFAEL, id, versao, "ferias", "2026-09-22", "2026-10-20",
				(String) ferias.get("observacao"));
		assertThat(outroInicio.getStatus()).isEqualTo(422);
		assertThat(historico(diretor, RAFAEL)).isEmpty();

		MockHttpServletResponse r = editar(diretor, RAFAEL, id, versao, "ferias", "2026-09-21", "2026-10-15",
				(String) ferias.get("observacao"));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<String>read(texto(r), "$.fim")).isEqualTo("2026-10-15");
		Map<String, Object> entrada = historico(diretor, RAFAEL).getFirst();
		assertThat(detalhe(entrada)).containsEntry("resumo", "Alterou as férias de 21/09/2026 a 20/10/2026");
		assertThat(alteracoes(entrada)).containsExactly("fim: 20/10/2026 → 15/10/2026");
		assertThat(ficha(diretor, RAFAEL)).containsEntry("texto", "Férias até 15/10/2026");
	}

	@Test
	void ca6_cancelarAFolgaDeThiago_ficaNaLista_oConflitoSome_eOHistorico() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		String folga = (String) JsonPath.read(texto(registrar(julio, THIAGO, "folga", "2026-10-06", "2026-10-06", null)),
				"$.id");

		MockHttpServletResponse semMotivo = cancelar(julio, THIAGO, folga, 0, "  ");
		assertThat(semMotivo.getStatus()).isEqualTo(422);
		assertThat(titulo(semMotivo)).isEqualTo("Informe o motivo.");

		MockHttpServletResponse r = cancelar(julio, THIAGO, folga, 0, "Trocou com Luiz Batista");
		assertThat(r.getStatus()).isEqualTo(200);
		Map<String, Object> cancelada = listar(julio, THIAGO).getFirst();
		assertThat(cancelada).containsEntry("situacao", "CANCELADA");
		assertThat(mapa(cancelada.get("cancelamento"))).containsEntry("por", "Júlio Ramos")
			.containsEntry("em", "2026-10-06")
			.containsEntry("motivo", "Trocou com Luiz Batista");

		String escala = corpo(chamar(julio, "/api/escala"));
		assertThat(JsonPath.<List<String>>read(escala, "$.conflitos[*].tipo")).doesNotContain("MOTORISTA_AUSENTE");
		assertThat(JsonPath.<List<String>>read(corpo(julio.inicio()), "$.cartoes[0].itens[*].texto"))
			.noneMatch(t -> t.startsWith("Thiago Santos"));
		assertThat(ficha(julio, THIAGO)).isNull();

		Map<String, Object> entrada = historico(julio, THIAGO).getFirst();
		assertThat(entrada).containsEntry("operacao", "cancelamento").containsEntry("motivo", "Trocou com Luiz Batista");
		assertThat(detalhe(entrada)).containsEntry("resumo", "Cancelou a folga de 06/10/2026");

		// Cancelada não muda mais.
		assertThat(titulo(cancelar(julio, THIAGO, folga, 1, "De novo"))).isEqualTo(
				"Esta ausência já foi cancelada e não pode mais ser alterada.");
	}

	@Test
	void ca6_ausenciaEncerradaNaoEditaNemCancela() throws Exception {
		String encerrada = "11111111-0000-4000-8000-000000000034";
		executarNaIml("""
				insert into movia.ausencia_motorista (id, empresa_id, motorista_id, tipo, inicio, fim, registrada_por_nome)
				values ('%s', '%s', '%s', 'folga', date '2026-10-01', date '2026-10-01', 'Teste')""".formatted(encerrada,
				IML, THIAGO));
		ClienteDaApi diretor = entrar(DIRETOR);
		assertThat(listar(diretor, THIAGO).getFirst()).containsEntry("situacao", "ENCERRADA");

		MockHttpServletResponse editar = editar(diretor, THIAGO, encerrada, 0, "folga", "2026-10-01", "2026-10-07", null);
		assertThat(editar.getStatus()).isEqualTo(409);
		assertThat(titulo(editar)).isEqualTo("Esta ausência já foi encerrada e não pode mais ser alterada.");
		assertThat(cancelar(diretor, THIAGO, encerrada, 0, "Por engano").getStatus()).isEqualTo(409);
	}

	// --- CA-7: validações ---

	@Test
	void ca7_recusasComAsMensagens_nadaGravado_eDepoisDeCancelarOMesmoPeriodoEntra() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		String antes = fotografia();

		assertRecusa(registrar(julio, THIAGO, "folga", "2026-10-08", "2026-10-07", null), 422,
				"O fim não pode ser antes do início.");
		assertRecusa(registrar(julio, THIAGO, "folga", "2026-09-05", "2026-09-05", null), 422,
				"O início pode ser no máximo 30 dias antes de hoje.");
		assertRecusa(registrar(julio, THIAGO, "ferias", "2026-10-07", "2027-10-08", null), 422,
				"O período pode ter no máximo 366 dias.");
		assertRecusa(registrar(julio, THIAGO, "afastamento", "2026-10-07", "2026-10-08", " "), 422,
				"Informe o motivo do afastamento.");
		assertRecusa(registrar(julio, THIAGO, "folga", null, "2026-10-08", null), 422, "Informe o início.");
		assertRecusa(registrar(julio, THIAGO, "folga", "2026-10-08", null, null), 422, "Informe o fim.");
		assertRecusa(registrar(julio, RAFAEL, "folga", "2026-10-10", "2026-10-10", null), 422,
				"Já existe uma ausência nesse período: férias de 21/09/2026 a 20/10/2026.");
		assertThat(fotografia()).as("nada gravado").isEqualTo(antes);

		// 366 dias cabem; 30 dias antes de hoje também.
		assertThat(registrar(julio, THIAGO, "ferias", "2026-09-06", "2027-09-06", null).getStatus()).isEqualTo(201);

		Map<String, Object> ferias = listar(julio, RAFAEL).getFirst();
		assertThat(cancelar(julio, RAFAEL, (String) ferias.get("id"), (Integer) ferias.get("versao"), "Remarcadas")
			.getStatus()).isEqualTo(200);
		assertThat(registrar(julio, RAFAEL, "folga", "2026-10-10", "2026-10-10", null).getStatus()).isEqualTo(201);
	}

	// --- CA-8: concorrência ---

	@Test
	void ca8_oSegundoAGravarRecebe409_eSoAMudancaDoPrimeiroFica() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		ClienteDaApi julio = entrar(JULIO);
		Map<String, Object> ferias = listar(diretor, RAFAEL).getFirst();
		String id = (String) ferias.get("id");
		int versao = (Integer) ferias.get("versao");

		assertThat(editar(julio, RAFAEL, id, versao, "ferias", "2026-09-21", "2026-10-18", "Do tráfego").getStatus())
			.isEqualTo(200);
		MockHttpServletResponse r = editar(diretor, RAFAEL, id, versao, "ferias", "2026-09-21", "2026-10-25",
				"Do diretor");
		assertRecusa(r, 409, "Esta ausência foi alterada por outra pessoa. Atualize e tente de novo.");

		assertThat(listar(diretor, RAFAEL).getFirst()).containsEntry("fim", "2026-10-18")
			.containsEntry("observacao", "Do tráfego");
	}

	// --- CA-9: perfis ---

	@Test
	void ca9_administrativoSoVe_administradorEDiretorAlteram_manutencaoEClienteNada() throws Exception {
		ClienteDaApi patricia = entrar(PATRICIA);
		assertThat(listar(patricia, RAFAEL)).hasSize(1);
		String ferias = (String) listar(patricia, RAFAEL).getFirst().get("id");
		assertThat(registrar(patricia, THIAGO, "folga", "2026-10-07", "2026-10-07", null).getStatus()).isEqualTo(403);
		assertThat(editar(patricia, RAFAEL, ferias, 0, "ferias", "2026-09-21", "2026-10-19", null).getStatus())
			.isEqualTo(403);
		assertThat(cancelar(patricia, RAFAEL, ferias, 0, "Não pode").getStatus()).isEqualTo(403);
		assertThat(chamar(patricia, "/api/motoristas/" + THIAGO + "/ausencias/viagens?inicio=2026-10-06&fim=2026-10-06")
			.getStatus()).isEqualTo(403);

		for (String email : List.of(MARCELA, DIRETOR)) {
			ClienteDaApi api = entrar(email);
			String id = JsonPath.read(texto(registrar(api, ANDERSON, "folga", "2026-10-09", "2026-10-09", null)), "$.id");
			assertThat(editar(api, ANDERSON, id, 0, "folga", "2026-10-09", "2026-10-10", null).getStatus()).as(email)
				.isEqualTo(200);
			assertThat(cancelar(api, ANDERSON, id, 1, "Não precisa mais").getStatus()).as(email).isEqualTo(200);
		}

		for (String email : List.of(EDSON, RENATA)) {
			ClienteDaApi api = entrar(email);
			assertThat(chamar(api, "/api/motoristas/" + RAFAEL + "/ausencias").getStatus()).as(email).isEqualTo(403);
			assertThat(registrar(api, THIAGO, "folga", "2026-10-07", "2026-10-07", null).getStatus()).as(email)
				.isEqualTo(403);
			assertThat(editar(api, RAFAEL, ferias, 0, "ferias", "2026-09-21", "2026-10-19", null).getStatus()).as(email)
				.isEqualTo(403);
			assertThat(cancelar(api, RAFAEL, ferias, 0, "Não pode").getStatus()).as(email).isEqualTo(403);
		}
	}

	// --- apoio ---

	private String seed(String arquivo) throws Exception {
		try (var conteudo = getClass().getResourceAsStream("/db/seed-local/" + arquivo)) {
			return new String(conteudo.readAllBytes(), StandardCharsets.UTF_8).replace("${diaDaMassa}", D.toString());
		}
	}

	private void executarNaIml(String sql) throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			st.execute(sql);
			c.commit();
		}
	}

	/** As ausências e o histórico dos motoristas na IML, para provar que nada foi gravado. */
	private String fotografia() throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			StringBuilder foto = new StringBuilder();
			for (String sql : List.of("select count(*) || md5(coalesce(string_agg(t::text, '|' order by t::text), '')) "
					+ "from movia.ausencia_motorista t",
					"select count(*)::text from movia.historico where entidade = 'motorista'")) {
				try (ResultSet rs = st.executeQuery(sql)) {
					rs.next();
					foto.append(rs.getString(1)).append(';');
				}
			}
			c.rollback();
			return foto.toString();
		}
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private List<Map<String, Object>> listar(ClienteDaApi api, String motorista) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/motoristas/" + motorista + "/ausencias")), "$");
	}

	/** O chip da ficha (RN-14), ou nulo. */
	private Map<String, Object> ficha(ClienteDaApi api, String motorista) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/motoristas/" + motorista)), "$.ausenciaHoje");
	}

	private List<Map<String, Object>> historico(ClienteDaApi api, String motorista) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/motoristas/" + motorista + "/historico")), "$.itens");
	}

	private MockHttpServletResponse registrar(ClienteDaApi api, String motorista, String tipo, String inicio, String fim,
			String observacao) throws Exception {
		String corpo = "{\"tipo\":%s,\"inicio\":%s,\"fim\":%s,\"observacao\":%s}".formatted(json(tipo), json(inicio),
				json(fim), json(observacao));
		return mvc.perform(api.comSessao(post("/api/motoristas/" + motorista + "/ausencias")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	private MockHttpServletResponse editar(ClienteDaApi api, String motorista, String ausencia, int versao,
			String tipo, String inicio, String fim, String observacao) throws Exception {
		String corpo = "{\"versao\":%d,\"tipo\":%s,\"inicio\":%s,\"fim\":%s,\"observacao\":%s}".formatted(versao,
				json(tipo), json(inicio), json(fim), json(observacao));
		return mvc.perform(api.comSessao(put("/api/motoristas/" + motorista + "/ausencias/" + ausencia)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	private MockHttpServletResponse cancelar(ClienteDaApi api, String motorista, String ausencia, int versao,
			String motivo) throws Exception {
		return mvc
			.perform(api.comSessao(post("/api/motoristas/" + motorista + "/ausencias/" + ausencia + "/cancelar"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"versao\":%d,\"motivo\":%s}".formatted(versao, json(motivo))))
			.andReturn()
			.getResponse();
	}

	private List<Map<String, Object>> candidatos(ClienteDaApi api, String viagem) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/escala/candidatos?campo=motorista&viagens=" + viagem)), "$");
	}

	/** Troca o motorista nas viagens, com o que a escala mostrava (015b, RN-11). */
	private MockHttpServletResponse trocar(ClienteDaApi api, List<String> numeros, String escala, String motorista,
			String conflito) throws Exception {
		List<String> viagens = new ArrayList<>();
		for (String numero : numeros) {
			Map<String, Object> b = bloco(escala, numero);
			viagens.add("{\"id\":\"%s\",\"veiculoAtual\":%s,\"motoristaAtual\":%s}".formatted(b.get("id"),
					json(b.get("veiculoId")), json(b.get("motoristaId"))));
		}
		String corpo = "{\"viagens\":[%s],\"veiculo\":null,\"motorista\":%s,\"conflito\":%s,\"motivo\":null}"
			.formatted(String.join(",", viagens), json(motorista), json(conflito));
		return mvc.perform(api.comSessao(post("/api/escala/trocas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	private static void assertRecusa(MockHttpServletResponse r, int status, String titulo) throws Exception {
		assertThat(r.getStatus()).as(titulo).isEqualTo(status);
		assertThat(titulo(r)).isEqualTo(titulo);
	}

	private static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(texto(r), "$.title");
	}

	private static String texto(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return texto(r);
	}

	private static String json(Object valor) {
		return valor == null ? "null" : "\"" + valor + "\"";
	}

	private static Map<String, Object> bloco(String corpo, String numero) {
		List<Map<String, Object>> blocos = JsonPath.read(corpo,
				"$.grupos[*].linhas[*].viagens[?(@.numero == '" + numero + "')]");
		assertThat(blocos).as(numero).hasSize(1);
		return blocos.getFirst();
	}

	private static Map<String, Object> conflito(String corpo, String tipo) {
		List<Map<String, Object>> conflitos = JsonPath.read(corpo, "$.conflitos[?(@.tipo == '" + tipo + "')]");
		assertThat(conflitos).as(tipo).hasSize(1);
		return conflitos.getFirst();
	}

	private static Map<String, Object> candidato(List<Map<String, Object>> lista, String rotulo) {
		return lista.stream()
			.filter(c -> rotulo.equals(c.get("rotulo")))
			.findFirst()
			.orElseThrow(() -> new AssertionError("Sem o candidato " + rotulo));
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> mapa(Object valor) {
		assertThat(valor).isNotNull();
		return (Map<String, Object>) valor;
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> detalhe(Map<String, Object> entrada) {
		return (Map<String, Object>) entrada.get("detalhe");
	}

	/** "fim: 20/10/2026 → 15/10/2026"; o vazio vira "—". */
	@SuppressWarnings("unchecked")
	private static List<String> alteracoes(Map<String, Object> entrada) {
		return ((List<Map<String, Object>>) entrada.get("alteracoes")).stream()
			.map(a -> a.get("campo") + ": " + (a.get("antes") == null ? "—" : a.get("antes")) + " → "
					+ (a.get("depois") == null ? "—" : a.get("depois")))
			.toList();
	}

}
