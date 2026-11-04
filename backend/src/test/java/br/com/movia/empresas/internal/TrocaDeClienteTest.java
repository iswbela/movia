package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;
import java.util.UUID;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.HistoricoDeRegistros.Entrada;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/** Escolher e trocar de cliente sem sair do Movia (demanda 050f). */
@AutoConfigureMockMvc
class TrocaDeClienteTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	@Autowired
	HistoricoDeRegistros historico;

	@Autowired
	TransactionTemplate transacao;

	record Pessoa(UUID id, String email) {
	}

	Pessoa pessoa(String nome, UUID... empresas) {
		String email = "troca." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID id = BancoComoDono.criarUsuario(nome, email, SENHA, true);
		for (UUID empresa : empresas) {
			BancoComoDono.vincular(empresa, id, "diretor", true);
		}
		return new Pessoa(id, email);
	}

	ClienteDaApi entrar(Pessoa pessoa) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(pessoa.email(), SENHA, false);
		return api;
	}

	static String texto(MockHttpServletResponse resposta) throws Exception {
		return resposta.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
	}

	List<Entrada> acessos(UUID empresa, UUID usuario) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("acesso", usuario, 0, 50).itens()));
	}

	static void inativar(UUID empresa) throws SQLException {
		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			st.execute("update movia.empresa set ativa = false where id = '" + empresa + "'");
			c.commit();
		}
	}

	@Test
	void ca1_comUmClienteNaoOfereceATroca() throws Exception {
		UUID hml = BancoComoDono.criarEmpresa(true);
		ClienteDaApi api = entrar(pessoa("Sr. Lessa", hml));

		String sessao = texto(api.sessao());
		assertThat(JsonPath.<String>read(sessao, "$.empresa.id")).isEqualTo(hml.toString());
		assertThat(JsonPath.<Boolean>read(sessao, "$.trocarCliente")).isFalse();
	}

	@Test
	void ca4_trocaDeClienteMudaASessaoEOIdentificador() throws Exception {
		UUID hml = BancoComoDono.criarEmpresa(true);
		UUID evs = BancoComoDono.criarEmpresa(true);
		Pessoa patricia = pessoa("Patrícia Moura", hml, evs);
		ClienteDaApi api = entrar(patricia);
		api.escolher(hml);
		assertThat(JsonPath.<Boolean>read(texto(api.sessao()), "$.trocarCliente")).isTrue();

		// RN-8: a lista do modal vem por uma chamada própria, também dentro de um cliente.
		String opcoes = texto(mvc.perform(api.comSessao(get("/api/sessao/empresas"))).andReturn().getResponse());
		assertThat(JsonPath.<List<String>>read(opcoes, "$[*].id")).containsExactlyInAnyOrder(hml.toString(),
				evs.toString());

		String antes = api.cookieDaSessao();
		MockHttpServletResponse troca = api.escolher(evs);
		assertThat(troca.getStatus()).isEqualTo(200);
		assertThat(api.cookieDaSessao()).isNotEqualTo(antes);
		assertThat(JsonPath.<String>read(texto(troca), "$.empresa.id")).isEqualTo(evs.toString());
		assertThat(JsonPath.<String>read(texto(api.sessao()), "$.empresa.id")).isEqualTo(evs.toString());

		// CA-10: a saída no histórico do cliente anterior e a escolha no do novo.
		assertThat(acessos(hml, patricia.id())).extracting(Entrada::operacao)
			.containsExactly(Operacao.SAIDA, Operacao.ESCOLHA_EMPRESA);
		assertThat(acessos(evs, patricia.id())).extracting(Entrada::operacao).containsExactly(Operacao.ESCOLHA_EMPRESA);
	}

	@Test
	void escolherOClienteAtualNaoGravaNada() throws Exception {
		UUID hml = BancoComoDono.criarEmpresa(true);
		UUID evs = BancoComoDono.criarEmpresa(true);
		Pessoa patricia = pessoa("Patrícia Moura", hml, evs);
		ClienteDaApi api = entrar(patricia);
		api.escolher(hml);

		assertThat(api.escolher(hml).getStatus()).isEqualTo(200);
		assertThat(acessos(hml, patricia.id())).extracting(Entrada::operacao).containsExactly(Operacao.ESCOLHA_EMPRESA);
	}

	@Test
	void ca7_clienteInativadoNoMeioDoCaminhoRecusaEContinuaNoAtual() throws Exception {
		UUID hml = BancoComoDono.criarEmpresa(true);
		UUID evs = BancoComoDono.criarEmpresa(true);
		Pessoa patricia = pessoa("Patrícia Moura", hml, evs);
		ClienteDaApi api = entrar(patricia);
		api.escolher(hml);

		inativar(evs);
		MockHttpServletResponse recusa = api.escolher(evs);

		assertThat(recusa.getStatus()).isEqualTo(403);
		assertThat(JsonPath.<String>read(texto(recusa), "$.title")).isEqualTo("Você não tem acesso a esta empresa.");
		String sessao = texto(api.sessao());
		assertThat(JsonPath.<String>read(sessao, "$.empresa.id")).isEqualTo(hml.toString());
		assertThat(JsonPath.<Boolean>read(sessao, "$.trocarCliente")).isFalse();
		String opcoes = texto(mvc.perform(api.comSessao(get("/api/sessao/empresas"))).andReturn().getResponse());
		assertThat(JsonPath.<List<String>>read(opcoes, "$[*].id")).containsExactly(hml.toString());
		assertThat(acessos(hml, patricia.id())).extracting(Entrada::operacao).containsExactly(Operacao.ESCOLHA_EMPRESA);
	}

	@Test
	void ca10_adminMoviaTrocaComAMarcaNoHistorico() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID inativa = BancoComoDono.criarEmpresa(false);
		Pessoa equipe = pessoa("Equipe Movia");
		BancoComoDono.marcarAdminDoSistema(equipe.id(), true);
		ClienteDaApi api = entrar(equipe);

		// CA-3: o admin Movia escolhe entre os clientes ativos.
		List<String> opcoes = JsonPath.read(texto(api.sessao()), "$.empresas[*].id");
		assertThat(opcoes).contains(a.toString(), b.toString()).doesNotContain(inativa.toString());

		api.escolher(a);
		api.escolher(b);

		assertThat(acessos(a, equipe.id())).extracting(Entrada::operacao)
			.containsExactly(Operacao.SAIDA, Operacao.ESCOLHA_EMPRESA);
		assertThat(acessos(a, equipe.id())).allSatisfy(e -> assertThat(e.autorAdminDoSistema()).isTrue());
		assertThat(acessos(b, equipe.id())).allSatisfy(e -> assertThat(e.autorAdminDoSistema()).isTrue());
	}

	@Test
	void ca8_abaQueMostraOClienteAnteriorNaoGrava() throws Exception {
		UUID hml = BancoComoDono.criarEmpresa(true);
		UUID evs = BancoComoDono.criarEmpresa(true);
		ClienteDaApi api = entrar(pessoa("Patrícia Moura", hml, evs));
		api.escolher(hml);
		api.escolher(evs);

		// A segunda aba ainda mostra a HML.
		MockHttpServletResponse recusa = mvc
			.perform(api.comSessao(put("/api/resumo-diario/escolha")).with(csrf())
				.header(ClienteDaTelaFilter.CABECALHO, hml.toString())
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"ligado\": false}"))
			.andReturn()
			.getResponse();
		assertThat(recusa.getStatus()).isEqualTo(409);
		assertThat(JsonPath.<String>read(texto(recusa), "$.title")).isEqualTo("Você trocou de cliente em outra aba.");
		assertThat(JsonPath.<Boolean>read(texto(recusa), "$.outraAba")).isTrue();
		assertThat(mvc.perform(api.comSessao(get("/api/inicio")).header(ClienteDaTelaFilter.CABECALHO, hml.toString()))
			.andReturn()
			.getResponse()
			.getStatus()).isEqualTo(409);

		// A aba que mostra o cliente da sessão segue normal, e a leitura da sessão vale em qualquer aba.
		assertThat(mvc.perform(api.comSessao(get("/api/inicio")).header(ClienteDaTelaFilter.CABECALHO, evs.toString()))
			.andReturn()
			.getResponse()
			.getStatus()).isEqualTo(200);
		assertThat(mvc.perform(api.comSessao(get("/api/sessao")).header(ClienteDaTelaFilter.CABECALHO, hml.toString()))
			.andReturn()
			.getResponse()
			.getStatus()).isEqualTo(200);
	}

}
