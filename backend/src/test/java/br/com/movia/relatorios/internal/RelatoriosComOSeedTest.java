package br.com.movia.relatorios.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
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
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;

/**
 * Demanda 029 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(RelatoriosComOSeedTest.ComRelogio.class)
class RelatoriosComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_relatorios_seed");
	}

	/** A Irmãos Lessa no seed. */
	static final UUID IML = UUID.fromString("6f1c2a40-1e55-4a7a-9c1d-000000000001");

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	PlatformTransactionManager transacoes;

	@Test
	void ca1_setembroAbertoComOResumoEOs5ClientesNaOrdem_eBateComAsMedicoes() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String json = corpo(chamar(diretor, "/api/relatorios"));

		assertThat((String) JsonPath.read(json, "$.mes")).isEqualTo("2026-09");
		assertThat((String) JsonPath.read(json, "$.mesAtual")).isEqualTo("2026-10");
		Map<String, Object> resumo = JsonPath.read(json, "$.resumo");
		assertThat(resumo).containsEntry("previstas", 1384)
			.containsEntry("realizadas", 1379)
			.containsEntry("naoRealizadas", 5)
			.containsEntry("atrasos", 13)
			.containsEntry("pontualidade", 99.1);

		assertThat(JsonPath.<List<String>>read(json, "$.clientes[*].cliente")).containsExactly(
				"Atlas Log — Centro de Distribuição", "Hospital Vida Plena", "Laticínios Vertente",
				"Mineração Pedra Alta", "Metalúrgica Ferrovale");
		assertThat(JsonPath.<List<List<String>>>read(json, "$.clientes[*].contratos")).containsExactly(
				List.of("CT-2025-009"), List.of("CT-2026-001"), List.of("CT-2025-002"), List.of("CT-2024-007"),
				List.of("CT-2023-011"));
		assertThat(JsonPath.<List<Integer>>read(json, "$.clientes[*].totais.previstas")).containsExactly(84, 120, 208,
				720, 252);
		assertThat(JsonPath.<List<Integer>>read(json, "$.clientes[*].totais.realizadas")).containsExactly(84, 120, 207,
				716, 252);
		assertThat(JsonPath.<List<Integer>>read(json, "$.clientes[*].totais.naoRealizadas")).containsExactly(0, 0, 1, 4,
				0);
		assertThat(JsonPath.<List<Integer>>read(json, "$.clientes[*].totais.atrasos")).containsExactly(0, 1, 2, 7, 3);
		assertThat(JsonPath.<List<Double>>read(json, "$.clientes[*].totais.pontualidade")).containsExactly(100.0,
				99.2, 99.0, 99.0, 98.8);
		assertThat(JsonPath.<List<List<Object>>>read(json, "$.clientes[*].ocorrencias"))
			.allMatch(List::isEmpty);
		assertThat(JsonPath.<List<Object>>read(json, "$.semCliente")).isEmpty();

		// Os números batem com a lista de Medições (026) de setembro.
		String medicoes = corpo(chamar(diretor, "/api/medicoes?competencia=2026-09"));
		List<Map<String, Object>> clientes = JsonPath.read(json, "$.clientes");
		assertThat(JsonPath.<List<Object>>read(medicoes, "$.medicoes")).hasSize(5);
		for (Map<String, Object> m : JsonPath.<List<Map<String, Object>>>read(medicoes, "$.medicoes")) {
			List<Object> totais = clientes.stream()
				.filter(c -> ((List<?>) c.get("contratos")).contains(m.get("contrato")))
				.map(c -> c.get("totais"))
				.toList();
			assertThat(totais).as((String) m.get("contrato")).singleElement().satisfies(o -> {
				Map<?, ?> t = (Map<?, ?>) o;
				assertThat(t.get("previstas")).isEqualTo(m.get("previstas"));
				assertThat(t.get("realizadas")).isEqualTo(m.get("realizadas"));
				assertThat(t.get("naoRealizadas")).isEqualTo(m.get("naoRealizadas"));
				assertThat(t.get("atrasos")).isEqualTo(m.get("atrasos"));
				assertThat(t.get("pontualidade")).isEqualTo(m.get("pontualidade"));
			});
		}
	}

	@Test
	void ca2_motivosSomam18_eFerrovaleTem3AtrasosSemOcorrencia() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/relatorios?mes=2026-09"));

		List<Map<String, Object>> motivos = JsonPath.read(json, "$.motivos");
		assertThat(motivos.stream().mapToInt(m -> (Integer) m.get("total")).sum()).isEqualTo(18);
		assertThat(motivos.stream().mapToInt(m -> (Integer) m.get("atrasos")).sum()).isEqualTo(13);
		assertThat(motivos.stream().mapToInt(m -> (Integer) m.get("naoRealizadas")).sum()).isEqualTo(5);
		assertThat(motivos).hasSize(11);
		assertThat(motivos.subList(0, 4)).extracting(m -> m.get("motivo"), m -> m.get("total"))
			.containsExactlyInAnyOrder(tuple("Trânsito intenso", 4),
					tuple("Chuva forte", 3),
					tuple("Acidente na via", 2),
					tuple("Quebra do veículo sem reserva disponível a tempo", 2));
		assertThat(motivos.getFirst()).containsEntry("motivo", "Trânsito intenso");
		assertThat(motivos.get(1)).containsEntry("motivo", "Chuva forte");
		assertThat(motivos.subList(4, 11)).allMatch(m -> (Integer) m.get("total") == 1);

		Map<String, Object> ferrovale = JsonPath
			.<List<Map<String, Object>>>read(json, "$.clientes[?(@.cliente == 'Metalúrgica Ferrovale')]")
			.getFirst();
		List<Map<String, Object>> falhas = JsonPath.read(ferrovale, "$.falhas");
		assertThat(falhas).extracting(f -> f.get("data")).containsExactly("2026-09-16", "2026-09-18", "2026-09-28");
		assertThat(falhas).allMatch(f -> "atraso".equals(f.get("tipo")) && f.get("viagemId") != null
				&& f.get("motivo") != null && f.get("linha") != null);
		assertThat(JsonPath.<List<Object>>read(ferrovale, "$.ocorrencias")).isEmpty();
	}

	@Test
	void ca3_outubroAteHojeSoComAsTerminadas_eAsOcorrenciasPorCliente() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/relatorios?mes=2026-10"));

		assertThat((String) JsonPath.read(json, "$.mes")).isEqualTo("2026-10");
		// 220 de 01/10 a 05/10 e as 10 concluídas de hoje; as 4 em andamento e as 39 programadas ficam fora.
		Map<String, Object> resumo = JsonPath.read(json, "$.resumo");
		assertThat(resumo).containsEntry("previstas", 230)
			.containsEntry("realizadas", 230)
			.containsEntry("naoRealizadas", 0)
			.containsEntry("atrasos", 2)
			.containsEntry("pontualidade", 99.1);

		Map<String, Object> pedraAlta = cliente(json, "Mineração Pedra Alta");
		assertThat(JsonPath.<Integer>read(pedraAlta, "$.totais.realizadas")).isEqualTo(125);
		assertThat(JsonPath.<Integer>read(pedraAlta, "$.totais.atrasos")).isEqualTo(1);
		assertThat(JsonPath.<Double>read(pedraAlta, "$.totais.pontualidade")).isEqualTo(99.2);
		assertThat(JsonPath.<List<String>>read(pedraAlta, "$.ocorrencias[*].numero")).containsExactly("OC-0406");

		Map<String, Object> ferrovale = cliente(json, "Metalúrgica Ferrovale");
		assertThat(JsonPath.<Integer>read(ferrovale, "$.totais.realizadas")).isEqualTo(39);
		assertThat(JsonPath.<Integer>read(ferrovale, "$.totais.atrasos")).isEqualTo(1);
		assertThat(JsonPath.<Double>read(ferrovale, "$.totais.pontualidade")).isEqualTo(97.4);
		assertThat(JsonPath.<List<String>>read(ferrovale, "$.ocorrencias[*].numero")).containsExactly("OC-0405");

		Map<String, Object> vertente = cliente(json, "Laticínios Vertente");
		assertThat(JsonPath.<Double>read(vertente, "$.totais.pontualidade")).isEqualTo(100.0);
		assertThat(JsonPath.<List<String>>read(vertente, "$.ocorrencias[*].numero")).containsExactly("OC-0404");

		assertThat(JsonPath.<List<String>>read(json, "$.semCliente[*].numero")).containsExactly("OC-0403", "OC-0402",
				"OC-0401");
		assertThat(JsonPath.<List<String>>read(json, "$.clientes[*].cliente").getLast())
			.isEqualTo("Metalúrgica Ferrovale");
	}

	@Test
	void ca4_seedComSetembroInteiro_1384RegularesEm1965Viagens() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		// Já aconteceram também traz as de hoje terminadas (032a): aqui contam só as de antes de hoje.
		List<Map<String, Object>> passadas = JsonPath.<List<Map<String, Object>>>read(
				corpo(chamar(diretor, "/api/viagens")), "$")
			.stream()
			.filter(v -> ((String) v.get("data")).compareTo("2026-10-06") < 0)
			.toList();
		int hoje = JsonPath.<List<Object>>read(corpo(chamar(diretor, "/api/viagens?aba=hoje")), "$").size();
		int marcadas = JsonPath.<List<Object>>read(corpo(chamar(diretor, "/api/viagens?aba=marcadas")), "$").size();

		assertThat(passadas).hasSize(1604);
		assertThat(passadas.getLast().get("data")).isEqualTo("2026-09-01");
		assertThat(passadas.size() + hoje + marcadas).isEqualTo(1965);
		assertThat(passadas.stream()
			.filter(v -> ((String) v.get("data")).startsWith("2026-09") && "regular".equals(v.get("tipo"))))
			.hasSize(1384);
	}

	@Test
	void ca5_trafegoEAdministrativoVeem_manutencaoEClienteRecebem403() throws Exception {
		for (String email : List.of("julio.ramos@exemplo.com.br", "patricia.moura@exemplo.com.br")) {
			assertThat(chamar(entrar(email), "/api/relatorios").getStatus()).as(email).isEqualTo(200);
		}
		for (String email : List.of("edson.pires@exemplo.com.br", "renata.duarte@exemplo.com.br")) {
			assertThat(chamar(entrar(email), "/api/relatorios").getStatus()).as(email).isEqualTo(403);
		}
	}

	// --- demanda 039 ---

	@Test
	void d039_ca1_veiculosDasConcluidasDeSetembro_0Extras_eODinheiroDasMedicoesEDaRentabilidade() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String json = corpo(chamar(diretor, "/api/relatorios?mes=2026-09"));

		long noBanco = naIml(() -> jdbc.sql("""
				select count(distinct veiculo_id) from movia.viagem
				 where data between date '2026-09-01' and date '2026-09-30' and status = 'concluida'
				   and excluida_em is null""").query(Long.class).single());
		assertThat(noBanco).isPositive();
		assertThat((Integer) JsonPath.read(json, "$.veiculos")).isEqualTo((int) noBanco);
		assertThat((Integer) JsonPath.read(json, "$.extras")).isZero();
		assertThat(JsonPath.<List<List<String>>>read(json, "$.clientes[*].contratos")).flatExtracting(l -> l).hasSize(5);

		// RN-2 e RN-3: faturamento das medições, custo e margem da rentabilidade da mesma competência.
		String medicoes = corpo(chamar(diretor, "/api/medicoes?competencia=2026-09"));
		BigDecimal faturamento = JsonPath.<List<Object>>read(medicoes, "$.medicoes[*].valor")
			.stream()
			.map(v -> new BigDecimal(String.valueOf(v)))
			.reduce(BigDecimal.ZERO, BigDecimal::add);
		assertThat(faturamento).isEqualByComparingTo("410535.00");
		assertThat(BigDecimal.valueOf(410535).divide(BigDecimal.valueOf(1379), 0, RoundingMode.HALF_UP))
			.isEqualByComparingTo("298");

		String rentabilidade = corpo(chamar(diretor, "/api/rentabilidade?competencia=2026-09"));
		assertThat((String) JsonPath.read(rentabilidade, "$.competencia")).isEqualTo("2026-09");
		List<Map<String, Object>> contratos = JsonPath.read(rentabilidade, "$.contratos");
		assertThat(contratos).hasSize(5);
		BigDecimal custo = contratos.stream()
			.map(c -> (Map<?, ?>) c.get("custos"))
			.flatMap(c -> c.values().stream())
			.map(v -> new BigDecimal(String.valueOf(v)))
			.reduce(BigDecimal.ZERO, BigDecimal::add);
		assertThat(custo).isEqualByComparingTo("380241.08");
		assertThat(faturamento.subtract(custo).multiply(BigDecimal.valueOf(100)).divide(faturamento, 1,
				RoundingMode.HALF_UP)).isEqualByComparingTo("7.4");
	}

	@Test
	void d039_ca4_trintaDiasDeSetembro_comAsPrevistasPorDiaDaSemana_e5NaoRealizadasComMotivo() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/relatorios?mes=2026-09"));

		List<Map<String, Object>> dias = JsonPath.read(json, "$.dias");
		assertThat(dias).hasSize(30);
		assertThat(dias).extracting(d -> d.get("data")).startsWith("2026-09-01").endsWith("2026-09-30");
		for (Map<String, Object> d : dias) {
			LocalDate data = LocalDate.parse((String) d.get("data"));
			int esperadas = data.getDayOfMonth() == 7 ? 36
					: data.getDayOfWeek() == DayOfWeek.SATURDAY ? 36 : data.getDayOfWeek() == DayOfWeek.SUNDAY ? 28 : 52;
			assertThat(d.get("previstas")).as(data.toString()).isEqualTo(esperadas);
			assertThat((Integer) d.get("realizadas") + (Integer) d.get("naoRealizadas")).isEqualTo(d.get("previstas"));
			assertThat((List<?>) d.get("motivos")).hasSize((Integer) d.get("naoRealizadas"));
			assertThat(d.get("extras")).isEqualTo(0);
		}
		assertThat(dias.stream().mapToInt(d -> (Integer) d.get("previstas")).sum()).isEqualTo(1384);
		assertThat(dias.stream().mapToInt(d -> (Integer) d.get("realizadas")).sum()).isEqualTo(1379);
		assertThat(dias.stream().mapToInt(d -> (Integer) d.get("naoRealizadas")).sum()).isEqualTo(5);
		assertThat(dias.stream().flatMap(d -> ((List<?>) d.get("motivos")).stream()))
			.allMatch(m -> m instanceof String t && !t.isBlank());
	}

	@Test
	void d039_ca6_outubroSoAteHoje_semMedicaoNemCustoDeOutubro() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String json = corpo(chamar(diretor, "/api/relatorios?mes=2026-10"));

		assertThat(JsonPath.<List<String>>read(json, "$.dias[*].data")).containsExactly("2026-10-01", "2026-10-02",
				"2026-10-03", "2026-10-04", "2026-10-05", "2026-10-06");
		List<Map<String, Object>> dias = JsonPath.read(json, "$.dias");
		assertThat(dias.stream().mapToInt(d -> (Integer) d.get("previstas")).sum()).isEqualTo(230);
		assertThat((Integer) JsonPath.read(json, "$.veiculos")).isPositive();

		assertThat(JsonPath.<List<Object>>read(corpo(chamar(diretor, "/api/medicoes?competencia=2026-10")),
				"$.medicoes")).isEmpty();
		String rentabilidade = corpo(chamar(diretor, "/api/rentabilidade?competencia=2026-10"));
		assertThat(JsonPath.<Object>read(rentabilidade, "$.competencia")).isNull();
		assertThat(JsonPath.<List<Object>>read(rentabilidade, "$.contratos")).isEmpty();
		// Sem o parâmetro, a Rentabilidade do Financeiro (030c) segue com a última competência.
		assertThat((String) JsonPath.read(corpo(chamar(diretor, "/api/rentabilidade")), "$.competencia"))
			.isEqualTo("2026-09");
		assertThat(chamar(diretor, "/api/rentabilidade?competencia=outubro").getStatus()).isEqualTo(400);
	}

	@Test
	void d039_ca7_trafegoVeOsDiasMasNaoOsValores() throws Exception {
		ClienteDaApi trafego = entrar("julio.ramos@exemplo.com.br");
		assertThat(JsonPath.<List<Object>>read(corpo(chamar(trafego, "/api/relatorios?mes=2026-09")), "$.dias"))
			.hasSize(30);
		assertThat(chamar(trafego, "/api/medicoes?competencia=2026-09").getStatus()).isEqualTo(403);
		assertThat(chamar(trafego, "/api/rentabilidade?competencia=2026-09").getStatus()).isEqualTo(403);
	}

	// --- apoio ---

	/** Lê na IML numa transação desfeita no fim, com o isolamento ligado. */
	private <T> T naIml(java.util.function.Supplier<T> acao) {
		TransactionTemplate transacao = new TransactionTemplate(transacoes);
		return EmpresaContexto.executarComo(IML, () -> transacao.execute(s -> {
			s.setRollbackOnly();
			return acao.get();
		}));
	}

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

	private static Map<String, Object> cliente(String json, String nome) {
		return JsonPath.<List<Map<String, Object>>>read(json, "$.clientes[?(@.cliente == '" + nome + "')]").getFirst();
	}

}
