package br.com.movia.frota.internal;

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

/**
 * Demanda 037a, CA-16: os campos de leitura da lista de ônibus (situação do dia, linha padrão, viagem
 * em andamento, próximo vencimento) respeitam o isolamento entre empresas. A tem tudo; B, só um
 * ônibus com o mesmo prefixo.
 */
@AutoConfigureMockMvc
class ListaDeOnibusIsolamentoTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	record CenarioA(UUID empresa, UUID onibus, UUID segundo, UUID viagem, UUID linha, UUID cliente, UUID contrato) {
	}

	/**
	 * A: o 1001 na linha 777 (escala padrão) do contrato com idade máxima de 6 anos, em viagem de hoje em
	 * andamento e com o CRLV vencido; o 1002 com OS que impede rodar.
	 */
	CenarioA cenarioA() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		DocumentosDeTeste.criarCatalogo(empresa);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID onibus = UUID.randomUUID();
		UUID segundo = UUID.randomUUID();
		UUID motorista = UUID.randomUUID();
		UUID viagem = UUID.randomUUID();
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				cliente, empresa, "Cliente Secreto de A");
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo, idade_maxima_veiculo_anos)
				values (?, ?, ?, 'CT-A-001', date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo', 6)""", contrato, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, 'A', time '00:00', time '23:59', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, '777', 'Linha de A')",
				linha, empresa, contrato);
		for (Object[] v : new Object[][] { { onibus, "1001", "AAA1A01" }, { segundo, "1002", "AAA1A02" } }) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
					    acessibilidade, ativo)
					values (?, ?, ?, ?, 'onibus', 'Modelo', 2015, 44, true, false, true)""", v[0], empresa, v[1], v[2]);
		}
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
				values (?, ?, 'Motorista de A', '00000000191', '31900001001', '00000000001', 'D')""", motorista, empresa);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.escala_padrao (id, empresa_id, linha_id, turno_id, veiculo_id, motorista_id)
				values (?, ?, ?, ?, ?, ?)""", UUID.randomUUID(), empresa, linha, turno, onibus, motorista);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, veiculo_id, motorista_id)
				values (?, ?, ?, 7, ?, ?, ?, 'ida', 'em_andamento',
				    (?::date + time '00:01') at time zone 'America/Sao_Paulo',
				    (?::date + time '23:58') at time zone 'America/Sao_Paulo', ?, ?)""", viagem, empresa, hoje, contrato,
				linha, turno, hoje, hoje, onibus, motorista);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ordem_servico (id, empresa_id, numero, veiculo_id, tipo, status, origem, descricao,
				    oficina_tipo, responsavel, abertura, impede_rodar)
				values (?, ?, 901, ?, 'corretiva', 'em_diagnostico', 'tráfego', 'Pane de A', 'propria', 'Mecânico',
				    now() - interval '1 hour', true)""", UUID.randomUUID(), empresa, segundo);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)
				values (?, ?, 'veiculo', ?, ?, ?)""", UUID.randomUUID(), empresa, onibus,
				DocumentosDeTeste.idDoTipo(empresa, "veiculo", "CRLV"), hoje.minusDays(5));
		return new CenarioA(empresa, onibus, segundo, viagem, linha, cliente, contrato);
	}

	@Test
	void ca16_empresaBNaoVeSituacaoLinhaViagemNemVencimentoDeA() throws Exception {
		CenarioA a = cenarioA();
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID deB = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(b, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, '1001', 'BBB2B01', 'onibus', 'Modelo', 2015, 44, true, false, true)""", deB, b);

		// A vê o que é dela: parado pelo CRLV, na linha 777 e com o 1002 na oficina.
		String deA = corpo(listar(entrarComo(a.empresa(), "diretor")));
		assertThat(JsonPath.<List<String>>read(deA, "$[?(@.prefixo == '1001')].situacao")).containsExactly("parado");
		assertThat(JsonPath.<List<String>>read(deA, "$[?(@.prefixo == '1001')].linhaPadrao.codigo"))
			.containsExactly("777");
		assertThat(JsonPath.<List<String>>read(deA, "$[?(@.prefixo == '1001')].viagemEmAndamento.numero"))
			.containsExactly("007");
		assertThat(JsonPath.<List<String>>read(deA, "$[?(@.prefixo == '1002')].situacao")).containsExactly("oficina");

		String json = corpo(listar(entrarComo(b, "diretor")));
		List<Map<String, Object>> frota = JsonPath.read(json, "$");
		assertThat(frota).hasSize(1);
		Map<String, Object> o = frota.get(0);
		assertThat(o).containsEntry("id", deB.toString())
			.containsEntry("situacao", "pronto")
			.containsEntry("linhaPadrao", null)
			.containsEntry("viagemEmAndamento", null)
			.containsEntry("oficina", null)
			.containsEntry("problemaEmAberto", false);
		// Sem documento em B: no máximo um "sem data" do catálogo de B, nunca a validade de A.
		Map<?, ?> vencimento = (Map<?, ?>) o.get("proximoVencimento");
		assertThat(vencimento == null || vencimento.get("validade") == null).isTrue();
		assertThat(JsonPath.<Integer>read(json, "$[0].manutencao.consertosAbertos")).isZero();
		for (UUID deAId : List.of(a.empresa(), a.onibus(), a.segundo(), a.viagem(), a.linha(), a.cliente(),
				a.contrato())) {
			assertThat(json).doesNotContain(deAId.toString());
		}
		assertThat(json).doesNotContain("Cliente Secreto de A", "777", "V-", "OS-0901", "Motorista de A");
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse listar(ClienteDaApi api) throws Exception {
		return mvc.perform(api.comSessao(get("/api/onibus"))).andReturn().getResponse();
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
