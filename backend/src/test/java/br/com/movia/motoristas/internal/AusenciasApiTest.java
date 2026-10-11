package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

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
 * Demanda 034 com Postgres real e RLS, em empresas criadas no teste: o perfil motorista (CA-9), o motorista
 * desativado (CA-7) e o isolamento entre empresas (CA-10).
 */
@AutoConfigureMockMvc
class AusenciasApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	private static final AtomicInteger DOCUMENTOS = new AtomicInteger(100);

	@Autowired
	MockMvc mvc;

	@Test
	void ca10_trafegoDeBRecebe404EmTudoDeA_nadaMudaEmA_eAEscalaDeBNaoMostraAusenciaDeA() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID motoristaA = criarMotorista(a, "Motorista Alfa", true);
		UUID motoristaB = criarMotorista(b, "Motorista Beta", true);
		LocalDate hoje = LocalDate.now(FUSO);

		ClienteDaApi trafegoA = entrarComo(a, "trafego");
		MockHttpServletResponse criada = registrar(trafegoA, motoristaA, "folga", hoje, hoje, null);
		assertThat(criada.getStatus()).isEqualTo(201);
		String ausenciaA = JsonPath.read(texto(criada), "$.id");
		String antes = estado(a);

		ClienteDaApi trafegoB = entrarComo(b, "trafego");
		assertThat(chamar(trafegoB, "/api/motoristas/" + motoristaA + "/ausencias").getStatus()).isEqualTo(404);
		assertThat(chamar(trafegoB,
				"/api/motoristas/" + motoristaA + "/ausencias/viagens?inicio=" + hoje + "&fim=" + hoje)
			.getStatus()).isEqualTo(404);
		assertThat(registrar(trafegoB, motoristaA, "folga", hoje.plusDays(1), hoje.plusDays(1), null).getStatus())
			.isEqualTo(404);
		assertThat(editar(trafegoB, motoristaA, ausenciaA, 0, hoje.plusDays(2)).getStatus()).isEqualTo(404);
		assertThat(editar(trafegoB, motoristaB, ausenciaA, 0, hoje.plusDays(2)).getStatus()).isEqualTo(404);
		assertThat(cancelar(trafegoB, motoristaA, ausenciaA).getStatus()).isEqualTo(404);
		assertThat(cancelar(trafegoB, motoristaB, ausenciaA).getStatus()).isEqualTo(404);
		assertThat(estado(a)).as("nada mudou em A").isEqualTo(antes);

		String escalaA = texto(chamar(trafegoA, "/api/escala"));
		assertThat(JsonPath.<List<String>>read(escalaA, "$.livres.foraHoje[*].nome")).containsExactly("Motorista Alfa");
		String escalaB = texto(chamar(trafegoB, "/api/escala"));
		assertThat(JsonPath.<List<Object>>read(escalaB, "$.livres.foraHoje")).isEmpty();
		assertThat(JsonPath.<List<Object>>read(escalaB, "$.conflitos")).isEmpty();
		assertThat(texto(trafegoB.inicio())).doesNotContain("Motorista Alfa");
	}

	@Test
	void ca9_perfilMotoristaRecebe403EmTudo() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID motorista = criarMotorista(empresa, "Motorista Gama", true);
		LocalDate hoje = LocalDate.now(FUSO);
		String ausencia = JsonPath
			.read(texto(registrar(entrarComo(empresa, "diretor"), motorista, "folga", hoje, hoje, null)), "$.id");

		ClienteDaApi app = entrarComo(empresa, "motorista");
		assertThat(chamar(app, "/api/motoristas/" + motorista + "/ausencias").getStatus()).isEqualTo(403);
		assertThat(registrar(app, motorista, "folga", hoje.plusDays(1), hoje.plusDays(1), null).getStatus())
			.isEqualTo(403);
		assertThat(editar(app, motorista, ausencia, 0, hoje.plusDays(1)).getStatus()).isEqualTo(403);
		assertThat(cancelar(app, motorista, ausencia).getStatus()).isEqualTo(403);
	}

	@Test
	void ca7_motoristaDesativadoNaoRecebeAusenciaNova_nadaGravado() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID desativado = criarMotorista(empresa, "Motorista Delta", false);
		LocalDate hoje = LocalDate.now(FUSO);
		String antes = estado(empresa);

		MockHttpServletResponse r = registrar(entrarComo(empresa, "trafego"), desativado, "folga", hoje, hoje, null);

		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(texto(r), "$.title")).isEqualTo("Este motorista está desativado.");
		assertThat(estado(empresa)).isEqualTo(antes);
	}

	// --- apoio ---

	static UUID criarMotorista(UUID empresa, String nome, boolean ativo) {
		UUID id = UUID.randomUUID();
		String numero = "%011d".formatted(DOCUMENTOS.incrementAndGet());
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
				values (?, ?, ?, ?, '31900001001', ?, 'D')""", id, empresa, nome, numero, numero);
		if (!ativo) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					update movia.motorista set ativo = false, desativado_em = now(), motivo_desativacao = 'outros'
					 where id = ?""", id);
		}
		return id;
	}

	/** As ausências e o histórico dos motoristas da empresa, como o dono vê. */
	static String estado(UUID empresa) {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement("""
							select (select count(*) || md5(coalesce(string_agg(t::text, '|' order by t::text), ''))
							          from movia.ausencia_motorista t)
							       || ';' || (select count(*) from movia.historico where entidade = 'motorista')""")) {
				contexto.setString(1, empresa.toString());
				contexto.execute();
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					String estado = rs.getString(1);
					c.commit();
					return estado;
				}
			}
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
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

	MockHttpServletResponse registrar(ClienteDaApi api, UUID motorista, String tipo, LocalDate inicio, LocalDate fim,
			String observacao) throws Exception {
		String corpo = "{\"tipo\":\"%s\",\"inicio\":\"%s\",\"fim\":\"%s\",\"observacao\":%s}".formatted(tipo, inicio,
				fim, observacao == null ? "null" : "\"" + observacao + "\"");
		return mvc.perform(api.comSessao(post("/api/motoristas/" + motorista + "/ausencias")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	MockHttpServletResponse editar(ClienteDaApi api, UUID motorista, String ausencia, int versao, LocalDate fim)
			throws Exception {
		LocalDate hoje = LocalDate.now(FUSO);
		String corpo = "{\"versao\":%d,\"tipo\":\"folga\",\"inicio\":\"%s\",\"fim\":\"%s\"}".formatted(versao, hoje,
				fim);
		return mvc.perform(api.comSessao(put("/api/motoristas/" + motorista + "/ausencias/" + ausencia)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	MockHttpServletResponse cancelar(ClienteDaApi api, UUID motorista, String ausencia) throws Exception {
		return mvc
			.perform(api.comSessao(post("/api/motoristas/" + motorista + "/ausencias/" + ausencia + "/cancelar"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"versao\":0,\"motivo\":\"Por engano\"}"))
			.andReturn()
			.getResponse();
	}

	static String texto(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
