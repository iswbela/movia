package br.com.movia.medicoes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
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
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;

/**
 * Demanda 026 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(MedicoesComOSeedTest.ComRelogio.class)
class MedicoesComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String BLOCO = "$.cartoes[*].blocos[?(@.chave == 'medicoes')]";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_medicoes_seed");
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca1_setembroCom5MedicoesComOsNumerosDaMassa_eAPontualidadeCalculada() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/medicoes"));

		assertThat((String) JsonPath.read(json, "$.competencia")).isEqualTo("2026-09");
		assertThat(JsonPath.<List<String>>read(json, "$.competencias")).containsExactly("2026-09");
		List<Map<String, Object>> lista = JsonPath.read(json, "$.medicoes");
		// Na ordem das linhas dos contratos (101, 201, 301, 401, 501), como a massa e o design.
		assertThat(lista).extracting(m -> m.get("contrato")).containsExactly("CT-2024-007", "CT-2025-002",
				"CT-2023-011", "CT-2025-009", "CT-2026-001");
		// "Atrasos > 10 min": a tolerância de cada contrato.
		assertThat(lista).extracting(m -> m.get("toleranciaMin")).containsExactly(10, 15, 10, 15, 10);

		assertThat(linha(lista, "CT-2024-007")).containsEntry("cliente", "Mineração Pedra Alta")
			.containsEntry("previstas", 720)
			.containsEntry("realizadas", 716)
			.containsEntry("naoRealizadas", 4)
			.containsEntry("extras", 3)
			.containsEntry("atrasos", 7)
			.containsEntry("status", "em_conferencia");
		assertThat(numero(linha(lista, "CT-2024-007").get("valor"))).isEqualByComparingTo("233020.00");
		assertThat(linha(lista, "CT-2025-009")).containsEntry("status", "faturada")
			.containsEntry("notaFiscal", "NF 1.284")
			.containsEntry("cliente", "Atlas Log — Centro de Distribuição");
		assertThat(linha(lista, "CT-2025-002")).containsEntry("status", "enviada_ao_cliente");
		assertThat(linha(lista, "CT-2023-011")).containsEntry("status", "aprovada");
		assertThat(linha(lista, "CT-2026-001")).containsEntry("status", "rascunho");

		// RN-3: pontualidade calculada na leitura, igual à da massa.
		Map<String, String> pontualidades = Map.of("CT-2024-007", "99.0", "CT-2025-002", "99.0", "CT-2023-011", "98.8",
				"CT-2025-009", "100.0", "CT-2026-001", "99.2");
		pontualidades.forEach((contrato, esperado) -> assertThat(numero(linha(lista, contrato).get("pontualidade")))
			.as(contrato)
			.isEqualByComparingTo(esperado));

		// A linha de total da tabela: 1.384 · 1.379 · 5 · 10 · 13 · R$ 410.535,00.
		assertThat(lista.stream().mapToInt(m -> (Integer) m.get("previstas")).sum()).isEqualTo(1384);
		assertThat(lista.stream().mapToInt(m -> (Integer) m.get("realizadas")).sum()).isEqualTo(1379);
		assertThat(lista.stream().mapToInt(m -> (Integer) m.get("naoRealizadas")).sum()).isEqualTo(5);
		assertThat(lista.stream().mapToInt(m -> (Integer) m.get("extras")).sum()).isEqualTo(10);
		assertThat(lista.stream().mapToInt(m -> (Integer) m.get("atrasos")).sum()).isEqualTo(13);
		assertThat(lista.stream().map(m -> numero(m.get("valor"))).reduce(BigDecimal.ZERO, BigDecimal::add))
			.isEqualByComparingTo("410535.00");
		assertThat(ServicoDeMedicoes.pontualidade(1379, 13)).isEqualByComparingTo("99.1");

		// Mês sem medição: lista vazia, com as competências que têm.
		String agosto = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/medicoes?competencia=2026-08"));
		assertThat(JsonPath.<List<Object>>read(agosto, "$.medicoes")).isEmpty();
		assertThat(JsonPath.<List<String>>read(agosto, "$.competencias")).containsExactly("2026-09");
	}

	@Test
	void ca2_detalheDoCT2024007ComItensFalhasEmOrdemSoAUltimaAbonavelEHistorico() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String json = corpo(chamar(diretor, "/api/medicoes/" + idDe(diretor, "CT-2024-007")));

		assertThat((String) JsonPath.read(json, "$.resumo.status")).isEqualTo("em_conferencia");
		assertThat((Integer) JsonPath.read(json, "$.versao")).isEqualTo(1);
		assertThat((Integer) JsonPath.read(json, "$.diasDeOperacao")).isEqualTo(30);
		assertThat((Integer) JsonPath.read(json, "$.kmEmLinha")).isEqualTo(27861);
		assertThat((String) JsonPath.read(json, "$.regras.modelo")).isEqualTo("fixo_mensal_por_veiculo");
		assertThat((Integer) JsonPath.read(json, "$.regras.toleranciaMin")).isEqualTo(10);
		assertThat(numero(JsonPath.read(json, "$.regras.glosaNaoRealizada"))).isEqualByComparingTo("650");
		assertThat(numero(JsonPath.read(json, "$.regras.glosaAtraso"))).isEqualByComparingTo("150");

		assertThat(JsonPath.<List<String>>read(json, "$.itens[*].descricao")).containsExactly(
				"Valor mensal — 4 veículos × R$ 58.500,00", "Viagens extras — 3 × R$ 890,00",
				"Glosa — 4 viagens não realizadas × R$ 650,00", "Glosa — 7 atrasos acima da tolerância × R$ 150,00");
		assertThat(JsonPath.<List<Object>>read(json, "$.itens[*].valor")).extracting(MedicoesComOSeedTest::numero)
			.usingElementComparator(BigDecimal::compareTo)
			.containsExactly(new BigDecimal("234000"), new BigDecimal("2670"), new BigDecimal("-2600"),
					new BigDecimal("-1050"));
		assertThat(numero(JsonPath.read(json, "$.resumo.valor"))).isEqualByComparingTo("233020.00");

		List<Map<String, Object>> falhas = JsonPath.read(json, "$.falhas");
		assertThat(falhas).hasSize(11);
		assertThat(falhas.stream().filter(f -> "nao_realizada".equals(f.get("tipo")))).hasSize(4);
		assertThat(falhas.stream().filter(f -> "atraso".equals(f.get("tipo")))).hasSize(7);
		assertThat(falhas.getFirst()).containsEntry("viagem", "V-20260902-028").containsEntry("data", "2026-09-02");
		assertThat(falhas.getLast()).containsEntry("viagem", "V-20260930-043")
			.containsEntry("abonavel", true)
			.containsEntry("atrasoMin", 26);
		assertThat(falhas.stream().filter(f -> Boolean.TRUE.equals(f.get("abonavel")))).hasSize(1);
		Map<String, Object> v010 = falhas.stream()
			.filter(f -> "V-20260908-010".equals(f.get("viagem")))
			.findFirst()
			.orElseThrow();
		assertThat(v010).containsEntry("tipo", "nao_realizada")
			.containsEntry("motivo", "Quebra do veículo sem reserva disponível a tempo")
			.containsEntry("linha", "101")
			.containsEntry("turno", "C")
			.containsEntry("sentido", "volta");
		assertThat(numero(v010.get("glosa"))).isEqualByComparingTo("650");

		// O link da falha abre a viagem em Viagens, não realizada e com o motivo.
		String viagem = corpo(chamar(diretor, "/api/viagens/" + v010.get("viagemId")));
		assertThat((String) JsonPath.read(viagem, "$.resumo.status")).isEqualTo("nao_realizada");
		assertThat((String) JsonPath.read(viagem, "$.resumo.motivo"))
			.isEqualTo("Quebra do veículo sem reserva disponível a tempo");

		assertThat(JsonPath.<List<String>>read(json, "$.historico[*].quem")).containsExactly("sistema");
		assertThat(JsonPath.<List<String>>read(json, "$.historico[*].oQue"))
			.containsExactly("Medição gerada a partir das viagens do mês");
		assertThat(JsonPath.<List<String>>read(json, "$.historico[*].data")).containsExactly("2026-10-01");
		assertThat(JsonPath.<List<String>>read(json, "$.historico[*].hora")).containsExactly("08:00");
	}

	@Test
	void ca3_ct2025009FaturadaComTresItensESemFalha_ct2025002ComTresFalhasSemGlosa() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String atlas = corpo(chamar(diretor, "/api/medicoes/" + idDe(diretor, "CT-2025-009")));
		assertThat((String) JsonPath.read(atlas, "$.resumo.status")).isEqualTo("faturada");
		assertThat((String) JsonPath.read(atlas, "$.resumo.notaFiscal")).isEqualTo("NF 1.284");
		assertThat(JsonPath.<List<Object>>read(atlas, "$.itens")).hasSize(3);
		assertThat(JsonPath.<List<Object>>read(atlas, "$.falhas")).isEmpty();

		String vertente = corpo(chamar(diretor, "/api/medicoes/" + idDe(diretor, "CT-2025-002")));
		List<Map<String, Object>> falhas = JsonPath.read(vertente, "$.falhas");
		assertThat(falhas).hasSize(3);
		assertThat(falhas).extracting(f -> numero(f.get("glosa"))).allMatch(g -> g.signum() == 0);
	}

	@Test
	void ca4_administrativoVe_trafegoManutencaoEClienteRecebem403() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String id = idDe(diretor, "CT-2024-007");

		ClienteDaApi administrativo = entrar("patricia.moura@exemplo.com.br");
		assertThat(JsonPath.<List<Object>>read(corpo(chamar(administrativo, "/api/medicoes")), "$.medicoes")).hasSize(5);
		assertThat(chamar(administrativo, "/api/medicoes/" + id).getStatus()).isEqualTo(200);

		for (String email : List.of("julio.ramos@exemplo.com.br", "edson.pires@exemplo.com.br",
				"renata.duarte@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			assertThat(chamar(api, "/api/medicoes").getStatus()).as(email).isEqualTo(403);
			assertThat(chamar(api, "/api/medicoes/" + id).getStatus()).as(email).isEqualTo(403);
		}
	}

	@Test
	void ca6_cartaoSetembroComValorPontualidadeEFaturadas_trafegoNaoRecebe_evsZerado() throws Exception {
		String corpo = corpo(entrar("diretor.lessa@exemplo.com.br").inicio());
		assertThat(JsonPath.<List<String>>read(corpo, "$.cartoes[?(@.chave == 'mes-anterior')].titulo"))
			.containsExactly("Setembro");
		assertThat(JsonPath.<List<Boolean>>read(corpo, BLOCO + ".emBreve")).containsExactly(false);
		assertThat(JsonPath.<List<String>>read(corpo, BLOCO + ".principal.valorFormatado"))
			.containsExactly("R$ 410.535,00");
		assertThat(JsonPath.<List<String>>read(corpo, BLOCO + ".principal.rotulo")).containsExactly("valor medido");
		assertThat(JsonPath.<List<String>>read(corpo, BLOCO + ".principal.link")).containsExactly("/financeiro/medicoes");
		List<Map<String, Object>> detalhes = JsonPath.read(corpo, BLOCO + ".detalhes[*]");
		assertThat(detalhes).extracting(d -> d.get("valorFormatado") + " " + d.get("rotulo"))
			.containsExactly("99,1% pontualidade");
		// Polimento do Início: a faixa de 5 segmentos, 1 cheio, com a legenda das faturadas.
		Map<String, Object> faixa = JsonPath.<List<Map<String, Object>>>read(corpo, BLOCO + ".faixa").getFirst();
		assertThat(faixa).containsEntry("total", 5).containsEntry("cheios", 1);
		@SuppressWarnings("unchecked")
		Map<String, Object> legenda = (Map<String, Object>) faixa.get("legenda");
		assertThat(legenda.get("valorFormatado") + " " + legenda.get("rotulo"))
			.isEqualTo("Só 1 de 5 medições foi faturada");
		assertThat(legenda).containsEntry("severidade", "CRITICO")
			.containsEntry("link", "/financeiro/medicoes?status=faturada");
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[0].itens[*].rota"))
			.noneMatch(r -> String.valueOf(r).contains("medicoes"));

		String trafego = corpo(entrar("julio.ramos@exemplo.com.br").inicio());
		assertThat(JsonPath.<List<String>>read(trafego, "$.cartoes[*].chave")).doesNotContain("mes-anterior");
		assertThat(trafego).doesNotContain("410.535", "valor medido");

		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		String evs = corpo(equipe.inicio());
		assertThat(JsonPath.<List<String>>read(evs, BLOCO + ".principal.valorFormatado")).containsExactly("R$ 0,00");
		assertThat(JsonPath.<List<Object>>read(evs, BLOCO + ".detalhes[*]")).isEmpty();
		assertThat(JsonPath.<List<String>>read(evs, BLOCO + ".lista[*].texto")).containsExactly("Nenhuma medição no mês");
		assertThat(JsonPath.<List<Object>>read(evs, BLOCO + ".faixa")).containsOnlyNulls();
	}

	@Test
	void ca7_seedCom5Medicoes12Itens18FalhasCadaUmaComViagemE5Eventos() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		List<Map<String, Object>> lista = JsonPath.read(corpo(chamar(diretor, "/api/medicoes")), "$.medicoes");
		assertThat(lista).hasSize(5);
		int itens = 0;
		int eventos = 0;
		List<Map<String, Object>> falhas = new java.util.ArrayList<>();
		for (Map<String, Object> m : lista) {
			String json = corpo(chamar(diretor, "/api/medicoes/" + m.get("id")));
			itens += JsonPath.<List<Object>>read(json, "$.itens").size();
			eventos += JsonPath.<List<Object>>read(json, "$.historico").size();
			falhas.addAll(JsonPath.read(json, "$.falhas"));
		}
		assertThat(itens).isEqualTo(12);
		assertThat(eventos).isEqualTo(5);
		assertThat(falhas).hasSize(18);
		assertThat(falhas).allMatch(f -> f.get("viagemId") != null && f.get("viagem") != null && f.get("data") != null);
		assertThat(falhas).extracting(f -> (String) f.get("data")).allMatch(d -> d.startsWith("2026-09-"));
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

	private String idDe(ClienteDaApi api, String contrato) throws Exception {
		List<Map<String, Object>> lista = JsonPath.read(corpo(chamar(api, "/api/medicoes")), "$.medicoes");
		return (String) linha(lista, contrato).get("id");
	}

	private static Map<String, Object> linha(List<Map<String, Object>> lista, String contrato) {
		return lista.stream().filter(m -> contrato.equals(m.get("contrato"))).findFirst().orElseThrow();
	}

	private static BigDecimal numero(Object valor) {
		return new BigDecimal(String.valueOf(valor));
	}

}
