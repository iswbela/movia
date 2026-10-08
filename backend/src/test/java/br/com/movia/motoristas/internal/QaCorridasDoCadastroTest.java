package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;
import tools.jackson.databind.json.JsonMapper;

/**
 * Testes do QA (013b): o caminho de corrida do cadastro, forçado de forma
 * determinística com uma transação do dono que segura a linha até a API chegar no banco.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class QaCorridasDoCadastroTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final JsonMapper JSON = JsonMapper.builder().build();
	static final String CPF = "12345678909";
	static final String CNH = "12345678900";

	@Autowired
	MockMvc mvc;

	ClienteDaApi admin(UUID empresa) throws Exception {
		String email = "qa." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Admin QA", email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, "administrador", true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse cadastrar(ClienteDaApi api, Map<String, Object> corpo) {
		try {
			return mvc.perform(api.comSessao(post("/api/motoristas")).with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content(JSON.writeValueAsString(corpo))).andReturn().getResponse();
		}
		catch (Exception e) {
			throw new IllegalStateException(e);
		}
	}

	/** Abre uma transação do dono, no contexto da empresa, que fica aberta até o commit. */
	static Connection transacaoDoDono(UUID empresa) throws Exception {
		Connection c = BancoComoDono.conectar();
		c.setAutoCommit(false);
		try (PreparedStatement st = c.prepareStatement("select set_config('app.empresa_id', ?, true)")) {
			st.setString(1, empresa.toString());
			st.execute();
		}
		return c;
	}

	/**
	 * CA-9 / RN-16: um cadastro com o mesmo CPF que chega ao banco junto com outro. O segundo é
	 * recusado pela unicidade do banco; a resposta e o log não podem repetir o CPF nem a CNH.
	 */
	@Test
	void qa_ca9_corridaQueChegaAoBancoNaoPodeLevarCpfNemCnhParaOLog(CapturedOutput saida) throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi api = admin(empresa);

		MockHttpServletResponse r;
		try (Connection dono = transacaoDoDono(empresa)) {
			try (PreparedStatement st = dono.prepareStatement("""
					insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
					values (?, ?, 'Outro cadastro', ?, '31900000001', ?, 'D')""")) {
				st.setObject(1, UUID.randomUUID());
				st.setObject(2, empresa);
				st.setString(3, CPF);
				st.setString(4, CNH);
				st.executeUpdate();
			}
			// A API não vê a linha ainda (não confirmada): passa pela checagem e espera no índice único.
			CompletableFuture<MockHttpServletResponse> resposta = CompletableFuture.supplyAsync(() -> cadastrar(api,
					Map.of("nome", "Lívia Moreira", "cpf", CPF, "telefone", "31988776655", "cnhNumero", CNH,
							"cnhCategoria", "D", "admissao", "2026-10-01")));
			Thread.sleep(1500);
			dono.commit();
			r = resposta.get();
		}

		assertThat(r.getStatus()).isEqualTo(422);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.erros.cpf"))
			.isEqualTo("Este CPF já é de Outro cadastro.");
		assertThat(r.getContentAsString()).doesNotContain(CPF, CNH);
		assertThat(saida.getAll()).as("log da aplicação").doesNotContain(CPF).doesNotContain(CNH);
	}

	/**
	 * QA 013b D-2 / RN-18: outra edição confirma entre a conferência da versão e a gravação. A
	 * resposta é o 409 da RN-18, e não um 500; nada é sobrescrito.
	 */
	@Test
	void qa_d2_edicaoNoMesmoInstanteRecebe409(CapturedOutput saida) throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi api = admin(empresa);
		MockHttpServletResponse criado = cadastrar(api, Map.of("nome", "Hélio Correia", "cpf", CPF, "telefone",
				"31988776655", "cnhNumero", CNH, "cnhCategoria", "D", "admissao", "2026-10-01"));
		assertThat(criado.getStatus()).isEqualTo(201);
		String id = JsonPath.read(criado.getContentAsString(), "$.id");

		MockHttpServletResponse r;
		try (Connection dono = transacaoDoDono(empresa)) {
			try (PreparedStatement st = dono.prepareStatement(
					"update movia.motorista set nome = 'Hélio da outra pessoa', versao = versao + 1 where id = ?")) {
				st.setObject(1, UUID.fromString(id));
				st.executeUpdate();
			}
			// A API ainda lê a versão 0, passa pela conferência e espera a linha na gravação.
			CompletableFuture<MockHttpServletResponse> resposta = CompletableFuture.supplyAsync(() -> {
				try {
					return mvc.perform(api.comSessao(put("/api/motoristas/" + id)).with(csrf())
						.contentType(MediaType.APPLICATION_JSON)
						.content(JSON.writeValueAsString(Map.of("nome", "Hélio Correia Filho", "telefone",
								"31988776655", "cnhCategoria", "D", "admissao", "2026-10-01", "versao", 0))))
						.andReturn()
						.getResponse();
				}
				catch (Exception e) {
					throw new IllegalStateException(e);
				}
			});
			Thread.sleep(1500);
			dono.commit();
			r = resposta.get();
		}

		assertThat(r.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.title")).isEqualTo(
				"Este cadastro foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.");
		try (Connection c = transacaoDoDono(empresa);
				PreparedStatement st = c.prepareStatement("select nome from movia.motorista where id = ?")) {
			st.setObject(1, UUID.fromString(id));
			var rs = st.executeQuery();
			assertThat(rs.next()).isTrue();
			assertThat(rs.getString(1)).isEqualTo("Hélio da outra pessoa");
		}
		assertThat(saida.getAll()).as("log da aplicação").doesNotContain(CPF).doesNotContain(CNH);
	}

}
