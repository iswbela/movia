package br.com.movia.contas.internal;

import static br.com.movia.contas.internal.ContasComOSeedTest.corpo;
import static br.com.movia.contas.internal.ContasComOSeedTest.numero;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.math.BigDecimal;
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

/** Contas só para ver (demanda 027), com Postgres real e RLS: perfis e isolamento. */
@AutoConfigureMockMvc
class ContasApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	/** Uma empresa com um cliente, uma conta a receber, uma a pagar e o saldo de hoje. */
	UUID empresa(String cliente, String receber, String pagar, String saldo) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID clienteId = UUID.randomUUID();
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				clienteId, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-1', date '2023-01-01', date '2099-12-31', 'todos os dias', 10, 'fixo_mensal_por_veiculo')""",
				UUID.randomUUID(), empresa, clienteId);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.conta_receber (id, empresa_id, numero, cliente_id, descricao, valor, vencimento)
				values (?, ?, 'CR-1', ?, ?, ?::numeric, ?)""", UUID.randomUUID(), empresa, clienteId, "NF de " + cliente,
				receber, hoje.plusDays(5));
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.conta_pagar (id, empresa_id, numero, descricao, categoria, valor, vencimento)
				values (?, ?, 'CP-1', ?, 'Frota', ?::numeric, ?)""", UUID.randomUUID(), empresa, "Fornecedor de " + cliente,
				pagar, hoje.plusDays(3));
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.saldo_bancario (id, empresa_id, data, valor) values (?, ?, ?, ?::numeric)""",
				UUID.randomUUID(), empresa, hoje, saldo);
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
		return mvc.perform(api.comSessao(get("/api/contas"))).andReturn().getResponse();
	}

	@Test
	void ca4_motoristaTrafegoManutencaoEClienteRecebem403_administradorDiretorEAdministrativoVeem() throws Exception {
		UUID empresa = empresa("Cliente Perfis", "1000.00", "500.00", "100.00");
		for (String perfil : List.of("motorista", "trafego", "manutencao", "cliente")) {
			assertThat(chamar(entrarComo(empresa, perfil)).getStatus()).as(perfil).isEqualTo(403);
		}
		for (String perfil : List.of("administrador", "diretor", "administrativo")) {
			String json = corpo(chamar(entrarComo(empresa, perfil)));
			assertThat(JsonPath.<List<String>>read(json, "$.receber[*].cliente")).as(perfil)
				.containsExactly("Cliente Perfis");
		}
	}

	@Test
	void ca5_empresaBVeSoAsSuasContas_eOResumoEOCartaoDoInicioSoSomamAsDeB() throws Exception {
		empresa("Cliente Exclusivo da Alfa", "777777.00", "55555.00", "999999.00");
		UUID b = empresa("Cliente da Beta", "1234.50", "200.00", "1000.00");
		ClienteDaApi diretorB = entrarComo(b, "diretor");

		String json = corpo(chamar(diretorB));
		assertThat(JsonPath.<List<String>>read(json, "$.receber[*].descricao")).containsExactly("NF de Cliente da Beta");
		assertThat(JsonPath.<List<String>>read(json, "$.pagar[*].descricao"))
			.containsExactly("Fornecedor de Cliente da Beta");
		assertThat(numero(JsonPath.read(json, "$.resumo.aReceber"))).isEqualByComparingTo("1234.50");
		assertThat(numero(JsonPath.read(json, "$.resumo.aPagar"))).isEqualByComparingTo("200.00");
		assertThat(numero(JsonPath.read(json, "$.resumo.saldo.valor"))).isEqualByComparingTo("1000.00");
		assertThat(numero(JsonPath.read(json, "$.resumo.saldoPrevisto"))).isEqualByComparingTo("2034.50");
		assertThat(json).doesNotContain("Alfa", "777777", "55555", "999999");

		String inicio = corpo(diretorB.inicio());
		String bloco = "$.cartoes[*].blocos[?(@.chave == 'contas')]";
		assertThat(JsonPath.<List<String>>read(inicio, bloco + ".principal.valorFormatado"))
			.containsExactly("R$ 1.235");
		assertThat(JsonPath.<List<String>>read(inicio, bloco + ".detalhes[*].valorFormatado"))
			.containsExactly("R$ 200", "R$ 1.000", "R$ 2.035");
		assertThat(inicio).doesNotContain("777.777", "999.999");
	}

	@Test
	void rn2_situacaoCalculada_rn3_saldoPrevistoSemOEmAtraso() {
		LocalDate hoje = LocalDate.of(2026, 10, 6);
		assertThat(ServicoDeContas.situacao(hoje.minusDays(1), null, hoje)).isEqualTo("em_atraso");
		assertThat(ServicoDeContas.situacao(hoje, null, hoje)).isEqualTo("a_vencer");
		assertThat(ServicoDeContas.situacao(hoje.minusDays(9), hoje.minusDays(9), hoje)).isEqualTo("quitada");
		assertThat(ContasNoInicio.reais(new BigDecimal("-1500"))).isEqualTo("-R$ 1.500");
		assertThat(ContasNoInicio.reais(new BigDecimal("410617.60"))).isEqualTo("R$ 410.618");

		List<ServicoDeContas.Conta> receber = List.of(conta("100", "em_atraso"), conta("1000", "a_vencer"),
				conta("5000", "quitada"));
		List<ServicoDeContas.Conta> pagar = List.of(conta("300", "a_vencer"), conta("70", "em_atraso"));
		ServicoDeContas.Resumo r = ServicoDeContas.resumo(receber, pagar,
				new ServicoDeContas.Saldo(hoje, new BigDecimal("50"), null));
		assertThat(r.aReceber()).isEqualByComparingTo("1000");
		assertThat(r.emAtraso()).isEqualByComparingTo("100");
		assertThat(r.aPagar()).isEqualByComparingTo("300");
		assertThat(r.saldoPrevisto()).isEqualByComparingTo("750");
		assertThat(ServicoDeContas.resumo(receber, pagar, null).saldoPrevisto()).isNull();
	}

	private static ServicoDeContas.Conta conta(String valor, String situacao) {
		return new ServicoDeContas.Conta(UUID.randomUUID(), "N", LocalDate.of(2026, 10, 6), null, "d", null,
				new BigDecimal(valor), null, situacao);
	}

}
