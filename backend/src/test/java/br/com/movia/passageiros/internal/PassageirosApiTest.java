package br.com.movia.passageiros.internal;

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

/** Passageiros da linha, por turno, só para ver (demanda 022), com Postgres real e RLS. */
@AutoConfigureMockMvc
class PassageirosApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	record Cenario(UUID empresa, UUID contrato, UUID linha, UUID linhaVazia) {
	}

	/**
	 * Uma empresa com o CT-2024-007 e os turnos A e B, a linha 101 com 2 pontos e 3 passageiros (um deles
	 * inativo) e a linha 102 sem passageiros.
	 */
	Cenario cenario() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turnoA = UUID.randomUUID();
		UUID turnoB = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID linhaVazia = UUID.randomUUID();
		UUID ponto1 = UUID.randomUUID();
		UUID ponto2 = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.cliente (id, empresa_id, nome) values (?, ?, 'Mineração Pedra Alta')", cliente, empresa);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-2024-007', date '2024-03-01', date '2099-02-28', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, 'A', time '06:00', time '14:00', 1), (?, ?, ?, 'B', time '14:00', time '22:00', 2)""",
				turnoA, empresa, contrato, turnoB, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome)
				values (?, ?, ?, '101', 'Contagem (Eldorado) → Mina Pedra Alta'),
				       (?, ?, ?, '102', 'BH (Barreiro) → Mina Pedra Alta')""",
				linha, empresa, contrato, linhaVazia, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ponto_embarque (id, empresa_id, linha_id, ordem, nome, minutos_antes_chegada)
				values (?, ?, ?, 1, 'Praça do Eldorado', 75), (?, ?, ?, 2, 'Av. João César de Oliveira', 60)""",
				ponto1, empresa, linha, ponto2, empresa, linha);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.passageiro (id, empresa_id, cliente_id, linha_id, turno_id, ponto_id, nome, matricula, ativo)
				values (?, ?, ?, ?, ?, ?, 'Sabrina Rezende', '33225', true),
				       (?, ?, ?, ?, ?, ?, 'Ana Lima', '10001', true),
				       (?, ?, ?, ?, ?, ?, 'Bruno Costa', '10002', false)""",
				UUID.randomUUID(), empresa, cliente, linha, turnoB, ponto1,
				UUID.randomUUID(), empresa, cliente, linha, turnoA, ponto2,
				UUID.randomUUID(), empresa, cliente, linha, turnoA, ponto1);
		return new Cenario(empresa, contrato, linha, linhaVazia);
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
	void ca1_passageirosDaLinhaPorTurnoENomeComMatriculaEPonto() throws Exception {
		Cenario c = cenario();
		String json = chamar(entrarComo(c.empresa(), "trafego"), "/api/passageiros?linha=" + c.linha())
			.getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$[*].nome")).containsExactly("Ana Lima", "Sabrina Rezende");
		assertThat(JsonPath.<List<String>>read(json, "$[*].turno")).containsExactly("A", "B");
		assertThat((String) JsonPath.read(json, "$[0].matricula")).isEqualTo("10001");
		assertThat((Integer) JsonPath.read(json, "$[0].pontoOrdem")).isEqualTo(2);
		assertThat((String) JsonPath.read(json, "$[0].ponto")).isEqualTo("Av. João César de Oliveira");
	}

	@Test
	void rn2_soNomeMatriculaTurnoEPonto() throws Exception {
		Cenario c = cenario();
		String json = chamar(entrarComo(c.empresa(), "diretor"), "/api/passageiros?linha=" + c.linha())
			.getContentAsString();
		assertThat(JsonPath.<Map<String, Object>>read(json, "$[0]").keySet())
			.containsExactlyInAnyOrder("id", "nome", "matricula", "turno", "pontoOrdem", "ponto");
	}

	@Test
	void ca3_contagemPorLinhaETurnoDoContrato() throws Exception {
		Cenario c = cenario();
		String json = chamar(entrarComo(c.empresa(), "diretor"), "/api/passageiros/contagem?contrato=" + c.contrato())
			.getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$[*].codigo")).containsExactly("101", "102");
		assertThat(JsonPath.<List<String>>read(json, "$[0].turnos[*].turno")).containsExactly("A", "B");
		assertThat(JsonPath.<List<Integer>>read(json, "$[0].turnos[*].total")).containsExactly(1, 1);
		assertThat((Integer) JsonPath.read(json, "$[0].total")).isEqualTo(2);
		assertThat((Integer) JsonPath.read(json, "$[1].total")).isZero();
	}

	@Test
	void ca4_manutencaoClienteEMotoristaRecebem403() throws Exception {
		Cenario c = cenario();
		for (String perfil : List.of("manutencao", "cliente", "motorista")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(chamar(api, "/api/passageiros?linha=" + c.linha()).getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, "/api/passageiros/contagem?contrato=" + c.contrato()).getStatus()).as(perfil)
				.isEqualTo(403);
		}
	}

	@Test
	void ca5_outraEmpresaNaoVeOsPassageiros() throws Exception {
		Cenario a = cenario();
		Cenario b = cenario();
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");
		assertThat(JsonPath.<List<Object>>read(
				chamar(diretorB, "/api/passageiros?linha=" + a.linha()).getContentAsString(), "$")).isEmpty();
		assertThat(JsonPath.<List<Object>>read(
				chamar(diretorB, "/api/passageiros/contagem?contrato=" + a.contrato()).getContentAsString(), "$"))
			.isEmpty();
		assertThat(JsonPath.<List<String>>read(
				chamar(diretorB, "/api/passageiros/contagem?contrato=" + b.contrato()).getContentAsString(),
				"$[*].linhaId"))
			.containsExactly(b.linha().toString(), b.linhaVazia().toString());
	}

}
