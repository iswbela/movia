package br.com.movia.contratos.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.util.List;
import java.util.Map;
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

/** Clientes e contratos só para ver (demanda 014a), com Postgres real e RLS. */
@AutoConfigureMockMvc
class ContratosApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	record Cenario(UUID empresa, UUID contrato) {
	}

	/** Uma empresa com o CT-2024-007 da massa (Mineração Pedra Alta, 3 turnos). */
	Cenario cenario() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.cliente (id, empresa_id, nome, cnpj, cidade, contato_nome, contato_cargo,
				    contato_telefone, contato_email)
				values (?, ?, 'Mineração Pedra Alta', '23.456.789/0001-01', 'Itabirito/MG', 'Renata Duarte',
				    'Analista de Facilities', '(31) 90000-0101', 'renata.duarte@exemplo.com.br')""", cliente, empresa);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, objeto, vigencia_inicio, vigencia_fim,
				    dias_operacao, tolerancia_atraso_min, cobranca_modelo, valor_mensal_por_veiculo, valor_viagem_extra,
				    glosa_viagem_nao_realizada, glosa_atraso, reajuste_indice, reajuste_data_base, reajuste_proximo,
				    idade_maxima_veiculo_anos, tipo_veiculo_exigido, ar_condicionado_exigido, outras_exigencias)
				values (?, ?, ?, 'CT-2024-007', 'Transporte de funcionários', date '2024-03-01', date '2099-02-28',
				    'todos os dias', 10, 'fixo_mensal_por_veiculo', 58500.00, 890.00, 650.00, 150.00, 'IPCA', '01/03',
				    date '2027-03-01', 8, 'onibus', true, 'Cinto de segurança em todos os assentos
				Relatório mensal de pontualidade e ocupação')""", contrato, empresa, cliente);
		int ordem = 1;
		for (String[] t : List.of(new String[] { "A", "06:00", "14:00" }, new String[] { "B", "14:00", "22:00" },
				new String[] { "C", "22:00", "06:00" })) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
					values (?, ?, ?, ?, cast(? as time), cast(? as time), ?)""", UUID.randomUUID(), empresa, contrato,
					t[0], t[1], t[2], ordem++);
		}
		return new Cenario(empresa, contrato);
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

	@Test
	void ca1_listaComClienteTurnosDiasCobrancaVigenciaESituacao() throws Exception {
		Cenario c = cenario();
		String json = chamar(entrarComo(c.empresa(), "diretor"), "/api/contratos").getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$[*].numero")).containsExactly("CT-2024-007");
		assertThat((String) JsonPath.read(json, "$[0].cliente")).isEqualTo("Mineração Pedra Alta");
		assertThat((String) JsonPath.read(json, "$[0].cidade")).isEqualTo("Itabirito/MG");
		assertThat(JsonPath.<List<String>>read(json, "$[0].turnos[*].codigo")).containsExactly("A", "B", "C");
		assertThat((String) JsonPath.read(json, "$[0].turnos[2].inicio")).isEqualTo("22:00");
		assertThat((String) JsonPath.read(json, "$[0].cobrancaModelo")).isEqualTo("fixo_mensal_por_veiculo");
		assertThat((String) JsonPath.read(json, "$[0].situacao")).isEqualTo("VIGENTE");
	}

	@Test
	void ca2_fichaComClienteCobrancaReajusteExigenciasETurnos() throws Exception {
		Cenario c = cenario();
		String json = chamar(entrarComo(c.empresa(), "diretor"), "/api/contratos/" + c.contrato()).getContentAsString();
		assertThat((String) JsonPath.read(json, "$.cliente.contatoNome")).isEqualTo("Renata Duarte");
		assertThat((String) JsonPath.read(json, "$.cliente.cnpj")).isEqualTo("23.456.789/0001-01");
		assertThat((Double) JsonPath.read(json, "$.cobranca.valorMensalPorVeiculo")).isEqualTo(58500.0);
		assertThat((Double) JsonPath.read(json, "$.cobranca.glosaAtraso")).isEqualTo(150.0);
		assertThat((String) JsonPath.read(json, "$.reajuste.indice")).isEqualTo("IPCA");
		// 014c RN-13: o próximo reajuste é calculado na leitura (a primeira data-base 01/03 depois de hoje).
		assertThat((String) JsonPath.read(json, "$.reajuste.proximo")).isEqualTo(Formatos
			.proximoReajuste("01/03", java.time.LocalDate.of(2024, 3, 1),
					java.time.LocalDate.now(ServicoDeContratos.FUSO))
			.toString());
		assertThat((Integer) JsonPath.read(json, "$.exigencias.idadeMaximaVeiculoAnos")).isEqualTo(8);
		assertThat(JsonPath.<List<String>>read(json, "$.exigencias.outras")).containsExactly(
				"Cinto de segurança em todos os assentos", "Relatório mensal de pontualidade e ocupação");
		assertThat((Integer) JsonPath.read(json, "$.toleranciaAtrasoMin")).isEqualTo(10);
		assertThat(JsonPath.<List<String>>read(json, "$.turnos[*].codigo")).containsExactly("A", "B", "C");
	}

	@Test
	void ca3_traficoNaoRecebeOsValoresDeCobrancaGlosaEReajuste() throws Exception {
		Cenario c = cenario();
		String json = chamar(entrarComo(c.empresa(), "trafego"), "/api/contratos/" + c.contrato()).getContentAsString();
		Map<String, Object> contrato = JsonPath.read(json, "$");
		assertThat(contrato.get("cobranca")).isNull();
		assertThat(contrato.get("reajuste")).isNull();
		assertThat(json).doesNotContain("58500", "650", "IPCA");
		assertThat((Integer) JsonPath.read(json, "$.toleranciaAtrasoMin")).isEqualTo(10);
		assertThat(JsonPath.<List<String>>read(json, "$.turnos[*].codigo")).hasSize(3);
	}

	@Test
	void ca4_manutencaoClienteEMotoristaRecebem403() throws Exception {
		Cenario c = cenario();
		for (String perfil : List.of("manutencao", "cliente", "motorista")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(chamar(api, "/api/contratos").getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, "/api/contratos/" + c.contrato()).getStatus()).as(perfil).isEqualTo(403);
		}
	}

	@Test
	void ca5_outraEmpresaNaoVeOContrato() throws Exception {
		Cenario a = cenario();
		Cenario b = cenario();
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");
		assertThat(chamar(diretorB, "/api/contratos/" + a.contrato()).getStatus()).isEqualTo(404);
		assertThat(JsonPath.<List<String>>read(chamar(diretorB, "/api/contratos").getContentAsString(), "$[*].id"))
			.containsExactly(b.contrato().toString());
	}

}
