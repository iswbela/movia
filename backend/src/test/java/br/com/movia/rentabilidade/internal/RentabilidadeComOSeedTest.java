package br.com.movia.rentabilidade.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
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
 * Demanda 030c com a massa da HML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(RentabilidadeComOSeedTest.ComRelogio.class)
class RentabilidadeComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final UUID HML = UUID.fromString("6f1c2a40-1e55-4a7a-9c1d-000000000001");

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
	JdbcClient jdbc;

	@Autowired
	PlatformTransactionManager transacoes;

	/** Contrato → cliente, modelo, receita, combustível, motoristas, motoristas alocados, manutenção, veículos. */
	static final Map<String, List<String>> TABELA = Map.of(
			"CT-2024-007", List.of("Mineração Pedra Alta", "fixo_mensal_por_veiculo", "233020.00", "86229.79", "74200.00", "14", "21007.19", "31200.00"),
			"CT-2023-011", List.of("Metalúrgica Ferrovale", "por_km", "85680.00", "19498.50", "31800.00", "6", "4750.20", "23400.00"),
			"CT-2025-002", List.of("Laticínios Vertente", "por_viagem", "44935.00", "6807.38", "21200.00", "4", "2078.51", "9800.00"),
			"CT-2025-009", List.of("Atlas Log — Centro de Distribuição", "fixo_mensal_por_veiculo", "24580.00", "2223.73", "10600.00", "2", "802.78", "8200.00"),
			"CT-2026-001", List.of("Hospital Vida Plena", "por_viagem", "22320.00", "1330.44", "21200.00", "4", "612.56", "3300.00"));

	@Test
	void ca1_setembroOUnicoMesComOs5ContratosDaMaiorReceitaParaAMenor() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/rentabilidade"));

		assertThat((String) JsonPath.read(json, "$.competencia")).isEqualTo("2026-09");
		assertThat((Integer) JsonPath.read(json, "$.mesesComCusto")).isEqualTo(1);
		List<Map<String, Object>> linhas = JsonPath.read(json, "$.contratos");
		assertThat(linhas).extracting(l -> l.get("numero"))
			.containsExactly("CT-2024-007", "CT-2023-011", "CT-2025-002", "CT-2025-009", "CT-2026-001");
		TABELA.forEach((contrato, esperado) -> {
			Map<String, Object> l = linha(linhas, contrato);
			@SuppressWarnings("unchecked")
			Map<String, Object> custos = (Map<String, Object>) l.get("custos");
			assertThat(l.get("cliente")).as(contrato).isEqualTo(esperado.get(0));
			assertThat(l.get("modelo")).as(contrato).isEqualTo(esperado.get(1));
			assertThat(numero(l.get("receita"))).as(contrato).isEqualByComparingTo(esperado.get(2));
			assertThat(numero(custos.get("combustivel"))).as(contrato).isEqualByComparingTo(esperado.get(3));
			assertThat(numero(custos.get("motoristas"))).as(contrato).isEqualByComparingTo(esperado.get(4));
			assertThat(l.get("motoristasAlocados")).as(contrato).isEqualTo(Integer.valueOf(esperado.get(5)));
			assertThat(numero(custos.get("manutencao"))).as(contrato).isEqualByComparingTo(esperado.get(6));
			assertThat(numero(custos.get("veiculos"))).as(contrato).isEqualByComparingTo(esperado.get(7));
			assertThat(l.get("medicaoId")).as(contrato).isNotNull();
		});
	}

	@Test
	void ca11_seedComAFrotaDaRn1NosCincoContratosEAsOnzePremissasDeSetembro() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/rentabilidade"));
		List<Map<String, Object>> linhas = JsonPath.read(json, "$.contratos");
		assertThat(linha(linhas, "CT-2024-007").get("frota")).isEqualTo(List.of(frota("onibus", 4, 36219)));
		assertThat(linha(linhas, "CT-2025-002").get("frota")).isEqualTo(List.of(frota("micro", 2, 4619)));
		assertThat(linha(linhas, "CT-2023-011").get("frota")).isEqualTo(List.of(frota("onibus", 3, 8190)));
		assertThat(linha(linhas, "CT-2025-009").get("frota"))
			.isEqualTo(List.of(frota("micro", 1, 967), frota("van", 1, 967)));
		assertThat(linha(linhas, "CT-2026-001").get("frota")).isEqualTo(List.of(frota("van", 1, 1612)));

		Map<String, Object> premissas = JsonPath.read(json, "$.premissas");
		Map<String, String> esperadas = Map.ofEntries(Map.entry("diesel", "6.19"), Map.entry("consumoOnibus", "2.6"),
				Map.entry("consumoMicro", "4.2"), Map.entry("consumoVan", "7.5"), Map.entry("motorista", "5300"),
				Map.entry("manutencaoOnibus", "0.58"), Map.entry("manutencaoMicro", "0.45"),
				Map.entry("manutencaoVan", "0.38"), Map.entry("seguroOnibus", "7800"), Map.entry("seguroMicro", "4900"),
				Map.entry("seguroVan", "3300"));
		assertThat(premissas).hasSize(11);
		esperadas.forEach((k, v) -> assertThat(numero(premissas.get(k))).as(k).isEqualByComparingTo(v));

		// A soma dos km da frota bate com o km estimado da 028; tudo na competência de setembro.
		List<Map<String, Object>> soma = naHmlDesfazendo(() -> jdbc.sql("""
				select c.contrato_id, c.km_estimado, sum(f.km) as km_da_frota, min(f.competencia) as competencia
				  from movia.rentabilidade_custo c
				  join movia.rentabilidade_frota f on f.contrato_id = c.contrato_id and f.competencia = c.competencia
				 group by c.contrato_id, c.km_estimado""").query().listOfRows());
		assertThat(soma).hasSize(5);
		soma.forEach(r -> {
			assertThat(((Number) r.get("km_da_frota")).intValue()).isEqualTo(((Number) r.get("km_estimado")).intValue());
			assertThat(((java.sql.Date) r.get("competencia")).toLocalDate()).isEqualTo(LocalDate.of(2026, 9, 1));
		});
	}

	@Test
	void ca6_gavetaDoHospitalVidaPlena() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String json = corpo(chamar(diretor, "/api/rentabilidade/contratos/" + idDoContrato(diretor, "CT-2026-001")));

		assertThat((String) JsonPath.read(json, "$.numero")).isEqualTo("CT-2026-001");
		assertThat((String) JsonPath.read(json, "$.cliente")).isEqualTo("Hospital Vida Plena");
		assertThat((String) JsonPath.read(json, "$.objeto")).isEqualTo("Transporte de plantonistas — 12x36, todos os dias");
		assertThat((String) JsonPath.read(json, "$.contatoNome")).isEqualTo("Enf. Cláudia Reis");
		assertThat((String) JsonPath.read(json, "$.contatoCargo")).isEqualTo("Gestão de Pessoas");
		assertThat((String) JsonPath.read(json, "$.vigenciaInicio")).isEqualTo("2026-02-01");
		assertThat((String) JsonPath.read(json, "$.vigenciaFim")).isEqualTo("2027-01-31");
		assertThat((String) JsonPath.read(json, "$.reajuste.indice")).isEqualTo("IPCA");
		assertThat((String) JsonPath.read(json, "$.reajuste.dataBase")).isEqualTo("01/02");
		assertThat((String) JsonPath.read(json, "$.reajuste.proximo")).isEqualTo("2027-02-01");
		assertThat((String) JsonPath.read(json, "$.cobranca.modelo")).isEqualTo("por_viagem");
		assertThat(numero(JsonPath.read(json, "$.cobranca.valorPorViagem"))).isEqualByComparingTo("180");
		assertThat(numero(JsonPath.read(json, "$.cobranca.valorViagemExtra"))).isEqualByComparingTo("180");
		assertThat((String) JsonPath.read(json, "$.competencia")).isEqualTo("2026-09");
		assertThat((String) JsonPath.read(json, "$.medicao.status")).isEqualTo("rascunho");
		assertThat(List.of((Integer) JsonPath.read(json, "$.medicao.previstas"),
				(Integer) JsonPath.read(json, "$.medicao.realizadas"),
				(Integer) JsonPath.read(json, "$.medicao.naoRealizadas"), (Integer) JsonPath.read(json, "$.medicao.extras"),
				(Integer) JsonPath.read(json, "$.medicao.kmEmLinha")))
			.containsExactly(120, 120, 0, 4, 1240);
		assertThat(numero(JsonPath.read(json, "$.medicao.pontualidade"))).isEqualByComparingTo("99.2");

		List<Map<String, Object>> falhas = JsonPath.read(json, "$.falhas");
		assertThat(falhas).hasSize(1);
		Map<String, Object> f = falhas.getFirst();
		assertThat(f).containsEntry("viagem", "V-20260919-025")
			.containsEntry("data", "2026-09-19")
			.containsEntry("linha", "501")
			.containsEntry("turno", "Noturno")
			.containsEntry("sentido", "ida")
			.containsEntry("tipo", "atraso")
			.containsEntry("atrasoMin", 35)
			.containsEntry("motivo", "Trânsito intenso");
		assertThat(numero(f.get("glosa"))).isEqualByComparingTo("0");
		assertThat((String) f.get("linhaNome")).isNotBlank();
		assertThat(f.get("viagemId")).isNotNull();
	}

	@Test
	void ca7_gavetasDaPedraAltaEDaAtlasLog() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String pedra = corpo(chamar(diretor, "/api/rentabilidade/contratos/" + idDoContrato(diretor, "CT-2024-007")));
		assertThat(numero(JsonPath.read(pedra, "$.cobranca.valorMensalPorVeiculo"))).isEqualByComparingTo("58500");
		assertThat(numero(JsonPath.read(pedra, "$.cobranca.valorViagemExtra"))).isEqualByComparingTo("890");
		assertThat(numero(JsonPath.read(pedra, "$.cobranca.glosaViagemNaoRealizada"))).isEqualByComparingTo("650");
		assertThat(numero(JsonPath.read(pedra, "$.cobranca.glosaAtraso"))).isEqualByComparingTo("150");
		assertThat((Integer) JsonPath.read(pedra, "$.toleranciaAtrasoMin")).isEqualTo(10);
		assertThat((String) JsonPath.read(pedra, "$.medicao.status")).isEqualTo("em_conferencia");
		assertThat(List.of((Integer) JsonPath.read(pedra, "$.medicao.previstas"),
				(Integer) JsonPath.read(pedra, "$.medicao.realizadas"),
				(Integer) JsonPath.read(pedra, "$.medicao.naoRealizadas"), (Integer) JsonPath.read(pedra, "$.medicao.extras"),
				(Integer) JsonPath.read(pedra, "$.medicao.kmEmLinha")))
			.containsExactly(720, 716, 4, 3, 27861);
		assertThat(numero(JsonPath.read(pedra, "$.medicao.pontualidade"))).isEqualByComparingTo("99.0");
		List<Map<String, Object>> falhas = JsonPath.read(pedra, "$.falhas");
		assertThat(falhas).hasSize(11);
		assertThat(falhas.getFirst()).containsEntry("data", "2026-09-02").containsEntry("viagem", "V-20260902-028");
		Map<String, Object> ultima = falhas.getLast();
		assertThat(ultima).containsEntry("data", "2026-09-30").containsEntry("viagem", "V-20260930-043");
		assertThat(numero(ultima.get("glosa"))).isEqualByComparingTo("150");
		// "Abrir medição →" leva ao detalhe da medição do contrato.
		String medicao = corpo(chamar(diretor, "/api/medicoes/" + JsonPath.read(pedra, "$.medicao.id")));
		assertThat((String) JsonPath.read(medicao, "$.resumo.contrato")).isEqualTo("CT-2024-007");
		// O link de cada falha abre a viagem.
		assertThat(chamar(diretor, "/api/viagens/" + ultima.get("viagemId")).getStatus()).isEqualTo(200);

		String atlas = corpo(chamar(diretor, "/api/rentabilidade/contratos/" + idDoContrato(diretor, "CT-2025-009")));
		assertThat(numero(JsonPath.read(atlas, "$.cobranca.valorMensalMicro"))).isEqualByComparingTo("13800");
		assertThat(numero(JsonPath.read(atlas, "$.cobranca.valorMensalVan"))).isEqualByComparingTo("10400");
		assertThat(numero(JsonPath.read(atlas, "$.cobranca.valorViagemExtra"))).isEqualByComparingTo("380");
		assertThat((String) JsonPath.read(atlas, "$.medicao.status")).isEqualTo("faturada");
		assertThat((String) JsonPath.read(atlas, "$.medicao.notaFiscal")).isEqualTo("NF 1.284");
		assertThat(numero(JsonPath.read(atlas, "$.medicao.pontualidade"))).isEqualByComparingTo("100.0");
		assertThat(JsonPath.<List<Object>>read(atlas, "$.falhas")).isEmpty();
	}

	@Test
	void ca9_administrativoVe_trafegoManutencaoEClienteRecebem403() throws Exception {
		String id = idDoContrato(entrar("diretor.lessa@exemplo.com.br"), "CT-2026-001");
		ClienteDaApi administrativo = entrar("patricia.moura@exemplo.com.br");
		assertThat(JsonPath.<List<Object>>read(corpo(chamar(administrativo, "/api/rentabilidade")), "$.contratos"))
			.hasSize(5);
		assertThat(chamar(administrativo, "/api/rentabilidade/contratos/" + id).getStatus()).isEqualTo(200);
		for (String email : List.of("julio.ramos@exemplo.com.br", "edson.pires@exemplo.com.br",
				"renata.duarte@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			assertThat(chamar(api, "/api/rentabilidade").getStatus()).as(email).isEqualTo(403);
			assertThat(chamar(api, "/api/rentabilidade/contratos/" + id).getStatus()).as(email).isEqualTo(403);
		}
	}

	@Test
	void ca4_lerARentabilidadeEAGavetaNaoGravaNada() throws Exception {
		Supplier<List<Long>> contagens = () -> naHmlDesfazendo(() -> List.of(
				jdbc.sql("select count(*) from movia.historico").query(Long.class).single(),
				jdbc.sql("select count(*) from movia.rentabilidade_premissa").query(Long.class).single(),
				jdbc.sql("select count(*) from movia.rentabilidade_custo").query(Long.class).single()));
		// Entrar já registra no histórico: conta depois do login.
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Long> antes = contagens.get();
		corpo(chamar(diretor, "/api/rentabilidade"));
		corpo(chamar(diretor, "/api/rentabilidade/contratos/" + idDoContrato(diretor, "CT-2024-007")));
		assertThat(contagens.get()).isEqualTo(antes);
	}

	// --- apoio ---

	private String idDoContrato(ClienteDaApi api, String numero) throws Exception {
		List<Map<String, Object>> linhas = JsonPath.read(corpo(chamar(api, "/api/rentabilidade")), "$.contratos");
		return (String) linha(linhas, numero).get("contratoId");
	}

	private static Map<String, Object> frota(String tipo, int quantidade, int km) {
		return Map.of("tipo", tipo, "quantidade", quantidade, "km", km);
	}

	/** Roda na HML numa transação que é desfeita no fim: a massa não muda para os outros testes. */
	private <T> T naHmlDesfazendo(Supplier<T> acao) {
		TransactionTemplate transacao = new TransactionTemplate(transacoes);
		return EmpresaContexto.executarComo(HML, () -> transacao.execute(s -> {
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
		return lista.stream().filter(m -> contrato.equals(m.get("numero"))).findFirst().orElseThrow();
	}

	private static BigDecimal numero(Object valor) {
		return new BigDecimal(String.valueOf(valor));
	}

}
