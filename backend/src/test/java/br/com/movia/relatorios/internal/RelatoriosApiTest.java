package br.com.movia.relatorios.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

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

/** Relatórios (demanda 029), com Postgres real e RLS: perfis e isolamento. */
@AutoConfigureMockMvc
class RelatoriosApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	record Cenario(UUID empresa, UUID viagem, UUID ocorrencia) {
	}

	/**
	 * Uma empresa com um cliente, um contrato (tolerância de 10 min), uma linha, uma viagem regular concluída
	 * com 25 min de atraso no mês anterior e uma ocorrência nessa viagem.
	 */
	Cenario cenario(String cliente, String numeroDoContrato, String numeroDaOcorrencia) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID clienteId = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID viagem = UUID.randomUUID();
		UUID ocorrencia = UUID.randomUUID();
		LocalDate dia = LocalDate.now(FUSO).minusMonths(1).withDayOfMonth(8);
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
		return new Cenario(empresa, viagem, ocorrencia);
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

}
