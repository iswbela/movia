package br.com.movia.financeiro.internal;

import static br.com.movia.financeiro.internal.FinanceiroComOSeedTest.corpo;
import static br.com.movia.financeiro.internal.FinanceiroComOSeedTest.numero;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.contas.ContasDaEmpresa;
import br.com.movia.medicoes.MedicoesDaEmpresa;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/** Financeiro numa tela só (demanda 030a), com Postgres real e RLS: perfis, isolamento e a RN-5. */
@AutoConfigureMockMvc
class FinanceiroApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	/**
	 * Uma empresa com um cliente (com contato), um contrato, uma conta a receber vencida, uma a pagar e uma
	 * medição do mês anterior em rascunho.
	 */
	UUID empresa(String cliente, String numeroDaConta, String valor) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID clienteId = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.cliente (id, empresa_id, nome, contato_nome) values (?, ?, ?, ?)", clienteId,
				empresa, cliente, "Contato de " + cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, ?, date '2023-01-01', date '2099-12-31', 'todos os dias', 10, 'fixo_mensal_por_veiculo')""",
				contrato, empresa, clienteId, "CT-" + cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.conta_receber (id, empresa_id, numero, cliente_id, descricao, valor, vencimento)
				values (?, ?, ?, ?, ?, ?::numeric, ?)""", UUID.randomUUID(), empresa, numeroDaConta, clienteId,
				"NF de " + cliente, valor, hoje.minusDays(3));
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.conta_pagar (id, empresa_id, numero, descricao, categoria, valor, vencimento)
				values (?, ?, ?, ?, ?, ?::numeric, ?)""", UUID.randomUUID(), empresa, "CP-" + numeroDaConta,
				"Fornecedor de " + cliente, "Categoria de " + cliente, valor, hoje.plusDays(1));
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.medicao (id, empresa_id, contrato_id, competencia, status, dias_operacao, km_em_linha,
				    viagens_previstas, viagens_realizadas, viagens_nao_realizadas, viagens_extras, atrasos_acima_tolerancia,
				    valor_total)
				values (?, ?, ?, ?, 'rascunho', 30, 1000, 100, 100, 0, 0, 0, ?::numeric)""", UUID.randomUUID(), empresa,
				contrato, YearMonth.from(hoje).minusMonths(1).atDay(1), valor);
		return empresa;
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api) throws Exception {
		return mvc.perform(api.comSessao(get("/api/financeiro"))).andReturn().getResponse();
	}

	@Test
	void ca10_motoristaTrafegoManutencaoEClienteRecebem403_administradorDiretorEAdministrativoVeem() throws Exception {
		UUID empresa = empresa("Cliente Perfis", "CR-1", "1000.00");
		for (String perfil : List.of("motorista", "trafego", "manutencao", "cliente")) {
			assertThat(chamar(entrarComo(empresa, perfil)).getStatus()).as(perfil).isEqualTo(403);
		}
		for (String perfil : List.of("administrador", "diretor", "administrativo")) {
			String json = corpo(chamar(entrarComo(empresa, perfil)));
			assertThat(JsonPath.<List<String>>read(json, "$.clientes[*].nome")).as(perfil)
				.containsExactly("Cliente Perfis");
		}
	}

	@Test
	void ca11_empresaBVeSoAsSuasContasClientesContratosEMedicoes() throws Exception {
		empresa("Alfa Exclusiva", "CR-7001", "777777.00");
		UUID b = empresa("Beta", "CR-8001", "1234.50");

		String json = corpo(chamar(entrarComo(b, "diretor")));
		assertThat(JsonPath.<List<String>>read(json, "$.contas[*].numero")).containsExactlyInAnyOrder("CR-8001",
				"CP-CR-8001");
		assertThat(JsonPath.<List<String>>read(json, "$.contas[*].descricao")).containsExactlyInAnyOrder("NF de Beta",
				"Fornecedor de Beta");
		assertThat(JsonPath.<List<String>>read(json, "$.clientes[*].nome")).containsExactly("Beta");
		assertThat(JsonPath.<List<String>>read(json, "$.contratos[*].numero")).containsExactly("CT-Beta");
		assertThat(JsonPath.<List<String>>read(json, "$.medicoesNaoEnviadas[*].contrato")).containsExactly("CT-Beta");
		// RN-5: o cliente com um só contrato dá o contrato à conta sem medição ligada.
		assertThat(JsonPath.<List<String>>read(json, "$.contas[?(@.numero == 'CR-8001')].contrato"))
			.containsExactly("CT-Beta");
		assertThat(json).doesNotContain("Alfa", "CR-7001", "777777");
	}

	MockHttpServletResponse caixa(ClienteDaApi api) throws Exception {
		return mvc.perform(api.comSessao(get("/api/financeiro/caixa"))).andReturn().getResponse();
	}

	void saldo(UUID empresa, String valor) {
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.saldo_bancario (id, empresa_id, data, valor) values (?, ?, ?, ?::numeric)",
				UUID.randomUUID(), empresa, LocalDate.now(FUSO), valor);
	}

	@Test
	void caixa_ca10_motoristaTrafegoManutencaoEClienteRecebem403() throws Exception {
		UUID empresa = empresa("Cliente Caixa", "CR-2", "1000.00");
		saldo(empresa, "5000.00");
		for (String perfil : List.of("motorista", "trafego", "manutencao", "cliente")) {
			assertThat(caixa(entrarComo(empresa, perfil)).getStatus()).as(perfil).isEqualTo(403);
		}
		for (String perfil : List.of("administrador", "diretor", "administrativo")) {
			assertThat(caixa(entrarComo(empresa, perfil)).getStatus()).as(perfil).isEqualTo(200);
		}
	}

	@Test
	void caixa_ca10_oCaixaDeBParteDoSaldoDeBESoTiraAContaDeB() throws Exception {
		UUID a = empresa("Alfa Caixa", "CR-7101", "777777.00");
		saldo(a, "900000.00");
		UUID b = empresa("Beta Caixa", "CR-8101", "1234.50");
		saldo(b, "1000.00");

		String json = corpo(caixa(entrarComo(b, "diretor")));
		assertThat(numero(JsonPath.read(json, "$.saldoHoje"))).isEqualByComparingTo("1000.00");
		assertThat(JsonPath.<List<String>>read(json, "$.dias[*].lancamentos[*].numero"))
			.containsExactly("CP-CR-8101");
		assertThat(numero(JsonPath.read(json, "$.dias[30].saldo"))).isEqualByComparingTo("-234.50");
		// A simulação é a conta a receber vencida de B.
		assertThat((String) JsonPath.read(json, "$.simulacao.conta.numero")).isEqualTo("CR-8101");
		assertThat(json).doesNotContain("Alfa", "CR-7101", "777777", "900000");
	}

	@Test
	void rn5_contratoDaMedicaoLigada_senaoODoClienteComUmSo_senaoNenhum() {
		UUID cliente = UUID.randomUUID();
		UUID outro = UUID.randomUUID();
		UUID medicao = UUID.randomUUID();
		Map<UUID, List<ServicoDoFinanceiro.Contrato>> porCliente = Map.of(cliente,
				List.of(new ServicoDoFinanceiro.Contrato(UUID.randomUUID(), "CT-1", cliente)), outro,
				List.of(new ServicoDoFinanceiro.Contrato(UUID.randomUUID(), "CT-2", outro),
						new ServicoDoFinanceiro.Contrato(UUID.randomUUID(), "CT-3", outro)));
		Map<UUID, MedicoesDaEmpresa.Resumo> medicoes = Map.of(medicao, new MedicoesDaEmpresa.Resumo(medicao,
				"2026-09", UUID.randomUUID(), "CT-9", "Cliente", 0, 0, 0, 0, 0, null, null, BigDecimal.ONE, "faturada",
				"NF 1"));

		assertThat(ServicoDoFinanceiro.conta(receber(outro, medicao), medicoes, porCliente))
			.extracting(ServicoDoFinanceiro.Conta::contrato, ServicoDoFinanceiro.Conta::competenciaDaMedicao)
			.containsExactly("CT-9", "2026-09");
		assertThat(ServicoDoFinanceiro.conta(receber(cliente, null), medicoes, porCliente).contrato()).isEqualTo("CT-1");
		assertThat(ServicoDoFinanceiro.conta(receber(outro, null), medicoes, porCliente).contrato()).isNull();
		ServicoDoFinanceiro.Conta pagar = ServicoDoFinanceiro.conta(new ContasDaEmpresa.Conta(UUID.randomUUID(),
				ContasDaEmpresa.Tipo.PAGAR, "CP-1", "Diesel", "Combustível", null, null, BigDecimal.TEN,
				LocalDate.of(2026, 10, 8), null), medicoes, porCliente);
		assertThat(pagar.contrato()).isNull();
		assertThat(pagar.categoria()).isEqualTo("Combustível");
		assertThat(pagar.tipo()).isEqualTo("pagar");
	}

	private static ContasDaEmpresa.Conta receber(UUID cliente, UUID medicao) {
		return new ContasDaEmpresa.Conta(UUID.randomUUID(), ContasDaEmpresa.Tipo.RECEBER, "CR-1", "NF 1", null, cliente,
				medicao, BigDecimal.TEN, LocalDate.of(2026, 10, 10), null);
	}

}
