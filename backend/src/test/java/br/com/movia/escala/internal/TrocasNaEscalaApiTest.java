package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/** Trocar e afastar na escala (015b) com Postgres real e RLS: perfis (CA-7) e isolamento (CA-8). */
@AutoConfigureMockMvc
class TrocasNaEscalaApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	/** Uma empresa com o ônibus 1009 numa viagem programada de hoje, o 1007 livre e dois motoristas. */
	record Cenario(UUID empresa, UUID viagem, UUID onibus, UUID livre, UUID motorista, UUID folguista) {
	}

	static Cenario cenario(String nome) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID onibus = UUID.randomUUID();
		UUID livre = UUID.randomUUID();
		UUID motorista = UUID.randomUUID();
		UUID folguista = UUID.randomUUID();
		UUID viagem = UUID.randomUUID();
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
		for (Object[] v : new Object[][] { { onibus, "1009", "ISO1A09" }, { livre, "1007", "ISO1A07" } }) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
					    acessibilidade, ativo)
					values (?, ?, ?, ?, 'onibus', 'Modelo', 2023, 46, true, false, true)""", v[0], empresa, v[1], v[2]);
		}
		for (Object[] m : new Object[][] { { motorista, "Motorista " + nome, "00000000191", "00000000001" },
				{ folguista, "Folguista " + nome, "00000000272", "00000000002" } }) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
					values (?, ?, ?, ?, '31900001001', ?, 'D')""", m[0], empresa, m[1], m[2], m[3]);
		}
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, veiculo_id, motorista_id, passageiros_previstos)
				values (?, ?, ?, 31, ?, ?, ?, 'ida', 'programada',
				    (?::date + time '23:00') at time zone 'America/Sao_Paulo',
				    (?::date + time '23:40') at time zone 'America/Sao_Paulo', ?, ?, 40)""", viagem, empresa, hoje,
				contrato, linha, turno, hoje, hoje, onibus, motorista);
		return new Cenario(empresa, viagem, onibus, livre, motorista, folguista);
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		return entrarComo(mvc, empresa, perfil);
	}

	static ClienteDaApi entrarComo(MockMvc mvc, UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse trocar(ClienteDaApi api, UUID viagem, UUID veiculoAtual, UUID motoristaAtual,
			UUID veiculo, UUID motorista) throws Exception {
		return trocar(mvc, api, viagem, veiculoAtual, motoristaAtual, veiculo, motorista);
	}

	static MockHttpServletResponse trocar(MockMvc mvc, ClienteDaApi api, UUID viagem, UUID veiculoAtual,
			UUID motoristaAtual, UUID veiculo, UUID motorista) throws Exception {
		String corpo = "{\"viagens\":[{\"id\":\"%s\",\"veiculoAtual\":%s,\"motoristaAtual\":%s}],\"veiculo\":%s,\"motorista\":%s}"
			.formatted(viagem, json(veiculoAtual), json(motoristaAtual), json(veiculo), json(motorista));
		return mvc.perform(api.comSessao(post("/api/escala/trocas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	MockHttpServletResponse afastar(ClienteDaApi api, UUID motorista, UUID viagem) throws Exception {
		return mvc.perform(api.comSessao(post("/api/escala/afastamentos")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"motorista\":\"%s\",\"viagem\":\"%s\"}".formatted(motorista, viagem))).andReturn().getResponse();
	}

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	static String json(Object valor) {
		return valor == null ? "null" : "\"" + valor + "\"";
	}

	/** O veículo e o motorista da viagem e as linhas de alteração e de histórico da empresa, como o dono vê. */
	static Map<String, Object> estado(UUID empresa, UUID viagem) {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement("""
							select (select veiculo_id from movia.viagem where id = ?) as veiculo,
							       (select motorista_id from movia.viagem where id = ?) as motorista,
							       (select count(*) from movia.escala_alteracao) as alteracoes,
							       (select count(*) from movia.historico where entidade in ('viagem', 'motorista')) as historico""")) {
				contexto.setString(1, empresa.toString());
				contexto.execute();
				st.setObject(1, viagem);
				st.setObject(2, viagem);
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					Map<String, Object> estado = new java.util.HashMap<>();
					estado.put("veiculo", rs.getObject("veiculo", UUID.class));
					estado.put("motorista", rs.getObject("motorista", UUID.class));
					estado.put("alteracoes", rs.getLong("alteracoes"));
					estado.put("historico", rs.getLong("historico"));
					c.commit();
					return estado;
				}
			}
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	@Test
	void ca7_motoristaManutencaoClienteEAdministrativo403_trafegoTroca() throws Exception {
		Cenario a = cenario("Perfis");
		for (String perfil : List.of("motorista", "manutencao", "cliente", "administrativo")) {
			ClienteDaApi api = entrarComo(a.empresa(), perfil);
			assertThat(trocar(api, a.viagem(), a.onibus(), a.motorista(), a.livre(), null).getStatus()).as(perfil)
				.isEqualTo(403);
			assertThat(afastar(api, a.motorista(), a.viagem()).getStatus()).as(perfil).isEqualTo(403);
		}
		assertThat(estado(a.empresa(), a.viagem())).containsEntry("veiculo", a.onibus()).containsEntry("alteracoes", 0L);

		ClienteDaApi trafego = entrarComo(a.empresa(), "trafego");
		assertThat(trocar(trafego, a.viagem(), a.onibus(), a.motorista(), a.livre(), a.folguista()).getStatus())
			.isEqualTo(200);
		Map<String, Object> depois = estado(a.empresa(), a.viagem());
		assertThat(depois).containsEntry("veiculo", a.livre())
			.containsEntry("motorista", a.folguista())
			.containsEntry("alteracoes", 2L)
			.containsEntry("historico", 1L);
		String escala = corpo(chamar(trafego, "/api/escala"));
		assertThat(JsonPath.<Integer>read(escala, "$.naoEnviadas")).isEqualTo(1);
	}

	@Test
	void ca8_trafegoDeBNaoTrocaNemAfastaEmA_eNaoVeNadaDeA() throws Exception {
		Cenario a = cenario("Alfa Isolada");
		Cenario b = cenario("Beta");
		// A tem uma alteração não enviada, feita pelo tráfego de A.
		ClienteDaApi trafegoA = entrarComo(a.empresa(), "trafego");
		assertThat(trocar(trafegoA, a.viagem(), a.onibus(), a.motorista(), a.livre(), null).getStatus()).isEqualTo(200);
		Map<String, Object> deA = estado(a.empresa(), a.viagem());

		ClienteDaApi trafegoB = entrarComo(b.empresa(), "trafego");
		// Trocar a viagem de A, com o veículo de B.
		MockHttpServletResponse viagemDeA = trocar(trafegoB, a.viagem(), a.livre(), a.motorista(), b.livre(), null);
		assertThat(viagemDeA.getStatus()).isEqualTo(404);
		// Pôr o veículo ou o motorista de A na viagem de B.
		assertThat(trocar(trafegoB, b.viagem(), b.onibus(), b.motorista(), a.onibus(), null).getStatus())
			.isEqualTo(404);
		assertThat(trocar(trafegoB, b.viagem(), b.onibus(), b.motorista(), null, a.folguista()).getStatus())
			.isEqualTo(404);
		// Afastar o motorista de A.
		assertThat(afastar(trafegoB, a.motorista(), a.viagem()).getStatus()).isEqualTo(404);
		// Candidatos para a viagem de A: 404.
		assertThat(chamar(trafegoB, "/api/escala/candidatos?campo=veiculo&viagens=" + a.viagem()).getStatus())
			.isEqualTo(404);

		assertThat(estado(a.empresa(), a.viagem())).isEqualTo(deA);
		assertThat(estado(b.empresa(), b.viagem())).containsEntry("veiculo", b.onibus())
			.containsEntry("motorista", b.motorista())
			.containsEntry("alteracoes", 0L)
			.containsEntry("historico", 0L);

		String candidatos = corpo(
				chamar(trafegoB, "/api/escala/candidatos?campo=veiculo&viagens=" + b.viagem()));
		assertThat(JsonPath.<List<String>>read(candidatos, "$[*].id")).containsExactly(b.livre().toString());
		String motoristas = corpo(
				chamar(trafegoB, "/api/escala/candidatos?campo=motorista&viagens=" + b.viagem()));
		assertThat(JsonPath.<List<String>>read(motoristas, "$[*].id")).containsExactly(b.folguista().toString());

		String escalaDeB = corpo(chamar(trafegoB, "/api/escala"));
		assertThat(JsonPath.<Integer>read(escalaDeB, "$.naoEnviadas")).isZero();
		assertThat(JsonPath.<List<Boolean>>read(escalaDeB, "$.grupos[*].linhas[*].viagens[*].alterada"))
			.containsOnly(false);
		assertThat(JsonPath.<List<String>>read(escalaDeB, "$.livres.veiculos[*].id"))
			.doesNotContain(a.onibus().toString(), a.livre().toString());
		assertThat(JsonPath.<List<String>>read(escalaDeB, "$.livres.motoristas[*].id"))
			.doesNotContain(a.motorista().toString(), a.folguista().toString());
		assertThat(escalaDeB).doesNotContain("Alfa Isolada");
	}

}
