package br.com.movia.financeiro.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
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
	}

	// --- apoio ---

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
