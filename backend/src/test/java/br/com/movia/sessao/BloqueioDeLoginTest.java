package br.com.movia.sessao;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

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
import br.com.movia.teste.RelogioDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * Bloqueio por tentativas erradas de login (demanda 021), com os valores padrão: 5 falhas, 15
 * minutos. O relógio começa em 08/10/2026 10:00 (Brasília) em cada teste. Cada teste usa e-mails
 * próprios, então as falhas de um não contam para outro.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
@Import(BloqueioDeLoginTest.Relogio.class)
class BloqueioDeLoginTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final String ERRADA = "Senha-Errada-77";
	static final Instant DEZ_HORAS = RelogioDeTeste.brasilia(2026, 10, 8, 10, 0, 0);
	static final String TITULO_401 = "E-mail ou senha incorretos.";
	static final String TITULO_429 = "Muitas tentativas de entrada.";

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

	String sufixo;

	@BeforeEach
	void preparar() {
		relogio.ajustar(DEZ_HORAS);
		sufixo = UUID.randomUUID().toString().substring(0, 8);
	}

	String email(String nome) {
		return nome + "." + sufixo + "@exemplo.com.br";
	}

	/** Diretor ativo com uma empresa ativa, como o Sr. Lessa do seed. */
	UUID diretor(String nome) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID usuario = BancoComoDono.criarUsuario("Diretor " + nome, email(nome), SENHA, true);
		BancoComoDono.vincular(empresa, usuario, "diretor", true);
		return empresa;
	}

	ClienteDaApi api() {
		return new ClienteDaApi(mvc);
	}

	MockHttpServletResponse entrar(String email, String senha) throws Exception {
		return api().entrar(email, senha, false);
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object valor = JsonPath.read(r.getContentAsString(), caminho);
		return valor == null ? null : valor.toString();
	}

	static void assertBloqueado(MockHttpServletResponse r, String hora, int segundos) throws Exception {
		assertThat(r.getStatus()).isEqualTo(429);
		assertThat(r.getContentType()).startsWith("application/problem+json");
		assertThat(json(r, "$.title")).isEqualTo(TITULO_429);
		assertThat(json(r, "$.detail")).isEqualTo("Tente novamente às " + hora
				+ " (horário de Brasília). Se esqueceu a senha, peça uma nova ao responsável da sua empresa.");
		assertThat(r.getHeader("Retry-After")).isEqualTo(String.valueOf(segundos));
		assertThat(r.getCookie(ClienteDaApi.COOKIE)).isNull();
	}

	static void assertRecusado(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(401);
		assertThat(json(r, "$.title")).isEqualTo(TITULO_401);
		assertThat(json(r, "$.detail")).isEqualTo("Verifique seus dados e tente novamente.");
		assertThat(r.getHeader("Retry-After")).isNull();
		assertThat(r.getContentAsString()).doesNotContainIgnoringCase("tentativa").doesNotContainIgnoringCase("rest");
	}

	List<MockHttpServletResponse> errar(String email, int vezes) throws Exception {
		List<MockHttpServletResponse> respostas = new ArrayList<>();
		for (int i = 0; i < vezes; i++) {
			respostas.add(entrar(email, ERRADA));
		}
		return respostas;
	}

	// --- Contagem e bloqueio ---

	@Test
	void ca1_quatroFalhasSeguidasContinuamCom401() throws Exception {
		diretor("lessa");
		for (MockHttpServletResponse r : errar(email("lessa"), 4)) {
			assertRecusado(r);
		}
	}

	@Test
	void ca2_aQuintaFalhaBloqueiaPor15MinutosCom429() throws Exception {
		diretor("lessa");
		errar(email("lessa"), 4);

		assertBloqueado(entrar(email("lessa"), ERRADA), "10:15", 900);
	}

	@Test
	void ca3_duranteOBloqueioASenhaCertaEhRecusadaSemProlongar() throws Exception {
		diretor("lessa");
		errar(email("lessa"), 5);

		relogio.ajustar(DEZ_HORAS.plus(Duration.ofMinutes(5)));
		ClienteDaApi api = api();
		MockHttpServletResponse certa = api.entrar(email("lessa"), SENHA, false);
		assertBloqueado(certa, "10:15", 600);
		assertThat(api.sessao().getStatus()).isEqualTo(401);

		relogio.ajustar(RelogioDeTeste.brasilia(2026, 10, 8, 10, 14, 59));
		assertBloqueado(entrar(email("lessa"), ERRADA), "10:15", 1);
	}

	@Test
	void ca4_comOPrazoVencidoEntraEAContagemRecomecaDoZero() throws Exception {
		diretor("lessa");
		errar(email("lessa"), 5);

		relogio.ajustar(DEZ_HORAS.plus(Duration.ofMinutes(15)));
		assertThat(entrar(email("lessa"), SENHA).getStatus()).isEqualTo(200);

		diretor("vale");
		errar(email("vale"), 5);
		relogio.ajustar(DEZ_HORAS.plus(Duration.ofMinutes(30)));
		for (MockHttpServletResponse r : errar(email("vale"), 4)) {
			assertRecusado(r);
		}
		assertBloqueado(entrar(email("vale"), ERRADA), "10:45", 900);
	}

	@Test
	void ca5_entrarComSucessoZeraAsFalhas() throws Exception {
		diretor("lessa");
		errar(email("lessa"), 4);
		ClienteDaApi api = api();
		assertThat(api.entrar(email("lessa"), SENHA, false).getStatus()).isEqualTo(200);
		api.sair();

		for (MockHttpServletResponse r : errar(email("lessa"), 4)) {
			assertRecusado(r);
		}
		assertThat(entrar(email("lessa"), SENHA).getStatus()).isEqualTo(200);
	}

	@Test
	void ca6_emailSemContaEContaInativaBloqueiamIgualSemRevelarAConta() throws Exception {
		diretor("lessa");
		List<MockHttpServletResponse> real = errar(email("lessa"), 5);
		List<MockHttpServletResponse> semConta = errar(email("ninguem"), 5);

		for (int i = 0; i < 5; i++) {
			assertThat(semConta.get(i).getStatus()).isEqualTo(real.get(i).getStatus());
			assertThat(semConta.get(i).getContentAsString()).isEqualTo(real.get(i).getContentAsString());
			assertThat(semConta.get(i).getHeader("Retry-After")).isEqualTo(real.get(i).getHeader("Retry-After"));
		}
		assertBloqueado(semConta.get(4), "10:15", 900);

		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID inativo = BancoComoDono.criarUsuario("Inativo", email("inativo"), SENHA, false);
		BancoComoDono.vincular(empresa, inativo, "diretor", true);
		for (int i = 0; i < 4; i++) {
			assertRecusado(entrar(email("inativo"), SENHA));
		}
		assertBloqueado(entrar(email("inativo"), SENHA), "10:15", 900);
	}

	@Test
	void ca7_maiusculasEEspacosContamNoMesmoEmail() throws Exception {
		diretor("lessa");
		String formaComEspacos = "  " + email("lessa").toUpperCase().substring(0, 3) + email("lessa").substring(3) + " ";
		String formaMaiuscula = email("lessa").toUpperCase();

		errar(formaComEspacos, 2);
		errar(email("lessa"), 2);
		assertBloqueado(entrar(formaMaiuscula, ERRADA), "10:15", 900);

		for (String forma : List.of(formaComEspacos, email("lessa"), formaMaiuscula)) {
			assertBloqueado(entrar(forma, SENHA), "10:15", 900);
		}
	}

	@Test
	void ca8_umEmailNaoAfetaOutroEOAdminDoSistemaNaoTemExcecao() throws Exception {
		diretor("lessa");
		UUID equipe = BancoComoDono.criarUsuario("Equipe Movia", email("equipe"), SENHA, true);
		BancoComoDono.marcarAdminDoSistema(equipe, true);

		errar(email("equipe"), 4);
		assertBloqueado(entrar(email("equipe"), ERRADA), "10:15", 900);

		assertThat(entrar(email("lessa"), SENHA).getStatus()).isEqualTo(200);
		assertRecusado(entrar(email("ninguem"), ERRADA));
	}

	@Test
	void ca9_aSessaoJaAbertaContinuaValendo() throws Exception {
		diretor("patricia");
		ClienteDaApi patricia = api();
		assertThat(patricia.entrar(email("patricia"), SENHA, false).getStatus()).isEqualTo(200);

		errar(email("patricia"), 5);

		assertThat(patricia.inicio().getStatus()).isEqualTo(200);
		assertBloqueado(entrar(email("patricia"), SENHA), "10:15", 900);
	}

	@Test
	void ca10_senhaCertaEmContaSemEmpresaNaoContaEZeraAsFalhas() throws Exception {
		BancoComoDono.criarUsuario("Sem empresa", email("semempresa"), SENHA, true);
		errar(email("semempresa"), 4);

		MockHttpServletResponse certa = entrar(email("semempresa"), SENHA);
		assertThat(certa.getStatus()).isEqualTo(403);
		assertThat(json(certa, "$.title")).isEqualTo("Sua conta não tem acesso a nenhuma empresa.");

		for (MockHttpServletResponse r : errar(email("semempresa"), 4)) {
			assertRecusado(r);
		}
		assertBloqueado(entrar(email("semempresa"), ERRADA), "10:15", 900);
	}

	@Test
	void ca11_tentativasAoMesmoTempoNaoPassamDoLimite() throws Exception {
		String email = email("ninguem");
		CountDownLatch largada = new CountDownLatch(1);
		List<Future<MockHttpServletResponse>> futuras = new ArrayList<>();
		try (ExecutorService executor = Executors.newFixedThreadPool(10)) {
			for (int i = 0; i < 10; i++) {
				futuras.add(executor.submit(() -> {
					largada.await();
					return entrar(email, ERRADA);
				}));
			}
			largada.countDown();
			List<Integer> codigos = new ArrayList<>();
			for (Future<MockHttpServletResponse> f : futuras) {
				codigos.add(f.get().getStatus());
			}
			assertThat(codigos).filteredOn(c -> c == 401).hasSizeLessThanOrEqualTo(4);
			assertThat(codigos).filteredOn(c -> c != 401).containsOnly(429);
		}
		assertThat(entrar(email, SENHA).getStatus()).isEqualTo(429);
	}

	@Test
	void ca11_senhaCertaNoMeioDeUmaRajadaNaoVenceNemApagaOBloqueio() throws Exception {
		diretor("rajada");
		String email = email("rajada");
		CountDownLatch largada = new CountDownLatch(1);
		List<Future<MockHttpServletResponse>> erradas = new ArrayList<>();
		try (ExecutorService executor = Executors.newFixedThreadPool(11)) {
			for (int i = 0; i < 10; i++) {
				erradas.add(executor.submit(() -> {
					largada.await();
					return entrar(email, ERRADA);
				}));
			}
			Future<MockHttpServletResponse> certa = executor.submit(() -> {
				largada.await();
				return entrar(email, SENHA);
			});
			largada.countDown();
			for (Future<MockHttpServletResponse> f : erradas) {
				assertThat(f.get().getStatus()).isIn(401, 429);
			}
			assertThat(certa.get().getStatus()).isIn(200, 429);
		}
		// A senha certa zera no máximo 4 falhas; as outras 6 ou mais bloqueiam, e o bloqueio fica.
		assertBloqueado(entrar(email, ERRADA), "10:15", 900);
	}

	@Test
	void ca11_senhaCertaConferidaDepoisDaQuintaFalhaNaoApagaOBloqueio() {
		String email = email("ordem");
		OffsetDateTime agora = DEZ_HORAS.atOffset(ZoneOffset.UTC);
		for (int i = 0; i < 5; i++) {
			jdbc.sql("""
					select bloqueou
					  from movia.registrar_falha_de_login(?, ?, ?, 5, make_interval(mins => 15), make_interval(hours => 24))""")
				.params(email, SEGREDO_DO_LOGIN, agora)
				.query(Boolean.class)
				.single();
		}

		// A ordem que a rajada só produz às vezes: a senha certa é confirmada depois da 5ª falha.
		OffsetDateTime fim = jdbc.sql("select movia.confirmar_senha_certa(?, ?, ?)")
			.params(email, SEGREDO_DO_LOGIN, agora)
			.query((rs, i) -> rs.getObject(1, OffsetDateTime.class))
			.single();
		OffsetDateTime aindaBloqueado = jdbc.sql("select movia.fim_do_bloqueio_de_login(?, ?, ?)")
			.params(email, SEGREDO_DO_LOGIN, agora)
			.query((rs, i) -> rs.getObject(1, OffsetDateTime.class))
			.single();

		Instant esperado = DEZ_HORAS.plus(Duration.ofMinutes(15));
		assertThat(fim).isNotNull();
		assertThat(fim.toInstant()).isEqualTo(esperado);
		assertThat(aindaBloqueado).isNotNull();
		assertThat(aindaBloqueado.toInstant()).isEqualTo(esperado);
	}

	// --- Log, auditoria e isolamento ---

	@Test
	void ca12_oLogNaoTemSenhaNemEmailENadaVaiParaOHistorico(CapturedOutput saida) throws Exception {
		UUID empresa = diretor("lessa");
		UUID outra = BancoComoDono.criarEmpresa(true);
		long antes = historico(empresa) + historico(outra);

		errar(email("lessa"), 5);
		relogio.ajustar(DEZ_HORAS.plus(Duration.ofMinutes(5)));
		entrar(email("lessa"), SENHA);
		relogio.ajustar(RelogioDeTeste.brasilia(2026, 10, 8, 10, 14, 59));
		entrar(email("lessa"), ERRADA);

		String log = saida.getOut() + saida.getErr();
		assertThat(log.split("Tentativa de entrada recusada para le\\*\\*\\*@exemplo.com.br", -1)).hasSize(6);
		assertThat(log.split("Login bloqueado por tentativas para le\\*\\*\\*@exemplo.com.br", -1)).hasSize(2);
		assertThat(log.split("Tentativa de entrada durante bloqueio para le\\*\\*\\*@exemplo.com.br", -1)).hasSize(3);
		assertThat(log).doesNotContain(email("lessa")).doesNotContain(SENHA).doesNotContain(ERRADA);
		assertThat(historico(empresa) + historico(outra)).isEqualTo(antes);
	}

	long historico(UUID empresa) {
		return EmpresaContexto.executarComo(empresa, () -> transacao
			.execute(s -> jdbc.sql("select count(*) from movia.historico").query(Long.class).single()));
	}

	@Test
	void ca13_aTabelaDeTentativasEhFechadaParaAAplicacao() throws Exception {
		errar(email("ninguem"), 1);

		for (String comando : List.of("select * from movia.tentativa_de_login",
				"insert into movia.tentativa_de_login (email_resumo) values ('\\x00')",
				"update movia.tentativa_de_login set falhas = 0",
				"delete from movia.tentativa_de_login")) {
			assertThatThrownBy(() -> jdbc.sql(comando).update()).as(comando)
				.rootCause()
				.hasMessageContaining("permission denied for table tentativa_de_login");
		}

		try (var c = BancoComoDono.conectar(); var st = c.createStatement(); var rs = st.executeQuery("""
				select count(*) from pg_attribute
				 where attrelid = 'movia.tentativa_de_login'::regclass and attname in ('empresa_id', 'email')""")) {
			rs.next();
			assertThat(rs.getInt(1)).as("tabela global, sem empresa_id e sem o e-mail legível").isZero();
		}

		diretor("lessa");
		ClienteDaApi api = api();
		api.entrar(email("lessa"), SENHA, false);
		MockHttpServletResponse docs = mvc.perform(api.comSessao(get("/v3/api-docs"))).andReturn().getResponse();
		assertThat(docs.getStatus()).isEqualTo(200);
		Map<String, Object> rotas = JsonPath.read(docs.getContentAsString(), "$.paths");
		assertThat(rotas.keySet()).noneMatch(r -> r.toLowerCase().matches(".*(tentativ|bloque|desbloq).*"));
	}

	// --- Horário ---

	@Test
	void ca15_fimNoMeioDoMinutoMostraOMinutoSeguinte() throws Exception {
		diretor("lessa");
		relogio.ajustar(RelogioDeTeste.brasilia(2026, 10, 8, 10, 0, 20));
		errar(email("lessa"), 4);

		assertBloqueado(entrar(email("lessa"), ERRADA), "10:16", 900);
	}

}
