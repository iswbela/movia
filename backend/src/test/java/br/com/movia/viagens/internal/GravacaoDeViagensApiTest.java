package br.com.movia.viagens.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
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

/**
 * Ações nas viagens (demanda 018b) com Postgres real e RLS, em empresas criadas no teste: isolamento
 * entre empresas (CA-15) e os perfis sem acesso, com um motorista (CA-14).
 */
@AutoConfigureMockMvc
class GravacaoDeViagensApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	/** Uma empresa com a viagem 001 Programada hoje e a 002 Concluída ontem. */
	record Empresa(UUID id, UUID programada, UUID concluida) {
	}

	Empresa empresa(String cliente) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID clienteId = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID programada = UUID.randomUUID();
		UUID concluida = UUID.randomUUID();
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				clienteId, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-2023-011', date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, clienteId);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, '1º', time '06:00', time '15:00', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, '302', 'Contagem → Ferrovale')""",
				linha, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista)
				values (?, ?, ?, 1, ?, ?, ?, 'ida', 'programada', (?::date + time '17:40') at time zone 'America/Sao_Paulo')""",
				programada, empresa, hoje, contrato, linha, turno, hoje);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, saida_real, chegada_real, passageiros_embarcados, km_inicial, km_final)
				values (?, ?, ?, 2, ?, ?, ?, 'ida', 'concluida', (?::date + time '05:10') at time zone 'America/Sao_Paulo',
				    (?::date + time '05:12') at time zone 'America/Sao_Paulo',
				    (?::date + time '05:50') at time zone 'America/Sao_Paulo', 30, 1000, 1022)""",
				concluida, empresa, hoje.minusDays(1), contrato, linha, turno, hoje.minusDays(1), hoje.minusDays(1),
				hoje.minusDays(1));
		return new Empresa(empresa, programada, concluida);
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse acao(ClienteDaApi api, UUID id, String acao, String json) throws Exception {
		var pedido = api.comSessao(post("/api/viagens/" + id + "/" + acao)).with(csrf());
		if (json != null) {
			pedido = pedido.contentType(MediaType.APPLICATION_JSON).content(json);
		}
		return mvc.perform(pedido).andReturn().getResponse();
	}

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	@Test
	void ca15_diretorDeBRecebe404EmTodasAsRotasComAsViagensDeA_eNadaMudaNemNoHistorico() throws Exception {
		Empresa a = empresa("Metalúrgica Ferrovale");
		Empresa b = empresa("Atlas Log");
		ClienteDaApi diretorB = entrarComo(b.id(), "diretor");

		for (UUID viagemDeA : List.of(a.programada(), a.concluida())) {
			assertThat(acao(diretorB, viagemDeA, "cancelar", "{\"motivo\":\"Cliente cancelou\"}").getStatus())
				.isEqualTo(404);
			assertThat(acao(diretorB, viagemDeA, "desfazer-cancelamento", null).getStatus()).isEqualTo(404);
			assertThat(acao(diretorB, viagemDeA, "nao-realizada", "{\"motivo\":\"Motorista faltou\"}").getStatus())
				.isEqualTo(404);
			assertThat(acao(diretorB, viagemDeA, "excluir", "{\"motivo\":\"Lançada em duplicidade\"}").getStatus())
				.isEqualTo(404);
			assertThat(chamar(diretorB, "/api/viagens/" + viagemDeA + "/historico").getStatus()).isEqualTo(404);
			assertThat(chamar(diretorB, "/api/viagens/" + viagemDeA + "/aviso-de-medicao").getStatus()).isEqualTo(404);
		}

		assertThat(estado(a.id(), a.programada())).containsEntry("status", "programada").containsEntry("excluida", false);
		assertThat(estado(a.id(), a.concluida())).containsEntry("status", "concluida").containsEntry("excluida", false);
		assertThat(linhasNoHistorico(a.id())).isZero();
		assertThat(linhasNoHistorico(b.id())).isZero();

		// O histórico de uma viagem de B só traz entradas de B.
		assertThat(acao(diretorB, b.programada(), "cancelar", "{\"motivo\":\"Feriado\"}").getStatus()).isEqualTo(200);
		String historicoB = chamar(diretorB, "/api/viagens/" + b.programada() + "/historico")
			.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<List<String>>read(historicoB, "$[*].motivo")).containsExactly("Feriado");
		assertThat(linhasNoHistorico(b.id())).isEqualTo(1);
		assertThat(linhasNoHistorico(a.id())).isZero();
		ClienteDaApi diretorA = entrarComo(a.id(), "diretor");
		assertThat(JsonPath.<List<Object>>read(
				chamar(diretorA, "/api/viagens/" + a.programada() + "/historico").getContentAsString(StandardCharsets.UTF_8),
				"$")).isEmpty();
	}

	@Test
	void ca14_manutencaoClienteEMotoristaRecebem403EmTodasAsAcoesENoHistorico_eNadaMuda() throws Exception {
		Empresa a = empresa("Metalúrgica Ferrovale");
		for (String perfil : List.of("manutencao", "cliente", "motorista", "administrativo")) {
			ClienteDaApi api = entrarComo(a.id(), perfil);
			assertThat(acao(api, a.programada(), "cancelar", "{\"motivo\":\"Cliente cancelou\"}").getStatus()).as(perfil)
				.isEqualTo(403);
			assertThat(acao(api, a.programada(), "desfazer-cancelamento", null).getStatus()).as(perfil).isEqualTo(403);
			assertThat(acao(api, a.programada(), "nao-realizada", "{\"motivo\":\"Motorista faltou\"}").getStatus())
				.as(perfil)
				.isEqualTo(403);
			assertThat(acao(api, a.concluida(), "excluir", "{\"motivo\":\"Lançada em duplicidade\"}").getStatus())
				.as(perfil)
				.isEqualTo(403);
			if (!"administrativo".equals(perfil)) {
				assertThat(chamar(api, "/api/viagens/" + a.programada() + "/historico").getStatus()).as(perfil)
					.isEqualTo(403);
			}
		}
		assertThat(estado(a.id(), a.programada())).containsEntry("status", "programada").containsEntry("excluida", false);
		assertThat(estado(a.id(), a.concluida())).containsEntry("status", "concluida").containsEntry("excluida", false);
		assertThat(linhasNoHistorico(a.id())).isZero();
	}

	@Test
	void rn6_rn10_concluidaNaoRealizadaLimpaOsDadosReais_eExcluidaSaiDasListasMasAbreComAMarca() throws Exception {
		Empresa a = empresa("Metalúrgica Ferrovale");
		ClienteDaApi diretor = entrarComo(a.id(), "diretor");

		assertThat(acao(diretor, a.concluida(), "nao-realizada", "{\"motivo\":\"Ônibus não saiu\"}").getStatus())
			.isEqualTo(200);
		String historico = chamar(diretor, "/api/viagens/" + a.concluida() + "/historico")
			.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<List<String>>read(historico, "$[0].alteracoes[*].campo")).containsExactly("status",
				"motivo", "saidaReal", "chegadaReal", "passageirosEmbarcados", "kmInicial", "kmFinal");
		assertThat(JsonPath.<List<String>>read(historico, "$[0].alteracoes[*].antes")).containsExactly("concluida",
				null, "05:12", "05:50", "30", "1000", "1022");

		assertThat(acao(diretor, a.concluida(), "excluir", "{\"motivo\":\"Lançada em duplicidade\"}").getStatus())
			.isEqualTo(200);
		assertThat(JsonPath.<List<String>>read(
				chamar(diretor, "/api/viagens?aba=aconteceram").getContentAsString(StandardCharsets.UTF_8), "$[*].id"))
			.doesNotContain(a.concluida().toString());
		String detalhe = chamar(diretor, "/api/viagens/" + a.concluida()).getContentAsString(StandardCharsets.UTF_8);
		assertThat((String) JsonPath.read(detalhe, "$.exclusao.motivo")).isEqualTo("Lançada em duplicidade");
		assertThat(estado(a.id(), a.concluida())).containsEntry("excluida", true);
	}

	// --- apoio: leitura direta com o papel dono, no contexto da empresa (o RLS continua valendo) ---

	private static Map<String, Object> estado(UUID empresa, UUID viagem) throws Exception {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			contexto(c, empresa);
			try (PreparedStatement st = c.prepareStatement(
					"select status, excluida_em is not null as excluida from movia.viagem where id = ?")) {
				st.setObject(1, viagem);
				try (ResultSet rs = st.executeQuery()) {
					assertThat(rs.next()).as("viagem " + viagem).isTrue();
					Map<String, Object> estado = Map.of("status", rs.getString(1), "excluida", rs.getBoolean(2));
					c.rollback();
					return estado;
				}
			}
		}
	}

	private static void contexto(Connection c, UUID empresa) throws Exception {
		try (PreparedStatement ctx = c.prepareStatement("select set_config('app.empresa_id', ?, true)")) {
			ctx.setString(1, empresa.toString());
			ctx.execute();
		}
	}

	private static int linhasNoHistorico(UUID empresa) throws Exception {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			contexto(c, empresa);
			try (PreparedStatement st = c.prepareStatement(
					"select count(*) from movia.historico where entidade = 'viagem'");
					ResultSet rs = st.executeQuery()) {
				rs.next();
				int total = rs.getInt(1);
				c.rollback();
				return total;
			}
		}
	}

}
