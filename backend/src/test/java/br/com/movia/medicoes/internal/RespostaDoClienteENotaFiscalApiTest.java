package br.com.movia.medicoes.internal;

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

/**
 * Resposta do cliente e nota fiscal (demanda 026c) com Postgres real e RLS, com dados criados no teste:
 * perfis (CA-7) e isolamento entre empresas (CA-8).
 */
@AutoConfigureMockMvc
class RespostaDoClienteENotaFiscalApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	record Cenario(UUID empresa, UUID medicao) {
	}

	/** Uma empresa com um contrato do "Cliente de Teste" e a medição do mês anterior no status dado, de R$ 10.000,00. */
	Cenario cenario(String status) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID medicao = UUID.randomUUID();
		LocalDate competencia = LocalDate.now(FUSO).minusMonths(1).withDayOfMonth(1);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.cliente (id, empresa_id, nome, contato_nome)
				values (?, ?, 'Cliente de Teste', 'Joana Teste')""", cliente, empresa);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-9401', date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.medicao (id, empresa_id, contrato_id, competencia, status, dias_operacao, km_em_linha,
				    viagens_previstas, viagens_realizadas, viagens_nao_realizadas, viagens_extras, atrasos_acima_tolerancia,
				    valor_total)
				values (?, ?, ?, ?, ?, 30, 1000, 100, 100, 0, 0, 0, 10000.00)""", medicao, empresa, contrato, competencia,
				status);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.medicao_item (id, empresa_id, medicao_id, ordem, descricao, valor)
				values (?, ?, ?, 1, 'Valor mensal', 10000.00)""", UUID.randomUUID(), empresa, medicao);
		return new Cenario(empresa, medicao);
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	@Test
	void ca7_administradorDiretorEAdministrativoFazemAs4Acoes() throws Exception {
		for (String perfil : List.of("administrador", "diretor", "administrativo")) {
			Cenario aprovar = cenario("enviada_ao_cliente");
			ClienteDaApi api = entrarComo(aprovar.empresa(), perfil);
			assertThat(acao(api, aprovar.medicao(), "aprovacao", "{\"versao\": 1, \"texto\": \"Por e-mail\"}")
				.getStatus()).as(perfil).isEqualTo(200);
			assertThat(acao(api, aprovar.medicao(), "nota-fiscal", nf("1.000", vencimentoNaJanela())).getStatus())
				.as(perfil)
				.isEqualTo(200);
			assertThat(retrato(aprovar)).as(perfil).isEqualTo("faturada | NF 1.000 | CR-1000");

			Cenario contestar = cenario("enviada_ao_cliente");
			api = entrarComo(contestar.empresa(), perfil);
			assertThat(acao(api, contestar.medicao(), "contestacao", "{\"versao\": 1, \"texto\": \"Valor errado\"}")
				.getStatus()).as(perfil).isEqualTo(200);
			assertThat(acao(api, contestar.medicao(), "retomar-conferencia", "{\"versao\": 1}").getStatus()).as(perfil)
				.isEqualTo(200);
			assertThat(retrato(contestar)).as(perfil).isEqualTo("em_conferencia | null | null");
		}
	}

	@Test
	void ca7_trafegoManutencaoClienteEMotoristaRecebem403NasAs4Acoes_eNadaMuda() throws Exception {
		Cenario enviada = cenario("enviada_ao_cliente");
		Cenario contestada = cenario("contestada");
		Cenario aprovada = cenario("aprovada");
		for (String perfil : List.of("trafego", "manutencao", "cliente", "motorista")) {
			ClienteDaApi e = entrarComo(enviada.empresa(), perfil);
			ClienteDaApi c = entrarComo(contestada.empresa(), perfil);
			ClienteDaApi a = entrarComo(aprovada.empresa(), perfil);
			assertThat(acao(e, enviada.medicao(), "aprovacao", "{\"versao\": 1, \"texto\": \"Por e-mail\"}").getStatus())
				.as(perfil)
				.isEqualTo(403);
			assertThat(acao(e, enviada.medicao(), "contestacao", "{\"versao\": 1, \"texto\": \"Valor\"}").getStatus())
				.as(perfil)
				.isEqualTo(403);
			assertThat(acao(c, contestada.medicao(), "retomar-conferencia", "{\"versao\": 1}").getStatus()).as(perfil)
				.isEqualTo(403);
			assertThat(acao(a, aprovada.medicao(), "nota-fiscal", nf("1285", vencimentoNaJanela())).getStatus())
				.as(perfil)
				.isEqualTo(403);
		}
		assertThat(retrato(enviada)).isEqualTo("enviada_ao_cliente | null | null");
		assertThat(retrato(contestada)).isEqualTo("contestada | null | null");
		assertThat(retrato(aprovada)).isEqualTo("aprovada | null | null");
		assertThat(linhasDeAuditoria(enviada.empresa()) + linhasDeAuditoria(contestada.empresa())
				+ linhasDeAuditoria(aprovada.empresa())).isZero();
	}

	@Test
	void ca8_empresaBRecebe404NasAs4AcoesComAMedicaoDeA_eAsDuasUsamANF1285() throws Exception {
		Cenario a = cenario("aprovada");
		Cenario b = cenario("aprovada");
		ClienteDaApi diretorA = entrarComo(a.empresa(), "diretor");
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");

		assertThat(acao(diretorB, a.medicao(), "aprovacao", "{\"versao\": 1, \"texto\": \"Por e-mail\"}").getStatus())
			.isEqualTo(404);
		assertThat(acao(diretorB, a.medicao(), "contestacao", "{\"versao\": 1, \"texto\": \"Valor\"}").getStatus())
			.isEqualTo(404);
		assertThat(acao(diretorB, a.medicao(), "retomar-conferencia", "{\"versao\": 1}").getStatus()).isEqualTo(404);
		MockHttpServletResponse r = acao(diretorB, a.medicao(), "nota-fiscal", nf("1285", vencimentoNaJanela()));
		assertThat(r.getStatus()).isEqualTo(404);
		assertThat(r.getContentAsString(StandardCharsets.UTF_8)).doesNotContain("Cliente de Teste", "CT-9401");
		assertThat(retrato(a)).isEqualTo("aprovada | null | null");
		assertThat(contas(a.empresa()) + contas(b.empresa())).isZero();
		assertThat(linhasDeAuditoria(a.empresa()) + linhasDeAuditoria(b.empresa())).isZero();

		// A mesma NF nas duas empresas: cada conta CR-1285 na sua.
		assertThat(acao(diretorA, a.medicao(), "nota-fiscal", nf("1.285", vencimentoNaJanela())).getStatus())
			.isEqualTo(200);
		assertThat(acao(diretorB, b.medicao(), "nota-fiscal", nf("1.285", vencimentoNaJanela())).getStatus())
			.isEqualTo(200);
		assertThat(retrato(a)).isEqualTo("faturada | NF 1.285 | CR-1285");
		assertThat(retrato(b)).isEqualTo("faturada | NF 1.285 | CR-1285");
		assertThat(contas(a.empresa())).isEqualTo(1);
		assertThat(contas(b.empresa())).isEqualTo(1);

		// A lista de Contas de B mostra só a conta de B.
		String contasDeB = mvc.perform(diretorB.comSessao(get("/api/contas")))
			.andReturn()
			.getResponse()
			.getContentAsString(StandardCharsets.UTF_8);
		List<Map<String, Object>> receber = JsonPath.read(contasDeB, "$.receber");
		assertThat(receber).hasSize(1);
		assertThat(receber.getFirst()).containsEntry("numero", "CR-1285").containsEntry("id", idDaConta(b));
	}

	// --- apoio ---

	private static String vencimentoNaJanela() {
		return LocalDate.now(FUSO).plusDays(10).toString();
	}

	private static String nf(String numero, String vencimento) {
		return "{\"versao\": 1, \"numero\": \"" + numero + "\", \"vencimento\": \"" + vencimento + "\"}";
	}

	private MockHttpServletResponse acao(ClienteDaApi api, UUID medicao, String acao, String corpo) throws Exception {
		return mvc
			.perform(api.comSessao(post("/api/medicoes/" + medicao + "/" + acao)).with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content(corpo))
			.andReturn()
			.getResponse();
	}

	/** "status | NF | conta a receber da medição". */
	private static String retrato(Cenario c) throws SQLException {
		return consultar(c.empresa(), """
				select m.status || ' | ' || coalesce(m.nota_fiscal, 'null') || ' | '
				       || coalesce((select r.numero from movia.conta_receber r where r.medicao_id = m.id), 'null')
				  from movia.medicao m where m.id = ?""", c.medicao());
	}

	private static String idDaConta(Cenario c) throws SQLException {
		return consultar(c.empresa(), "select id::text from movia.conta_receber where medicao_id = ?", c.medicao());
	}

	private static long contas(UUID empresa) throws SQLException {
		return Long.parseLong(consultar(empresa,
				"select count(*)::text from movia.conta_receber where empresa_id = ?", empresa));
	}

	private static long linhasDeAuditoria(UUID empresa) throws SQLException {
		return Long.parseLong(consultar(empresa,
				"select count(*)::text from movia.historico where entidade in ('medicao', 'conta_receber') and empresa_id = ?",
				empresa));
	}

	/** Uma consulta de um valor, como dono e com a empresa no contexto (o RLS continua valendo). */
	private static String consultar(UUID empresa, String sql, Object parametro) throws SQLException {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement(sql)) {
				contexto.setString(1, empresa.toString());
				contexto.execute();
				st.setObject(1, parametro);
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					String valor = rs.getString(1);
					c.commit();
					return valor;
				}
			}
		}
	}

}
