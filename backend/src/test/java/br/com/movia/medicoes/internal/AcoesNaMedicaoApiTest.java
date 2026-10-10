package br.com.movia.medicoes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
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
 * Ações da medição (demanda 026b) com Postgres real e RLS, com dados criados no teste: abono de não
 * realizada (CA-4), prévia por versão (CA-7), perfis (CA-9) e isolamento entre empresas (CA-10).
 */
@AutoConfigureMockMvc
class AcoesNaMedicaoApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	/** Uma medição com a falha não realizada abonável de R$ 650,00. */
	record Cenario(UUID empresa, UUID medicao, UUID falha) {
	}

	/**
	 * Uma empresa com um contrato (contato Joana Teste), uma viagem não realizada no mês anterior e a medição
	 * desse mês no status dado: "Valor mensal" R$ 11.950,00 e "Glosa — 3 viagens não realizadas × R$ 650,00"
	 * (− R$ 1.950,00), total R$ 10.000,00, 3 não realizadas e a falha abonável.
	 */
	Cenario cenario(String status) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID viagem = UUID.randomUUID();
		UUID medicao = UUID.randomUUID();
		UUID falha = UUID.randomUUID();
		LocalDate competencia = LocalDate.now(FUSO).minusMonths(1).withDayOfMonth(1);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.cliente (id, empresa_id, nome, contato_nome, contato_cargo)
				values (?, ?, 'Cliente de Teste', 'Joana Teste', 'Compradora')""", cliente, empresa);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-9301', date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, 'A', time '06:00', time '15:00', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, '101', 'Linha de teste')""",
				linha, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    atraso_min, motivo)
				values (?, ?, ?, 10, ?, ?, ?, 'ida', 'nao_realizada', 0, 'Bloqueio autorizado')""", viagem, empresa,
				competencia.plusDays(9), contrato, linha, turno);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.medicao (id, empresa_id, contrato_id, competencia, status, dias_operacao, km_em_linha,
				    viagens_previstas, viagens_realizadas, viagens_nao_realizadas, viagens_extras, atrasos_acima_tolerancia,
				    valor_total)
				values (?, ?, ?, ?, ?, 30, 1000, 100, 97, 3, 0, 0, 10000.00)""", medicao, empresa, contrato, competencia,
				status);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.medicao_item (id, empresa_id, medicao_id, ordem, descricao, valor, tipo_glosa)
				values (?, ?, ?, 1, 'Valor mensal', 11950.00, null),
				       (?, ?, ?, 2, 'Glosa — 3 viagens não realizadas × R$ 650,00', -1950.00, 'nao_realizada')""",
				UUID.randomUUID(), empresa, medicao, UUID.randomUUID(), empresa, medicao);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.medicao_falha (id, empresa_id, medicao_id, viagem_id, tipo, motivo, glosa, abonavel)
				values (?, ?, ?, ?, 'nao_realizada', 'Bloqueio autorizado', 650.00, true)""", falha, empresa, medicao,
				viagem);
		return new Cenario(empresa, medicao, falha);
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
	void ca4_abonoDeNaoRealizada_itemPassaA2ComUmaAbonada_totalE10650_versao2_naoRealizadasContinua3() throws Exception {
		Cenario c = cenario("em_conferencia");
		ClienteDaApi administrativa = entrarComo(c.empresa(), "administrativo");

		MockHttpServletResponse r = abonar(administrativa, c.medicao(), c.falha(), 1, "Bloqueio autorizado pelo cliente");

		assertThat(r.getStatus()).isEqualTo(200);
		String json = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<List<String>>read(json, "$.itens[*].descricao")).containsExactly("Valor mensal",
				"Glosa — 2 viagens não realizadas × R$ 650,00");
		assertThat(JsonPath.<List<String>>read(json, "$.itens[*].abono")).containsExactly(null, "1 abonada");
		assertThat(numero(JsonPath.read(json, "$.itens[1].valor"))).isEqualByComparingTo("-1300.00");
		assertThat(numero(JsonPath.read(json, "$.resumo.valor"))).isEqualByComparingTo("10650.00");
		assertThat((Integer) JsonPath.read(json, "$.versao")).isEqualTo(2);
		assertThat((Integer) JsonPath.read(json, "$.resumo.naoRealizadas")).isEqualTo(3);
		assertThat((Boolean) JsonPath.read(json, "$.falhas[0].abonada")).isTrue();
	}

	@Test
	void ca7_previaDaVersao1NaoValeDepoisDoAbono_envioRecusadoAteConferirAVersao2() throws Exception {
		Cenario c = cenario("em_conferencia");
		ClienteDaApi administrativa = entrarComo(c.empresa(), "administrativo");
		assertThat(acao(administrativa, c.medicao(), "confirmar-previa", 1).getStatus()).isEqualTo(200);

		String json = abonar(administrativa, c.medicao(), c.falha(), 1, "Autorizado").getContentAsString(
				StandardCharsets.UTF_8);
		assertThat((Boolean) JsonPath.read(json, "$.previaConferida")).isFalse();

		MockHttpServletResponse r = acao(administrativa, c.medicao(), "enviar", 2);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("Confira a prévia da versão atual antes de enviar.");
		assertThat(status(c)).isEqualTo("em_conferencia");

		assertThat(acao(administrativa, c.medicao(), "confirmar-previa", 2).getStatus()).isEqualTo(200);
		r = acao(administrativa, c.medicao(), "enviar", 2);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((String) JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.envio.para"))
			.isEqualTo("Joana Teste");
		assertThat(status(c)).isEqualTo("enviada_ao_cliente");
	}

	@Test
	void ca9_administradorEDiretorFazemAs4Acoes() throws Exception {
		for (String perfil : List.of("administrador", "diretor")) {
			Cenario c = cenario("rascunho");
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(acao(api, c.medicao(), "iniciar-conferencia", 1).getStatus()).as(perfil).isEqualTo(200);
			assertThat(abonar(api, c.medicao(), c.falha(), 1, "Autorizado").getStatus()).as(perfil).isEqualTo(200);
			assertThat(acao(api, c.medicao(), "confirmar-previa", 2).getStatus()).as(perfil).isEqualTo(200);
			assertThat(acao(api, c.medicao(), "enviar", 2).getStatus()).as(perfil).isEqualTo(200);
			assertThat(status(c)).as(perfil).isEqualTo("enviada_ao_cliente");
			assertThat(linhasDeAuditoria(c.empresa())).as(perfil).isEqualTo(5);
		}
	}

	@Test
	void ca9_trafegoManutencaoClienteEMotoristaRecebem403NasAs4Acoes_eNadaMuda() throws Exception {
		Cenario rascunho = cenario("rascunho");
		Cenario conferencia = cenario("em_conferencia");
		for (String perfil : List.of("trafego", "manutencao", "cliente", "motorista")) {
			ClienteDaApi r = entrarComo(rascunho.empresa(), perfil);
			ClienteDaApi c = entrarComo(conferencia.empresa(), perfil);
			assertThat(acao(r, rascunho.medicao(), "iniciar-conferencia", 1).getStatus()).as(perfil).isEqualTo(403);
			assertThat(abonar(c, conferencia.medicao(), conferencia.falha(), 1, "Autorizado").getStatus()).as(perfil)
				.isEqualTo(403);
			assertThat(acao(c, conferencia.medicao(), "confirmar-previa", 1).getStatus()).as(perfil).isEqualTo(403);
			assertThat(acao(c, conferencia.medicao(), "enviar", 1).getStatus()).as(perfil).isEqualTo(403);
		}
		assertThat(status(rascunho)).isEqualTo("rascunho");
		assertThat(retrato(conferencia)).isEqualTo("em_conferencia | 1 | 10000.00 | null | 0 | 0");
		assertThat(linhasDeAuditoria(rascunho.empresa()) + linhasDeAuditoria(conferencia.empresa())).isZero();
	}

	@Test
	void ca10_empresaBRecebe404NasAs4AcoesComAMedicaoDeA_eComAFalhaDeA_eNadaMudaEmNenhuma() throws Exception {
		Cenario a = cenario("em_conferencia");
		Cenario b = cenario("em_conferencia");
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");
		String retratoDeA = retrato(a);
		String retratoDeB = retrato(b);

		assertThat(acao(diretorB, a.medicao(), "iniciar-conferencia", 1).getStatus()).isEqualTo(404);
		assertThat(abonar(diretorB, a.medicao(), a.falha(), 1, "Autorizado").getStatus()).isEqualTo(404);
		assertThat(acao(diretorB, a.medicao(), "confirmar-previa", 1).getStatus()).isEqualTo(404);
		assertThat(acao(diretorB, a.medicao(), "enviar", 1).getStatus()).isEqualTo(404);
		// A medição de B com a falha de A.
		MockHttpServletResponse r = abonar(diretorB, b.medicao(), a.falha(), 1, "Autorizado");
		assertThat(r.getStatus()).isEqualTo(404);
		assertThat(r.getContentAsString(StandardCharsets.UTF_8)).doesNotContain("Bloqueio", a.medicao().toString());

		assertThat(retrato(a)).isEqualTo(retratoDeA);
		assertThat(retrato(b)).isEqualTo(retratoDeB);
		assertThat(linhasDeAuditoria(a.empresa())).isZero();
		assertThat(linhasDeAuditoria(b.empresa())).isZero();
	}

	// --- apoio ---

	private MockHttpServletResponse abonar(ClienteDaApi api, UUID medicao, UUID falha, int versao, String justificativa)
			throws Exception {
		return postar(api, "/api/medicoes/" + medicao + "/falhas/" + falha + "/abonar",
				"{\"versao\": %d, \"justificativa\": \"%s\"}".formatted(versao, justificativa));
	}

	private MockHttpServletResponse acao(ClienteDaApi api, UUID medicao, String acao, int versao) throws Exception {
		return postar(api, "/api/medicoes/" + medicao + "/" + acao, "{\"versao\": " + versao + "}");
	}

	private MockHttpServletResponse postar(ClienteDaApi api, String url, String corpo) throws Exception {
		return mvc
			.perform(api.comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	private static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.title");
	}

	private static BigDecimal numero(Object valor) {
		return new BigDecimal(String.valueOf(valor));
	}

	private static String status(Cenario c) throws SQLException {
		return consultar(c.empresa(), "select status from movia.medicao where id = ?", c.medicao());
	}

	/** "status | versão | total | prévia | abonadas | eventos". */
	private static String retrato(Cenario c) throws SQLException {
		return consultar(c.empresa(), """
				select m.status || ' | ' || m.versao || ' | ' || m.valor_total || ' | ' || coalesce(m.previa_versao::text, 'null')
				       || ' | ' || (select count(*) from movia.medicao_falha f where f.medicao_id = m.id and f.abonada_em is not null)
				       || ' | ' || (select count(*) from movia.medicao_evento e where e.medicao_id = m.id)
				  from movia.medicao m where m.id = ?""", c.medicao());
	}

	private static long linhasDeAuditoria(UUID empresa) throws SQLException {
		return Long.parseLong(consultar(empresa,
				"select count(*)::text from movia.historico where entidade in ('medicao', 'medicao_falha') and empresa_id = ?",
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
