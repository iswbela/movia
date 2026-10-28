package br.com.movia.auditados;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataAccessException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.Auditoria;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.HistoricoDeRegistros.Alteracao;
import br.com.movia.auditoria.HistoricoDeRegistros.Entrada;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.ExecutorPorEmpresa;
import br.com.movia.teste.AcessosDeTeste;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/** Mecanismo de auditoria (demanda 003). */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class HistoricoTest extends TesteIntegrado {

	static final String ENTIDADE = "amostra_auditavel";
	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	AmostrasAuditaveis amostras;

	@Autowired
	AmostrasQueFalham queFalham;

	@Autowired
	Auditoria auditoria;

	@Autowired
	HistoricoDeRegistros historico;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	ExecutorPorEmpresa executor;

	@Autowired
	MockMvc mvc;

	@AfterEach
	void limparUsuario() {
		SecurityContextHolder.clearContext();
	}

	// --- Ajudantes ---

	static void comoUsuario(UUID usuario, String nome, UUID empresa) {
		var contexto = SecurityContextHolder.createEmptyContext();
		var logado = new UsuarioLogado(usuario, nome, new UsuarioLogado.EmpresaDaSessao(empresa, "TST", "Teste"),
				AcessosDeTeste.doPerfil("diretor"));
		contexto.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(logado, null, List.of()));
		SecurityContextHolder.setContext(contexto);
	}

	UUID criar(UUID empresa, String nome, String valor) {
		return EmpresaContexto.executarComo(empresa, () -> transacao
			.execute(s -> amostras.save(new AmostraAuditavel(empresa, nome, new BigDecimal(valor))).getId()));
	}

	List<Entrada> historicoDe(UUID empresa, UUID registro) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar(ENTIDADE, registro, 0, 100).itens()));
	}

	// --- CA-2 e CA-3 ---

	@Test
	void ca2_alteracaoRegistraAutorCamposAntesEDepoisEMotivo() {
		UUID a = BancoComoDono.criarEmpresa(true);
		comoUsuario(UUID.randomUUID(), "Sr. Lessa", a);
		UUID id = criar(a, "Nome antigo", "100.00");

		EmpresaContexto.executarComo(a, () -> transacao.executeWithoutResult(s -> auditoria.comMotivo(
				"Correção de cadastro", () -> {
					AmostraAuditavel amostra = amostras.findById(id).orElseThrow();
					amostra.setNome("Nome novo");
					amostra.setValor(new BigDecimal("150.50"));
				})));

		Entrada ultima = historicoDe(a, id).getFirst();
		assertThat(ultima.operacao()).isEqualTo(Operacao.ALTERACAO);
		assertThat(ultima.autorNome()).isEqualTo("Sr. Lessa");
		assertThat(ultima.autorTipo()).isEqualTo("usuario");
		assertThat(ultima.ocorridoEm()).isNotNull();
		assertThat(ultima.motivo()).isEqualTo("Correção de cadastro");
		assertThat(ultima.alteracoes()).containsExactlyInAnyOrder(
				new Alteracao("nome", "Nome antigo", "Nome novo", false),
				new Alteracao("valor", "100", "150.5", false));
	}

	@Test
	void ca3_criacaoTemOsValoresIniciaisESalvarSemMudarNaoRegistra() {
		UUID a = BancoComoDono.criarEmpresa(true);
		comoUsuario(UUID.randomUUID(), "Sr. Lessa", a);
		UUID id = criar(a, "Inicial", "10.00");

		EmpresaContexto.executarComo(a, () -> transacao.executeWithoutResult(s -> {
			AmostraAuditavel amostra = amostras.findById(id).orElseThrow();
			amostra.setNome("Inicial");
			amostras.save(amostra);
		}));

		List<Entrada> entradas = historicoDe(a, id);
		assertThat(entradas).hasSize(1);
		assertThat(entradas.getFirst().operacao()).isEqualTo(Operacao.CRIACAO);
		assertThat(entradas.getFirst().alteracoes()).contains(new Alteracao("nome", null, "Inicial", false),
				new Alteracao("valor", null, "10", false));
	}

	// --- CA-4 e CA-8: pela API, com sessão ---

	@Test
	void ca4_semMotivoResponde422ENadaMuda() throws Exception {
		Cenario c = cenarioComDiretorLogado();

		for (String motivo : new String[] { null, "", "   " }) {
			String corpo = motivo == null ? "{\"nome\": \"Outro\", \"valor\": 1}"
					: "{\"nome\": \"Outro\", \"valor\": 1, \"motivo\": \"" + motivo + "\"}";
			MockHttpServletResponse r = mvc.perform(c.api.comSessao(put("/api/teste/amostras-auditaveis/" + c.registro))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content(corpo)).andReturn().getResponse();
			assertThat(r.getStatus()).isEqualTo(422);
			assertThat(r.getContentType()).startsWith("application/problem+json");
			assertThat((String) JsonPath.read(r.getContentAsString(), "$.title")).isEqualTo("Informe o motivo.");
		}
		List<Entrada> entradas = historicoDe(c.empresa, c.registro);
		assertThat(entradas).extracting(Entrada::operacao).containsExactly(Operacao.CRIACAO);
		assertThat(nomeDe(c.empresa, c.registro)).isEqualTo("Original");
	}

	@Test
	void ca8_oAutorVemDaSessaoENaoDoCorpoDaRequisicao() throws Exception {
		Cenario c = cenarioComDiretorLogado();

		MockHttpServletResponse r = mvc.perform(c.api.comSessao(put("/api/teste/amostras-auditaveis/" + c.registro))
			.with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"nome": "Alterado", "valor": 2, "motivo": "Ajuste", "autor": "Fulano Intruso"}""")).andReturn()
			.getResponse();

		assertThat(r.getStatus()).isEqualTo(200);
		Entrada ultima = historicoDe(c.empresa, c.registro).getFirst();
		assertThat(ultima.autorNome()).isEqualTo("Diretor da Auditoria");
		assertThat(ultima.autorId()).isEqualTo(c.diretor);
		assertThat(ultima.motivo()).isEqualTo("Ajuste");
	}

	record Cenario(UUID empresa, UUID diretor, UUID registro, ClienteDaApi api) {
	}

	Cenario cenarioComDiretorLogado() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		String email = "auditoria." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID diretor = BancoComoDono.criarUsuario("Diretor da Auditoria", email, SENHA, true);
		BancoComoDono.vincular(empresa, diretor, "diretor", true);
		comoUsuario(diretor, "Diretor da Auditoria", empresa);
		UUID registro = criar(empresa, "Original", "1.00");
		SecurityContextHolder.clearContext();
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return new Cenario(empresa, diretor, registro, api);
	}

	// --- CA-5, CA-6 e CA-7 ---

	@Test
	void ca5_aAplicacaoNaoAlteraNemApagaHistorico() {
		UUID a = BancoComoDono.criarEmpresa(true);
		comoUsuario(UUID.randomUUID(), "Sr. Lessa", a);
		UUID id = criar(a, "Imutável", "1.00");

		for (String sql : List.of("update movia.historico set motivo = 'adulterado' where registro_id = ?",
				"delete from movia.historico where registro_id = ?")) {
			assertThatThrownBy(() -> EmpresaContexto.executarComo(a,
					() -> transacao.executeWithoutResult(s -> jdbc.sql(sql).param(id).update())))
				.isInstanceOf(DataAccessException.class)
				.hasStackTraceContaining("permission denied");
		}
		assertThat(historicoDe(a, id)).hasSize(1);
	}

	@Test
	void ca6_seAAlteracaoFalhaDepoisDoHistoricoNadaFicaGravado() {
		UUID a = BancoComoDono.criarEmpresa(true);
		comoUsuario(UUID.randomUUID(), "Sr. Lessa", a);
		UUID id = criar(a, "Antes", "1.00");

		assertThatThrownBy(() -> EmpresaContexto.executarComo(a, () -> transacao.executeWithoutResult(s -> {
			amostras.findById(id).orElseThrow().setNome("Depois");
			amostras.flush();
			throw new IllegalStateException("falha depois de gravar o histórico");
		}))).isInstanceOf(IllegalStateException.class);

		assertThat(historicoDe(a, id)).hasSize(1);
		assertThat(nomeDe(a, id)).isEqualTo("Antes");
	}

	@Test
	void ca6_seOHistoricoFalhaAAlteracaoEhDesfeita() {
		UUID a = BancoComoDono.criarEmpresa(true);
		comoUsuario(UUID.randomUUID(), "Sr. Lessa", a);
		UUID id = criar(a, "Antes", "1.00");

		assertThatThrownBy(() -> EmpresaContexto.executarComo(a, () -> transacao
			.executeWithoutResult(s -> queFalham.findById(id).orElseThrow().setNome("Depois"))))
			.isInstanceOf(RuntimeException.class);

		assertThat(nomeDe(a, id)).isEqualTo("Antes");
	}

	String nomeDe(UUID empresa, UUID id) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> amostras.findById(id).orElseThrow().getNome()));
	}

	@Test
	void ca7_noContextoDeBSoAparecemRegistrosDeB() {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		comoUsuario(UUID.randomUUID(), "Sr. Lessa", a);
		UUID deA = criar(a, "De A", "1.00");
		comoUsuario(UUID.randomUUID(), "Diretor B", b);
		criar(b, "De B", "1.00");

		assertThat(historicoDe(b, deA)).isEmpty();
		List<UUID> empresasVistas = EmpresaContexto.executarComo(b, () -> transacao
			.execute(s -> jdbc.sql("select empresa_id from movia.historico").query(UUID.class).list()));
		assertThat(empresasVistas).containsOnly(b);
	}

	// --- CA-9 e CA-10 ---

	@Test
	void ca9_alteracaoFeitaPorJobRegistraSistemaComONomeDaTarefa() {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		comoUsuario(UUID.randomUUID(), "Sr. Lessa", a);
		UUID id = criar(a, "Antes do job", "1.00");
		SecurityContextHolder.clearContext();

		executor.executarEmCadaEmpresaAtiva("reajuste de teste", empresa -> {
			if (empresa.equals(a)) {
				amostras.findById(id).orElseThrow().setNome("Depois do job");
			}
		});

		Entrada ultima = historicoDe(a, id).getFirst();
		assertThat(ultima.autorTipo()).isEqualTo("sistema");
		assertThat(ultima.autorNome()).isEqualTo("Sistema");
		assertThat(ultima.tarefa()).isEqualTo("reajuste de teste");
		assertThat(historicoDe(b, id)).isEmpty();
	}

	@Test
	void ca10_campoSensivelApareceSoComoValorAlterado(CapturedOutput saida) {
		UUID a = BancoComoDono.criarEmpresa(true);
		comoUsuario(UUID.randomUUID(), "Sr. Lessa", a);
		UUID id = criar(a, "Com segredo", "1.00");

		EmpresaContexto.executarComo(a, () -> transacao
			.executeWithoutResult(s -> amostras.findById(id).orElseThrow().setSegredo("CNH-12345678900")));

		Entrada ultima = historicoDe(a, id).getFirst();
		assertThat(ultima.alteracoes()).containsExactly(new Alteracao("segredo", null, null, true));
		assertThat(saida.getOut() + saida.getErr()).doesNotContain("CNH-12345678900");
		String bruto = EmpresaContexto.executarComo(a, () -> transacao.execute(s -> jdbc
			.sql("select string_agg(alteracoes::text, ' ') from movia.historico where registro_id = ?")
			.param(id)
			.query(String.class)
			.single()));
		assertThat(bruto).doesNotContain("CNH-12345678900");
	}

	// --- CA-14 ---

	@Test
	void ca14_consultaPaginadaDoMaisRecenteParaOMaisAntigo() {
		UUID a = BancoComoDono.criarEmpresa(true);
		comoUsuario(UUID.randomUUID(), "Sr. Lessa", a);
		UUID id = criar(a, "v0", "1.00");
		for (int i = 1; i <= 5; i++) {
			String nome = "v" + i;
			EmpresaContexto.executarComo(a,
					() -> transacao.executeWithoutResult(s -> amostras.findById(id).orElseThrow().setNome(nome)));
		}

		List<HistoricoDeRegistros.Pagina> paginas = EmpresaContexto.executarComo(a, () -> transacao.execute(
				s -> List.of(historico.consultar(ENTIDADE, id, 0, 2), historico.consultar(ENTIDADE, id, 1, 2),
						historico.consultar(ENTIDADE, id, 2, 2))));

		assertThat(paginas.getFirst().total()).isEqualTo(6);
		assertThat(paginas.getFirst().totalDePaginas()).isEqualTo(3);
		List<String> nomes = paginas.stream()
			.flatMap(p -> p.itens().stream())
			.map(e -> e.alteracoes().stream().filter(x -> x.campo().equals("nome")).findFirst().orElseThrow().depois())
			.toList();
		assertThat(nomes).containsExactly("v5", "v4", "v3", "v2", "v1", "v0");
	}

}
