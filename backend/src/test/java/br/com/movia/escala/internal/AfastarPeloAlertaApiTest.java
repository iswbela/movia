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
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * CA-11 da 044 (isolamento), com Postgres real e RLS: as empresas A e B, criadas no teste, cada uma com um motorista
 * de exame toxicológico vencido dirigindo a viagem 012 (06:05–06:50) e escalado na 042 (21:05), e um folguista.
 * Relógio fixo às 06:40 de hoje. O tráfego de B não vê nem mexe no afastamento de A.
 */
@AutoConfigureMockMvc
@Import(AfastarPeloAlertaApiTest.ComRelogio.class)
class AfastarPeloAlertaApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	static final LocalDate HOJE = LocalDate.now(FUSO);

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(HOJE.atTime(LocalTime.of(6, 40)).atZone(FUSO).toInstant(), FUSO);
		}

	}

	record Cenario(UUID empresa, UUID motorista, UUID folguista, UUID emAndamento, UUID programada, UUID onibus) {
	}

	@Autowired
	MockMvc mvc;

	static Cenario cenario(String nome) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID onibus = UUID.randomUUID();
		UUID motorista = UUID.randomUUID();
		UUID folguista = UUID.randomUUID();
		UUID emAndamento = UUID.randomUUID();
		UUID programada = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				cliente, empresa, "Cliente " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-2023-044', date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, 'C', time '05:00', time '23:00', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, '103', ?)", linha,
				empresa, contrato, "Linha " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, '1003', 'ISO4A03', 'onibus', 'Modelo', 2023, 46, true, false, true)""", onibus, empresa);
		for (Object[] m : new Object[][] { { motorista, "Motorista " + nome, "00000000191", "00000000001" },
				{ folguista, "Folguista " + nome, "00000000272", "00000000002" } }) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
					values (?, ?, ?, ?, '31900001001', ?, 'D')""", m[0], empresa, m[1], m[2], m[3]);
		}
		UUID exame = DocumentosDeTeste.criarTipo(empresa, "Exame toxicológico", "motorista", true, true, 1);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)
				values (?, ?, 'motorista', ?, ?, ?)""", UUID.randomUUID(), empresa, motorista, exame, HOJE.minusDays(1));
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)
				values (?, ?, 'motorista', ?, ?, ?)""", UUID.randomUUID(), empresa, folguista, exame, HOJE.plusYears(1));
		for (Object[] v : new Object[][] { { emAndamento, 12, "em_andamento", "06:05", "06:50" },
				{ programada, 42, "programada", "21:05", "21:50" } }) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
					    saida_prevista, chegada_prevista, veiculo_id, motorista_id, passageiros_previstos)
					values (?, ?, ?, ?, ?, ?, ?, 'ida', ?,
					    (?::date + ?::time) at time zone 'America/Sao_Paulo',
					    (?::date + ?::time) at time zone 'America/Sao_Paulo', ?, ?, 40)""", v[0], empresa, HOJE, v[1],
					contrato, linha, turno, v[2], HOJE, v[3], HOJE, v[4], onibus, motorista);
		}
		return new Cenario(empresa, motorista, folguista, emAndamento, programada, onibus);
	}

	static ClienteDaApi entrarComo(MockMvc mvc, UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	/** O pedido que o modal manda para o cenário: a 012 em andamento e a 042 com o folguista. */
	static String pedido(Cenario c, UUID viagem, UUID substituto) {
		return """
				{"emAndamento": "%s", "viagens": [{"id": "%s", "veiculoAtual": "%s", "motoristaAtual": "%s",
				  "substituto": "%s"}]}""".formatted(c.emAndamento(), viagem, c.onibus(), c.motorista(), substituto);
	}

	static MockHttpServletResponse postar(MockMvc mvc, ClienteDaApi api, String url, String corpo) throws Exception {
		return mvc.perform(api.comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	/** O motorista da 042, as alterações da escala e o histórico de viagens e motoristas, como o dono vê. */
	static Map<String, Object> estado(Cenario c) {
		try (Connection con = BancoComoDono.conectar()) {
			con.setAutoCommit(false);
			try (PreparedStatement contexto = con.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = con.prepareStatement("""
							select (select motorista_id from movia.viagem where id = ?) as motorista,
							       (select count(*) from movia.escala_alteracao) as alteracoes,
							       (select count(*) from movia.historico where entidade in ('viagem', 'motorista')) as historico""")) {
				contexto.setString(1, c.empresa().toString());
				contexto.execute();
				st.setObject(1, c.programada());
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					Map<String, Object> estado = new HashMap<>();
					estado.put("motorista", rs.getObject("motorista", UUID.class));
					estado.put("alteracoes", rs.getLong("alteracoes"));
					estado.put("historico", rs.getLong("historico"));
					con.commit();
					return estado;
				}
			}
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	@Test
	void ca11_oTrafegoDeBNaoVeNemMexeNoAfastamentoDeA() throws Exception {
		Cenario a = cenario("Alfa Isolada");
		Cenario b = cenario("Beta");
		ClienteDaApi trafegoA = entrarComo(mvc, a.empresa(), "trafego");
		ClienteDaApi trafegoB = entrarComo(mvc, b.empresa(), "trafego");
		String rotaA = AfastarPeloAlertaComOSeedTest.rota(a.motorista().toString());
		String rotaB = AfastarPeloAlertaComOSeedTest.rota(b.motorista().toString());

		// A situação em A, para comparar.
		String deA = corpo(chamar(trafegoA, "/api/escala/afastar-pelo-alerta?motoristas=" + a.motorista()));
		assertThat(JsonPath.<String>read(deA, "$[0].contexto"))
			.isEqualTo("Dirigindo agora na linha 103, chega às 06:50 · escalado de novo às 21:05");

		// B: a situação, a prévia e a confirmação com o motorista de A; a confirmação com a viagem de A.
		assertThat(JsonPath.<List<Object>>read(
				corpo(chamar(trafegoB, "/api/escala/afastar-pelo-alerta?motoristas=" + a.motorista())), "$"))
			.isEmpty();
		assertThat(chamar(trafegoB, rotaA).getStatus()).isEqualTo(404);
		assertThat(postar(mvc, trafegoB, rotaA, pedido(a, a.programada(), a.folguista())).getStatus()).isEqualTo(404);
		assertThat(postar(mvc, trafegoB, rotaB, pedido(b, a.programada(), b.folguista())).getStatus()).isEqualTo(404);
		// O substituto de A na viagem de B.
		assertThat(postar(mvc, trafegoB, rotaB, pedido(b, b.programada(), a.folguista())).getStatus()).isEqualTo(404);
		assertThat(estado(b)).containsEntry("motorista", b.motorista()).containsEntry("alteracoes", 0L);

		// A afasta; B tenta desfazer com as ações de A.
		MockHttpServletResponse feito = postar(mvc, trafegoA, rotaA, pedido(a, a.programada(), a.folguista()));
		String acoes = AfastarPeloAlertaComOSeedTest.desfazer(JsonPath.read(corpo(feito), "$"));
		Map<String, Object> depoisDeA = estado(a);
		assertThat(depoisDeA).containsEntry("motorista", a.folguista()).containsEntry("alteracoes", 2L);
		assertThat(postar(mvc, trafegoB, rotaA + "/desfazer", acoes).getStatus()).isEqualTo(404);
		assertThat(postar(mvc, trafegoB, rotaB + "/desfazer", acoes).getStatus()).isEqualTo(404);
		assertThat(estado(a)).isEqualTo(depoisDeA);
		assertThat(estado(b)).containsEntry("motorista", b.motorista()).containsEntry("alteracoes", 0L);

		// Alertas de B não mostra nada de A; a situação de B é só a dele.
		assertThat(corpo(chamar(trafegoB, "/api/alertas"))).doesNotContain("Alfa Isolada");
		String deB = corpo(chamar(trafegoB,
				"/api/escala/afastar-pelo-alerta?motoristas=" + a.motorista() + "," + b.motorista()));
		assertThat(JsonPath.<List<String>>read(deB, "$[*].motoristaId")).containsExactly(b.motorista().toString());
		assertThat(JsonPath.<List<Boolean>>read(deB, "$[*].afastado")).containsExactly(false);
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
