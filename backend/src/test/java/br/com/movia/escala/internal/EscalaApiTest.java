package br.com.movia.escala.internal;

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

/** Escala do dia (015a) com Postgres real e RLS: perfis (RN-8) e isolamento entre empresas. */
@AutoConfigureMockMvc
class EscalaApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	/**
	 * Uma empresa com um contrato, a linha 302, o ônibus 1009, um motorista em duas viagens de hoje que
	 * se sobrepõem (10:00–11:00 e 10:30–11:10) e outro de folga hoje.
	 */
	UUID cenario(String nome) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID onibus = UUID.randomUUID();
		UUID motorista = UUID.randomUUID();
		UUID deFolga = UUID.randomUUID();
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				cliente, empresa, "Cliente " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-2023-011', date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, '1º', time '06:00', time '15:00', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, '302', ?)", linha,
				empresa, contrato, "Linha " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, '1009', 'ISO1A09', 'onibus', 'Modelo', 2020, 44, true, false, true)""", onibus, empresa);
		for (Object[] m : new Object[][] { { motorista, "Motorista " + nome, "00000000191", "00000000001" },
				{ deFolga, "Folguista " + nome, "00000000272", "00000000002" } }) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
					values (?, ?, ?, ?, '31900001001', ?, 'D')""", m[0], empresa, m[1], m[2], m[3]);
		}
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ausencia_motorista (id, empresa_id, motorista_id, tipo, inicio, fim)
				values (?, ?, ?, 'folga', ?, ?)""", UUID.randomUUID(), empresa, deFolga, hoje, hoje);
		int numero = 1;
		for (String[] horario : new String[][] { { "10:00", "11:00" }, { "10:30", "11:10" } }) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
					    saida_prevista, chegada_prevista, veiculo_id, motorista_id)
					values (?, ?, ?, ?, ?, ?, ?, 'ida', 'programada',
					    (?::date + ?::time) at time zone 'America/Sao_Paulo',
					    (?::date + ?::time) at time zone 'America/Sao_Paulo', ?, ?)""",
					UUID.randomUUID(), empresa, hoje, numero++, contrato, linha, turno, hoje, horario[0], hoje,
					horario[1], onibus, motorista);
		}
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

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	@Test
	void ca5_trafegoEAdministrativoVeem_manutencaoClienteEMotoristaRecebem403() throws Exception {
		UUID empresa = cenario("Alfa");
		for (String perfil : List.of("trafego", "administrativo", "administrador", "diretor")) {
			String corpo = corpo(chamar(entrarComo(empresa, perfil), "/api/escala"));
			assertThat(JsonPath.<List<String>>read(corpo, "$.conflitos[*].tipo")).as(perfil)
				.containsExactly("SOBREPOSICAO");
		}
		for (String perfil : List.of("manutencao", "cliente", "motorista")) {
			assertThat(chamar(entrarComo(empresa, perfil), "/api/escala").getStatus()).as(perfil).isEqualTo(403);
		}
	}

	@Test
	void ca6_empresaBNaoVeConflitoViagemAusenciaNemNomeDeA_naEscalaENoInicio() throws Exception {
		UUID a = cenario("Alfa Isolada");
		UUID b = BancoComoDono.criarEmpresa(true);

		String deA = corpo(chamar(entrarComo(a, "diretor"), "/api/escala"));
		assertThat(JsonPath.<List<String>>read(deA, "$.conflitos[*].texto")).containsExactly(
				"Motorista Alfa Isolada e o ônibus 1009 estão em duas viagens ao mesmo tempo: 001 (10:00–11:00) e 002 (10:30–11:10).");
		assertThat(JsonPath.<List<String>>read(deA, "$.livres.foraHoje[*].nome")).containsExactly("Folguista Alfa Isolada");

		ClienteDaApi diretorB = entrarComo(b, "diretor");
		String deB = corpo(chamar(diretorB, "/api/escala"));
		assertThat(JsonPath.<List<Object>>read(deB, "$.conflitos")).isEmpty();
		assertThat(JsonPath.<List<Object>>read(deB, "$.grupos")).isEmpty();
		assertThat(JsonPath.<List<Object>>read(deB, "$.livres.veiculos")).isEmpty();
		assertThat(JsonPath.<List<Object>>read(deB, "$.livres.motoristas")).isEmpty();
		assertThat(JsonPath.<List<Object>>read(deB, "$.livres.foraHoje")).isEmpty();
		assertThat(JsonPath.<Integer>read(deB, "$.resumo.viagens")).isZero();
		assertThat(deB).doesNotContain("Alfa", "1009");

		String inicioDeB = corpo(diretorB.inicio());
		assertThat(JsonPath.<List<Object>>read(inicioDeB, "$.cartoes[0].itens[?(@.rota == '/escala')]")).isEmpty();
		assertThat(inicioDeB).doesNotContain("Alfa");
	}

}
