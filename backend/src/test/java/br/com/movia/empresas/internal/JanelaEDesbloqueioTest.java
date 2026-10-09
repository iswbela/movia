package br.com.movia.empresas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;
import br.com.movia.teste.RelogioDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * Janela de 24 horas, resumo do e-mail com segredo, texto novo do bloqueio e encerramento do
 * bloqueio (demanda 021-b), com os valores padrão: 5 falhas, 15 minutos e janela de 24 horas. O
 * relógio começa em 08/10/2026 10:00 (Brasília), e a tabela de tentativas começa vazia em cada teste.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
@Import(JanelaEDesbloqueioTest.Relogio.class)
class JanelaEDesbloqueioTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final String ERRADA = "Senha-Errada-77";
	static final Instant DEZ_HORAS = RelogioDeTeste.brasilia(2026, 10, 8, 10, 0, 0);
	static final String TITULO_429 = "Muitas tentativas de entrada.";
	static final String NINGUEM = "ninguem@exemplo.com.br";

	/** Um segundo segredo fictício, para simular a troca do segredo (CA-8). */
	static final String OUTRO_SEGREDO = "outro-segredo-ficticio-dos-testes-0002";

	@TestConfiguration(proxyBeanMethods = false)
	static class Relogio {

		@Bean
		RelogioDeTeste relogioDeTeste() {
			return new RelogioDeTeste(DEZ_HORAS);
		}

	}

	@Autowired
	MockMvc mvc;

	@Autowired
	RelogioDeTeste relogio;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	TentativasDeLogin tentativas;

	String sufixo;

	@BeforeEach
	void preparar() throws SQLException {
		relogio.ajustar(DEZ_HORAS);
		sufixo = UUID.randomUUID().toString().substring(0, 8);
		comoDono("delete from movia.tentativa_de_login");
	}

	// --- Apoio ---

	/** E-mail do "Sr. Lessa" deste teste: único, e mascarado no log como di***@exemplo.com.br. */
	String lessa() {
		return "diretor.lessa." + sufixo + "@exemplo.com.br";
	}

	/** Diretor ativo com uma empresa ativa, como o Sr. Lessa do seed. Devolve a empresa. */
	UUID criarLessa() {
		UUID empresa = BancoComoDono.criarEmpresa("Irmãos Lessa " + sufixo, true);
		UUID usuario = BancoComoDono.criarUsuario("Ronaldo Lessa", lessa(), SENHA, true);
		BancoComoDono.vincular(empresa, usuario, "diretor", true);
		return empresa;
	}

	static Instant brasilia(int dia, int hora, int minuto) {
		return RelogioDeTeste.brasilia(2026, 10, dia, hora, minuto, 0);
	}

	MockHttpServletResponse entrar(String email, String senha) throws Exception {
		return new ClienteDaApi(mvc).entrar(email, senha, false);
	}

	MockHttpServletResponse errarEm(Instant quando, String email) throws Exception {
		relogio.ajustar(quando);
		return entrar(email, ERRADA);
	}

	List<MockHttpServletResponse> errar(String email, int vezes) throws Exception {
		List<MockHttpServletResponse> respostas = new ArrayList<>();
		for (int i = 0; i < vezes; i++) {
			respostas.add(entrar(email, ERRADA));
		}
		return respostas;
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object valor = JsonPath.read(r.getContentAsString(), caminho);
		return valor == null ? null : valor.toString();
	}

	static String detalheNovo(String hora) {
		return "Tente novamente às " + hora
				+ " (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa.";
	}

	static void assertBloqueado(MockHttpServletResponse r, String hora, int segundos) throws Exception {
		assertThat(r.getStatus()).isEqualTo(429);
		assertThat(r.getContentType()).startsWith("application/problem+json");
		assertThat(json(r, "$.title")).isEqualTo(TITULO_429);
		assertThat(json(r, "$.detail")).isEqualTo(detalheNovo(hora));
		assertThat(r.getHeader("Retry-After")).isEqualTo(String.valueOf(segundos));
		assertThat(r.getCookie(ClienteDaApi.COOKIE)).isNull();
	}

	static void assertRecusado(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(401);
		assertThat(json(r, "$.title")).isEqualTo("E-mail ou senha incorretos.");
		assertThat(r.getHeader("Retry-After")).isNull();
	}

	static void comoDono(String sql) throws SQLException {
		try (Connection c = BancoComoDono.conectar(); var st = c.createStatement()) {
			st.execute(sql);
		}
	}

	static long linhasNaTabela() throws SQLException {
		try (Connection c = BancoComoDono.conectar(); var st = c.createStatement();
				ResultSet rs = st.executeQuery("select count(*) from movia.tentativa_de_login")) {
			rs.next();
			return rs.getLong(1);
		}
	}

	/** Resumo calculado pela função do banco, com o papel dono (a aplicação não pode chamá-la). */
	static byte[] resumo(String email, String segredo) throws SQLException {
		try (Connection c = BancoComoDono.conectar();
				PreparedStatement st = c.prepareStatement("select movia.resumo_do_email_com_segredo(?, ?)")) {
			st.setString(1, email);
			st.setString(2, segredo);
			try (ResultSet rs = st.executeQuery()) {
				rs.next();
				return rs.getBytes(1);
			}
		}
	}

	/** Falha gravada direto pela função do banco, com instante, segredo e prazo escolhidos pelo teste. */
	boolean falhaGravada(String email, String segredo, Instant quando, Duration prazo) {
		return jdbc.sql("""
				select bloqueou
				  from movia.registrar_falha_de_login(?, ?, ?, 5, make_interval(secs => ?), make_interval(hours => 24))""")
			.params(email, segredo, quando.atOffset(ZoneOffset.UTC), prazo.toSeconds())
			.query(Boolean.class)
			.single();
	}

	long historico(UUID empresa) {
		return EmpresaContexto.executarComo(empresa, () -> transacao
			.execute(s -> jdbc.sql("select count(*) from movia.historico").query(Long.class).single()));
	}

	// --- Janela de 24 horas ---

	@Test
	void ca1_falhaCom23h59DepoisDaAnteriorAindaContaComoSeguida() throws Exception {
		criarLessa();
		for (int minuto = 0; minuto < 4; minuto++) {
			assertRecusado(errarEm(brasilia(8, 10, minuto), lessa()));
		}

		assertBloqueado(errarEm(brasilia(9, 10, 2), lessa()), "10:17", 900);
	}

	@Test
	void ca2_falhaCom24h01DepoisDaAnteriorRecomecaAContagem() throws Exception {
		criarLessa();
		for (int minuto = 0; minuto < 4; minuto++) {
			assertRecusado(errarEm(brasilia(8, 10, minuto), lessa()));
		}

		assertRecusado(errarEm(brasilia(9, 10, 4), lessa()));
		for (int minuto = 5; minuto <= 7; minuto++) {
			assertRecusado(errarEm(brasilia(9, 10, minuto), lessa()));
		}
		assertBloqueado(errarEm(brasilia(9, 10, 8), lessa()), "10:23", 900);
	}

	@Test
	void ca3_aJanelaContaDesdeAAnteriorEExatamente24HorasAindaConta() throws Exception {
		assertRecusado(errarEm(brasilia(8, 10, 0), NINGUEM));
		assertRecusado(errarEm(brasilia(9, 9, 0), NINGUEM));
		assertRecusado(errarEm(brasilia(10, 8, 0), NINGUEM));
		assertRecusado(errarEm(brasilia(11, 7, 0), NINGUEM));

		MockHttpServletResponse quinta = errarEm(brasilia(12, 7, 0), NINGUEM);
		assertThat(quinta.getStatus()).isEqualTo(429);
		assertThat(json(quinta, "$.detail")).isEqualTo(detalheNovo("07:15"));
	}

	// --- Limpeza ---

	@Test
	void ca6_aLimpezaApagaFalhasForaDaJanelaEBloqueiosVencidosEMantemOResto() throws Exception {
		String a = "a.limpeza@exemplo.com.br";
		String b = "b.limpeza@exemplo.com.br";
		String c = "c.limpeza@exemplo.com.br";
		String d = "d.limpeza@exemplo.com.br";
		String e = "e.limpeza@exemplo.com.br";
		Duration quinzeMinutos = Duration.ofMinutes(15);
		falhaGravada(a, SEGREDO_DO_LOGIN, brasilia(7, 9, 58), quinzeMinutos);
		falhaGravada(a, SEGREDO_DO_LOGIN, brasilia(7, 9, 59), quinzeMinutos);
		falhaGravada(b, SEGREDO_DO_LOGIN, brasilia(7, 10, 0), quinzeMinutos);
		falhaGravada(b, SEGREDO_DO_LOGIN, brasilia(7, 10, 1), quinzeMinutos);
		for (int i = 0; i < 5; i++) {
			falhaGravada(c, SEGREDO_DO_LOGIN, brasilia(8, 9, 50), quinzeMinutos);
			falhaGravada(d, SEGREDO_DO_LOGIN, brasilia(8, 9, 30), quinzeMinutos);
			falhaGravada(e, SEGREDO_DO_LOGIN, brasilia(7, 9, 0), Duration.ofHours(48));
		}
		assertThat(linhasNaTabela()).isEqualTo(5);

		tentativas.limparTentativasAntigas();

		assertThat(linhasNaTabela()).isEqualTo(3);
		Set<String> restantes = new HashSet<>();
		try (Connection con = BancoComoDono.conectar(); var st = con.createStatement();
				ResultSet rs = st.executeQuery("select email_resumo from movia.tentativa_de_login")) {
			while (rs.next()) {
				restantes.add(java.util.HexFormat.of().formatHex(rs.getBytes(1)));
			}
		}
		assertThat(restantes).containsExactlyInAnyOrder(hex(b), hex(c), hex(e));

		for (MockHttpServletResponse r : errar(a, 4)) {
			assertRecusado(r);
		}
		List<MockHttpServletResponse> deB = errar(b, 3);
		assertRecusado(deB.get(0));
		assertRecusado(deB.get(1));
		assertThat(deB.get(2).getStatus()).isEqualTo(429);
		assertBloqueado(entrar(c, ERRADA), "10:05", 300);
		assertThat(entrar(e, SENHA).getStatus()).isEqualTo(429);
	}

	static String hex(String email) throws SQLException {
		return java.util.HexFormat.of().formatHex(resumo(email, SEGREDO_DO_LOGIN));
	}

	// --- Resumo do e-mail ---

	/** As cinco formas equivalentes do CA-7, nesta ordem. */
	static final List<String> FORMAS_DE_JOAO = List.of("joão.teste@exemplo.com.br",
			"joão.teste@exemplo.com.br", "  JOÃO.Teste@Exemplo.com.br  ",
			" joão.teste@exemplo.com.br", "ｊｏãｏ.teste@exemplo.com.br");

	@Test
	void ca7_formasEquivalentesDoMesmoEmailContamNoMesmoContador() throws Exception {
		List<MockHttpServletResponse> respostas = new ArrayList<>();
		for (String forma : FORMAS_DE_JOAO) {
			respostas.add(entrar(forma, ERRADA));
		}
		for (int i = 0; i < 4; i++) {
			assertRecusado(respostas.get(i));
		}
		assertBloqueado(respostas.get(4), "10:15", 900);
		assertBloqueado(entrar(FORMAS_DE_JOAO.getFirst(), ERRADA), "10:15", 900);
	}

	@Test
	void ca7_noCalculoDoResumoAsCincoFormasDaoOMesmoESemTilDaOutro() throws Exception {
		byte[] primeiro = resumo(FORMAS_DE_JOAO.getFirst(), SEGREDO_DO_LOGIN);
		for (String forma : FORMAS_DE_JOAO) {
			assertThat(resumo(forma, SEGREDO_DO_LOGIN)).as(forma).isEqualTo(primeiro);
		}
		assertThat(resumo("joao.teste@exemplo.com.br", SEGREDO_DO_LOGIN)).isNotEqualTo(primeiro);
	}

	@Test
	void ca8_outroSegredoDaOutroResumo() throws Exception {
		String email = "diretor.lessa@exemplo.com.br";
		assertThat(resumo(email, SEGREDO_DO_LOGIN)).isEqualTo(resumo(email, SEGREDO_DO_LOGIN))
			.hasSize(32)
			.isNotEqualTo(resumo(email, OUTRO_SEGREDO));
	}

	@Test
	void ca8_trocarOSegredoEsqueceAsFalhasGravadasComOAnterior() throws Exception {
		criarLessa();
		// O backend dos testes usa SEGREDO_DO_LOGIN; as 4 falhas abaixo vêm de um backend com outro.
		for (int i = 0; i < 4; i++) {
			assertThat(falhaGravada(lessa(), OUTRO_SEGREDO, DEZ_HORAS, Duration.ofMinutes(15))).isFalse();
		}

		for (MockHttpServletResponse r : errar(lessa(), 4)) {
			assertRecusado(r);
		}
		assertBloqueado(entrar(lessa(), ERRADA), "10:15", 900);
	}

	@Test
	void ca9_aTabelaNaoGuardaSha256PuroNemOEmailEAFuncaoAntigaNaoExiste() throws Exception {
		String digitado = " Diretor.Lessa@Exemplo.com.br ";
		assertRecusado(entrar(digitado, ERRADA));

		List<byte[]> resumos = new ArrayList<>();
		List<String> linhasEmTexto = new ArrayList<>();
		try (Connection c = BancoComoDono.conectar(); var st = c.createStatement();
				ResultSet rs = st.executeQuery("select t.email_resumo, t::text from movia.tentativa_de_login t")) {
			while (rs.next()) {
				resumos.add(rs.getBytes(1));
				linhasEmTexto.add(rs.getString(2));
			}
		}
		assertThat(resumos).hasSize(1);
		MessageDigest sha256 = MessageDigest.getInstance("SHA-256");
		assertThat(resumos.getFirst())
			.isNotEqualTo(sha256.digest("diretor.lessa@exemplo.com.br".getBytes(StandardCharsets.UTF_8)))
			.isNotEqualTo(sha256.digest(digitado.getBytes(StandardCharsets.UTF_8)))
			.isEqualTo(resumo("diretor.lessa@exemplo.com.br", SEGREDO_DO_LOGIN));
		assertThat(linhasEmTexto.getFirst()).doesNotContainIgnoringCase("lessa").doesNotContain("@");

		try (Connection c = BancoComoDono.conectar(); var st = c.createStatement(); ResultSet rs = st.executeQuery("""
				select count(*) filter (where a.atttypid in ('text'::regtype, 'varchar'::regtype, 'bpchar'::regtype,
				                                            'json'::regtype, 'jsonb'::regtype)),
				       to_regprocedure('movia.resumo_do_email(text)') is null
				  from pg_attribute a
				 where a.attrelid = 'movia.tentativa_de_login'::regclass and a.attnum > 0 and not a.attisdropped""")) {
			rs.next();
			assertThat(rs.getInt(1)).as("colunas de texto na tabela de tentativas").isZero();
			assertThat(rs.getBoolean(2)).as("movia.resumo_do_email(text) removida").isTrue();
		}
	}

	@Test
	void ca10_oLogDaAplicacaoNaoTemOSegredo(CapturedOutput saida) throws Exception {
		criarLessa();
		errar(lessa(), 5);
		entrar(lessa(), SENHA);
		tentativas.encerrarBloqueio(lessa());
		assertThat(entrar(lessa(), SENHA).getStatus()).isEqualTo(200);
		errar(NINGUEM, 2);
		tentativas.limparTentativasAntigas();

		assertThat(saida.getOut() + saida.getErr()).contains("Tentativas de login zeradas")
			.doesNotContain(SEGREDO_DO_LOGIN);
	}

	// --- Mensagem do bloqueio ---

	@Test
	void ca12_oDetalheNovoEhIgualParaEmailComESemConta() throws Exception {
		criarLessa();
		List<MockHttpServletResponse> real = errar(lessa(), 5);
		List<MockHttpServletResponse> semConta = errar(NINGUEM, 5);

		assertBloqueado(real.get(4), "10:15", 900);
		assertThat(json(real.get(4), "$.detail")).isEqualTo("Tente novamente às 10:15 (horário de Brasília). "
				+ "Se esqueceu a senha, peça uma nova ao responsável da sua empresa.");
		assertThat(semConta.get(4).getStatus()).isEqualTo(real.get(4).getStatus());
		assertThat(semConta.get(4).getContentAsString()).isEqualTo(real.get(4).getContentAsString());
		assertThat(semConta.get(4).getHeader("Retry-After")).isEqualTo(real.get(4).getHeader("Retry-After"));
	}

	@Test
	void ca13_bloqueioQueComecaNoMeioDoMinutoMostraOMinutoSeguinte() throws Exception {
		criarLessa();
		relogio.ajustar(RelogioDeTeste.brasilia(2026, 10, 8, 10, 0, 20));
		errar(lessa(), 4);

		MockHttpServletResponse quinta = entrar(lessa(), ERRADA);
		assertThat(json(quinta, "$.detail")).startsWith("Tente novamente às 10:16 (horário de Brasília).");
		assertThat(quinta.getHeader("Retry-After")).isEqualTo("900");
	}

	// --- Encerrar o bloqueio ---

	@Test
	void ca16_encerrarOBloqueioDeixaEntrarEZeraAsFalhas() throws Exception {
		UUID empresa = criarLessa();
		errar(lessa(), 5);

		relogio.ajustar(brasilia(8, 10, 5));
		assertThat(tentativas.encerrarBloqueio(lessa())).isTrue();

		ClienteDaApi api = new ClienteDaApi(mvc);
		MockHttpServletResponse certa = api.entrar(lessa(), SENHA, false);
		assertThat(certa.getStatus()).isEqualTo(200);
		assertThat(json(certa, "$.empresa.id")).isEqualTo(empresa.toString());
		api.sair();

		for (MockHttpServletResponse r : errar(lessa(), 4)) {
			assertRecusado(r);
		}
		assertBloqueado(entrar(lessa(), ERRADA), "10:20", 900);
	}

	@Test
	void ca17_encerrarSemBloqueioZeraAsFalhasEComEmailSemLinhaNaoFazNada() throws Exception {
		errar(NINGUEM, 3);
		assertThat(tentativas.encerrarBloqueio(" NINGUEM@exemplo.com.br ")).isTrue();
		for (MockHttpServletResponse r : errar(NINGUEM, 4)) {
			assertRecusado(r);
		}
		assertThat(entrar(NINGUEM, ERRADA).getStatus()).isEqualTo(429);

		long antes = linhasNaTabela();
		assertThat(tentativas.encerrarBloqueio("nunca.tentou@exemplo.com.br")).isFalse();
		assertThat(linhasNaTabela()).isEqualTo(antes);
	}

	@Test
	void ca18_encerrarMexeSoNaqueleEmail() throws Exception {
		criarLessa();
		String outro = "outro.ninguem@exemplo.com.br";
		errar(lessa(), 5);
		errar(NINGUEM, 5);
		errar(outro, 3);

		tentativas.encerrarBloqueio(lessa());

		assertBloqueado(entrar(NINGUEM, ERRADA), "10:15", 900);
		assertRecusado(entrar(outro, ERRADA));
		assertBloqueado(entrar(outro, ERRADA), "10:15", 900);
	}

	/** Funções que a aplicação pode executar sobre as tentativas, como listadas na ADR-023. */
	static final Set<String> FUNCOES_DA_APLICACAO = Set.of(
			"movia.fim_do_bloqueio_de_login(text, text, timestamp with time zone)",
			"movia.registrar_falha_de_login(text, text, timestamp with time zone, integer, interval, interval)",
			"movia.confirmar_senha_certa(text, text, timestamp with time zone)",
			"movia.encerrar_bloqueio_de_login(text, text)",
			"movia.limpar_tentativas_de_login(timestamp with time zone, interval)");

	@Test
	void ca19_aTabelaContinuaFechadaEAsFuncoesNaoListamNemDevolvemEmail() throws Exception {
		errar(NINGUEM, 1);
		for (String comando : List.of("select * from movia.tentativa_de_login",
				"insert into movia.tentativa_de_login (email_resumo, ultima_falha) values ('\\x00', now())",
				"update movia.tentativa_de_login set falhas = 0", "delete from movia.tentativa_de_login")) {
			assertThatThrownBy(() -> jdbc.sql(comando).update()).as(comando)
				.rootCause()
				.hasMessageContaining("permission denied for table tentativa_de_login");
		}
		assertThatThrownBy(() -> jdbc.sql("select movia.resumo_do_email_com_segredo('a@b.c', ?)")
			.param(SEGREDO_DO_LOGIN)
			.query(byte[].class)
			.single()).rootCause().hasMessageContaining("permission denied for function resumo_do_email_com_segredo");
		// O erro acima vai para o log do Postgres com o comando, mas sem o valor do parâmetro (o segredo).
		assertThat(PostgresDeTeste.container().getLogs()).contains("resumo_do_email_com_segredo")
			.doesNotContain(SEGREDO_DO_LOGIN);

		assertThat(jdbc.sql("select movia.encerrar_bloqueio_de_login(?, ?)")
			.params(NINGUEM, SEGREDO_DO_LOGIN)
			.query(Boolean.class)
			.single()).isTrue();

		record Funcao(String assinatura, String argumentos, String resultado, boolean conjunto) {
		}
		List<Funcao> funcoes = jdbc.sql("""
				select format('%s.%s(%s)', n.nspname, p.proname, oidvectortypes(p.proargtypes)),
				       pg_get_function_arguments(p.oid), pg_get_function_result(p.oid),
				       p.proretset
				  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
				 where n.nspname = 'movia' and p.prosrc ilike '%tentativa_de_login%'
				   and has_function_privilege(current_user, p.oid, 'EXECUTE')""")
			.query((rs, i) -> new Funcao(rs.getString(1), rs.getString(2), rs.getString(3), rs.getBoolean(4)))
			.list();
		assertThat(funcoes).extracting(Funcao::assinatura).containsExactlyInAnyOrderElementsOf(FUNCOES_DA_APLICACAO);
		for (Funcao f : funcoes) {
			assertThat(f.argumentos()).as(f.assinatura()).containsAnyOf("p_email text", "p_agora timestamp with time zone");
			assertThat(f.resultado()).as(f.assinatura()).doesNotContain("text").doesNotContain("bytea");
		}
		// A única que devolve um conjunto devolve uma linha só: o resultado da falha registrada.
		assertThat(funcoes).filteredOn(Funcao::conjunto)
			.extracting(Funcao::assinatura)
			.containsExactly(
					"movia.registrar_falha_de_login(text, text, timestamp with time zone, integer, interval, interval)");
		assertThat(jdbc.sql("""
				select count(*) from movia.registrar_falha_de_login(?, ?, now(), 5, interval '15 minutes',
				                                                    interval '24 hours')""")
			.params(NINGUEM, SEGREDO_DO_LOGIN)
			.query(Long.class)
			.single()).isEqualTo(1);

		criarLessa();
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(lessa(), SENHA, false);
		MockHttpServletResponse docs = mvc.perform(api.comSessao(get("/v3/api-docs"))).andReturn().getResponse();
		assertThat(docs.getStatus()).isEqualTo(200);
		Map<String, Object> rotas = JsonPath.read(docs.getContentAsString(), "$.paths");
		assertThat(rotas.keySet())
			.noneMatch(r -> r.toLowerCase().matches(".*(tentativ|bloque|desbloq|zera|encerr|falha).*"));
	}

	@Test
	void ca20_encerrarGravaOLogMascaradoENadaNoHistorico(CapturedOutput saida) throws Exception {
		UUID empresa = criarLessa();
		UUID outra = BancoComoDono.criarEmpresa(true);
		errar(lessa(), 5);
		long antes = historico(empresa) + historico(outra);

		relogio.ajustar(brasilia(8, 10, 5));
		tentativas.encerrarBloqueio(lessa());

		assertThat(historico(empresa) + historico(outra)).isEqualTo(antes);
		String log = saida.getOut() + saida.getErr();
		assertThat(log).contains("Tentativas de login zeradas para di***@exemplo.com.br")
			.doesNotContain(lessa())
			.doesNotContain(SENHA)
			.doesNotContain(ERRADA)
			.doesNotContain(SEGREDO_DO_LOGIN);
	}

}
