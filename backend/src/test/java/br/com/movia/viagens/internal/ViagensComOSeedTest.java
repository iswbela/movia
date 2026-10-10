package br.com.movia.viagens.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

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
import java.util.UUID;
import java.util.stream.Collectors;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 018a com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(ViagensComOSeedTest.ComRelogio.class)
class ViagensComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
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
		BancoComOSeed.registrar(registro, "movia_viagens_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@Test
	void ca1_hojeTem53ViagensPelaSaidaPrevistaEA007ComOsDadosDaMassa() throws Exception {
		List<Map<String, Object>> hoje = lista(entrar("diretor.lessa@exemplo.com.br"), "hoje");

		assertThat(hoje).hasSize(53);
		assertThat(hoje.getFirst().get("numero")).isEqualTo("001");
		assertThat(hoje).extracting(v -> (String) v.get("saidaPrevista")).isSorted();
		assertThat(contarPorStatus(hoje)).containsEntry("concluida", 10L)
			.containsEntry("em_andamento", 4L)
			.containsEntry("programada", 39L);
		assertThat(hoje.stream().filter(v -> (Boolean) v.get("acimaDaTolerancia")).map(v -> v.get("numero")))
			.containsExactly("004", "007");

		Map<String, Object> v007 = daViagem(hoje, "007");
		assertThat(v007).containsEntry("saidaPrevista", "05:10")
			.containsEntry("saidaReal", "05:10")
			.containsEntry("cliente", "Metalúrgica Ferrovale")
			.containsEntry("linha", "302")
			.containsEntry("turno", "1º")
			.containsEntry("sentido", "ida")
			.containsEntry("veiculo", "1007")
			.containsEntry("motorista", "Vinícius Lima")
			.containsEntry("passageirosEmbarcados", 32)
			.containsEntry("passageirosPrevistos", 36)
			.containsEntry("status", "concluida")
			.containsEntry("atrasoMin", 41)
			.containsEntry("codigo", "V-20261006-007")
			.containsEntry("data", "2026-10-06");
	}

	/** Com a massa de regulares da 018c (CA-7 dela): 1.362 em Já aconteceram e 308 em Marcadas; com a extensão da 029 até 01/09, 1.604. */
	@Test
	void ca2_jaAconteceram1604ComAs18DeSetembro_eMarcadas308() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> passadas = lista(diretor, null);

		assertThat(passadas).hasSize(1604);
		assertThat(passadas.getFirst().get("data")).isEqualTo("2026-10-05");
		assertThat(passadas.getLast().get("data")).isEqualTo("2026-09-01");
		List<Map<String, Object>> naoRealizadas = passadas.stream()
			.filter(v -> "nao_realizada".equals(v.get("status")))
			.toList();
		assertThat(naoRealizadas).hasSize(5).allMatch(v -> v.get("motivo") != null);
		assertThat(passadas.stream().filter(v -> (Boolean) v.get("acimaDaTolerancia")))
			.hasSize(13)
			.allMatch(v -> "concluida".equals(v.get("status")));
		assertThat(setembro(passadas)).hasSize(18)
			.allMatch(v -> v.get("veiculo") == null && v.get("motorista") == null
					&& v.get("passageirosEmbarcados") == null && v.get("saidaReal") == null);
		Map<String, Object> pneu = passadas.stream()
			.filter(v -> "V-20260905-006".equals(v.get("codigo")))
			.findFirst()
			.orElseThrow();
		assertThat(pneu).containsEntry("motivo", "Pneu furado na saída da garagem").containsEntry("linha", "104");

		assertThat(lista(diretor, "marcadas")).hasSize(308);
	}

	@Test
	void ca3_dadosDosFiltros_pedraAlta24_problema004e007_onibus1009() throws Exception {
		List<Map<String, Object>> hoje = lista(entrar("diretor.lessa@exemplo.com.br"), "hoje");

		assertThat(hoje.stream().filter(v -> "Mineração Pedra Alta".equals(v.get("cliente")))).hasSize(24);
		assertThat(hoje.stream()
			.filter(v -> (Boolean) v.get("acimaDaTolerancia") || "nao_realizada".equals(v.get("status")))
			.map(v -> v.get("numero"))).containsExactly("004", "007");
		assertThat(hoje.stream().filter(v -> "1009".equals(v.get("veiculo"))).map(v -> v.get("numero")))
			.containsExactly("031", "034", "051");
	}

	@Test
	void ca4_detalheDa007ComTrechosEPontos_eA053Extra() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> hoje = lista(diretor, "hoje");

		String v007 = corpo(chamar(diretor, "/api/viagens/" + daViagem(hoje, "007").get("id")));
		assertThat((String) JsonPath.read(v007, "$.resumo.status")).isEqualTo("concluida");
		assertThat((Integer) JsonPath.read(v007, "$.resumo.atrasoMin")).isEqualTo(41);
		assertThat(JsonPath.<List<String>>read(v007, "$.trechos[*].veiculo")).containsExactly("1009", "1007");
		assertThat(JsonPath.<List<String>>read(v007, "$.trechos[*].inicio")).containsExactly("05:10", "06:05");
		assertThat(JsonPath.<List<String>>read(v007, "$.trechos[*].fim")).containsExactly("05:28", "06:31");
		assertThat(JsonPath.<List<Integer>>read(v007, "$.trechos[*].kmInicial")).containsExactly(778303, 270361);
		assertThat((String) JsonPath.read(v007, "$.trechos[0].observacao")).isEqualTo("Quebrou no ponto 2");
		assertThat((String) JsonPath.read(v007, "$.observacao")).contains("quebrou no ponto 2");
		assertThat(JsonPath.<List<String>>read(v007, "$.pontos[*].nome")).hasSize(5)
			.startsWith("Praça da CEMIG")
			.endsWith("Portaria — Metalúrgica Ferrovale");

		String v053 = corpo(chamar(diretor, "/api/viagens/" + daViagem(hoje, "053").get("id")));
		assertThat((String) JsonPath.read(v053, "$.resumo.tipo")).isEqualTo("extra");
		assertThat((String) JsonPath.read(v053, "$.observacao")).contains("e-mail de 05/10");
	}

	@Test
	void ca7_cartaoViagensDeHojeComNumerosLinksELinhaDoTempo() throws Exception {
		String corpo = corpo(entrar("diretor.lessa@exemplo.com.br").inicio());
		String bloco = "$.cartoes[*].blocos[?(@.chave == 'viagens')]";

		assertThat(JsonPath.<List<Boolean>>read(corpo, bloco + ".emBreve")).containsExactly(false);
		assertThat(JsonPath.<List<Integer>>read(corpo, bloco + ".principal.valor")).containsExactly(53);
		assertThat(JsonPath.<List<String>>read(corpo, bloco + ".detalhes[*].rotulo")).containsExactly("concluídas",
				"em andamento", "programadas", "atrasadas acima da tolerância");
		assertThat(JsonPath.<List<Integer>>read(corpo, bloco + ".detalhes[*].valor")).containsExactly(10, 4, 39, 2);
		assertThat(JsonPath.<List<String>>read(corpo, bloco + ".detalhes[*].link")).containsExactly(
				"/viagens?aba=hoje&status=concluida", "/viagens?aba=hoje&status=em_andamento",
				"/viagens?aba=hoje&status=programada", "/viagens?aba=hoje&problema=atraso");
		List<String> cores = JsonPath.read(corpo, bloco + ".linhaDoTempo[*].severidade");
		assertThat(cores).hasSize(53);
		assertThat(cores.stream().collect(Collectors.groupingBy(c -> c, Collectors.counting())))
			.containsEntry("POSITIVO", 8L)
			.containsEntry("BLOQUEANTE", 2L)
			.containsEntry("INFORMATIVO", 4L)
			.containsEntry("NEUTRO", 39L);
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[0].itens[*].texto").toString()).doesNotContain("viagem");

		// RN-6: a manutenção vê os números sem link.
		String manutencao = corpo(entrar("edson.pires@exemplo.com.br").inicio());
		assertThat(JsonPath.<List<Integer>>read(manutencao, bloco + ".principal.valor")).containsExactly(53);
		assertThat(JsonPath.<List<String>>read(manutencao, bloco + ".detalhes[*].link")).containsOnlyNulls();

		// Outra empresa: 0 e nenhuma barra.
		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		String evs = corpo(equipe.inicio());
		assertThat(JsonPath.<List<Integer>>read(evs, bloco + ".principal.valor")).containsExactly(0);
		assertThat(JsonPath.<List<Object>>read(evs, bloco + ".linhaDoTempo[*]")).isEmpty();
	}

	@Test
	void ca8_seedTem1965ViagensE2TrechosNaIml_53EmD() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> hoje = lista(diretor, "hoje");
		assertThat(hoje).hasSize(53).allMatch(v -> "2026-10-06".equals(v.get("data")));
		int total = hoje.size() + lista(diretor, null).size() + lista(diretor, "marcadas").size();
		assertThat(total).isEqualTo(1965);
		int trechos = 0;
		for (Map<String, Object> v : hoje) {
			trechos += JsonPath.<List<Object>>read(corpo(chamar(diretor, "/api/viagens/" + v.get("id"))), "$.trechos")
				.size();
		}
		assertThat(trechos).isEqualTo(2);
	}

	// --- 018c: massa de viagens regulares ---

	@Test
	void c018_ca1_e_c029_ca4_jaAconteceram1604DeDmenos1aDmenos35_5NaoRealizadas13Atrasadas1586NoHorario() throws Exception {
		List<Map<String, Object>> passadas = lista(entrar("diretor.lessa@exemplo.com.br"), null);

		assertThat(passadas).hasSize(1604).allMatch(v -> {
			LocalDate d = LocalDate.parse((String) v.get("data"));
			return !d.isAfter(D.minusDays(1)) && !d.isBefore(D.minusDays(35));
		});
		assertThat(passadas.stream().filter(v -> "nao_realizada".equals(v.get("status")))).hasSize(5)
			.allMatch(v -> v.get("motivo") != null);
		assertThat(passadas.stream().filter(v -> (Boolean) v.get("acimaDaTolerancia"))).hasSize(13);
		assertThat(passadas.stream()
			.filter(v -> "concluida".equals(v.get("status")) && !(Boolean) v.get("acimaDaTolerancia")))
			.hasSize(1586)
			.allMatch(v -> (Integer) v.get("atrasoMin") == 0 && v.get("saidaPrevista").equals(v.get("saidaReal"))
					&& v.get("veiculo") != null && v.get("motorista") != null
					&& v.get("passageirosEmbarcados") != null);

		// "Só com problema": continuam as 18 de setembro, sem os dados que a massa não tem ("—" na tela).
		List<Map<String, Object>> comProblema = passadas.stream()
			.filter(v -> (Boolean) v.get("acimaDaTolerancia") || "nao_realizada".equals(v.get("status")))
			.toList();
		assertThat(comProblema).hasSize(18).isEqualTo(setembro(passadas));
	}

	@Test
	void c018_ca2_marcadas308ProgramadasDeDmais1aDmais7_primeiraA001Da202As0415() throws Exception {
		List<Map<String, Object>> marcadas = lista(entrar("diretor.lessa@exemplo.com.br"), "marcadas");

		assertThat(marcadas).hasSize(308)
			.allMatch(v -> "programada".equals(v.get("status")) && v.get("saidaReal") == null
					&& v.get("passageirosEmbarcados") == null && v.get("veiculo") != null && v.get("motorista") != null)
			.allMatch(v -> {
				LocalDate d = LocalDate.parse((String) v.get("data"));
				return !d.isBefore(D.plusDays(1)) && !d.isAfter(D.plusDays(7));
			});
		assertThat(marcadas.getFirst()).containsEntry("numero", "001")
			.containsEntry("data", "2026-10-07")
			.containsEntry("linha", "202")
			.containsEntry("turno", "1º")
			.containsEntry("sentido", "ida")
			.containsEntry("saidaPrevista", "04:15");
	}

	@Test
	void c018_ca3_viagensPorDiaPeloCalendarioDaMassa_eSemRepetirLinhaTurnoESentido() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> todas = new ArrayList<>(lista(diretor, null));
		todas.addAll(lista(diretor, "hoje"));
		todas.addAll(lista(diretor, "marcadas"));
		Map<String, Long> porDia = todas.stream()
			.collect(Collectors.groupingBy(v -> (String) v.get("data"), Collectors.counting()));

		for (int desloc : new int[] { -1, 1, 2, 3, 7 }) {
			assertThat(porDia).as("D%+d", desloc).containsEntry(D.plusDays(desloc).toString(), 52L);
		}
		assertThat(porDia).containsEntry(D.minusDays(3).toString(), 36L)
			.containsEntry(D.plusDays(4).toString(), 36L)
			.containsEntry(D.minusDays(2).toString(), 28L)
			.containsEntry(D.plusDays(5).toString(), 28L)
			.containsEntry("2026-09-07", 36L)
			.containsEntry("2026-10-12", 36L);
		assertThat(todas.stream().filter(v -> "2026-09-07".equals(v.get("data")) && v.get("veiculo") == null)
			.map(v -> v.get("codigo"))).containsExactly("V-20260907-014");
		assertThat(todas.stream().filter(v -> "2026-10-12".equals(v.get("data"))).map(v -> (String) v.get("cliente")))
			.doesNotContain("Metalúrgica Ferrovale", "Atlas Log — Centro de Distribuição");

		List<Map<String, Object>> regulares = todas.stream().filter(v -> "regular".equals(v.get("tipo"))).toList();
		assertThat(regulares.stream()
			.map(v -> v.get("data") + "|" + v.get("linha") + "|" + v.get("turno") + "|" + v.get("sentido"))
			.distinct()
			.count()).isEqualTo(regulares.size());
	}

	@Test
	void c018_ca4_a007DeDmenos1ComAEscalaPadrao_eA042DeDmenos24ComONumeroTrocado() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> passadas = lista(diretor, null);

		String v007 = corpo(chamar(diretor, "/api/viagens/" + doDia(passadas, D.minusDays(1), "007").get("id")));
		assertThat((String) JsonPath.read(v007, "$.resumo.linha")).isEqualTo("302");
		assertThat((String) JsonPath.read(v007, "$.resumo.turno")).isEqualTo("1º");
		assertThat((String) JsonPath.read(v007, "$.resumo.sentido")).isEqualTo("ida");
		assertThat((String) JsonPath.read(v007, "$.resumo.saidaPrevista")).isEqualTo("05:10");
		assertThat((String) JsonPath.read(v007, "$.resumo.saidaReal")).isEqualTo("05:10");
		assertThat((String) JsonPath.read(v007, "$.resumo.status")).isEqualTo("concluida");
		assertThat((Integer) JsonPath.read(v007, "$.resumo.atrasoMin")).isZero();
		assertThat((Boolean) JsonPath.read(v007, "$.resumo.acimaDaTolerancia")).isFalse();
		assertThat((String) JsonPath.read(v007, "$.resumo.veiculo")).isEqualTo("1009");
		assertThat((String) JsonPath.read(v007, "$.resumo.motorista")).isEqualTo("Vinícius Lima");
		assertThat((Integer) JsonPath.read(v007, "$.resumo.passageirosPrevistos")).isEqualTo(36);
		assertThat((Integer) JsonPath.read(v007, "$.resumo.passageirosEmbarcados")).isBetween(33, 36);
		assertThat(((Number) JsonPath.read(v007, "$.kmPrevisto")).intValue()).isEqualTo(22);
		assertThat((Integer) JsonPath.read(v007, "$.kmRodado")).isBetween(22, 24);
		assertThat((Integer) JsonPath.read(v007, "$.kmFinal")).isLessThanOrEqualTo(778303);
		assertThat(JsonPath.<List<Object>>read(v007, "$.trechos")).isEmpty();

		LocalDate dia12 = D.minusDays(24);
		assertThat(doDia(passadas, dia12, "042")).containsEntry("linha", "104")
			.containsEntry("turno", "A")
			.containsEntry("sentido", "volta")
			.containsEntry("status", "concluida");
		assertThat(doDia(passadas, dia12, "029")).containsEntry("linha", "103")
			.containsEntry("turno", "C")
			.containsEntry("sentido", "ida")
			.containsEntry("veiculo", null)
			.containsEntry("acimaDaTolerancia", true);
	}

	/** Reaplica o seed com outro D numa transação desfeita no fim, como o Flyway faria na subida seguinte. */
	@Test
	void c018_ca5_seedReaplicadoComOutroDiaContinuaCom1965SemDuplicar() throws Exception {
		String seed;
		try (var arquivo = getClass().getResourceAsStream("/db/seed-local/R__viagens_ficticias.sql")) {
			seed = new String(arquivo.readAllBytes(), StandardCharsets.UTF_8).replace("${flyway:timestamp}", "teste");
		}
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			try {
				st.execute("set local movia.dia_da_massa = '2026-10-07'");
				st.execute(seed);
				st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
				try (ResultSet rs = st.executeQuery("""
						select count(*), count(distinct (data, numero)), min(data), max(data),
						       count(*) filter (where data = '2026-10-07')
						  from movia.viagem""")) {
					rs.next();
					assertThat(rs.getInt(1)).isEqualTo(1965);
					assertThat(rs.getInt(2)).isEqualTo(1965);
					assertThat(rs.getObject(3, LocalDate.class)).isEqualTo(LocalDate.of(2026, 9, 2));
					assertThat(rs.getObject(4, LocalDate.class)).isEqualTo(LocalDate.of(2026, 10, 14));
					assertThat(rs.getInt(5)).isEqualTo(53);
				}
			}
			finally {
				c.rollback();
			}
		}
	}

	@Test
	void c018_ca6_outraEmpresaNaoVeNenhumaViagemNasTresAbas() throws Exception {
		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);

		assertThat(lista(equipe, null)).isEmpty();
		assertThat(lista(equipe, "hoje")).isEmpty();
		assertThat(lista(equipe, "marcadas")).isEmpty();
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

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private List<Map<String, Object>> lista(ClienteDaApi api, String aba) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/viagens" + (aba == null ? "" : "?aba=" + aba))), "$");
	}

	private static Map<String, Object> daViagem(List<Map<String, Object>> viagens, String numero) {
		return viagens.stream().filter(v -> numero.equals(v.get("numero"))).findFirst().orElseThrow();
	}

	/** As viagens de setembro da massa: as únicas passadas sem veículo (as regulares têm a escala padrão). */
	private static List<Map<String, Object>> setembro(List<Map<String, Object>> viagens) {
		return viagens.stream().filter(v -> v.get("veiculo") == null).toList();
	}

	private static Map<String, Object> doDia(List<Map<String, Object>> viagens, LocalDate dia, String numero) {
		return viagens.stream()
			.filter(v -> dia.toString().equals(v.get("data")) && numero.equals(v.get("numero")))
			.findFirst()
			.orElseThrow();
	}

	private static Map<String, Long> contarPorStatus(List<Map<String, Object>> viagens) {
		return viagens.stream().collect(Collectors.groupingBy(v -> (String) v.get("status"), Collectors.counting()));
	}

}
