package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 041 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o relógio às
 * 06:40 em São Paulo: o que o passo 2 e a "Solução sugerida" passam a devolver para a tela ficar igual ao
 * design. Nada do que é gravado muda (os testes da 016b e da 016c continuam como estão). Antes de cada teste,
 * como na 016c: as alterações e os envios da escala saem, o seed das viagens e o do aviso do 1009 voltam.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AvisarFielAoDesignComOSeedTest.ComRelogio.class)
class AvisarFielAoDesignComOSeedTest {

	static final String BANCO = "movia_avisar_041_seed";
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String AVISO_DO_1009 = "3bc341af-d265-5fcb-b141-cbcc0ff6ce11";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String JULIO = "julio.ramos@exemplo.com.br";
	static final String EDSON = "edson.pires@exemplo.com.br";
	static final String PATRICIA = "patricia.moura@exemplo.com.br";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, BANCO);
	}

	@Autowired
	MockMvc mvc;

	private final Map<String, ClienteDaApi> sessoes = new HashMap<>();

	@BeforeEach
	void seedSemAlteracoes() throws Exception {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement()) {
				st.execute("delete from movia.escala_alteracao");
				st.execute("delete from movia.escala_envio");
				st.execute("delete from movia.historico where entidade = 'escala_envio'");
				st.execute("delete from movia.pendencia where id <> '" + AVISO_DO_1009 + "'");
				st.execute(seed("R__viagens_ficticias_pendencias.sql"));
				contexto(c);
				st.execute("delete from movia.ordem_servico where numero > 241");
				st.execute(seed("R__viagens_ficticias.sql"));
			}
			c.commit();
		}
	}

	// --- Passo 2 (RN-3) ---

	@Test
	void ca2_passo2_proximaSaidaLinhaClienteESituacao_naOrdemPorHorarioDaTela() throws Exception {
		List<Map<String, Object>> alvos = JsonPath.read(ler(DIRETOR, "/api/pendencias/alvos"), "$[*]");
		List<Map<String, Object>> onibus = alvos.stream().filter(o -> "veiculo".equals(o.get("tipo"))).toList();

		// A tela ordena pela próxima saída e, no empate, pelo prefixo; quem não tem saída depois de agora vai para o fim.
		List<String> porHorario = onibus.stream()
			.sorted(Comparator.comparing((Map<String, Object> o) -> o.get("proximaSaida") == null ? "99:99"
					: (String) o.get("proximaSaida")).thenComparing(o -> (String) o.get("prefixo")))
			.limit(8)
			.map(o -> o.get("prefixo") + " " + o.get("proximaSaida"))
			.toList();
		assertThat(porHorario).containsExactly("1012 07:05", "1017 07:05", "1016 07:25", "1001 12:35", "1014 12:35",
				"1013 12:40", "1002 12:45", "1003 13:05");

		assertThat(alvo(alvos, "micro 1014")).containsEntry("prefixo", "1014")
			.containsEntry("proximaSaida", "12:35")
			.containsEntry("linha", "202")
			.containsEntry("cliente", "Laticínios Vertente")
			.containsEntry("situacao", null);
		assertThat(alvo(alvos, "ônibus 1010")).containsEntry("proximaSaida", null)
			.containsEntry("linha", null)
			.containsEntry("situacao", "reserva · na garagem");
		assertThat(alvo(alvos, "ônibus 1011")).containsEntry("situacao", "parado — licença de fretamento vencida");
		assertThat(alvo(alvos, "micro 1015")).containsEntry("situacao", "na oficina (OS-0238)");

		assertThat(alvo(alvos, "Thiago Santos")).containsEntry("proximaSaida", "07:05")
			.containsEntry("linha", "401")
			.containsEntry("situacao", null);
		assertThat(alvos).filteredOn(o -> "motorista".equals(o.get("tipo")) && o.get("linha") == null)
			.isNotEmpty()
			.allSatisfy(o -> assertThat((String) o.get("situacao")).matches("sem viagem hoje · CNH [DE]"));
		// A ordem do JSON continua a da 016b: primeiro quem tem viagem hoje.
		assertThat(onibus.getFirst()).containsEntry("temViagemHoje", true);

		// A manutenção não recebe motoristas (016b, RN-15).
		List<Map<String, Object>> doEdson = JsonPath.read(ler(EDSON, "/api/pendencias/alvos"), "$[*]");
		assertThat(doEdson).allSatisfy(o -> assertThat(o).containsEntry("tipo", "veiculo"));
	}

	// --- Solução sugerida (RN-5 a RN-7) ---

	@Test
	void ca4_cenarioB_aHoraDoCalculo_aLinhaEOClienteDaPrimeiraAfetada_eOsAptosDoOuUsar() throws Exception {
		String s = ler(DIRETOR, "/api/solucao?categoria=pneu_furado&veiculoId=" + veiculo("1014") + "&impedeRodar=true");

		assertThat(JsonPath.<String>read(s, "$.calculadaAs")).isEqualTo("06:40");
		assertThat(JsonPath.<Map<String, Object>>read(s, "$.referencia")).containsEntry("linha", "202")
			.containsEntry("cliente", "Laticínios Vertente");
		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].numero")).containsExactly("019", "025", "045");
		assertThat(JsonPath.<String>read(s, "$.afetadas[0].nomeDaLinha")).isNotBlank();
		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].sentido")).allMatch(x -> x.equals("ida") || x.equals("volta"));
		assertThat(JsonPath.<String>read(s, "$.consertoRapido")).isEqualTo("Nenhuma viagem afetada se resolvido até 12:05");
		List<String> aptos = JsonPath.read(s, "$.aptos[*].substituto.rotulo");
		assertThat(aptos).isNotEmpty().hasSizeLessThanOrEqualTo(3);
		assertThat(aptos.getFirst()).isEqualTo(JsonPath.<String>read(s, "$.afetadas[0].substituto.rotulo"));
		assertThat(JsonPath.<String>read(s, "$.aptos[0].texto")).isEqualTo(JsonPath.<String>read(s, "$.substituto"));
		assertThat(JsonPath.<List<Object>>read(s, "$.alertas")).isEmpty();
	}

	@Test
	void ca5_avisoDo1009_aptosEmOrdemComAsPrevias_eResolverComOSegundoApto() throws Exception {
		String s = ler(DIRETOR, "/api/solucao/avisos/" + AVISO_DO_1009);

		assertThat(JsonPath.<Map<String, Object>>read(s, "$.referencia")).containsEntry("linha", "302")
			.containsEntry("cliente", "Metalúrgica Ferrovale");
		assertThat(JsonPath.<String>read(s, "$.afetadas[0].sentido")).isEqualTo("ida");
		assertThat(JsonPath.<String>read(s, "$.afetadas[0].motorista")).isEqualTo("Bruno Carvalho");
		assertThat(JsonPath.<String>read(s, "$.afetadas[0].veiculo")).isEqualTo("1009");
		assertThat(JsonPath.<String>read(s, "$.afetadas[0].nomeDoVeiculo")).isEqualTo("ônibus 1009");
		assertThat(JsonPath.<String>read(s, "$.afetadas[0].nomeDaLinha")).isEqualTo("Contagem (Cidade Industrial) → Ferrovale");
		assertThat(JsonPath.<String>read(s, "$.aptos[0].substituto.rotulo")).isEqualTo("1007");
		assertThat(JsonPath.<String>read(s, "$.aptos[0].substituto.motivo"))
			.isEqualTo("46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.");
		assertThat(JsonPath.<List<String>>read(s, "$.aptos[0].mensagensAosMotoristas[*].para"))
			.containsExactly("Bruno Carvalho", "Vinícius Lima");
		assertThat(JsonPath.<String>read(s, "$.aptos[0].mensagensAoCliente[0].texto"))
			.isEqualTo("Olá, Sílvia. As viagens de hoje da linha 302 (14:10, 15:05 e 23:53) vão com o ônibus 1007.");

		List<String> aptos = JsonPath.read(s, "$.aptos[*].substituto.rotulo");
		assertThat(aptos).doesNotHaveDuplicates().hasSizeLessThanOrEqualTo(3);
		if (aptos.size() > 1) {
			// "Ou usar": as prévias do segundo apto já vêm com ele, e o "Resolver agora" aceita a troca por ele.
			String segundo = aptos.get(1);
			assertThat(JsonPath.<String>read(s, "$.aptos[1].mensagensAosMotoristas[0].texto"))
				.contains("veículo agora é o *" + segundo + "*");
			assertThat(JsonPath.<String>read(s, "$.aptos[1].mensagensAoCliente[0].texto")).contains(segundo);
			String idDoSegundo = JsonPath.read(s, "$.aptos[1].substituto.id");
			MockHttpServletResponse r = postar(DIRETOR, "/api/solucao/aplicar", """
					{"pendenciaId": "%s", "trocar": true, "avisarMotoristas": false, "avisarCliente": false,
					 "abrirConserto": false, "viagens": %s}""".formatted(AVISO_DO_1009, viagens(s, idDoSegundo)));
			assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
			assertThat(JsonPath.<String>read(corpo(r), "$.mensagem")).contains(segundo);
		}
	}

	@Test
	void ca6_cenarioC_aNotaDoToxicologicoDoRogerio() throws Exception {
		String s = ler(DIRETOR, "/api/solucao?categoria=ar_condicionado&veiculoId=" + veiculo("1003") + "&impedeRodar=false");

		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].numero")).containsExactly("022", "028", "042", "048");
		assertThat(JsonPath.<List<String>>read(s, "$.alertas")).containsExactly(
				"A viagem 042 (21:05) também tem um alerta: Rogério Campos está com o exame toxicológico vencido.");
		assertThat(JsonPath.<Map<String, Object>>read(s, "$.referencia")).containsEntry("linha", "103")
			.containsEntry("cliente", "Mineração Pedra Alta");
	}

	@Test
	void ca7_cenarioA_thiagoComALinha401_semNotaDeDocumento() throws Exception {
		String s = ler(JULIO,
				"/api/solucao?categoria=motorista_faltou&motoristaId=" + motorista("Thiago Santos") + "&impedeRodar=true");

		assertThat(JsonPath.<Map<String, Object>>read(s, "$.referencia")).containsEntry("linha", "401");
		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].numero")).containsExactly("015", "036");
		assertThat(JsonPath.<String>read(s, "$.aptos[0].substituto.rotulo"))
			.isEqualTo(JsonPath.<String>read(s, "$.afetadas[0].substituto.rotulo"));
		assertThat(JsonPath.<List<Object>>read(s, "$.alertas")).isEmpty();
	}

	@Test
	void ca9_semViagemHoje_aReferenciaENula_eOAdministrativoVeOsMesmosCampos() throws Exception {
		String s = ler(DIRETOR, "/api/solucao?categoria=outro&veiculoId=" + veiculo("1010") + "&impedeRodar=true");
		assertThat(JsonPath.<Object>read(s, "$.referencia")).isNull();
		assertThat(JsonPath.<List<Object>>read(s, "$.aptos")).isEmpty();
		assertThat(JsonPath.<String>read(s, "$.nenhuma")).isEqualTo("Nenhuma viagem de hoje é afetada.");

		String daPatricia = ler(PATRICIA, "/api/solucao/avisos/" + AVISO_DO_1009);
		assertThat(JsonPath.<Map<String, Object>>read(daPatricia, "$.trocar")).containsEntry("mostrar", false);
		assertThat(JsonPath.<Map<String, Object>>read(daPatricia, "$.referencia")).containsEntry("linha", "302");
	}

	// --- apoio ---

	private static Map<String, Object> alvo(List<Map<String, Object>> alvos, String rotulo) {
		return alvos.stream().filter(o -> rotulo.equals(o.get("rotulo"))).findFirst().orElseThrow(() -> new AssertionError(rotulo));
	}

	private static String viagens(String solucao, String substituto) {
		List<Map<String, Object>> afetadas = JsonPath.read(solucao, "$.afetadas");
		List<String> viagens = new ArrayList<>();
		for (Map<String, Object> v : afetadas) {
			viagens.add("{\"id\": \"%s\", \"veiculoAtual\": \"%s\", \"motoristaAtual\": %s, \"substituto\": \"%s\"}"
				.formatted(v.get("id"), v.get("veiculoId"),
						v.get("motoristaId") == null ? "null" : "\"" + v.get("motoristaId") + "\"", substituto));
		}
		return "[" + String.join(", ", viagens) + "]";
	}

	private ClienteDaApi sessao(String email) throws Exception {
		ClienteDaApi api = sessoes.get(email);
		if (api == null) {
			api = new ClienteDaApi(mvc);
			assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).as(email).isEqualTo(200);
			sessoes.put(email, api);
		}
		return api;
	}

	private String ler(String email, String url) throws Exception {
		MockHttpServletResponse r = mvc.perform(sessao(email).comSessao(get(url))).andReturn().getResponse();
		assertThat(r.getStatus()).as(url + ": " + corpo(r)).isEqualTo(200);
		return corpo(r);
	}

	private MockHttpServletResponse postar(String email, String url, String corpo) throws Exception {
		return mvc
			.perform(sessao(email).comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static String seed(String arquivo) throws Exception {
		return Files.readString(Path.of("src", "main", "resources", "db", "seed-local", arquivo))
			.replace("${diaDaMassa}", BancoComOSeed.DIA_DA_MASSA.toString());
	}

	private static String veiculo(String prefixo) throws SQLException {
		return umValor("select id from movia.veiculo where prefixo = '" + prefixo + "'");
	}

	private static String motorista(String nome) throws SQLException {
		return umValor("select id from movia.motorista where nome = '" + nome + "'");
	}

	private static String umValor(String sql) throws SQLException {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
				assertThat(rs.next()).as(sql).isTrue();
				String valor = rs.getString(1);
				c.commit();
				return valor;
			}
		}
	}

	private static void contexto(Connection c) throws SQLException {
		try (Statement st = c.createStatement()) {
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
		}
	}

	/** O banco do seed, com o papel dono (que também passa pelo RLS forçado). */
	private static Connection conectar() throws SQLException {
		String url = PostgresDeTeste.container().getJdbcUrl().replace("/movia", "/" + BANCO);
		return DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

}
