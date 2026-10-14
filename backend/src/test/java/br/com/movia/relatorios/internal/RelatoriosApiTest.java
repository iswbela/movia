package br.com.movia.relatorios.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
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

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/** Relatórios (demanda 029), com Postgres real e RLS: perfis e isolamento. */
@AutoConfigureMockMvc
class RelatoriosApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	record Cenario(UUID empresa, UUID viagem, UUID ocorrencia, UUID contrato) {
	}

	/**
	 * Uma empresa com um cliente, um contrato (tolerância de 10 min), uma linha, uma viagem regular concluída
	 * com 25 min de atraso no mês anterior e uma ocorrência nessa viagem.
	 */
	Cenario cenario(String cliente, String numeroDoContrato, String numeroDaOcorrencia) {
		return cenario(cliente, numeroDoContrato, numeroDaOcorrencia, 8);
	}

	/** O mesmo cenário, com a viagem no dia {@code diaDoMes} do mês anterior. */
	Cenario cenario(String cliente, String numeroDoContrato, String numeroDaOcorrencia, int diaDoMes) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID clienteId = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID viagem = UUID.randomUUID();
		UUID ocorrencia = UUID.randomUUID();
		LocalDate dia = LocalDate.now(FUSO).minusMonths(1).withDayOfMonth(diaDoMes);
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				clienteId, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, ?, date '2023-01-01', date '2099-12-31', 'todos os dias', 10, 'fixo_mensal_por_veiculo')""",
				contrato, empresa, clienteId, numeroDoContrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, 'A', time '06:00', time '15:00', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, '101', 'Linha de teste')""",
				linha, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, tipo, status,
				    atraso_min, motivo)
				values (?, ?, ?, 10, ?, ?, ?, 'ida', 'regular', 'concluida', 25, 'Trânsito intenso')""", viagem, empresa,
				dia, contrato, linha, turno);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ocorrencia (id, empresa_id, numero, data_hora, tipo, gravidade, status, descricao,
				    viagem_id, registrada_por)
				values (?, ?, ?, (?::date + time '08:00') at time zone 'America/Sao_Paulo', 'atraso', 'media', 'aberta',
				    'Atraso na ida', ?, 'tráfego')""", ocorrencia, empresa, numeroDaOcorrencia, dia, viagem);
		return new Cenario(empresa, viagem, ocorrencia, contrato);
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

	@Test
	void ca5_quatroPerfisVeem_manutencaoMotoristaEClienteRecebem403() throws Exception {
		Cenario c = cenario("Cliente Perfis", "CT-9001", "OC-9001");
		for (String perfil : List.of("manutencao", "motorista", "cliente")) {
			assertThat(chamar(entrarComo(c.empresa(), perfil), "/api/relatorios").getStatus()).as(perfil)
				.isEqualTo(403);
		}
		for (String perfil : List.of("administrador", "diretor", "administrativo", "trafego")) {
			String json = corpo(chamar(entrarComo(c.empresa(), perfil), "/api/relatorios"));
			assertThat(JsonPath.<List<String>>read(json, "$.clientes[*].cliente")).as(perfil)
				.containsExactly("Cliente Perfis");
		}
	}

	@Test
	void ca5_mesInvalidoDa400() throws Exception {
		Cenario c = cenario("Cliente Mês", "CT-9002", "OC-9002");
		assertThat(chamar(entrarComo(c.empresa(), "diretor"), "/api/relatorios?mes=setembro").getStatus())
			.isEqualTo(400);
	}

	@Test
	void ca6_empresaBVeSoOClienteDela_com1AtrasoE1Ocorrencia() throws Exception {
		Cenario a = cenario("Cliente Exclusivo da Alfa", "CT-9101", "OC-9101");
		Cenario b = cenario("Cliente da Beta", "CT-9202", "OC-9202");
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");

		String json = corpo(chamar(diretorB, "/api/relatorios"));
		assertThat(JsonPath.<List<String>>read(json, "$.clientes[*].cliente")).containsExactly("Cliente da Beta");
		assertThat(JsonPath.<List<Integer>>read(json, "$.clientes[*].totais.atrasos")).containsExactly(1);
		assertThat(JsonPath.<List<String>>read(json, "$.clientes[0].ocorrencias[*].numero"))
			.containsExactly("OC-9202");
		assertThat(JsonPath.<List<String>>read(json, "$.clientes[0].falhas[*].viagemId"))
			.containsExactly(b.viagem().toString());
		assertThat((Integer) JsonPath.read(json, "$.resumo.atrasos")).isEqualTo(1);
		assertThat(JsonPath.<List<Object>>read(json, "$.semCliente")).isEmpty();
		assertThat(json).doesNotContain("Alfa", "CT-9101", "OC-9101", a.viagem().toString(),
				a.ocorrencia().toString());
	}

	/**
	 * Demanda 039, CA-8: além do cenário da 029, um veículo na viagem, a medição e os custos estimados do mês
	 * em cada empresa, com a viagem de cada uma num dia diferente.
	 */
	@Test
	void d039_ca8_empresaBVeSoOsDiasOVeiculoEOContratoDela() throws Exception {
		Cenario a = cenario("Cliente Exclusivo da Alfa", "CT-9301", "OC-9301", 8);
		Cenario b = cenario("Cliente da Beta", "CT-9402", "OC-9402", 12);
		String contratoA = comVeiculoMedicaoECusto(a, "A01");
		String contratoB = comVeiculoMedicaoECusto(b, "B02");
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");
		String mes = LocalDate.now(FUSO).minusMonths(1).toString().substring(0, 7);

		String json = corpo(chamar(diretorB, "/api/relatorios?mes=" + mes));
		List<Map<String, Object>> comViagem = JsonPath.read(json, "$.dias[?(@.previstas > 0)]");
		assertThat(comViagem).singleElement().satisfies(d -> {
			assertThat(d.get("data")).isEqualTo(mes + "-12");
			assertThat(d.get("realizadas")).isEqualTo(1);
		});
		assertThat((Integer) JsonPath.read(json, "$.veiculos")).isEqualTo(1);
		assertThat(json).doesNotContain("Alfa", "CT-9301", a.viagem().toString());

		String medicoes = corpo(chamar(diretorB, "/api/medicoes?competencia=" + mes));
		assertThat(JsonPath.<List<String>>read(medicoes, "$.medicoes[*].contratoId")).containsExactly(contratoB);
		String rentabilidade = corpo(chamar(diretorB, "/api/rentabilidade?competencia=" + mes));
		assertThat(JsonPath.<List<String>>read(rentabilidade, "$.contratos[*].contratoId")).containsExactly(contratoB);
		assertThat(medicoes + rentabilidade).doesNotContain(contratoA, "Alfa", "CT-9301");
	}

	/** Põe um veículo na viagem do cenário e grava a medição e os custos do mês. Devolve o id do contrato. */
	String comVeiculoMedicaoECusto(Cenario c, String placaFinal) {
		UUID veiculo = UUID.randomUUID();
		LocalDate competencia = LocalDate.now(FUSO).minusMonths(1).withDayOfMonth(1);
		DocumentosDeTeste.executarNoContexto(c.empresa(), """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, '1001', ?, 'onibus', 'Modelo', 2020, 44, true, false, true)""", veiculo, c.empresa(),
				"ISO1" + placaFinal);
		DocumentosDeTeste.executarNoContexto(c.empresa(), "update movia.viagem set veiculo_id = ? where id = ?",
				veiculo, c.viagem());
		UUID contrato = c.contrato();
		DocumentosDeTeste.executarNoContexto(c.empresa(), """
				insert into movia.medicao (id, empresa_id, contrato_id, competencia, status, dias_operacao, km_em_linha,
				    viagens_previstas, viagens_realizadas, viagens_nao_realizadas, viagens_extras,
				    atrasos_acima_tolerancia, valor_total)
				values (?, ?, ?, ?, 'rascunho', 30, 480, 1, 1, 0, 0, 1, 1000.00)""", UUID.randomUUID(), c.empresa(),
				contrato, competencia);
		DocumentosDeTeste.executarNoContexto(c.empresa(), """
				insert into movia.rentabilidade_custo (id, empresa_id, contrato_id, competencia, combustivel, motoristas,
				    manutencao, veiculos, motoristas_alocados, km_estimado)
				values (?, ?, ?, ?, 100.00, 200.00, 30.00, 70.00, 1, 50)""", UUID.randomUUID(), c.empresa(), contrato,
				competencia);
		return contrato.toString();
	}

}
