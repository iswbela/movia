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

/** Rentabilidade por contrato (demanda 028), com Postgres real e RLS: perfis, isolamento e a receita lida. */
@AutoConfigureMockMvc
class RentabilidadeApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	record Cenario(UUID empresa, UUID contrato, UUID medicao, UUID custo) {
	}

	/**
	 * Uma empresa com um contrato, a medição do mês anterior (quando {@code receita} não é nula) e os custos
	 * estimados do mesmo mês: combustível 1.000,00, motoristas 2.000,00 (1 mot.), manutenção 300,00 e
	 * veículos 700,00 (custo total 4.000,00).
	 */
	Cenario cenario(String cliente, String numeroDoContrato, String receita) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID clienteId = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID custo = UUID.randomUUID();
		LocalDate competencia = LocalDate.now(FUSO).minusMonths(1).withDayOfMonth(1);
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				clienteId, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, ?, date '2023-01-01', date '2099-12-31', 'todos os dias', 10, 'fixo_mensal_por_veiculo')""",
				contrato, empresa, clienteId, numeroDoContrato);
		UUID medicao = null;
		if (receita != null) {
			medicao = UUID.randomUUID();
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.medicao (id, empresa_id, contrato_id, competencia, status, dias_operacao, km_em_linha,
					    viagens_previstas, viagens_realizadas, viagens_nao_realizadas, viagens_extras,
					    atrasos_acima_tolerancia, valor_total)
					values (?, ?, ?, ?, 'em_conferencia', 30, 1000, 100, 100, 0, 0, 0, ?::numeric)""", medicao, empresa,
					contrato, competencia, receita);
		}
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.rentabilidade_custo (id, empresa_id, contrato_id, competencia, combustivel, motoristas,
				    manutencao, veiculos, motoristas_alocados, km_estimado)
				values (?, ?, ?, ?, 1000.00, 2000.00, 300.00, 700.00, 1, 500)""", custo, empresa, contrato, competencia);
		return new Cenario(empresa, contrato, medicao, custo);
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
	void ca4_motoristaTrafegoManutencaoEClienteRecebem403_administradorDiretorEAdministrativoVeem() throws Exception {
		Cenario c = cenario("Cliente Perfis", "CT-9001", "5000.00");
		for (String perfil : List.of("motorista", "trafego", "manutencao", "cliente")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(chamar(api, "/api/rentabilidade").getStatus()).as(perfil).isEqualTo(403);
		}
		for (String perfil : List.of("administrador", "diretor", "administrativo")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(JsonPath.<List<String>>read(corpo(chamar(api, "/api/rentabilidade")), "$.contratos[*].contrato"))
				.as(perfil)
				.containsExactly("CT-9001");
		}
	}

	@Test
	void ca5_empresaBVeSoOContratoDeB_eOTotalSoSomaB() throws Exception {
		Cenario a = cenario("Cliente Exclusivo da Alfa", "CT-9101", "777777.00");
		Cenario b = cenario("Cliente da Beta", "CT-9202", "5000.00");
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");

		String json = corpo(chamar(diretorB, "/api/rentabilidade"));
		assertThat(JsonPath.<List<String>>read(json, "$.contratos[*].contratoId"))
			.containsExactly(b.contrato().toString());
		assertThat(JsonPath.<List<String>>read(json, "$.contratos[*].medicaoId"))
			.containsExactly(b.medicao().toString());
		assertThat(numero(JsonPath.read(json, "$.total.receita"))).isEqualByComparingTo("5000.00");
		assertThat(numero(JsonPath.read(json, "$.total.custoTotal"))).isEqualByComparingTo("4000.00");
		assertThat(numero(JsonPath.read(json, "$.total.margem"))).isEqualByComparingTo("1000.00");
		assertThat(numero(JsonPath.read(json, "$.total.margemPercentual"))).isEqualByComparingTo("20.0");
		assertThat((Integer) JsonPath.read(json, "$.total.motoristasAlocados")).isEqualTo(1);
		assertThat(json).doesNotContain("CT-9101", "Alfa", "777777", a.contrato().toString(), a.custo().toString());
	}

	@Test
	void hipotese_contratoComCustoESemMedicao_receitaEMargemNulas_eOTotalSemReceita() throws Exception {
		Cenario c = cenario("Cliente Sem Medição", "CT-9301", null);
		String json = corpo(chamar(entrarComo(c.empresa(), "diretor"), "/api/rentabilidade"));

		assertThat(JsonPath.<List<Object>>read(json, "$.contratos")).hasSize(1);
		assertThat((Object) JsonPath.read(json, "$.contratos[0].receita")).isNull();
		assertThat((Object) JsonPath.read(json, "$.contratos[0].medicaoId")).isNull();
		assertThat((Object) JsonPath.read(json, "$.contratos[0].margem")).isNull();
		assertThat((Object) JsonPath.read(json, "$.contratos[0].margemPercentual")).isNull();
		assertThat(numero(JsonPath.read(json, "$.contratos[0].custoTotal"))).isEqualByComparingTo("4000.00");
		assertThat((String) JsonPath.read(json, "$.contratos[0].cliente")).isEqualTo("Cliente Sem Medição");
		assertThat((Object) JsonPath.read(json, "$.total.receita")).isNull();
		assertThat((Object) JsonPath.read(json, "$.total.margem")).isNull();
	}

	@Test
	void mesSemCusto_listaVaziaSemTotal_eCompetenciaInvalidaDa400() throws Exception {
		Cenario c = cenario("Cliente Mês Vazio", "CT-9401", "5000.00");
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");
		String competencia = LocalDate.now(FUSO).minusMonths(1).toString().substring(0, 7);

		String vazio = corpo(chamar(diretor, "/api/rentabilidade?competencia=2001-01"));
		assertThat(JsonPath.<List<Object>>read(vazio, "$.contratos")).isEmpty();
		assertThat((Object) JsonPath.read(vazio, "$.total")).isNull();
		assertThat(JsonPath.<List<String>>read(vazio, "$.competencias")).containsExactly(competencia);
		assertThat(chamar(diretor, "/api/rentabilidade?competencia=setembro").getStatus()).isEqualTo(400);
	}

	@Test
	void rn3_percentualComUmaCasaMeiaParaCima() {
		assertThat(ServicoDeRentabilidade.percentual(new BigDecimal("-4123.00"), new BigDecimal("22320.00")))
			.isEqualByComparingTo("-18.5");
		assertThat(ServicoDeRentabilidade.percentual(new BigDecimal("30293.92"), new BigDecimal("410535.00")))
			.isEqualByComparingTo("7.4");
		assertThat(ServicoDeRentabilidade.percentual(BigDecimal.ZERO, new BigDecimal("26443.00")))
			.isEqualByComparingTo("0.0");
		assertThat(ServicoDeRentabilidade.percentual(BigDecimal.ONE, BigDecimal.ZERO)).isNull();
	}

}
