package br.com.movia.viagens.internal;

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

/**
 * O detalhe, as opções da nova e as sugestões do painel no design (demanda 032b) com Postgres real e RLS, em
 * empresas criadas no teste: isolamento (CA-17) e perfis (CA-16).
 */
@AutoConfigureMockMvc
class ViagensNoDesignApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	/** Uma empresa com cliente (e contato), contrato, linha 402, uma van, um motorista e a 001 de amanhã. */
	record Empresa(UUID id, UUID contrato, UUID linha, UUID onibus, UUID motorista, UUID viagem, String nome) {
	}

	Empresa empresa(String nome, String contato, int lugares, int ano, String cnh) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID onibus = UUID.randomUUID();
		UUID motorista = UUID.randomUUID();
		UUID viagem = UUID.randomUUID();
		LocalDate amanha = LocalDate.now(FUSO).plusDays(1);
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.cliente (id, empresa_id, nome, contato_nome) values (?, ?, ?, ?)", cliente, empresa,
				"Cliente " + nome, contato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, ?, date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, cliente, "CT-" + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, 'ADM', time '07:30', time '17:30', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome, duracao_min)
				values (?, ?, ?, ?, ?, 25)""", linha, empresa, contrato, "L" + nome, "Linha " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, ?, 'ISO1A18', 'van', 'Modelo', ?, ?, true, false, true)""", onibus, empresa, "P" + nome,
				ano, lugares);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
				values (?, ?, ?, '00000000191', '31900001001', '00000000001', ?)""", motorista, empresa,
				"Motorista " + nome, cnh);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, passageiros_previstos, veiculo_id, motorista_id)
				values (?, ?, ?, 1, ?, ?, ?, 'volta', 'programada', (?::date + time '18:05') at time zone 'America/Sao_Paulo',
				    (?::date + time '18:30') at time zone 'America/Sao_Paulo', 13, ?, ?)""",
				viagem, empresa, amanha, contrato, linha, turno, amanha, amanha, onibus, motorista);
		return new Empresa(empresa, contrato, linha, onibus, motorista, viagem, nome);
	}

	@Test
	void ca17_bNaoVeODetalheDeA_oDetalheDeBTemOsCadastrosDeB_eAsOpcoesESugestoesDeBNaoTrazemNadaDeA()
			throws Exception {
		Empresa a = empresa("A", "Contato A", 46, 2017, "E");
		Empresa b = empresa("B", "Contato B", 16, 2024, "D");
		ClienteDaApi diretorB = entrarComo(b.id(), "diretor");

		assertThat(chamar(diretorB, "/api/viagens/" + a.viagem()).getStatus()).isEqualTo(404);

		String d = corpo(chamar(diretorB, "/api/viagens/" + b.viagem()));
		assertThat((String) JsonPath.read(d, "$.complemento.contatoDoCliente")).isEqualTo("Contato B");
		assertThat((List<String>) JsonPath.read(d, "$.complemento.onibus[*].id")).containsExactly(b.onibus().toString());
		assertThat((Integer) JsonPath.read(d, "$.complemento.onibus[0].lugares")).isEqualTo(16);
		assertThat((Integer) JsonPath.read(d, "$.complemento.onibus[0].ano")).isEqualTo(2024);
		assertThat((String) JsonPath.read(d, "$.complemento.motorista.id")).isEqualTo(b.motorista().toString());
		assertThat((String) JsonPath.read(d, "$.complemento.motorista.cnh")).isEqualTo("D");

		String opcoes = corpo(chamar(diretorB, "/api/viagens/opcoes-da-nova"));
		assertThat((List<String>) JsonPath.read(opcoes, "$[*].id")).containsExactly(b.contrato().toString());
		assertThat((List<String>) JsonPath.read(opcoes, "$[*].linhas[*].id")).containsExactly(b.linha().toString());

		String amanha = LocalDate.now(FUSO).plusDays(1).toString();
		String sugestoes = "/api/viagens/sugestoes?data=" + amanha + "&saida=17:50&chegada=18:15&passageiros=12";
		String veiculos = corpo(chamar(diretorB, sugestoes + "&campo=veiculo"));
		assertThat((List<String>) JsonPath.read(veiculos, "$[*].id")).containsExactly(b.onibus().toString());
		assertThat((List<Integer>) JsonPath.read(veiculos, "$[*].lugares")).containsExactly(16);
		String motoristas = corpo(chamar(diretorB, sugestoes + "&campo=motorista"));
		assertThat((List<String>) JsonPath.read(motoristas, "$[*].id")).containsExactly(b.motorista().toString());
		assertThat((List<String>) JsonPath.read(motoristas, "$[*].cnh")).containsExactly("D");
	}

	@Test
	void ca16_manutencaoClienteEMotoristaRecebem403NoDetalheNasSugestoesENasOpcoes_eOAdministrativoSoNoDetalhe()
			throws Exception {
		Empresa a = empresa("Perfis", "Contato", 16, 2024, "D");
		String amanha = LocalDate.now(FUSO).plusDays(1).toString();
		String sugestoes = "/api/viagens/sugestoes?campo=veiculo&data=" + amanha + "&saida=17:50&chegada=18:15";
		for (String perfil : List.of("manutencao", "cliente", "motorista")) {
			ClienteDaApi api = entrarComo(a.id(), perfil);
			assertThat(chamar(api, "/api/viagens/" + a.viagem()).getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, sugestoes).getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, "/api/viagens/opcoes-da-nova").getStatus()).as(perfil).isEqualTo(403);
		}
		ClienteDaApi administrativo = entrarComo(a.id(), "administrativo");
		assertThat(chamar(administrativo, "/api/viagens/" + a.viagem()).getStatus()).isEqualTo(200);
		assertThat(chamar(administrativo, sugestoes).getStatus()).isEqualTo(403);
		assertThat(chamar(administrativo, "/api/viagens/opcoes-da-nova").getStatus()).isEqualTo(403);
	}

	// --- apoio ---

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

}
