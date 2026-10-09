package br.com.movia.contas.internal;

import static br.com.movia.contas.internal.ContasComOSeedTest.corpo;
import static br.com.movia.contas.internal.ContasComOSeedTest.daSituacao;
import static br.com.movia.contas.internal.ContasComOSeedTest.numero;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;

/** Demanda 027, CA-3: o seed aplicado com D = 07/10/2026 e o relógio no mesmo dia. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(ContasComOSeedNoDia7Test.ComRelogio.class)
class ContasComOSeedNoDia7Test {

	static final LocalDate DIA_7 = LocalDate.of(2026, 10, 7);

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(Instant.parse("2026-10-07T09:40:00Z"), ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_contas_seed_dia7", DIA_7);
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca3_comDNoDia7ANf1282ContinuaVencidaHa6DiasAFolhaVenceAmanhaEOsTotaisNaoMudam() throws Exception {
		ClienteDaApi diretor = new ClienteDaApi(mvc);
		assertThat(diretor.entrar("diretor.lessa@exemplo.com.br", BancoComOSeed.SENHA_DO_SEED, false).getStatus())
			.isEqualTo(200);
		String json = corpo(mvc.perform(diretor.comSessao(get("/api/contas"))).andReturn().getResponse());

		assertThat((String) JsonPath.read(json, "$.hoje")).isEqualTo("2026-10-07");
		List<Map<String, Object>> atraso = daSituacao(JsonPath.read(json, "$.receber"), "em_atraso");
		// 6 dias antes de D: "vencida há 6 dias".
		assertThat(atraso).extracting(c -> c.get("numero") + " " + c.get("vencimento"))
			.containsExactly("CR-1282 2026-10-01");
		Map<String, Object> folha = daSituacao(JsonPath.read(json, "$.pagar"), "a_vencer").getFirst();
		// D + 1: "vence amanhã".
		assertThat(folha).containsEntry("numero", "CP-0901").containsEntry("vencimento", "2026-10-08");

		assertThat(numero(JsonPath.read(json, "$.resumo.aReceber"))).isEqualByComparingTo("410618.00");
		assertThat(numero(JsonPath.read(json, "$.resumo.emAtraso"))).isEqualByComparingTo("24200.00");
		assertThat(numero(JsonPath.read(json, "$.resumo.aPagar"))).isEqualByComparingTo("303230.00");
		assertThat(numero(JsonPath.read(json, "$.resumo.saldo.valor"))).isEqualByComparingTo("248400.00");
		assertThat(numero(JsonPath.read(json, "$.resumo.saldoPrevisto"))).isEqualByComparingTo("355788.00");
	}

}
