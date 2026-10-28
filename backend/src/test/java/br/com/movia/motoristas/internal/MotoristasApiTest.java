package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/** Lista, ficha e "mostrar" de motoristas (demanda 013a): permissões, máscaras, leituras e isolamento. */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class MotoristasApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	// Rogério Campos no seed (013a, "Dados de teste").
	static final String CPF = "00933990731";
	static final String CNH = "00000094535";

	@Autowired
	MockMvc mvc;

	@Autowired
	Motoristas motoristas;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	HistoricoDeRegistros historico;

	UUID criarMotorista(UUID empresa, String nome, String cpf, String cnh, String categoria, LocalDate admissao) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> motoristas
			.saveAndFlush(new Motorista(empresa, nome, cpf, "31900001009", cnh, categoria, admissao))
			.getId()));
	}

	UUID criarRogerio(UUID empresa) {
		return criarMotorista(empresa, "Rogério Campos", CPF, CNH, "D", LocalDate.of(2012, 9, 24));
	}

	record Usuario(ClienteDaApi api, UUID id, String nome) {
	}

	Usuario entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		String nome = "Usuário " + perfil;
		UUID usuario = BancoComoDono.criarUsuario(nome, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return new Usuario(api, usuario, nome);
	}

	MockHttpServletResponse listar(ClienteDaApi api) throws Exception {
		return mvc.perform(api.comSessao(get("/api/motoristas"))).andReturn().getResponse();
	}

	MockHttpServletResponse ficha(ClienteDaApi api, UUID id) throws Exception {
		return mvc.perform(api.comSessao(get("/api/motoristas/" + id))).andReturn().getResponse();
	}

	MockHttpServletResponse mostrar(ClienteDaApi api, UUID id, String campo) throws Exception {
		return mvc.perform(api.comSessao(post("/api/motoristas/" + id + "/mostrar/" + campo)).with(csrf()))
			.andReturn()
			.getResponse();
	}

	List<HistoricoDeRegistros.Entrada> leiturasDe(UUID empresa, UUID motorista) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> historico
			.consultar("motorista", motorista, 0, 50)
			.itens()
			.stream()
			.filter(e -> e.operacao() == Operacao.LEITURA)
			.toList()));
	}

	@Test
	void ca2_manutencaoClienteEMotoristaRecebem403NaListaNaFichaENoMostrar() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID rogerio = criarRogerio(empresa);

		for (String perfil : List.of("manutencao", "cliente", "motorista")) {
			ClienteDaApi api = entrarComo(empresa, perfil).api();
			for (MockHttpServletResponse r : List.of(listar(api), ficha(api, rogerio), mostrar(api, rogerio, "cpf"))) {
				assertThat(r.getStatus()).as(perfil).isEqualTo(403);
				assertThat(r.getContentType()).startsWith("application/problem+json");
				assertThat((String) JsonPath.read(r.getContentAsString(), "$.title"))
					.isEqualTo("Seu perfil não tem acesso a esta área.");
			}
		}
		assertThat(leiturasDe(empresa, rogerio)).isEmpty();
	}

	@Test
	void rn11_administradorDiretorAdministrativoETrafegoVeemALista() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		criarMotorista(empresa, "Bruno Carvalho", "10000000019", "00000000001", "D", null);
		criarRogerio(empresa);

		for (String perfil : List.of("administrador", "diretor", "administrativo", "trafego")) {
			MockHttpServletResponse r = listar(entrarComo(empresa, perfil).api());
			assertThat(r.getStatus()).as(perfil).isEqualTo(200);
			assertThat(JsonPath.<List<String>>read(r.getContentAsString(), "$[*].nome")).as(perfil)
				.containsExactly("Bruno Carvalho", "Rogério Campos");
		}
	}

	@Test
	void ca5_listaTrazNomeTelefoneCategoriaEAdmissaoSemCpfNemCnh() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		criarRogerio(empresa);

		String json = listar(entrarComo(empresa, "diretor").api()).getContentAsString();
		assertThat(JsonPath.<Map<String, Object>>read(json, "$[0]")).containsOnlyKeys("id", "nome", "telefone",
				"cnhCategoria", "admissao", "ativo", "desativadoEm", "motivoDesativacao", "situacaoDocumental", "cargo");
		// 051a: o cargo, com o nome e o código do padrão, sem CPF nem CNH.
		assertThat((String) JsonPath.read(json, "$[0].cargo.nome")).isEqualTo("Motorista");
		assertThat((String) JsonPath.read(json, "$[0].telefone")).isEqualTo("31900001009");
		assertThat((String) JsonPath.read(json, "$[0].cnhCategoria")).isEqualTo("D");
		assertThat((String) JsonPath.read(json, "$[0].admissao")).isEqualTo("2012-09-24");
		assertThat(json).doesNotContain(CPF, "009.339.907-31", CNH, "339.907", "4535");
	}

	@Test
	/**
	 * Com a 011b, a ficha passa a trazer o estado calculado pelos documentos (situacaoDocumental); com a 034,
	 * a ausência de hoje para o chip (ausenciaHoje).
	 */
	void ca13_fichaTrazCpfECnhMascaradosEOEstadoCalculado() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID rogerio = criarRogerio(empresa);

		MockHttpServletResponse r = ficha(entrarComo(empresa, "trafego").api(), rogerio);
		assertThat(r.getStatus()).isEqualTo(200);
		String json = r.getContentAsString();
		assertThat(JsonPath.<Map<String, Object>>read(json, "$")).containsOnlyKeys("id", "nome", "cpfMascarado",
				"telefone", "cnhNumeroMascarado", "cnhCategoria", "admissao", "ativo", "desativadoEm",
				"motivoDesativacao", "versao", "situacaoDocumental", "ausenciaHoje", "cargo");
		assertThat((String) JsonPath.read(json, "$.cpfMascarado")).isEqualTo("***.339.907-**");
		assertThat((String) JsonPath.read(json, "$.cnhNumeroMascarado")).isEqualTo("*******4535");
		assertThat(json).doesNotContain(CPF, "009.339.907-31", CNH);
		assertThat(json.toLowerCase()).doesNotContain("pode dirigir", "escalado", "estado", "validade");
	}

	@Test
	void ca14_idInexistenteResponde404() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi api = entrarComo(empresa, "diretor").api();

		MockHttpServletResponse r = ficha(api, UUID.randomUUID());
		assertThat(r.getStatus()).isEqualTo(404);
		assertThat(r.getContentType()).startsWith("application/problem+json");
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.title")).isEqualTo("Motorista não encontrado.");
	}

	@Test
	void ca16_mostrarCpfDevolveOValorERegistraCadaLeituraSemOValor() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID rogerio = criarRogerio(empresa);
		Usuario diretor = entrarComo(empresa, "diretor");

		MockHttpServletResponse r = mostrar(diretor.api(), rogerio, "cpf");
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.valor")).isEqualTo(CPF);

		List<HistoricoDeRegistros.Entrada> leituras = leiturasDe(empresa, rogerio);
		assertThat(leituras).hasSize(1);
		HistoricoDeRegistros.Entrada leitura = leituras.getFirst();
		assertThat(leitura.autorId()).isEqualTo(diretor.id());
		assertThat(leitura.autorNome()).isEqualTo(diretor.nome());
		assertThat(leitura.ocorridoEm()).isBetween(Instant.now().minus(Duration.ofMinutes(1)), Instant.now());
		assertThat(leitura.alteracoes()).containsExactly(new HistoricoDeRegistros.Alteracao("cpf", null, null, true));

		// Cada "mostrar" é uma leitura nova.
		mostrar(diretor.api(), rogerio, "cpf");
		assertThat(leiturasDe(empresa, rogerio)).hasSize(2);
	}

	@Test
	void ca17_administrativoMostraACnhERegistraALeituraDoCampo() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID rogerio = criarRogerio(empresa);
		Usuario administrativo = entrarComo(empresa, "administrativo");

		MockHttpServletResponse r = mostrar(administrativo.api(), rogerio, "cnh");
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.valor")).isEqualTo(CNH);
		assertThat(leiturasDe(empresa, rogerio)).singleElement().satisfies(e -> {
			assertThat(e.autorNome()).isEqualTo(administrativo.nome());
			assertThat(e.alteracoes()).extracting(HistoricoDeRegistros.Alteracao::campo).containsExactly("cnhNumero");
		});
	}

	@Test
	void ca18_trafegoTambemMostra_eALeituraFicaRegistrada() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID rogerio = criarRogerio(empresa);
		Usuario trafego = entrarComo(empresa, "trafego");

		MockHttpServletResponse r = mostrar(trafego.api(), rogerio, "cpf");
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.valor")).isEqualTo(CPF);
		assertThat(leiturasDe(empresa, rogerio)).singleElement()
			.satisfies(e -> assertThat(e.autorNome()).isEqualTo(trafego.nome()));
	}

	@Test
	void ca19_seAGravacaoDaLeituraFalhaOValorNaoSai() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID rogerio = criarRogerio(empresa);
		ClienteDaApi diretor = entrarComo(empresa, "diretor").api();

		// A gravação no histórico falha de verdade no banco: o papel da aplicação perde o INSERT.
		executarComoDono("revoke insert on movia.historico from movia_app");
		Throwable erro;
		try {
			erro = catchThrowable(() -> mostrar(diretor, rogerio, "cpf"));
		}
		finally {
			executarComoDono("grant insert on movia.historico to movia_app");
		}
		// Sem resposta com o valor: a exceção sobe e vira o erro 500 padrão, sem mensagem.
		assertThat(erro).isNotNull();
		StringWriter pilha = new StringWriter();
		erro.printStackTrace(new PrintWriter(pilha));
		assertThat(pilha.toString()).contains("permission denied").doesNotContain(CPF, "339.907");
		assertThat(leiturasDe(empresa, rogerio)).isEmpty();
	}

	@Test
	void ca20_mostrarNaoVaiParaCacheNemParaOLogNemParaOHistorico(CapturedOutput saida) throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID rogerio = criarRogerio(empresa);
		ClienteDaApi diretor = entrarComo(empresa, "diretor").api();

		for (String campo : List.of("cpf", "cnh")) {
			MockHttpServletResponse r = mostrar(diretor, rogerio, campo);
			assertThat(r.getStatus()).isEqualTo(200);
			assertThat(r.getHeader("Cache-Control")).contains("no-store");
		}
		assertThat(saida.getAll()).doesNotContain(CPF, "009.339.907-31", CNH);
		String historicoBruto = EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> jdbc
			.sql("select coalesce(string_agg(alteracoes::text || coalesce(detalhe::text, ''), ''), '') "
					+ "from movia.historico where registro_id = ?")
			.param(rogerio)
			.query(String.class)
			.single()));
		assertThat(historicoBruto).doesNotContain(CPF, CNH).contains("\"sensivel\": true");
	}

	@Test
	void rn10_criacaoGravaCpfECnhNoHistoricoSemValor() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID rogerio = criarRogerio(empresa);

		List<HistoricoDeRegistros.Alteracao> alteracoes = EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("motorista", rogerio, 0, 10)))
			.itens()
			.getFirst()
			.alteracoes();
		assertThat(alteracoes).contains(new HistoricoDeRegistros.Alteracao("cpf", null, null, true),
				new HistoricoDeRegistros.Alteracao("cnhNumero", null, null, true));
		assertThat(alteracoes).filteredOn(a -> a.campo().equals("nome"))
			.extracting(HistoricoDeRegistros.Alteracao::depois)
			.containsExactly("Rogério Campos");
	}

	@Test
	void ca21_cadaEmpresaSoVeOsSeusMotoristas_mesmoComOMesmoCpf() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID deA = criarRogerio(a);
		UUID deB = criarMotorista(b, "Rogério Campos (B)", CPF, CNH, "E", null);
		ClienteDaApi diretorDeB = entrarComo(b, "diretor").api();

		String json = listar(diretorDeB).getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$[*].id")).containsExactly(deB.toString());
		assertThat(ficha(diretorDeB, deA).getStatus()).isEqualTo(404);
		MockHttpServletResponse r = mostrar(diretorDeB, deA, "cpf");
		assertThat(r.getStatus()).isEqualTo(404);
		assertThat(r.getContentAsString()).doesNotContain(CPF);
		assertThat(leiturasDe(a, deA)).isEmpty();
		assertThat(leiturasDe(b, deA)).isEmpty();
		assertThat(leiturasDe(b, deB)).isEmpty();

		EmpresaContexto.executarComo(b, () -> transacao.executeWithoutResult(s -> {
			assertThat(motoristas.findAll()).extracting(Motorista::getEmpresaId).containsOnly(b);
			assertThat(motoristas.findById(deA)).isEmpty();
			assertThat(jdbc.sql("select empresa_id from movia.motorista").query(UUID.class).list()).containsOnly(b);
		}));
	}

	@Test
	void ca22_bancoRecusaCpfOuCnhRepetidosNaMesmaEmpresa() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		criarRogerio(empresa);

		assertThatThrownBy(() -> criarMotorista(empresa, "Outro", CPF, "99999999999", "D", null))
			.isInstanceOf(DataIntegrityViolationException.class);
		assertThatThrownBy(() -> criarMotorista(empresa, "Outro", "98765432100", CNH, "D", null))
			.isInstanceOf(DataIntegrityViolationException.class);
	}

	@Test
	void mostrarCampoDesconhecidoResponde404SemRegistrar() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID rogerio = criarRogerio(empresa);

		assertThat(mostrar(entrarComo(empresa, "diretor").api(), rogerio, "telefone").getStatus()).isEqualTo(404);
		assertThat(leiturasDe(empresa, rogerio)).isEmpty();
	}

	@Test
	void mascaras() {
		assertThat(Motorista.mascararCpf(CPF)).isEqualTo("***.339.907-**");
		assertThat(Motorista.mascararCnh(CNH)).isEqualTo("*******4535");
	}

	private static void executarComoDono(String sql) throws SQLException {
		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement()) {
			st.execute(sql);
		}
	}

}
