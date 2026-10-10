package br.com.movia.rentabilidade.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Supplier;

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
 * Demanda 028 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(RentabilidadeComOSeedTest.ComRelogio.class)
class RentabilidadeComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final UUID IML = UUID.fromString("6f1c2a40-1e55-4a7a-9c1d-000000000001");
	static final YearMonth SETEMBRO = YearMonth.of(2026, 9);

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_rentabilidade_seed");
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	ServicoDeRentabilidade servico;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	PlatformTransactionManager transacoes;

	/** Contrato → receita, combustível, motoristas, motoristas alocados, manutenção, veículos, margem, margem %. */
	static final Map<String, List<String>> TABELA = Map.of(
			"CT-2024-007", List.of("233020.00", "86229.79", "74200.00", "14", "21007.19", "31200.00", "20383.02", "8.7"),
			"CT-2025-002", List.of("44935.00", "6807.38", "21200.00", "4", "2078.51", "9800.00", "5049.11", "11.2"),
			"CT-2023-011", List.of("85680.00", "19498.50", "31800.00", "6", "4750.20", "23400.00", "6231.30", "7.3"),
			"CT-2025-009", List.of("24580.00", "2223.73", "10600.00", "2", "802.78", "8200.00", "2753.49", "11.2"),
			"CT-2026-001", List.of("22320.00", "1330.44", "21200.00", "4", "612.56", "3300.00", "-4123.00", "-18.5"));

	@Test
	void ca1_setembroCom5ContratosEOTotalDaMassa_eCa2SoOVidaPlenaNegativo() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/rentabilidade"));

		assertThat((String) JsonPath.read(json, "$.competencia")).isEqualTo("2026-09");
		assertThat(JsonPath.<List<String>>read(json, "$.competencias")).containsExactly("2026-09");
		List<Map<String, Object>> linhas = JsonPath.read(json, "$.contratos");
		// Na ordem da §11 (a das linhas dos contratos: 101, 201, 301, 401, 501).
		assertThat(linhas).extracting(l -> l.get("contrato"))
			.containsExactly("CT-2024-007", "CT-2025-002", "CT-2023-011", "CT-2025-009", "CT-2026-001");
		TABELA.forEach((contrato, esperado) -> {
			Map<String, Object> l = linha(linhas, contrato);
			assertThat(numero(l.get("receita"))).as(contrato).isEqualByComparingTo(esperado.get(0));
			assertThat(numero(l.get("combustivel"))).as(contrato).isEqualByComparingTo(esperado.get(1));
			assertThat(numero(l.get("motoristas"))).as(contrato).isEqualByComparingTo(esperado.get(2));
			assertThat(l.get("motoristasAlocados")).as(contrato).isEqualTo(Integer.valueOf(esperado.get(3)));
			assertThat(numero(l.get("manutencao"))).as(contrato).isEqualByComparingTo(esperado.get(4));
			assertThat(numero(l.get("veiculos"))).as(contrato).isEqualByComparingTo(esperado.get(5));
			assertThat(numero(l.get("margem"))).as(contrato).isEqualByComparingTo(esperado.get(6));
			assertThat(numero(l.get("margemPercentual"))).as(contrato).isEqualByComparingTo(esperado.get(7));
			assertThat(l.get("medicaoId")).as(contrato).isNotNull();
		});
		assertThat(linha(linhas, "CT-2025-009")).containsEntry("cliente", "Atlas Log — Centro de Distribuição");
		assertThat(linha(linhas, "CT-2026-001")).containsEntry("cliente", "Hospital Vida Plena");
		// CA-2: o Hospital Vida Plena é o único com margem negativa.
		assertThat(linhas.stream().filter(l -> numero(l.get("margem")).signum() < 0))
			.extracting(l -> l.get("contrato"))
			.containsExactly("CT-2026-001");

		assertThat(numero(JsonPath.read(json, "$.total.receita"))).isEqualByComparingTo("410535.00");
		assertThat(numero(JsonPath.read(json, "$.total.combustivel"))).isEqualByComparingTo("116089.84");
		assertThat(numero(JsonPath.read(json, "$.total.motoristas"))).isEqualByComparingTo("159000.00");
		assertThat((Integer) JsonPath.read(json, "$.total.motoristasAlocados")).isEqualTo(30);
		assertThat(numero(JsonPath.read(json, "$.total.manutencao"))).isEqualByComparingTo("29251.24");
		assertThat(numero(JsonPath.read(json, "$.total.veiculos"))).isEqualByComparingTo("75900.00");
		assertThat(numero(JsonPath.read(json, "$.total.margem"))).isEqualByComparingTo("30293.92");
		assertThat(numero(JsonPath.read(json, "$.total.margemPercentual"))).isEqualByComparingTo("7.4");
	}

	@Test
	void ca2_aReceitaDoCT2024007LevaAMedicaoDele() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> linhas = JsonPath.read(corpo(chamar(diretor, "/api/rentabilidade")), "$.contratos");
		String medicao = (String) linha(linhas, "CT-2024-007").get("medicaoId");

		String detalhe = corpo(chamar(diretor, "/api/medicoes/" + medicao));
		assertThat((String) JsonPath.read(detalhe, "$.resumo.contrato")).isEqualTo("CT-2024-007");
		assertThat(numero(JsonPath.read(detalhe, "$.resumo.valor"))).isEqualByComparingTo("233020.00");
	}

	@Test
	void ca3_aMedicaoDoCT2026001Em26443ZeraAMargem_semMexerNosCustos() {
		List<Map<String, Object>> custosAntes = custosDaIml();
		ServicoDeRentabilidade.Tabela tabela = naImlDesfazendo(() -> {
			jdbc.sql("""
					update movia.medicao set valor_total = 26443.00
					 where contrato_id = (select id from movia.contrato where numero = 'CT-2026-001')""").update();
			return servico.tabela(SETEMBRO);
		});

		ServicoDeRentabilidade.Linha vidaPlena = tabela.contratos()
			.stream()
			.filter(l -> "CT-2026-001".equals(l.contrato()))
			.findFirst()
			.orElseThrow();
		assertThat(vidaPlena.receita()).isEqualByComparingTo("26443.00");
		assertThat(vidaPlena.custoTotal()).isEqualByComparingTo("26443.00");
		assertThat(vidaPlena.margem()).isEqualByComparingTo("0.00");
		assertThat(vidaPlena.margemPercentual()).isEqualByComparingTo("0.0");
		assertThat(custosDaIml()).isEqualTo(custosAntes);
	}

	@Test
	void ca4_administrativoVe_trafegoManutencaoEClienteRecebem403() throws Exception {
		assertThat(JsonPath.<List<Object>>read(corpo(chamar(entrar("patricia.moura@exemplo.com.br"), "/api/rentabilidade")),
				"$.contratos"))
			.hasSize(5);
		for (String email : List.of("julio.ramos@exemplo.com.br", "edson.pires@exemplo.com.br",
				"renata.duarte@exemplo.com.br")) {
			assertThat(chamar(entrar(email), "/api/rentabilidade").getStatus()).as(email).isEqualTo(403);
		}
	}

	@Test
	void ca6_seedCom5CustosNaImlUmPorContratoEmSetembro() {
		List<Map<String, Object>> custos = custosDaIml();
		assertThat(custos).hasSize(5);
		assertThat(custos).extracting(c -> c.get("contrato_id")).doesNotHaveDuplicates();
		assertThat(custos).extracting(c -> c.get("competencia")).containsOnly(LocalDate.of(2026, 9, 1));
		assertThat(custos.stream().mapToInt(c -> ((Number) c.get("km_estimado")).intValue()).sum())
			.isEqualTo(36219 + 4619 + 8190 + 1934 + 1612);
	}

	// --- apoio ---

	private List<Map<String, Object>> custosDaIml() {
		return naImlDesfazendo(() -> jdbc.sql("""
				select contrato_id, competencia, combustivel, motoristas, manutencao, veiculos, motoristas_alocados,
				       km_estimado
				  from movia.rentabilidade_custo order by contrato_id""")
			.query()
			.listOfRows()
			.stream()
			.map(r -> {
				Map<String, Object> m = new java.util.HashMap<>(r);
				m.put("competencia", ((java.sql.Date) r.get("competencia")).toLocalDate());
				return m;
			})
			.toList());
	}

	/** Roda na IML numa transação que é desfeita no fim: a massa não muda para os outros testes. */
	private <T> T naImlDesfazendo(Supplier<T> acao) {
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

	private static Map<String, Object> linha(List<Map<String, Object>> lista, String contrato) {
		return lista.stream().filter(m -> contrato.equals(m.get("contrato"))).findFirst().orElseThrow();
	}

	private static BigDecimal numero(Object valor) {
		return new BigDecimal(String.valueOf(valor));
	}

}
