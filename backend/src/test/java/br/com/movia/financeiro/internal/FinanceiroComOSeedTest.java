package br.com.movia.financeiro.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Predicate;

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
 * Demanda 030a com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o relógio
 * às 06:40 em São Paulo. Os números da tela (período, atenção, posição) são contados na tela sobre estas
 * contas; aqui se confere o que a API entrega para eles.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(FinanceiroComOSeedTest.ComRelogio.class)
class FinanceiroComOSeedTest {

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
		BancoComOSeed.registrar(registro, "movia_financeiro_seed");
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca1_hojeEAHoraDoCabecalho_eAsContasDesdeSetembro() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br")));
		assertThat((String) JsonPath.read(json, "$.hoje")).isEqualTo("2026-10-06");
		assertThat((String) JsonPath.read(json, "$.hora")).isEqualTo("06:40");
		// "dados desde setembro/2026": a data mais antiga é a da CR-1276, vencida e recebida em 10/09.
		List<String> datas = JsonPath.read(json, "$.contas[*].vencimento");
		assertThat(datas.stream().sorted().findFirst()).contains("2026-09-10");
	}

	@Test
	void ca2_ca7_asContasDaMassaComCategoriaEContratoDaRn5() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br")));
		List<Map<String, Object>> contas = JsonPath.read(json, "$.contas");
		assertThat(contas.stream().filter(tipo("receber"))).hasSize(7);
		assertThat(contas.stream().filter(tipo("pagar"))).hasSize(11);

		Map<String, Object> nf1279 = conta(contas, "CR-1279");
		assertThat(nf1279).containsEntry("categoria", "Medição")
			.containsEntry("contrato", "CT-2024-007")
			.containsEntry("vencimento", "2026-10-10")
			.containsEntry("competenciaDaMedicao", null);
		assertThat(numero(nf1279.get("valor"))).isEqualByComparingTo("233730.00");
		// RN-5: a NF 1.284 está ligada à medição de setembro do CT-2025-009 (026c).
		assertThat(conta(contas, "CR-1284")).containsEntry("contrato", "CT-2025-009")
			.containsEntry("competenciaDaMedicao", "2026-09");
		assertThat(conta(contas, "CR-1276")).containsEntry("quitadaEm", "2026-09-10");

		Map<String, Object> folha = conta(contas, "CP-0901");
		assertThat(folha).containsEntry("categoria", "Pessoal")
			.containsEntry("contrato", null)
			.containsEntry("clienteId", null)
			.containsEntry("descricao", "Folha de pagamento — setembro (31 motoristas + 7 escritório/oficina)");
		assertThat(conta(contas, "CP-0895")).containsEntry("quitadaEm", "2026-09-23");

		// Este mês: R$ 410.618 de receitas e R$ 303.230 de despesas (CA-2).
		assertThat(somaNoMes(contas, "receber")).isEqualByComparingTo("410618.00");
		assertThat(somaNoMes(contas, "pagar")).isEqualByComparingTo("303230.00");

		List<Map<String, Object>> contratos = JsonPath.read(json, "$.contratos");
		assertThat(contratos).extracting(c -> c.get("numero")).contains("CT-2024-007", "CT-2026-001");
	}

	@Test
	void ca5_contatoDoClienteEAsDuasMedicoesDeSetembroNaoEnviadas() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br")));
		List<Map<String, Object>> clientes = JsonPath.read(json, "$.clientes");
		assertThat(clientes).hasSize(5);
		assertThat(clientes).filteredOn(c -> "Atlas Log — Centro de Distribuição".equals(c.get("nome")))
			.singleElement()
			.satisfies(c -> assertThat(c).containsEntry("contatoNome", "Diego Furtado")
				.containsEntry("contatoCargo", "Gerente Administrativo"));

		assertThat((String) JsonPath.read(json, "$.competenciaAnterior")).isEqualTo("2026-09");
		List<Map<String, Object>> naoEnviadas = JsonPath.read(json, "$.medicoesNaoEnviadas");
		assertThat(naoEnviadas).extracting(m -> m.get("contrato") + " " + m.get("cliente") + " " + m.get("status"))
			.containsExactlyInAnyOrder("CT-2024-007 Mineração Pedra Alta em_conferencia",
					"CT-2026-001 Hospital Vida Plena rascunho");
		assertThat(naoEnviadas.stream().map(m -> numero(m.get("valor"))).reduce(BigDecimal.ZERO, BigDecimal::add))
			.isEqualByComparingTo("255340.00");
	}

	@Test
	void ca10_administrativoEAdministradorVeem_trafegoManutencaoEClienteRecebem403() throws Exception {
		for (String email : List.of("patricia.moura@exemplo.com.br", "marcela.bastos@exemplo.com.br")) {
			assertThat(chamar(entrar(email)).getStatus()).as(email).isEqualTo(200);
		}
		for (String email : List.of("julio.ramos@exemplo.com.br", "edson.pires@exemplo.com.br",
				"renata.duarte@exemplo.com.br")) {
			assertThat(chamar(entrar(email)).getStatus()).as(email).isEqualTo(403);
		}
	}

	@Test
	void ca8_linksDoCartaoProximos30DiasAbremOFinanceiro() throws Exception {
		String corpo = corpo(entrar("diretor.lessa@exemplo.com.br").inicio());
		String bloco = "$.cartoes[*].blocos[?(@.chave == 'contas')]";
		assertThat(JsonPath.<List<String>>read(corpo, bloco + ".principal.link"))
			.containsExactly("/financeiro?aba=receber");
		assertThat(JsonPath.<List<String>>read(corpo, bloco + ".principal.apoio.link"))
			.containsExactly("/financeiro?aba=receber&periodo=ano&status=vencida");
		assertThat(JsonPath.<List<String>>read(corpo, bloco + ".detalhes[0].link"))
			.containsExactly("/financeiro?aba=pagar");
		assertThat(JsonPath.<List<String>>read(corpo,
				"$.cartoes[?(@.chave == 'proximos-30-dias')].link.rota"))
			.containsExactly("/financeiro");
		// 030b: o saldo de hoje e o previsto abrem o Caixa projetado.
		assertThat(JsonPath.<List<String>>read(corpo, bloco + ".detalhes[1].link"))
			.containsExactly("/financeiro?ver=caixa");
		assertThat(JsonPath.<List<String>>read(corpo, bloco + ".detalhes[2].link"))
			.containsExactly("/financeiro?ver=caixa");
	}

	// --- 030b: caixa projetado ---

	@Test
	void caixa_ca1_ca2_saldoDePartidaSaldoDeCadaDiaEEm0511IgualAoSaldoPrevistoDoInicio() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String json = corpo(caixa(diretor));
		assertThat((String) JsonPath.read(json, "$.hoje")).isEqualTo("2026-10-06");
		assertThat(numero(JsonPath.read(json, "$.saldoHoje"))).isEqualByComparingTo("248400");
		List<Map<String, Object>> dias = JsonPath.read(json, "$.dias");
		assertThat(dias).hasSize(31);
		assertThat(dias.getFirst().get("data")).isEqualTo("2026-10-06");
		assertThat(dias.getLast().get("data")).isEqualTo("2026-11-05");

		// CA-2: os dias citados; os outros repetem o anterior.
		Map<String, String> esperado = new LinkedHashMap<>();
		esperado.put("2026-10-06", "248400");
		esperado.put("2026-10-07", "90800");
		esperado.put("2026-10-08", "31000");
		esperado.put("2026-10-09", "26580");
		esperado.put("2026-10-13", "282990");
		esperado.put("2026-10-15", "357168");
		esperado.put("2026-10-20", "347848");
		esperado.put("2026-10-23", "345008");
		esperado.put("2026-10-30", "331208");
		esperado.put("2026-11-03", "355788");
		BigDecimal anterior = null;
		for (Map<String, Object> d : dias) {
			BigDecimal saldo = inteiro(d.get("saldo"));
			String citado = esperado.get((String) d.get("data"));
			assertThat(saldo).as((String) d.get("data")).isEqualByComparingTo(citado != null ? new BigDecimal(citado) : anterior);
			anterior = saldo;
		}
		BigDecimal menor = dias.stream().map(d -> numero(d.get("saldo"))).min(BigDecimal::compareTo).orElseThrow();
		assertThat(inteiro(menor)).isEqualByComparingTo("26580");
		assertThat(dias.stream().filter(d -> numero(d.get("saldo")).compareTo(menor) == 0).map(d -> d.get("data")))
			.containsExactly("2026-10-09", "2026-10-10", "2026-10-11", "2026-10-12");

		// CA-1: "Em 05/11" é o "saldo previsto" do cartão "Próximos 30 dias" do Início.
		String inicio = corpo(diretor.inicio());
		List<Object> previsto = JsonPath.read(inicio,
				"$.cartoes[*].blocos[?(@.chave == 'contas')].detalhes[?(@.rotulo == 'saldo previsto')].valor");
		assertThat(inteiro(dias.getLast().get("saldo"))).isEqualByComparingTo(numero(previsto.getFirst()));
	}

	@Test
	void caixa_ca3_ca4_diaUtilEFeriado() throws Exception {
		String json = corpo(caixa(entrar("diretor.lessa@exemplo.com.br")));
		List<Map<String, Object>> dias = JsonPath.read(json, "$.dias");
		assertThat(numeros(dias, "2026-10-13")).containsExactly("CR-1279", "CR-1283");
		assertThat(numeros(dias, "2026-11-03")).contains("CR-1284");
		assertThat(numeros(dias, "2026-10-09")).containsExactly("CP-0904", "CP-0905");
		assertThat(numeros(dias, "2026-10-23")).contains("CP-0909");
		for (String vazio : List.of("2026-10-10", "2026-10-11", "2026-10-12", "2026-10-25", "2026-10-31",
				"2026-11-01", "2026-11-02")) {
			assertThat(numeros(dias, vazio)).as(vazio).isEmpty();
		}
		assertThat(dia(dias, "2026-10-12")).containsEntry("feriado", "Feriado de N. Sra. Aparecida");
		assertThat(dia(dias, "2026-11-02")).containsEntry("feriado", "Feriado de Finados");
		assertThat(dia(dias, "2026-10-10")).containsEntry("fimDeSemana", true).containsEntry("feriado", null);
		assertThat(dia(dias, "2026-10-09")).containsEntry("fimDeSemana", false);

		// CA-4: a NF 1.279 com o cliente e o vencimento, deslocada; as contas a pagar deslocadas para trás (a massa
		// escreve "(fictício)" na descrição da contabilidade, como na 030a).
		Map<String, Object> nf1279 = lancamentos(dias, "2026-10-13").getFirst();
		assertThat(nf1279).containsEntry("tipo", "receber")
			.containsEntry("cliente", "Mineração Pedra Alta")
			.containsEntry("vencimento", "2026-10-10")
			.containsEntry("deslocada", true);
		assertThat((String) nf1279.get("descricao")).startsWith("NF 1.279 — ");
		assertThat(numero(nf1279.get("valor"))).isEqualByComparingTo("233730");
		assertThat(lancamentos(dias, "2026-10-09")).extracting(l -> l.get("descricao") + " " + l.get("deslocada"))
			.containsExactly("Rastreamento — mensalidade 18 veículos true", "Escritório de contabilidade (fictício) true");
	}

	@Test
	void caixa_ca5_ca6_aSimulacaoEANf1282DaAtlasLogNoDia08() throws Exception {
		String json = corpo(caixa(entrar("diretor.lessa@exemplo.com.br")));
		assertThat((String) JsonPath.read(json, "$.simulacao.dia")).isEqualTo("2026-10-08");
		Map<String, Object> conta = JsonPath.read(json, "$.simulacao.conta");
		assertThat(conta).containsEntry("numero", "CR-1282")
			.containsEntry("cliente", "Atlas Log — Centro de Distribuição")
			.containsEntry("tipo", "receber")
			.containsEntry("vencimento", "2026-09-30");
		assertThat(numero(conta.get("valor"))).isEqualByComparingTo("24200");
		// A vencida não entra em nenhum dia da projeção (RN-3).
		assertThat(JsonPath.<List<String>>read(json, "$.dias[*].lancamentos[*].numero")).doesNotContain("CR-1282");
		// CA-6: entram R$ 410.618 e saem R$ 303.230 na janela.
		List<Map<String, Object>> dias = JsonPath.read(json, "$.dias");
		assertThat(inteiro(dias.stream().map(d -> numero(d.get("entradas"))).reduce(BigDecimal.ZERO, BigDecimal::add)))
			.isEqualByComparingTo("410618");
		assertThat(inteiro(dias.stream().map(d -> numero(d.get("saidas"))).reduce(BigDecimal.ZERO, BigDecimal::add)))
			.isEqualByComparingTo("303230");
	}

	@Test
	void caixa_ca8_valeSerenoSemSaldo_semDiasNemSimulacao() throws Exception {
		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString("6f1c2a40-1e55-4a7a-9c1d-000000000003")).getStatus())
			.isEqualTo(200);
		String json = corpo(caixa(equipe));
		assertThat((Object) JsonPath.read(json, "$.saldoHoje")).isNull();
		assertThat(JsonPath.<List<Object>>read(json, "$.dias")).isEmpty();
		assertThat((Object) JsonPath.read(json, "$.simulacao")).isNull();
	}

	@Test
	void caixa_ca10_trafegoManutencaoEClienteRecebem403_administrativoEAdministradorVeem() throws Exception {
		for (String email : List.of("patricia.moura@exemplo.com.br", "marcela.bastos@exemplo.com.br")) {
			assertThat(caixa(entrar(email)).getStatus()).as(email).isEqualTo(200);
		}
		for (String email : List.of("julio.ramos@exemplo.com.br", "edson.pires@exemplo.com.br",
				"renata.duarte@exemplo.com.br")) {
			assertThat(caixa(entrar(email)).getStatus()).as(email).isEqualTo(403);
		}
	}

	// --- apoio ---

	private MockHttpServletResponse caixa(ClienteDaApi api) throws Exception {
		return mvc.perform(api.comSessao(get("/api/financeiro/caixa"))).andReturn().getResponse();
	}

	private static Map<String, Object> dia(List<Map<String, Object>> dias, String data) {
		return dias.stream().filter(d -> data.equals(d.get("data"))).findFirst().orElseThrow();
	}

	@SuppressWarnings("unchecked")
	private static List<Map<String, Object>> lancamentos(List<Map<String, Object>> dias, String data) {
		return (List<Map<String, Object>>) dia(dias, data).get("lancamentos");
	}

	private static List<Object> numeros(List<Map<String, Object>> dias, String data) {
		return lancamentos(dias, data).stream().map(l -> l.get("numero")).toList();
	}

	/** Em reais, sem os centavos (RN-5). */
	private static BigDecimal inteiro(Object valor) {
		return numero(valor).setScale(0, RoundingMode.HALF_UP);
	}

	private static Predicate<Map<String, Object>> tipo(String tipo) {
		return c -> tipo.equals(c.get("tipo"));
	}

	private static Map<String, Object> conta(List<Map<String, Object>> contas, String numero) {
		return contas.stream().filter(c -> numero.equals(c.get("numero"))).findFirst().orElseThrow();
	}

	/** Soma das contas do tipo com data de referência (quitação ou vencimento) em outubro/2026. */
	private static BigDecimal somaNoMes(List<Map<String, Object>> contas, String tipo) {
		return contas.stream().filter(tipo(tipo)).filter(c -> {
			Object quitada = c.get("quitadaEm");
			String ref = quitada != null ? (String) quitada : (String) c.get("vencimento");
			return ref.startsWith("2026-10");
		}).map(c -> numero(c.get("valor"))).reduce(BigDecimal.ZERO, BigDecimal::add);
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api) throws Exception {
		return mvc.perform(api.comSessao(get("/api/financeiro"))).andReturn().getResponse();
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	static BigDecimal numero(Object valor) {
		return new BigDecimal(String.valueOf(valor));
	}

}
