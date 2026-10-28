package br.com.movia.documentos.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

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
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.AcessosDeTeste;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * Demanda 016a com empresas criadas no teste: isolamento e faixas por empresa (CA-7), desativado e
 * "sem data" (CA-3), nenhum registro no histórico ao ler e o perfil motorista barrado (CA-4). Desde a
 * 033a, "Anexar" pela linha: o "sem data" vira "Informar documento" (CA-4) e a renovação não alcança a
 * outra empresa (CA-8).
 */
@AutoConfigureMockMvc
class AlertasIsolamentoTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final LocalDate HOJE = LocalDate.now(ZoneId.of("America/Sao_Paulo"));

	@Autowired
	MockMvc mvc;

	@Autowired
	PainelDeAlertas painel;

	@Test
	void ca7_usuarioDeBVeSoOSeuAlertaEmAtencaoPelasFaixasDeB() throws Exception {
		UUID a = BancoComoDono.criarEmpresa("Viação Alfa dos Alertas", true);
		UUID b = BancoComoDono.criarEmpresa("Viação Beta dos Alertas", true);
		DocumentosDeTeste.criarCatalogo(a);
		DocumentosDeTeste.criarCatalogo(b);
		DocumentosDeTeste.definirFaixas(b, 7, 20);

		UUID onibusA = onibus(a, "9811");
		documento(a, "veiculo", onibusA, "Licença de fretamento", HOJE.minusDays(3));
		UUID onibusB = onibus(b, "9812");
		todosEmDia(b, onibusB);
		DocumentosDeTeste.executarNoContexto(b,
				"update movia.documento set validade = ? where dono_id = ? and tipo_id = ?", HOJE.plusDays(10), onibusB,
				DocumentosDeTeste.idDoTipo(b, "veiculo", "Seguro APP/RC"));

		ClienteDaApi diretorB = diretor(b, "diretor.b.016a@exemplo.com.br");
		String deB = alertas(diretorB);

		assertThat(JsonPath.<List<String>>read(deB, "$.alertas[*].texto"))
			.containsExactly("Seguro APP/RC — ônibus 9812");
		assertThat(JsonPath.<List<String>>read(deB, "$.alertas[*].severidade")).containsExactly("atencao");
		assertThat(JsonPath.<Integer>read(deB, "$.criticoDias")).isEqualTo(7);
		assertThat(JsonPath.<Integer>read(deB, "$.atencaoDias")).isEqualTo(20);
		assertThat(deB).doesNotContain("9811", onibusA.toString(), "Alfa");
		assertThat(total(diretorB)).isEqualTo(1);

		// No contexto de B, a aplicação monta os alertas só com as linhas de B (RLS).
		EmpresaContexto.executarComo(b, () -> {
			assertThat(painel.montar(AcessosDeTeste.doPerfil("diretor"), HOJE).alertas()).extracting(PainelDeAlertas.AlertaDoDono::donoId)
				.containsExactly(onibusB);
			return null;
		});
	}

	@Test
	void ca3_desativadoSaiOSemDataVaiParaPlanejamentoENadaVaiParaOHistorico() throws Exception {
		UUID c = BancoComoDono.criarEmpresa("Viação Gama dos Alertas", true);
		DocumentosDeTeste.criarCatalogo(c);
		UUID completo = onibus(c, "9821");
		todosEmDia(c, completo);
		UUID motorista = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(c, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria, admissao)
				values (?, ?, 'Rogério da Gama', '00197228348', '31900009821', '00000018065', 'D', '2015-01-01')""",
				motorista, c);
		documento(c, "motorista", motorista, "Exame toxicológico", HOJE.minusDays(1));

		ClienteDaApi diretor = diretor(c, "diretor.c.016a@exemplo.com.br");
		long historicoAntes = historico(c);
		List<String> textos = JsonPath.read(alertas(diretor), "$.alertas[*].texto");
		assertThat(textos).contains("Exame toxicológico — Rogério da Gama");
		long doMotorista = textos.stream().filter(t -> t.endsWith("Rogério da Gama")).count();
		int antes = total(diretor);

		// Desativado (013b) não gera alerta.
		DocumentosDeTeste.executarNoContexto(c, """
				update movia.motorista set ativo = false, desativado_em = now(), motivo_desativacao = 'saiu_da_empresa'
				where id = ?""", motorista);
		assertThat(alertas(diretor)).doesNotContain("Rogério da Gama");
		assertThat(total(diretor)).isEqualTo(antes - doMotorista);

		// Ônibus sem documentos: um "sem data — completar" por tipo obrigatório, em Planejamento.
		onibus(c, "9822");
		String corpo = alertas(diretor);
		List<String> planejamento = JsonPath.read(corpo,
				"$.alertas[?(@.severidade == 'planejamento')].prazo");
		assertThat(planejamento).hasSize(4).containsOnly("sem data — completar");
		assertThat(JsonPath.<List<Object>>read(corpo, "$.alertas[?(@.severidade == 'planejamento')].validade"))
			.containsOnlyNulls();
		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[?(@.severidade == 'planejamento')].texto"))
			.allMatch(t -> t.endsWith("— ônibus 9822"));

		assertThat(historico(c)).isEqualTo(historicoAntes);
	}

	@Test
	void ca4_motoristaRecebe403NaListaENoTotal() throws Exception {
		UUID d = BancoComoDono.criarEmpresa("Viação Delta dos Alertas", true);
		UUID usuario = BancoComoDono.criarUsuario("Motorista D", "motorista.d.016a@exemplo.com.br", SENHA, true);
		BancoComoDono.vincular(d, usuario, "motorista", true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar("motorista.d.016a@exemplo.com.br", SENHA, false).getStatus()).isEqualTo(200);

		for (String rota : List.of("/api/alertas", "/api/alertas/total")) {
			MockHttpServletResponse r = mvc.perform(api.comSessao(get(rota))).andReturn().getResponse();
			assertThat(r.getStatus()).as(rota).isEqualTo(403);
		}
	}

	@Test
	void ca8_033a_adminDeBVeSoOSeguroDeBERenovarComOsIdsDeARecebe404() throws Exception {
		UUID a = BancoComoDono.criarEmpresa("Viação Alfa da 033a", true);
		UUID b = BancoComoDono.criarEmpresa("Viação Beta da 033a", true);
		UUID onibusA = comSeguroEm9Dias(a, "9831");
		UUID onibusB = comSeguroEm9Dias(b, "9832");
		ClienteDaApi adminA = entrarComo(a, "administrador", "admin.a.033a@exemplo.com.br");
		ClienteDaApi adminB = entrarComo(b, "administrador", "admin.b.033a@exemplo.com.br");

		String deB = alertas(adminB);
		assertThat(JsonPath.<List<String>>read(deB, "$.alertas[*].texto"))
			.containsExactly("Seguro APP/RC — ônibus 9832");
		assertThat(JsonPath.<List<String>>read(deB, "$.alertas[*].prazo")).containsExactly("9 dias");
		assertThat(deB).doesNotContain("9831", onibusA.toString());
		assertThat(total(adminB)).isEqualTo(1);

		Map<String, Object> seguroA = JsonPath.<List<Map<String, Object>>>read(alertas(adminA), "$.alertas[*]")
			.getFirst();
		Map<?, ?> detalheA = (Map<?, ?>) seguroA.get("detalhe");
		String tipoA = (String) detalheA.get("tipoId");
		String documentoA = (String) detalheA.get("documentoId");
		String tipoB = (String) JsonPath.<List<Map<String, Object>>>read(deB, "$.alertas[*].detalhe").getFirst()
			.get("tipoId");

		// O ônibus de A, com os ids de A ou com o tipo de B; e o tipo de A no ônibus de B.
		assertThat(registrar(adminB, "/api/onibus/" + onibusA, tipoA, documentoA, HOJE.plusYears(1)).getStatus())
			.isEqualTo(404);
		assertThat(registrar(adminB, "/api/onibus/" + onibusA, tipoB, null, HOJE.plusYears(1)).getStatus())
			.isEqualTo(404);
		assertThat(registrar(adminB, "/api/onibus/" + onibusB, tipoA, documentoA, HOJE.plusYears(1)).getStatus())
			.isEqualTo(404);

		// Nada de A mudou: o seguro de A continua igual, com o mesmo documento.
		List<Map<String, Object>> deA = JsonPath.read(alertas(adminA), "$.alertas[*]");
		assertThat(deA).hasSize(1);
		assertThat(((Map<?, ?>) deA.getFirst().get("detalhe")).get("documentoId")).isEqualTo(documentoA);
		assertThat(deA.getFirst().get("validade")).isEqualTo(HOJE.plusDays(9).toString());
	}

	@Test
	void ca4_033a_anexarNoSemDataInformaODocumentoEALinhaSaiDePlanejamento() throws Exception {
		UUID e = BancoComoDono.criarEmpresa("Viação Epsilon da 033a", true);
		DocumentosDeTeste.criarCatalogo(e);
		UUID onibus = onibus(e, "9841");
		todosEmDia(e, onibus);
		UUID crlv = DocumentosDeTeste.idDoTipo(e, "veiculo", "CRLV");
		DocumentosDeTeste.executarNoContexto(e, "delete from movia.documento where dono_id = ? and tipo_id = ?", onibus,
				crlv);
		ClienteDaApi admin = entrarComo(e, "administrador", "admin.e.033a@exemplo.com.br");

		List<Map<String, Object>> antes = JsonPath.read(alertas(admin), "$.alertas[*]");
		assertThat(antes).hasSize(1);
		Map<String, Object> semData = antes.getFirst();
		assertThat(semData.get("texto")).isEqualTo("CRLV — ônibus 9841");
		assertThat(semData.get("severidade")).isEqualTo("planejamento");
		assertThat(semData.get("prazo")).isEqualTo("sem data — completar");
		Map<?, ?> detalhe = (Map<?, ?>) semData.get("detalhe");
		assertThat(detalhe.get("tipoId")).isEqualTo(crlv.toString());
		// Sem documento atual: a tela abre "Informar documento" (011a).
		assertThat(detalhe.get("documentoId")).isNull();

		MockHttpServletResponse r = registrar(admin, "/api/onibus/" + onibus, crlv.toString(), null,
				HOJE.plusMonths(5));

		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		assertThat(JsonPath.<Boolean>read(r.getContentAsString(StandardCharsets.UTF_8), "$.renovacao")).isFalse();
		assertThat(JsonPath.<List<Object>>read(alertas(admin), "$.alertas")).isEmpty();
		assertThat(total(admin)).isZero();
	}

	// --- apoio ---

	/** Um ônibus com tudo em dia, menos o seguro, que vence daqui a 9 dias (Crítico nas faixas padrão). */
	private static UUID comSeguroEm9Dias(UUID empresa, String prefixo) {
		DocumentosDeTeste.criarCatalogo(empresa);
		UUID onibus = onibus(empresa, prefixo);
		todosEmDia(empresa, onibus);
		DocumentosDeTeste.executarNoContexto(empresa,
				"update movia.documento set validade = ? where dono_id = ? and tipo_id = ?", HOJE.plusDays(9), onibus,
				DocumentosDeTeste.idDoTipo(empresa, "veiculo", "Seguro APP/RC"));
		return onibus;
	}

	private ClienteDaApi entrarComo(UUID empresa, String perfil, String email) throws Exception {
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	/** O que o modal de "Anexar" manda (a API da 011a), sem arquivo. */
	private MockHttpServletResponse registrar(ClienteDaApi api, String dono, String tipo, String atual,
			LocalDate validade) throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart(dono + "/documentos");
		req.param("tipoId", tipo);
		if (atual != null) {
			req.param("documentoAtual", atual);
		}
		req.param("validade", validade.toString());
		if (api.cookieDaSessao() != null) {
			req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		}
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	private ClienteDaApi diretor(UUID empresa, String email) throws Exception {
		UUID usuario = BancoComoDono.criarUsuario("Diretor", email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, "diretor", true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	private String alertas(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get("/api/alertas"))).andReturn().getResponse();
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private int total(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get("/api/alertas/total"))).andReturn().getResponse();
		assertThat(r.getStatus()).isEqualTo(200);
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.total");
	}

	private static UUID onibus(UUID empresa, String prefixo) {
		UUID id = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, carroceria, ano, lugares,
				                           km_atual, ar_condicionado, acessibilidade)
				values (?, ?, ?, ?, 'onibus', 'Modelo', null, 2020, 44, 1000, true, false)""", id, empresa, prefixo,
				"ALT" + prefixo);
		return id;
	}

	/** Um documento em dia (daqui a um ano) para cada tipo ativo de ônibus. */
	private static void todosEmDia(UUID empresa, UUID onibus) {
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)
				select gen_random_uuid(), ?, 'veiculo', ?, id, ? from movia.tipo_documento
				where dono_tipo = 'veiculo' and ativo""", empresa, onibus, HOJE.plusYears(1));
	}

	private static void documento(UUID empresa, String donoTipo, UUID dono, String tipo, LocalDate validade) {
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)
				values (?, ?, ?, ?, ?, ?)""", UUID.randomUUID(), empresa, donoTipo, dono,
				DocumentosDeTeste.idDoTipo(empresa, donoTipo, tipo), validade);
	}

	private static long historico(UUID empresa) {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement("""
							select count(*) from movia.historico
							where operacao not in ('entrada', 'escolha_empresa', 'saida', 'sessao_expirada')""")) {
				contexto.setString(1, empresa.toString());
				contexto.execute();
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					long n = rs.getLong(1);
					c.commit();
					return n;
				}
			}
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

}
