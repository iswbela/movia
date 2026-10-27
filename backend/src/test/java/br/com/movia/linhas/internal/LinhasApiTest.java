package br.com.movia.linhas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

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

/** Linhas, pontos e escala padrão só para ver (demanda 014b), com Postgres real e RLS. */
@AutoConfigureMockMvc
class LinhasApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	record Cenario(UUID empresa, UUID contrato, UUID linha) {
	}

	/**
	 * Uma empresa com o CT-2024-007, os turnos A e B, a linha 101 com 2 pontos e a escala dos dois turnos: o A
	 * com o 1001 e o Ademir, o B sem ônibus nem motorista. Com a 014d, os turnos da linha são os da escala
	 * padrão (não mais todos os do contrato), por isso o B também entra na escala.
	 */
	Cenario cenario() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turnoA = UUID.randomUUID();
		UUID turnoB = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID veiculo = UUID.randomUUID();
		UUID motorista = UUID.randomUUID();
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
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome, km_por_viagem, duracao_min)
				values (?, ?, ?, '101', 'Contagem (Eldorado) → Mina Pedra Alta', 62, 75)""", linha, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ponto_embarque (id, empresa_id, linha_id, ordem, nome, minutos_antes_chegada)
				values (?, ?, ?, 2, 'Av. João César de Oliveira', 60), (?, ?, ?, 1, 'Praça do Eldorado', 75)""",
				UUID.randomUUID(), empresa, linha, UUID.randomUUID(), empresa, linha);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, '1001', 'GWK4R35', 'onibus', 'Volkswagen 17.230 OD', 2019, 44, true, false, true)""",
				veiculo, empresa);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
				values (?, ?, 'Ademir Pereira', '00000000191', '31900001001', '00000000001', 'D')""", motorista, empresa);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.escala_padrao (id, empresa_id, linha_id, turno_id, veiculo_id, motorista_id)
				values (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, null, null)""", UUID.randomUUID(), empresa, linha, turnoA, veiculo,
				motorista, UUID.randomUUID(), empresa, linha, turnoB);
		return new Cenario(empresa, contrato, linha);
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
	void ca1_listaComContratoClienteTurnosPontosKmEDuracao() throws Exception {
		Cenario c = cenario();
		String json = chamar(entrarComo(c.empresa(), "diretor"), "/api/linhas").getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$[*].codigo")).containsExactly("101");
		assertThat((String) JsonPath.read(json, "$[0].contrato")).isEqualTo("CT-2024-007");
		assertThat((String) JsonPath.read(json, "$[0].cliente")).isEqualTo("Mineração Pedra Alta");
		assertThat(JsonPath.<List<String>>read(json, "$[0].turnos")).containsExactly("A", "B");
		assertThat((Integer) JsonPath.read(json, "$[0].pontos")).isEqualTo(2);
		assertThat((Double) JsonPath.read(json, "$[0].kmPorViagem")).isEqualTo(62.0);
		assertThat((Integer) JsonPath.read(json, "$[0].duracaoMin")).isEqualTo(75);
	}

	@Test
	void ca2_fichaComPontosEmOrdemEEscalaPadraoPorTurno() throws Exception {
		Cenario c = cenario();
		String json = chamar(entrarComo(c.empresa(), "trafego"), "/api/linhas/" + c.linha()).getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$.pontos[*].nome")).containsExactly("Praça do Eldorado",
				"Av. João César de Oliveira");
		assertThat((Integer) JsonPath.read(json, "$.pontos[0].minutosAntesDaChegada")).isEqualTo(75);
		assertThat(JsonPath.<List<String>>read(json, "$.escalaPadrao[*].turno")).containsExactly("A", "B");
		assertThat((String) JsonPath.read(json, "$.escalaPadrao[0].inicio")).isEqualTo("06:00");
		assertThat((String) JsonPath.read(json, "$.escalaPadrao[0].veiculo")).isEqualTo("1001");
		assertThat((String) JsonPath.read(json, "$.escalaPadrao[0].motorista")).isEqualTo("Ademir Pereira");
		assertThat((Object) JsonPath.read(json, "$.escalaPadrao[1].veiculo")).isNull();
	}

	@Test
	void ca3_linhasDoContrato() throws Exception {
		Cenario c = cenario();
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");
		assertThat(JsonPath.<List<String>>read(
				chamar(diretor, "/api/linhas?contrato=" + c.contrato()).getContentAsString(), "$[*].codigo"))
			.containsExactly("101");
		assertThat(JsonPath.<List<String>>read(
				chamar(diretor, "/api/linhas?contrato=" + UUID.randomUUID()).getContentAsString(), "$[*].codigo"))
			.isEmpty();
	}

	@Test
	void ca4_manutencaoClienteEMotoristaRecebem403() throws Exception {
		Cenario c = cenario();
		for (String perfil : List.of("manutencao", "cliente", "motorista")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(chamar(api, "/api/linhas").getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, "/api/linhas/" + c.linha()).getStatus()).as(perfil).isEqualTo(403);
		}
	}

	@Test
	void ca5_outraEmpresaNaoVeALinha() throws Exception {
		Cenario a = cenario();
		Cenario b = cenario();
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");
		assertThat(chamar(diretorB, "/api/linhas/" + a.linha()).getStatus()).isEqualTo(404);
		assertThat(JsonPath.<List<String>>read(chamar(diretorB, "/api/linhas").getContentAsString(), "$[*].id"))
			.containsExactly(b.linha().toString());
	}

}
