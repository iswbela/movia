package br.com.movia.rentabilidade.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * Rentabilidade com premissas e gaveta do contrato (demanda 030c), com Postgres real e RLS: perfis,
 * isolamento e a empresa sem custos.
 */
@AutoConfigureMockMvc
class RentabilidadeApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	record Cenario(UUID empresa, UUID contrato, UUID medicao) {
	}

	/**
	 * Uma empresa com um contrato, a medição do mês anterior, os custos estimados do mesmo mês (combustível
	 * 1.000,00, motoristas 2.000,00 com 1 motorista, manutenção 300,00 e veículos 700,00), a frota (2 ônibus,
	 * 500 km) e as premissas de referência, com o preço do diesel em {@code diesel}.
	 */
	Cenario cenario(String cliente, String numeroDoContrato, String receita, String diesel) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID clienteId = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		LocalDate competencia = LocalDate.now(FUSO).minusMonths(1).withDayOfMonth(1);
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.cliente (id, empresa_id, nome, contato_nome) values (?, ?, ?, ?)", clienteId,
				empresa, cliente, "Contato de " + cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, objeto, vigencia_inicio, vigencia_fim,
				    dias_operacao, tolerancia_atraso_min, cobranca_modelo, valor_por_viagem)
				values (?, ?, ?, ?, ?, date '2023-01-01', date '2099-12-31', 'todos os dias', 10, 'por_viagem', 200)""",
				contrato, empresa, clienteId, numeroDoContrato, "Objeto de " + cliente);
		UUID medicao = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.medicao (id, empresa_id, contrato_id, competencia, status, dias_operacao, km_em_linha,
				    viagens_previstas, viagens_realizadas, viagens_nao_realizadas, viagens_extras,
				    atrasos_acima_tolerancia, valor_total)
				values (?, ?, ?, ?, 'rascunho', 30, 480, 100, 100, 0, 0, 0, ?::numeric)""", medicao, empresa, contrato,
				competencia, receita);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.rentabilidade_custo (id, empresa_id, contrato_id, competencia, combustivel, motoristas,
				    manutencao, veiculos, motoristas_alocados, km_estimado)
				values (?, ?, ?, ?, 1000.00, 2000.00, 300.00, 700.00, 1, 500)""", UUID.randomUUID(), empresa, contrato,
				competencia);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.rentabilidade_frota (id, empresa_id, contrato_id, competencia, tipo_veiculo,
				    quantidade, km)
				values (?, ?, ?, ?, 'onibus', 2, 500)""", UUID.randomUUID(), empresa, contrato, competencia);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.rentabilidade_premissa (id, empresa_id, competencia, diesel_litro, consumo_onibus,
				    consumo_micro, consumo_van, custo_motorista, manutencao_onibus, manutencao_micro, manutencao_van,
				    seguro_onibus, seguro_micro, seguro_van)
				values (?, ?, ?, ?::numeric, 2.5, 4, 7, 2000, 0.6, 0.5, 0.4, 350, 300, 250)""", UUID.randomUUID(),
				empresa, competencia, diesel);
		return new Cenario(empresa, contrato, medicao);
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	static BigDecimal numero(Object valor) {
		return new BigDecimal(String.valueOf(valor));
	}

	@Test
	void ca9_motoristaTrafegoManutencaoEClienteRecebem403NaRentabilidadeENaGaveta_osOutrosVeem() throws Exception {
		Cenario c = cenario("Cliente Perfis", "CT-9001", "5000.00", "6.00");
		String gaveta = "/api/rentabilidade/contratos/" + c.contrato();
		for (String perfil : List.of("motorista", "trafego", "manutencao", "cliente")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(chamar(api, "/api/rentabilidade").getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, gaveta).getStatus()).as(perfil).isEqualTo(403);
		}
		for (String perfil : List.of("administrador", "diretor", "administrativo")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(JsonPath.<List<String>>read(corpo(chamar(api, "/api/rentabilidade")), "$.contratos[*].numero"))
				.as(perfil)
				.containsExactly("CT-9001");
			assertThat((String) JsonPath.read(corpo(chamar(api, gaveta)), "$.numero")).as(perfil).isEqualTo("CT-9001");
		}
	}

	@Test
	void ca10_bVeSoOContratoDeBComAsPremissasDeB_eAGavetaDeUmContratoDeAResponde404() throws Exception {
		Cenario a = cenario("Cliente Exclusivo da Alfa", "CT-9101", "777777.00", "6.00");
		Cenario b = cenario("Cliente da Beta", "CT-9202", "5000.00", "7.10");
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");

		String json = corpo(chamar(diretorB, "/api/rentabilidade"));
		assertThat(JsonPath.<List<String>>read(json, "$.contratos[*].contratoId"))
			.containsExactly(b.contrato().toString());
		assertThat(JsonPath.<List<String>>read(json, "$.contratos[*].medicaoId"))
			.containsExactly(b.medicao().toString());
		assertThat(numero(JsonPath.read(json, "$.contratos[0].receita"))).isEqualByComparingTo("5000.00");
		assertThat(numero(JsonPath.read(json, "$.contratos[0].custos.combustivel"))).isEqualByComparingTo("1000.00");
		assertThat((Integer) JsonPath.read(json, "$.contratos[0].motoristasAlocados")).isEqualTo(1);
		assertThat(JsonPath.<List<String>>read(json, "$.contratos[0].frota[*].tipo")).containsExactly("onibus");
		assertThat(numero(JsonPath.read(json, "$.premissas.diesel"))).isEqualByComparingTo("7.10");
		assertThat(json).doesNotContain("CT-9101", "Alfa", "777777", a.contrato().toString());

		String gavetaB = corpo(chamar(diretorB, "/api/rentabilidade/contratos/" + b.contrato()));
		assertThat((String) JsonPath.read(gavetaB, "$.cliente")).isEqualTo("Cliente da Beta");
		assertThat((String) JsonPath.read(gavetaB, "$.medicao.id")).isEqualTo(b.medicao().toString());
		assertThat((Integer) JsonPath.read(gavetaB, "$.medicao.kmEmLinha")).isEqualTo(480);
		assertThat(chamar(diretorB, "/api/rentabilidade/contratos/" + a.contrato()).getStatus()).isEqualTo(404);
		assertThat(chamar(diretorB, "/api/rentabilidade/contratos/" + UUID.randomUUID()).getStatus()).isEqualTo(404);
	}

	@Test
	void ca11_empresaSemCustos_semCompetenciaSemPremissasESemContratos() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		String json = corpo(chamar(entrarComo(empresa, "diretor"), "/api/rentabilidade"));
		assertThat((Object) JsonPath.read(json, "$.competencia")).isNull();
		assertThat((Integer) JsonPath.read(json, "$.mesesComCusto")).isZero();
		assertThat((Object) JsonPath.read(json, "$.premissas")).isNull();
		assertThat(JsonPath.<List<Object>>read(json, "$.contratos")).isEmpty();
	}

	@Test
	void ca10_frotaEPremissasDeOutraEmpresaNaoSeGravamNemSeLeem() {
		Cenario a = cenario("Cliente Gravação Alfa", "CT-9501", "100.00", "6.00");
		UUID b = BancoComoDono.criarEmpresa(true);
		LocalDate competencia = LocalDate.now(FUSO).minusMonths(1).withDayOfMonth(1);
		// Na empresa B, gravar uma linha com o empresa_id de A falha (WITH CHECK do RLS).
		org.assertj.core.api.Assertions.assertThatThrownBy(() -> DocumentosDeTeste.executarNoContexto(b, """
				insert into movia.rentabilidade_frota (id, empresa_id, contrato_id, competencia, tipo_veiculo,
				    quantidade, km)
				values (?, ?, ?, ?, 'van', 1, 10)""", UUID.randomUUID(), a.empresa(), a.contrato(), competencia))
			.hasMessageContaining("row-level security");
		org.assertj.core.api.Assertions.assertThatThrownBy(() -> DocumentosDeTeste.executarNoContexto(b, """
				insert into movia.rentabilidade_premissa (id, empresa_id, competencia, diesel_litro, consumo_onibus,
				    consumo_micro, consumo_van, custo_motorista, manutencao_onibus, manutencao_micro, manutencao_van,
				    seguro_onibus, seguro_micro, seguro_van)
				values (?, ?, date '2001-01-01', 6, 2.5, 4, 7, 2000, 0.6, 0.5, 0.4, 350, 300, 250)""",
				UUID.randomUUID(), a.empresa()))
			.hasMessageContaining("row-level security");
	}

}
