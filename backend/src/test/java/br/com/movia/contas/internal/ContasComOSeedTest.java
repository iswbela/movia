package br.com.movia.contas.internal;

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
 * Demanda 027 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(ContasComOSeedTest.ComRelogio.class)
class ContasComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String BLOCO = "$.cartoes[*].blocos[?(@.chave == 'contas')]";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_contas_seed");
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca1_resumoEAReceberComEmAtrasoAVencerNaOrdemERecebida() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/contas"));

		assertThat((String) JsonPath.read(json, "$.hoje")).isEqualTo("2026-10-06");
		assertThat(numero(JsonPath.read(json, "$.resumo.aReceber"))).isEqualByComparingTo("410618.00");
		assertThat(numero(JsonPath.read(json, "$.resumo.emAtraso"))).isEqualByComparingTo("24200.00");
		assertThat(numero(JsonPath.read(json, "$.resumo.aPagar"))).isEqualByComparingTo("303230.00");
		assertThat(numero(JsonPath.read(json, "$.resumo.saldo.valor"))).isEqualByComparingTo("248400.00");
		assertThat((String) JsonPath.read(json, "$.resumo.saldo.observacao"))
			.isEqualTo("Saldo consolidado das contas (fictício)");
		assertThat(numero(JsonPath.read(json, "$.resumo.saldoPrevisto"))).isEqualByComparingTo("355788.00");

		List<Map<String, Object>> receber = JsonPath.read(json, "$.receber");
		List<Map<String, Object>> atraso = daSituacao(receber, "em_atraso");
		assertThat(atraso).hasSize(1);
		assertThat(atraso.getFirst()).containsEntry("numero", "CR-1282")
			.containsEntry("cliente", "Atlas Log — Centro de Distribuição")
			.containsEntry("vencimento", "2026-09-30")
			.containsEntry("descricao", "NF 1.282 — medição ago/2026");
		assertThat(numero(atraso.getFirst().get("valor"))).isEqualByComparingTo("24200.00");

		assertThat(daSituacao(receber, "a_vencer")).extracting(c -> c.get("numero") + " " + c.get("vencimento"))
			.containsExactly("CR-1279 2026-10-10", "CR-1283 2026-10-12", "CR-1280 2026-10-15", "CR-1281 2026-10-20",
					"CR-1284 2026-10-31");
		assertThat(daSituacao(receber, "quitada")).extracting(c -> c.get("numero") + " " + c.get("quitadaEm"))
			.containsExactly("CR-1276 2026-09-10");
		// RN-2: com a massa, a situação calculada confere com o status gravado.
		assertThat(daSituacao(receber, "em_atraso")).extracting(c -> c.get("numero")).containsExactly("CR-1282");
	}

	@Test
	void ca2_aPagarCom10AVencerNenhumaEmAtrasoODieselPago_eFrotaSoma23790() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/contas"));
		List<Map<String, Object>> pagar = JsonPath.read(json, "$.pagar");

		assertThat(daSituacao(pagar, "em_atraso")).isEmpty();
		List<Map<String, Object>> aVencer = daSituacao(pagar, "a_vencer");
		assertThat(aVencer).hasSize(10);
		assertThat(aVencer.getFirst()).containsEntry("numero", "CP-0901")
			.containsEntry("vencimento", "2026-10-07")
			.containsEntry("categoria", "Pessoal");
		assertThat(numero(aVencer.getFirst().get("valor"))).isEqualByComparingTo("143900.00");
		assertThat(aVencer.getLast()).containsEntry("numero", "CP-0910").containsEntry("vencimento", "2026-10-30");
		assertThat(numero(aVencer.getLast().get("valor"))).isEqualByComparingTo("13800.00");
		assertThat(daSituacao(pagar, "quitada")).extracting(c -> c.get("numero") + " " + c.get("quitadaEm"))
			.containsExactly("CP-0895 2026-09-23");

		List<Map<String, Object>> frota = pagar.stream().filter(c -> "Frota".equals(c.get("categoria"))).toList();
		assertThat(frota).extracting(c -> c.get("numero")).containsExactly("CP-0904", "CP-0906", "CP-0908");
		assertThat(frota.stream().map(c -> numero(c.get("valor"))).reduce(BigDecimal.ZERO, BigDecimal::add))
			.isEqualByComparingTo("23790.00");
		assertThat(pagar.stream().map(c -> (String) c.get("categoria")).distinct()).containsExactlyInAnyOrder(
				"Pessoal", "Encargos", "Combustível", "Frota", "Administrativo", "Manutenção");
	}

	@Test
	void ca4_administrativoVe_trafegoManutencaoEClienteRecebem403() throws Exception {
		assertThat(chamar(entrar("patricia.moura@exemplo.com.br"), "/api/contas").getStatus()).isEqualTo(200);
		for (String email : List.of("julio.ramos@exemplo.com.br", "edson.pires@exemplo.com.br",
				"renata.duarte@exemplo.com.br")) {
			assertThat(chamar(entrar(email), "/api/contas").getStatus()).as(email).isEqualTo(403);
		}
	}

	@Test
	void ca6_cartaoProximos30DiasComOsQuatroValoresEOEmAtraso_trafegoNaoRecebe_evsSemSaldo() throws Exception {
		String corpo = corpo(entrar("diretor.lessa@exemplo.com.br").inicio());
		assertThat(JsonPath.<List<Boolean>>read(corpo, BLOCO + ".emBreve")).containsExactly(false);
		assertThat(JsonPath.<List<String>>read(corpo, BLOCO + ".principal.valorFormatado"))
			.containsExactly("R$ 410.618");
		assertThat(JsonPath.<List<String>>read(corpo, BLOCO + ".principal.rotulo")).containsExactly("a receber");
		assertThat(JsonPath.<List<String>>read(corpo, BLOCO + ".principal.link"))
			.containsExactly("/financeiro/contas?aba=receber");
		// Polimento do Início: o em atraso vai embaixo do a receber, e os valores sem os centavos, como no A1.
		Map<String, Object> atraso = JsonPath.<List<Map<String, Object>>>read(corpo, BLOCO + ".principal.apoio")
			.getFirst();
		assertThat(atraso.get("valorFormatado") + " " + atraso.get("rotulo")).isEqualTo("+ R$ 24.200 em atraso");
		assertThat(atraso).containsEntry("severidade", "BLOQUEANTE")
			.containsEntry("link", "/financeiro/contas?aba=receber&situacao=em_atraso");
		List<Map<String, Object>> detalhes = JsonPath.read(corpo, BLOCO + ".detalhes[*]");
		assertThat(detalhes).extracting(d -> d.get("valorFormatado") + " " + d.get("rotulo")).containsExactly(
				"R$ 303.230 a pagar", "R$ 248.400 saldo hoje", "R$ 355.788 saldo previsto");
		assertThat(detalhes.get(0)).containsEntry("link", "/financeiro/contas?aba=pagar");
		assertThat(detalhes.get(2)).containsEntry("severidade", "POSITIVO");
		assertThat(((Map<?, ?>) detalhes.get(2).get("apoio")).get("rotulo")).isEqualTo("se tudo for pago e recebido");
		// Nenhum item em "Precisa de você agora" [HIPÓTESE].
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[0].itens[*].rota"))
			.noneMatch(r -> String.valueOf(r).contains("contas"));

		String trafego = corpo(entrar("julio.ramos@exemplo.com.br").inicio());
		assertThat(JsonPath.<List<String>>read(trafego, "$.cartoes[*].chave")).doesNotContain("proximos-30-dias");
		assertThat(trafego).doesNotContain("410.618", "a receber");

		// Empresa sem conta nem saldo: "R$ 0 a receber" e o saldo hoje "Não informado", sem saldo previsto.
		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		String evs = corpo(equipe.inicio());
		assertThat(JsonPath.<List<String>>read(evs, BLOCO + ".principal.valorFormatado")).containsExactly("R$ 0");
		assertThat(JsonPath.<List<Map<String, Object>>>read(evs, BLOCO + ".detalhes[*]"))
			.extracting(d -> d.get("valorFormatado") + " " + d.get("rotulo"))
			.containsExactly("R$ 0 a pagar", "Não informado saldo hoje");
	}

	@Test
	void ca7_seedCom7ContasAReceber11APagarE1SaldoNaIml() throws Exception {
		String json = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/contas"));
		assertThat(JsonPath.<List<Object>>read(json, "$.receber")).hasSize(7);
		assertThat(JsonPath.<List<Object>>read(json, "$.pagar")).hasSize(11);
		assertThat((String) JsonPath.read(json, "$.resumo.saldo.data")).isEqualTo("2026-10-06");
		assertThat(JsonPath.<List<String>>read(json, "$.receber[*].cliente")).doesNotContainNull();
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

	static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	static List<Map<String, Object>> daSituacao(List<Map<String, Object>> contas, String situacao) {
		return contas.stream().filter(c -> situacao.equals(c.get("situacao"))).toList();
	}

	static BigDecimal numero(Object valor) {
		return new BigDecimal(String.valueOf(valor));
	}

}
