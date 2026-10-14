package br.com.movia.financeiro.internal;

import static br.com.movia.financeiro.internal.FinanceiroComOSeedTest.corpo;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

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
 * Gaveta da conta e cobrança pelo WhatsApp (demanda 030d), com Postgres real e RLS, sobre dados criados no
 * teste: perfis (CA-8), isolamento (CA-9), cliente sem telefone (CA-10) e o clique duplo (CA-5).
 */
@AutoConfigureMockMvc
class CobrancaDaContaApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	static final String CORPO = "{\"tom\":\"cordial\",\"texto\":\"Bom dia! A NF venceu.\"}";

	@Autowired
	MockMvc mvc;

	/** Uma empresa com um cliente, um contrato e as contas a receber: a vencida e a que vence amanhã. */
	record Empresa(UUID id, UUID vencida, UUID aVencer) {
	}

	Empresa empresa(String cliente, String telefone) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID clienteId = UUID.randomUUID();
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.cliente (id, empresa_id, nome, contato_nome, contato_cargo, contato_telefone)
				values (?, ?, ?, ?, ?, ?)""", clienteId, empresa, cliente, "Contato de " + cliente, "Gerente", telefone);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, objeto, vigencia_inicio, vigencia_fim,
				    dias_operacao, tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, ?, ?, date '2023-01-01', date '2099-12-31', 'todos os dias', 10, 'fixo_mensal_por_veiculo')""",
				UUID.randomUUID(), empresa, clienteId, "CT-" + cliente.hashCode() % 10000, "Objeto de " + cliente);
		UUID vencida = conta(empresa, clienteId, "CR-1", hoje.minusDays(3));
		UUID aVencer = conta(empresa, clienteId, "CR-2", hoje.plusDays(1));
		return new Empresa(empresa, vencida, aVencer);
	}

	UUID conta(UUID empresa, UUID cliente, String numero, LocalDate vencimento) {
		UUID id = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.conta_receber (id, empresa_id, numero, cliente_id, descricao, valor, vencimento)
				values (?, ?, ?, ?, ?, 1000.00, ?)""", id, empresa, numero, cliente, "NF " + numero, vencimento);
		return id;
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse gaveta(ClienteDaApi api, UUID conta) throws Exception {
		return mvc.perform(api.comSessao(get("/api/financeiro/contas/" + conta))).andReturn().getResponse();
	}

	MockHttpServletResponse cobrar(ClienteDaApi api, UUID conta, String corpo) throws Exception {
		return mvc.perform(api.comSessao(post("/api/financeiro/contas/" + conta + "/cobrancas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	/** Linhas de cobrança e de histórico da cobrança na empresa, como o dono vê no contexto dela. */
	static long[] gravado(UUID empresa) throws Exception {
		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			long cobrancas;
			long historico;
			try (ResultSet rs = st.executeQuery("select count(*) from movia.conta_cobranca")) {
				rs.next();
				cobrancas = rs.getLong(1);
			}
			try (ResultSet rs = st.executeQuery("select count(*) from movia.historico where entidade = 'conta_cobranca'")) {
				rs.next();
				historico = rs.getLong(1);
			}
			c.commit();
			return new long[] { cobrancas, historico };
		}
	}

	static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.title");
	}

	@Test
	void ca8_administradorDiretorEAdministrativoAbremAGavetaECobram() throws Exception {
		for (String perfil : List.of("administrador", "diretor", "administrativo")) {
			Empresa e = empresa("Cliente " + perfil, "(31) 98888-0001");
			ClienteDaApi api = entrarComo(e.id(), perfil);
			String json = corpo(gaveta(api, e.vencida()));
			assertThat((String) JsonPath.read(json, "$.contrato.objeto")).as(perfil).isEqualTo("Objeto de Cliente " + perfil);
			MockHttpServletResponse r = cobrar(api, e.vencida(), CORPO);
			assertThat(r.getStatus()).as(perfil).isEqualTo(200);
			String cobranca = r.getContentAsString(StandardCharsets.UTF_8);
			assertThat((String) JsonPath.read(cobranca, "$.autor")).isEqualTo("Usuário " + perfil);
			assertThat((String) JsonPath.read(cobranca, "$.contato")).isEqualTo("Contato de Cliente " + perfil);
			assertThat(gravado(e.id())).containsExactly(1, 1);
		}
	}

	@Test
	void ca8_motoristaTrafegoManutencaoEClienteRecebem403NaGavetaENaCobranca_eNadaEGravado() throws Exception {
		Empresa e = empresa("Cliente Perfis", "(31) 98888-0002");
		for (String perfil : List.of("motorista", "trafego", "manutencao", "cliente")) {
			ClienteDaApi api = entrarComo(e.id(), perfil);
			assertThat(gaveta(api, e.vencida()).getStatus()).as(perfil).isEqualTo(403);
			assertThat(cobrar(api, e.vencida(), CORPO).getStatus()).as(perfil).isEqualTo(403);
		}
		assertThat(gravado(e.id())).containsExactly(0, 0);
	}

	@Test
	void ca9_aGavetaEACobrancaDeUmaContaDeOutraEmpresaRespondem404_eACobrancaDeBFicaSoEmB() throws Exception {
		Empresa a = empresa("Alfa", "(31) 98888-0003");
		Empresa b = empresa("Beta", "(31) 98888-0004");
		ClienteDaApi deB = entrarComo(b.id(), "diretor");

		assertThat(gaveta(deB, a.vencida()).getStatus()).isEqualTo(404);
		MockHttpServletResponse r = cobrar(deB, a.vencida(), CORPO);
		assertThat(r.getStatus()).isEqualTo(404);
		assertThat(titulo(r)).isEqualTo("Conta não encontrada.");
		assertThat(gravado(a.id())).containsExactly(0, 0);
		assertThat(gravado(b.id())).containsExactly(0, 0);

		assertThat(cobrar(deB, b.vencida(), CORPO).getStatus()).isEqualTo(200);
		assertThat(gravado(b.id())).containsExactly(1, 1);
		assertThat(gravado(a.id())).containsExactly(0, 0);
		// A gaveta de B não traz nada de A.
		assertThat(corpo(gaveta(deB, b.vencida()))).doesNotContain("Alfa");
		String painel = corpo(mvc.perform(deB.comSessao(get("/api/financeiro"))).andReturn().getResponse());
		assertThat(JsonPath.<List<String>>read(painel, "$.contas[?(@.ultimaCobranca != null)].numero")).containsExactly("CR-1");
		assertThat(painel).doesNotContain("Alfa", "98888-0003");
	}

	@Test
	void ca10_clienteSemTelefone_aCobrancaERecusada_eNadaEGravado() throws Exception {
		Empresa e = empresa("Sem Telefone", null);
		ClienteDaApi api = entrarComo(e.id(), "diretor");
		String painel = corpo(mvc.perform(api.comSessao(get("/api/financeiro"))).andReturn().getResponse());
		assertThat((Object) JsonPath.read(painel, "$.clientes[0].contatoTelefone")).isNull();
		MockHttpServletResponse r = cobrar(api, e.vencida(), CORPO);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("O contato deste cliente não tem telefone.");
		assertThat(gravado(e.id())).containsExactly(0, 0);
	}

	@Test
	void ca5_naoVencida_tomInvalido_eTextoVazio_saoRecusados_semGravar() throws Exception {
		Empresa e = empresa("Recusas", "(31) 98888-0005");
		ClienteDaApi api = entrarComo(e.id(), "diretor");
		MockHttpServletResponse naoVencida = cobrar(api, e.aVencer(), CORPO);
		assertThat(naoVencida.getStatus()).isEqualTo(409);
		assertThat(titulo(naoVencida)).isEqualTo("Esta nota não está mais vencida.");
		assertThat(cobrar(api, e.vencida(), "{\"tom\":\"bravo\",\"texto\":\"Oi\"}").getStatus()).isEqualTo(422);
		assertThat(cobrar(api, e.vencida(), "{\"tom\":\"direto\",\"texto\":\"  \"}").getStatus()).isEqualTo(422);
		assertThat(gravado(e.id())).containsExactly(0, 0);
	}

	@Test
	void ca5_cliqueDuplo_duasChamadasJuntasGravamUmaCobrancaSo() throws Exception {
		Empresa e = empresa("Clique Duplo", "(31) 98888-0006");
		ClienteDaApi api = entrarComo(e.id(), "diretor");
		ExecutorService fila = Executors.newFixedThreadPool(2);
		try {
			List<Callable<Integer>> chamadas = new ArrayList<>();
			for (int i = 0; i < 2; i++) {
				chamadas.add(() -> cobrar(api, e.vencida(), CORPO).getStatus());
			}
			List<Integer> status = new ArrayList<>();
			for (Future<Integer> f : fila.invokeAll(chamadas)) {
				status.add(f.get());
			}
			assertThat(status).containsExactlyInAnyOrder(200, 409);
		}
		finally {
			fila.shutdown();
		}
		assertThat(gravado(e.id())).containsExactly(1, 1);
	}

}
