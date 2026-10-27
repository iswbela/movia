package br.com.movia.viagens.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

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
 * Demanda 018b com a massa da HML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo. Antes de cada teste, o seed das viagens é reaplicado como na virada do
 * dia (RN-20): as viagens voltam ao original e o histórico delas é apagado.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AcoesNasViagensComOSeedTest.ComRelogio.class)
class AcoesNasViagensComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final LocalDate D = BancoComOSeed.DIA_DA_MASSA;

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_viagens_acoes_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeEach
	void massaOriginal() throws Exception {
		String seed;
		try (var arquivo = getClass().getResourceAsStream("/db/seed-local/R__viagens_ficticias.sql")) {
			seed = new String(arquivo.readAllBytes(), StandardCharsets.UTF_8).replace("${diaDaMassa}", D.toString());
		}
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute(seed);
			c.commit();
		}
	}

	// --- Cancelar ---

	@Test
	void ca1_ca3_cancelarA053TiraOCf3DaEscalaEDoInicio_eDesfazerVolta() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String id053 = id(diretor, "hoje", D, "053");

		assertThat(acao(diretor, id053, "cancelar", "{\"motivo\":\"Cliente cancelou\"}").getStatus()).isEqualTo(200);

		List<Map<String, Object>> hoje = lista(diretor, "hoje");
		assertThat(hoje).hasSize(53);
		assertThat(daViagem(hoje, D, "053")).containsEntry("status", "cancelada").containsEntry("motivo",
				"Cliente cancelou");
		assertThat(contar(hoje, "concluida")).isEqualTo(10);
		assertThat(contar(hoje, "em_andamento")).isEqualTo(4);
		assertThat(contar(hoje, "programada")).isEqualTo(38);
		assertThat(contar(hoje, "cancelada")).isEqualTo(1);
		assertThat(hoje.stream().filter(v -> (Boolean) v.get("acimaDaTolerancia"))).hasSize(2);

		List<Map<String, Object>> historico = historico(diretor, id053);
		assertThat(historico).hasSize(1);
		assertThat(historico.getFirst()).containsEntry("autorNome", "Sr. Lessa")
			.containsEntry("operacao", "cancelamento")
			.containsEntry("motivo", "Cliente cancelou");
		assertThat(alteracoes(historico.getFirst())).containsExactly("status: programada → cancelada",
				"motivo: — → Cliente cancelou");

		String escala = corpo(chamar(diretor, "/api/escala"));
		assertThat(JsonPath.<List<String>>read(escala, "$.conflitos[*].texto"))
			.noneMatch(t -> t.startsWith("Paulo Barbosa e a van 1016"));
		assertThat(JsonPath.<List<List<Object>>>read(escala,
				"$.grupos[*].linhas[*].viagens[?(@.numero == '037')].conflitos")).allMatch(List::isEmpty);

		String inicio = corpo(diretor.inicio());
		assertThat(JsonPath.<List<String>>read(inicio, "$.cartoes[0].itens[*].rotulo"))
			.doesNotContain("Bloqueante · horário");
		// 031: a cancelada sai do total do cartão "Viagens de hoje" e da linha-resumo do topo.
		assertThat(JsonPath.<List<String>>read(inicio, blocoDasViagens() + ".principal.rotulo"))
			.containsExactly("de 52 feitas");
		assertThat(JsonPath.<List<String>>read(inicio, blocoDasViagens() + ".principal.apoio.rotulo"))
			.containsExactly("viagens hoje");
		assertThat(JsonPath.<List<Integer>>read(inicio, blocoDasViagens() + ".principal.apoio.valor"))
			.containsExactly(52);

		// CA-3: desfazer volta a Programada sem motivo, o CF-3 volta e o histórico ganha a entrada no topo.
		assertThat(acao(diretor, id053, "desfazer-cancelamento", null).getStatus()).isEqualTo(200);
		assertThat(daViagem(lista(diretor, "hoje"), D, "053")).containsEntry("status", "programada")
			.containsEntry("motivo", null);
		assertThat(JsonPath.<List<String>>read(corpo(chamar(diretor, "/api/escala")), "$.conflitos[*].texto"))
			.anyMatch(t -> t.startsWith("Paulo Barbosa e a van 1016"));
		historico = historico(diretor, id053);
		assertThat(historico).hasSize(2);
		assertThat(historico.getFirst()).containsEntry("operacao", "alteracao");
		assertThat(detalhe(historico.getFirst())).containsEntry("acao", "desfez_cancelamento");
		assertThat(alteracoes(historico.getFirst())).containsExactly("status: cancelada → programada",
				"motivo: Cliente cancelou → —");
	}

	@Test
	void ca2_semMotivo422_eA053ContinuaProgramadaSemHistorico() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String id053 = id(diretor, "hoje", D, "053");

		MockHttpServletResponse semCorpo = acao(diretor, id053, "cancelar", null);
		MockHttpServletResponse vazio = acao(diretor, id053, "cancelar", "{\"motivo\":\"   \"}");

		for (MockHttpServletResponse r : List.of(semCorpo, vazio)) {
			assertThat(r.getStatus()).isEqualTo(422);
			assertThat((String) JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.title"))
				.isEqualTo("Informe o motivo.");
		}
		assertThat(daViagem(lista(diretor, "hoje"), D, "053")).containsEntry("status", "programada");
		assertThat(historico(diretor, id053)).isEmpty();
	}

	// --- Marcar como não realizada ---

	@Test
	void ca4_a015DeHojeNaoRealizadaComOMotivo_eOInicioMostraANaoRealizada() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String id015 = id(diretor, "hoje", D, "015");

		assertThat(acao(diretor, id015, "nao-realizada", "{\"motivo\":\"Motorista faltou sem aviso\"}").getStatus())
			.isEqualTo(200);

		List<Map<String, Object>> hoje = lista(diretor, "hoje");
		assertThat(daViagem(hoje, D, "015")).containsEntry("status", "nao_realizada")
			.containsEntry("motivo", "Motorista faltou sem aviso");
		assertThat(contar(hoje, "nao_realizada")).isEqualTo(1);
		assertThat(contar(hoje, "programada")).isEqualTo(38);

		String inicio = corpo(diretor.inicio());
		// 031: a não realizada continua no total do cartão "Viagens de hoje".
		assertThat(JsonPath.<List<String>>read(inicio, blocoDasViagens() + ".principal.rotulo"))
			.containsExactly("de 53 feitas");
		assertThat(numeros(inicio)).containsExactly("4 em andamento", "2 chegaram atrasadas");

		List<Map<String, Object>> historico = historico(diretor, id015);
		assertThat(historico.getFirst()).containsEntry("operacao", "alteracao")
			.containsEntry("motivo", "Motorista faltou sem aviso");
		assertThat(detalhe(historico.getFirst())).containsEntry("acao", "nao_realizada");
	}

	@Test
	void ca5_a007DeOntemConcluidaViraNaoRealizada_osDadosReaisSaemEFicamNoHistorico() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String id007 = id(diretor, "aconteceram", D.minusDays(1), "007");
		String antes = corpo(chamar(diretor, "/api/viagens/" + id007));
		String saidaReal = JsonPath.read(antes, "$.resumo.saidaReal");
		String chegadaReal = JsonPath.read(antes, "$.chegadaReal");
		Integer embarcados = JsonPath.read(antes, "$.resumo.passageirosEmbarcados");
		Integer kmInicial = JsonPath.read(antes, "$.kmInicial");
		Integer kmFinal = JsonPath.read(antes, "$.kmFinal");
		assertThat(saidaReal).isNotNull();
		assertThat(kmInicial).isNotNull();

		assertThat(acao(diretor, id007, "nao-realizada", "{\"motivo\":\"Ônibus não saiu da garagem\"}").getStatus())
			.isEqualTo(200);

		String depois = corpo(chamar(diretor, "/api/viagens/" + id007));
		assertThat((String) JsonPath.read(depois, "$.resumo.status")).isEqualTo("nao_realizada");
		assertThat((Object) JsonPath.read(depois, "$.resumo.saidaReal")).isNull();
		assertThat((Object) JsonPath.read(depois, "$.chegadaReal")).isNull();
		assertThat((Object) JsonPath.read(depois, "$.resumo.passageirosEmbarcados")).isNull();
		assertThat((Object) JsonPath.read(depois, "$.kmRodado")).isNull();
		assertThat((Integer) JsonPath.read(depois, "$.resumo.atrasoMin")).isZero();

		// Cada dado real que a viagem tinha entra como "antes → —"; o atraso (0, regular no horário) não muda.
		List<String> esperadas = new java.util.ArrayList<>(
				List.of("status: concluida → nao_realizada", "motivo: — → Ônibus não saiu da garagem"));
		Map<String, Object> reais = new java.util.LinkedHashMap<>();
		reais.put("saidaReal", saidaReal);
		reais.put("chegadaReal", chegadaReal);
		reais.put("passageirosEmbarcados", embarcados);
		reais.put("kmInicial", kmInicial);
		reais.put("kmFinal", kmFinal);
		reais.forEach((campo, valor) -> {
			if (valor != null) {
				esperadas.add(campo + ": " + valor + " → —");
			}
		});
		Map<String, Object> entrada = historico(diretor, id007).getFirst();
		assertThat(alteracoes(entrada)).containsExactlyElementsOf(esperadas);
	}

	// --- Excluir ---

	@Test
	void ca6_a001DeAmanhaExcluidaComoCriadaPorEngano_eOEnderecoMostraAFaixa() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		int totalAntes = lista(diretor, "marcadas").size();
		String id001 = id(diretor, "marcadas", D.plusDays(1), "001");

		assertThat(acao(diretor, id001, "excluir", "{}").getStatus()).isEqualTo(200);

		List<Map<String, Object>> marcadas = lista(diretor, "marcadas");
		assertThat(marcadas).hasSize(totalAntes - 1);
		assertThat(marcadas).noneMatch(v -> id001.equals(v.get("id")));
		String detalhe = corpo(chamar(diretor, "/api/viagens/" + id001));
		assertThat((String) JsonPath.read(detalhe, "$.exclusao.por")).isEqualTo("Sr. Lessa");
		assertThat((String) JsonPath.read(detalhe, "$.exclusao.motivo")).isEqualTo("Criada por engano");
		assertThat((String) JsonPath.read(detalhe, "$.exclusao.em")).isNotBlank();
		Map<String, Object> entrada = historico(diretor, id001).getFirst();
		assertThat(entrada).containsEntry("operacao", "exclusao").containsEntry("motivo", "Criada por engano");
	}

	@Test
	void ca7_ca8_a003DeOntemExcluidaComLancadaEmDuplicidade_saiDeJaAconteceram() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		int totalAntes = lista(diretor, "aconteceram").size();
		String id003 = id(diretor, "aconteceram", D.minusDays(1), "003");
		assertThat(daViagem(lista(diretor, "aconteceram"), D.minusDays(1), "003")).containsEntry("cliente",
				"Mineração Pedra Alta");
		// CA-8: a alternativa "Marcar como não realizada" vale para a mesma viagem (a tela abre o modal da RN-6).
		assertThat(corpo(chamar(diretor, "/api/viagens/" + id003 + "/aviso-de-medicao"))).contains("\"texto\":null");

		// Sem motivo, nada acontece (o passo 1 exige a escolha).
		assertThat(acao(diretor, id003, "excluir", "{}").getStatus()).isEqualTo(422);
		assertThat(lista(diretor, "aconteceram")).hasSize(totalAntes);

		assertThat(acao(diretor, id003, "excluir", "{\"motivo\":\"Lançada em duplicidade\"}").getStatus())
			.isEqualTo(200);

		assertThat(lista(diretor, "aconteceram")).hasSize(totalAntes - 1).noneMatch(v -> id003.equals(v.get("id")));
		Map<String, Object> entrada = historico(diretor, id003).getFirst();
		assertThat(entrada).containsEntry("operacao", "exclusao").containsEntry("motivo", "Lançada em duplicidade");
	}

	@Test
	void ca9_aV20260908010ExcluidaComOutro_aMedicaoContinuaComAs11FalhasEOLinkAbreAFaixa() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String medicao = idDaMedicao(diretor, "CT-2024-007");
		String antes = corpo(chamar(diretor, "/api/medicoes/" + medicao));
		String idV010 = JsonPath.<List<String>>read(antes, "$.falhas[?(@.viagem == 'V-20260908-010')].viagemId")
			.getFirst();

		assertThat(acao(diretor, idV010, "excluir", "{\"motivo\":\"Lançada na linha errada\"}").getStatus())
			.isEqualTo(200);

		assertThat(lista(diretor, "aconteceram")).noneMatch(v -> idV010.equals(v.get("id")));
		String depois = corpo(chamar(diretor, "/api/medicoes/" + medicao));
		assertThat(JsonPath.<List<Object>>read(depois, "$.falhas")).hasSize(11);
		assertThat(new BigDecimal(JsonPath.read(depois, "$.resumo.valor").toString()))
			.isEqualByComparingTo(new BigDecimal(JsonPath.read(antes, "$.resumo.valor").toString()));
		assertThat(JsonPath.<List<String>>read(depois, "$.falhas[*].viagem")).contains("V-20260908-010");
		String viagem = corpo(chamar(diretor, "/api/viagens/" + idV010));
		assertThat((String) JsonPath.read(viagem, "$.exclusao.motivo")).isEqualTo("Lançada na linha errada");
		assertThat((String) JsonPath.read(viagem, "$.exclusao.por")).isEqualTo("Sr. Lessa");
		assertThat(historico(diretor, idV010)).extracting(e -> e.get("operacao")).containsExactly("exclusao");
	}

	// --- Aviso de medição ---

	@Test
	void ca10_a001De29DeSetembroAvisaDaMedicaoEnviada_semCienciaRecusa_comCienciaGravaNoHistorico()
			throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		Map<String, Object> v001 = daViagem(lista(diretor, "aconteceram"), D.minusDays(7), "001");
		assertThat(v001).containsEntry("cliente", "Laticínios Vertente").containsEntry("status", "concluida");
		String id = (String) v001.get("id");
		String medicao = idDaMedicao(diretor, "CT-2025-002");
		String medicaoAntes = corpo(chamar(diretor, "/api/medicoes/" + medicao));
		String aviso = "Isso altera a medição de setembro/2026, já enviada à Laticínios Vertente.";

		assertThat((String) JsonPath.read(corpo(chamar(diretor, "/api/viagens/" + id + "/aviso-de-medicao")),
				"$.texto")).isEqualTo(aviso);

		MockHttpServletResponse semCiencia = acao(diretor, id, "nao-realizada", "{\"motivo\":\"Ônibus quebrou\"}");
		assertThat(semCiencia.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(semCiencia.getContentAsString(StandardCharsets.UTF_8), "$.title"))
			.isEqualTo(aviso);
		assertThat(daViagem(lista(diretor, "aconteceram"), D.minusDays(7), "001")).containsEntry("status",
				"concluida");
		assertThat(historico(diretor, id)).isEmpty();

		assertThat(acao(diretor, id, "nao-realizada", "{\"motivo\":\"Ônibus quebrou\",\"cienteDaMedicao\":true}")
			.getStatus()).isEqualTo(200);
		assertThat(detalhe(historico(diretor, id).getFirst())).containsEntry("medicao",
				"medição de setembro/2026 já enviada");
		assertThat(corpo(chamar(diretor, "/api/medicoes/" + medicao))).isEqualTo(medicaoAntes);
	}

	@Test
	void ca11_a003De29DeSetembroDaPedraAlta_medicaoEmConferenciaSemAviso() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		Map<String, Object> v003 = daViagem(lista(diretor, "aconteceram"), D.minusDays(7), "003");
		assertThat(v003).containsEntry("cliente", "Mineração Pedra Alta");

		assertThat((Object) JsonPath.read(corpo(chamar(diretor, "/api/viagens/" + v003.get("id") + "/aviso-de-medicao")),
				"$.texto")).isNull();
	}

	// --- Situação e concorrência ---

	@Test
	void ca12_acoesForaDaSituacaoRespondem409ENadaMuda() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String id010 = id(diretor, "hoje", D, "010");
		String id007 = id(diretor, "hoje", D, "007");
		String id001 = id(diretor, "marcadas", D.plusDays(1), "001");

		MockHttpServletResponse cancelar007 = acao(diretor, id007, "cancelar", "{\"motivo\":\"Feriado\"}");
		assertThat(cancelar007.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(cancelar007.getContentAsString(StandardCharsets.UTF_8), "$.title")).isEqualTo(
				"Esta viagem mudou enquanto você decidia (agora: Concluída). Feche e abra de novo para ver a situação atual.");
		assertThat(acao(diretor, id001, "nao-realizada", "{\"motivo\":\"Motorista faltou\"}").getStatus())
			.isEqualTo(409);
		for (String[] a : List.of(new String[] { "cancelar", "{\"motivo\":\"Feriado\"}" },
				new String[] { "nao-realizada", "{\"motivo\":\"Motorista faltou\"}" },
				new String[] { "excluir", "{\"motivo\":\"Lançada em duplicidade\"}" },
				new String[] { "desfazer-cancelamento", null })) {
			assertThat(acao(diretor, id010, a[0], a[1]).getStatus()).as(a[0]).isEqualTo(409);
		}

		List<Map<String, Object>> hoje = lista(diretor, "hoje");
		assertThat(daViagem(hoje, D, "010")).containsEntry("status", "em_andamento");
		assertThat(daViagem(hoje, D, "007")).containsEntry("status", "concluida");
		assertThat(daViagem(lista(diretor, "marcadas"), D.plusDays(1), "001")).containsEntry("status", "programada");
		for (String id : List.of(id010, id007, id001)) {
			assertThat(historico(diretor, id)).isEmpty();
		}
	}

	@Test
	void ca13_julioCancelaPrimeiro_oDiretorRecebe409_eExcluidaDuasVezes409() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		String id053 = id(diretor, "hoje", D, "053");

		assertThat(acao(julio, id053, "cancelar", "{\"motivo\":\"Cliente cancelou\"}").getStatus()).isEqualTo(200);
		MockHttpServletResponse depois = acao(diretor, id053, "cancelar", "{\"motivo\":\"Feriado\"}");

		assertThat(depois.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(depois.getContentAsString(StandardCharsets.UTF_8), "$.title")).isEqualTo(
				"Esta viagem mudou enquanto você decidia (agora: Cancelada). Feche e abra de novo para ver a situação atual.");
		assertThat(historico(diretor, id053)).extracting(e -> e.get("autorNome")).containsExactly("Júlio Ramos");

		String id001 = id(diretor, "marcadas", D.plusDays(1), "001");
		assertThat(acao(diretor, id001, "excluir", "{}").getStatus()).isEqualTo(200);
		MockHttpServletResponse deNovo = acao(julio, id001, "excluir", "{}");
		assertThat(deNovo.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(deNovo.getContentAsString(StandardCharsets.UTF_8), "$.title"))
			.isEqualTo("Esta viagem já foi excluída.");
		assertThat(historico(diretor, id001)).hasSize(1);
	}

	// --- Permissões ---

	@Test
	void ca14_trafegoCancelaEExcluiAMarcada_masNaoExcluiAQueJaAconteceu() throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		String id053 = id(julio, "hoje", D, "053");
		String id001 = id(julio, "marcadas", D.plusDays(1), "001");
		String id003 = id(julio, "aconteceram", D.minusDays(1), "003");

		assertThat(acao(julio, id053, "cancelar", "{\"motivo\":\"Cliente cancelou\"}").getStatus()).isEqualTo(200);
		assertThat(acao(julio, id001, "excluir", "{}").getStatus()).isEqualTo(200);
		assertThat(acao(julio, id003, "excluir", "{\"motivo\":\"Lançada em duplicidade\"}").getStatus())
			.isEqualTo(403);
		assertThat(daViagem(lista(julio, "aconteceram"), D.minusDays(1), "003")).containsEntry("status", "concluida");
		assertThat(historico(julio, id003)).isEmpty();
	}

	@Test
	void ca14_administrativoVeOHistorico_masAsAcoesRespondem403() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id053 = id(patricia, "hoje", D, "053");
		String id003 = id(patricia, "aconteceram", D.minusDays(1), "003");

		assertThat(chamar(patricia, "/api/viagens/" + id053 + "/historico").getStatus()).isEqualTo(200);
		assertThat(acao(patricia, id053, "cancelar", "{\"motivo\":\"Cliente cancelou\"}").getStatus()).isEqualTo(403);
		assertThat(acao(patricia, id053, "nao-realizada", "{\"motivo\":\"Motorista faltou\"}").getStatus())
			.isEqualTo(403);
		assertThat(acao(patricia, id003, "excluir", "{\"motivo\":\"Lançada em duplicidade\"}").getStatus())
			.isEqualTo(403);
		assertThat(acao(patricia, id053, "desfazer-cancelamento", null).getStatus()).isEqualTo(403);
		assertThat(daViagem(lista(patricia, "hoje"), D, "053")).containsEntry("status", "programada");
		assertThat(historico(patricia, id053)).isEmpty();
	}

	@Test
	void ca14_manutencaoECliente403NasAcoesENoHistorico() throws Exception {
		String id053 = id(entrar("diretor.lessa@exemplo.com.br"), "hoje", D, "053");
		for (String email : List.of("edson.pires@exemplo.com.br", "renata.duarte@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			assertThat(chamar(api, "/api/viagens/" + id053 + "/historico").getStatus()).as(email).isEqualTo(403);
			assertThat(acao(api, id053, "cancelar", "{\"motivo\":\"Cliente cancelou\"}").getStatus()).as(email)
				.isEqualTo(403);
			assertThat(acao(api, id053, "excluir", "{}").getStatus()).as(email).isEqualTo(403);
		}
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		assertThat(daViagem(lista(diretor, "hoje"), D, "053")).containsEntry("status", "programada");
		assertThat(historico(diretor, id053)).isEmpty();
	}

	@Test
	void ca14_adminDaEmpresaExcluiAQueJaAconteceu() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		String id003 = id(marcela, "aconteceram", D.minusDays(1), "003");

		assertThat(acao(marcela, id003, "excluir", "{\"motivo\":\"Lançada em duplicidade\"}").getStatus())
			.isEqualTo(200);
		assertThat(historico(marcela, id003).getFirst()).containsEntry("autorNome", "Marcela Bastos");
	}

	@Test
	void ca14_adminDoSistemaExcluiAQueJaAconteceu_eOHistoricoMostraEquipeMovia() throws Exception {
		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(HML)).getStatus()).isEqualTo(200);
		String id003 = id(equipe, "aconteceram", D.minusDays(1), "003");

		assertThat(acao(equipe, id003, "excluir", "{\"motivo\":\"Lançada em duplicidade\"}").getStatus())
			.isEqualTo(200);
		assertThat(historico(equipe, id003).getFirst()).containsEntry("autorNome", "Equipe Movia");
		assertThat((String) JsonPath.read(corpo(chamar(equipe, "/api/viagens/" + id003)), "$.exclusao.por"))
			.isEqualTo("Equipe Movia");
	}

	// --- Estados ---

	@Test
	void ca16_viagemDaMassaSemAlteracaoTemHistoricoVazio() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		assertThat(historico(diretor, id(diretor, "hoje", D, "020"))).isEmpty();
	}

	// --- apoio ---

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private MockHttpServletResponse acao(ClienteDaApi api, String id, String acao, String json) throws Exception {
		var pedido = api.comSessao(post("/api/viagens/" + id + "/" + acao)).with(csrf());
		if (json != null) {
			pedido = pedido.contentType(MediaType.APPLICATION_JSON).content(json);
		}
		return mvc.perform(pedido).andReturn().getResponse();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private List<Map<String, Object>> lista(ClienteDaApi api, String aba) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/viagens?aba=" + aba)), "$");
	}

	private List<Map<String, Object>> historico(ClienteDaApi api, String id) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/viagens/" + id + "/historico")), "$");
	}

	private String id(ClienteDaApi api, String aba, LocalDate dia, String numero) throws Exception {
		return (String) daViagem(lista(api, aba), dia, numero).get("id");
	}

	private String idDaMedicao(ClienteDaApi api, String contrato) throws Exception {
		return JsonPath.<List<String>>read(corpo(chamar(api, "/api/medicoes?competencia=2026-09")),
				"$.medicoes[?(@.contrato == '" + contrato + "')].id").getFirst();
	}

	private static Map<String, Object> daViagem(List<Map<String, Object>> viagens, LocalDate dia, String numero) {
		return viagens.stream()
			.filter(v -> numero.equals(v.get("numero")) && dia.toString().equals(v.get("data")))
			.findFirst()
			.orElseThrow(() -> new AssertionError("Sem a viagem " + numero + " de " + dia));
	}

	private static long contar(List<Map<String, Object>> viagens, String status) {
		return viagens.stream().filter(v -> status.equals(v.get("status"))).count();
	}

	/** "status: programada → cancelada"; o vazio vira "—". */
	@SuppressWarnings("unchecked")
	private static List<String> alteracoes(Map<String, Object> entrada) {
		return ((List<Map<String, Object>>) entrada.get("alteracoes")).stream()
			.map(a -> a.get("campo") + ": " + (a.get("antes") == null ? "—" : a.get("antes")) + " → "
					+ (a.get("depois") == null ? "—" : a.get("depois")))
			.toList();
	}

	@SuppressWarnings("unchecked")
	private static Map<String, String> detalhe(Map<String, Object> entrada) {
		return entrada.get("detalhe") == null ? Map.of() : (Map<String, String>) entrada.get("detalhe");
	}

	private static String blocoDasViagens() {
		return "$.cartoes[*].blocos[?(@.chave == 'viagens')]";
	}

	/** A descrição do cartão "Viagens de hoje" ("4 em andamento", "2 chegaram atrasadas"), como a tela mostra. */
	private static List<String> numeros(String inicio) {
		List<Map<String, Object>> detalhes = JsonPath.<List<List<Map<String, Object>>>>read(inicio,
				blocoDasViagens() + ".detalhes").getFirst();
		return detalhes.stream().map(d -> d.get("valor") + " " + d.get("rotulo")).toList();
	}

}
