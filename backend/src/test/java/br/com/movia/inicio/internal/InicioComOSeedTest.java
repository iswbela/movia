package br.com.movia.inicio.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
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
 * Demanda 031 (Início do Home v2): o {@code GET /api/inicio} com a massa da IML (seed do perfil local, com o
 * isolamento ligado) e o relógio dos testes, 06/10/2026, 06:40 em São Paulo. Os avisos criados no teste
 * (CA-8) são apagados no fim dele. A conferência de prazos das 04:30 concluiu (017b): sem ela, o
 * administrador e o diretor veriam o item "Sistema · prazos" às 06:40.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(InicioComOSeedTest.ComRelogio.class)
class InicioComOSeedTest {

	static final String BANCO = "movia_inicio_seed";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";

	static final class RelogioAjustavel extends Clock {

		volatile Instant agora = DEMO;

		@Override
		public ZoneId getZone() {
			return FUSO;
		}

		@Override
		public Clock withZone(ZoneId zona) {
			return Clock.fixed(agora, zona);
		}

		@Override
		public Instant instant() {
			return agora;
		}

	}

	@TestConfiguration
	static class ComRelogio {

		@Bean
		RelogioAjustavel relogio() {
			return new RelogioAjustavel();
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, BANCO);
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	RelogioAjustavel relogio;

	private final List<String> avisosDoTeste = new ArrayList<>();

	@AfterEach
	void voltarODia() throws SQLException {
		relogio.agora = DEMO;
		for (String id : avisosDoTeste) {
			executar("delete from movia.pendencia where id = '" + id + "'");
		}
	}

	/** 017b: a conferência de prazos das 04:30 concluiu na IML e na EVS, como no dia normal. */
	@BeforeEach
	void conferenciaDasQuatroEMeiaConcluida() throws java.sql.SQLException {
		String url = PostgresDeTeste.container().getJdbcUrl().replace("/movia", "/movia_inicio_seed");
		for (String empresa : List.of("6f1c2a40-1e55-4a7a-9c1d-000000000001", EVS)) {
			try (java.sql.Connection c = java.sql.DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO,
					PostgresDeTeste.SENHA_DONO); java.sql.Statement st = c.createStatement()) {
				c.setAutoCommit(false);
				st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
				st.execute("""
						insert into movia.conferencia_de_prazos (id, empresa_id, dia, iniciada_em, terminada_em, inicio,
						    resultado)
						select gen_random_uuid(), movia.empresa_atual(), date '2026-10-06',
						       timestamptz '2026-10-06 04:30-03', timestamptz '2026-10-06 04:30-03', 'agendada', 'concluida'
						 where not exists (select 1 from movia.conferencia_de_prazos where dia = date '2026-10-06')""");
				c.commit();
			}
		}
	}

	@Test
	void ca2_ca7_diretorRecebeOsLugaresDoHomeV2NaOrdem_semOsQueSairam() throws Exception {
		String corpo = inicio(entrar(DIRETOR));

		assertThat(JsonPath.<String>read(corpo, "$.empresa.codigo")).isEqualTo("IML");
		assertThat(JsonPath.<String>read(corpo, "$.atualizadoEm")).isEqualTo("2026-10-06T09:40:00Z");
		assertThat(JsonPath.<List<String>>read(corpo, "$.cartoes[*].chave")).containsExactly("precisa-de-voce",
				"viagens-de-hoje", "frota", "vencimentos", "agora-na-operacao", "diario-de-hoje");
		assertThat(JsonPath.<List<String>>read(corpo, "$.cartoes[*].titulo")).containsExactly("Precisa de atenção",
				"Viagens de hoje", "Frota", "Vencimentos", "Agora na operação", "Diário de hoje");
		assertThat(JsonPath.<List<Integer>>read(corpo, "$.cartoes[*].ordem")).containsExactly(0, 1, 2, 3, 4, 5);

		// CA-1: a linha-resumo do topo ("5 pontos precisam de atenção · 53 viagens hoje · 15 de 18 ônibus prontos").
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[0].itens")).hasSize(5);
		assertThat(apoio(corpo, "viagens")).isEqualTo("53 viagens hoje");
		assertThat(apoio(corpo, "frota")).isEqualTo("15 de 18 ônibus prontos");

		// CA-2: os 4 cartões.
		assertThat(JsonPath.<String>read(corpo, "$.cartoes[0].link.rota")).isEqualTo("/escala");
		assertThat(numeros(corpo, "viagens")).containsExactly("10 de 53 feitas", "4 em andamento",
				"2 chegaram atrasadas");
		assertThat(links(corpo, "viagens")).containsExactly("/viagens?aba=hoje", null, null);
		assertThat(numeros(corpo, "frota")).containsExactly("15 de 18 prontos",
				"3 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido)");
		assertThat(links(corpo, "frota")).containsExactly("/escala", null);
		// Vencidos: a contagem do grupo "vencido" da tela de Alertas, com as preventivas (017a) e o aviso do 1009
		// (016c): 5 na massa de hoje.
		assertThat(numeros(corpo, "vencimentos")).containsExactly("5 vencidos", "2 vencem em até 15 dias");
		assertThat(links(corpo, "vencimentos")).containsExactly("/alertas", null);

		// CA-7: nada dos lugares e blocos que saíram.
		List<String> blocos = JsonPath.read(corpo, "$.cartoes[*].blocos[*].chave");
		assertThat(blocos).containsExactly("viagens", "frota", "vencimentos", "em-viagem", "atrasadas", "parados",
				"reserva", "diario");
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[*].blocos[*].linhaDoTempo")).containsOnlyNulls();
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[*].blocos[*].mapa")).containsOnlyNulls();
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[*].blocos[*].faixa")).containsOnlyNulls();
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[*].blocos[*].lista[*]")).isEmpty();
		assertThat(corpo).doesNotContain("Setembro", "Próximos 30 dias", "ocorrências abertas", "podem dirigir", "R$",
				"medições", "Em viagem agora");
	}

	@Test
	void ca3_agoraNaOperacao_osQuatroQuadrosNaOrdem() throws Exception {
		String corpo = inicio(entrar(DIRETOR));

		assertThat(quadros(corpo)).containsExactly("4 em viagem", "2 atrasadas hoje", "3 ônibus parados",
				"2 motoristas de reserva livres");
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[4].blocos[*].principal.link")).containsOnlyNulls();
	}

	@Test
	void ca4_rn6_notificacoesNaOrdemDeHoje_comOResumoDeCadaItem() throws Exception {
		String corpo = inicio(entrar(DIRETOR));

		List<Map<String, Object>> itens = JsonPath.read(corpo, "$.cartoes[0].itens");
		assertThat(itens).extracting(i -> i.get("resumo")).containsExactly("1011 parado por documento",
				"Rogério Campos não pode dirigir", "1009 escalado e na oficina", "viagem extra em conflito",
				"1009 quebrou");
		assertThat(itens).extracting(i -> i.get("severidade")).containsExactly("BLOQUEANTE", "BLOQUEANTE",
				"BLOQUEANTE", "BLOQUEANTE", "CRITICO");
		// Os textos, as ações e as rotas são os de hoje (019a, 015a, 016c).
		assertThat(itens).extracting(i -> i.get("texto")).containsExactly(
				"Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.",
				"Rogério Campos não pode dirigir: exame toxicológico venceu em 05/10/2026. Está escalado em 2 viagens: 012 (06:05, em andamento) e 042 (21:05).",
				"Ônibus 1009 está na oficina e continua escalado em 3 viagens: 031 (14:10), 034 (15:05) e 051 (23:53).",
				"Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: 053 (extra, 17:40–18:20) e 037 (18:05–18:30).",
				"Ônibus 1009 quebrou na linha 302 às 05:28. Conserto: OS-0241, em diagnóstico.");
		assertThat(itens).extracting(i -> i.get("acao")).containsExactly("Ver documentos", "Resolver na escala",
				"Resolver na escala", "Resolver na escala", "Ver ordem de serviço");
		assertThat((String) itens.get(0).get("rota")).matches("/onibus/[0-9a-f-]{36}\\?aba=documentos");
		assertThat(itens.get(1)).containsEntry("rota", "/escala");
		assertThat((String) itens.get(4).get("rota")).matches("/manutencao/os/[0-9a-f-]{36}");
	}

	@Test
	void d042_ca5_asRotasProntasDoInicioUsamOsEnderecosNovos_semCadastros() throws Exception {
		String corpo = inicio(entrar(DIRETOR));

		List<Map<String, Object>> itens = JsonPath.read(corpo, "$.cartoes[0].itens");
		assertThat((String) itens.get(0).get("rota")).isEqualTo("/onibus/" + veiculo("1011") + "?aba=documentos");
		assertThat(corpo).doesNotContain("/cadastros");
		// A lista já filtrada da frota (para quem não vê a Escala, como a manutenção).
		assertThat(links(inicio(entrar("edson.pires@exemplo.com.br")), "frota")).first().isEqualTo("/onibus");
	}

	@Test
	void ca5_diarioDeHoje_desdeA031bComAsLinhasDoDia_semNumero() throws Exception {
		String corpo = inicio(entrar(DIRETOR));

		// 031b (RN-6): o diário deixa de vir "em breve"; as linhas são conferidas no DiarioDeHojeComOSeedTest.
		Map<String, Object> diario = JsonPath.<List<Map<String, Object>>>read(corpo, bloco("diario")).getFirst();
		assertThat(diario).containsEntry("emBreve", false).containsEntry("principal", null);
		assertThat((List<?>) diario.get("detalhes")).isEmpty();
		assertThat((List<?>) diario.get("lista")).isEmpty();
		assertThat((List<?>) diario.get("diario")).hasSize(5);
	}

	@Test
	void ca8_avisoQueImpedeRodar_entraNaFrotaNosParadosENasNotificacoes_eOQueRodaSoNasNotificacoes()
			throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String pneu = avisar(diretor, """
				{"categoria": "pneu_furado", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao",
				 "prazo": "2026-10-06T12:15"}""".formatted(veiculo("1014")));

		String corpo = inicio(diretor);
		assertThat(numeros(corpo, "frota")).containsExactly("14 de 18 prontos",
				"4 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido), 1014 (não roda)");
		assertThat(apoio(corpo, "frota")).isEqualTo("14 de 18 ônibus prontos");
		assertThat(quadros(corpo)).contains("4 ônibus parados");
		List<Map<String, Object>> itens = JsonPath.read(corpo, "$.cartoes[0].itens");
		assertThat(itens).hasSize(7);
		assertThat(itens).extracting(i -> i.get("resumo")).contains("1014 escalado e sem rodar", "1014 com pneu furado");
		assertThat(item(itens, "1014 escalado e sem rodar")).containsEntry("severidade", "BLOQUEANTE")
			.containsEntry("rota", "/escala");
		assertThat(item(itens, "1014 com pneu furado")).containsEntry("severidade", "CRITICO")
			.containsEntry("texto", "Micro 1014 com pneu furado, não roda. Quem cuida: Oficina, até 12:15.")
			.containsEntry("rota", "/pendencias/" + pneu);

		avisar(diretor, """
				{"categoria": "ar_condicionado", "veiculoId": "%s", "impedeRodar": false, "papel": "manutencao"}"""
			.formatted(veiculo("1003")));
		corpo = inicio(diretor);
		assertThat(item(JsonPath.read(corpo, "$.cartoes[0].itens"), "1003 com problema no ar-condicionado"))
			.containsEntry("severidade", "ATENCAO");
		assertThat(numeros(corpo, "frota")).first().isEqualTo("14 de 18 prontos");
	}

	@Test
	void ca9_oTempoPassa_em16DeOutubroO1003FicaParadoPorDocumento() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		relogio.agora = Instant.parse("2026-10-16T03:00:00Z");

		String corpo = inicio(diretor);

		assertThat(numeros(corpo, "frota")).containsExactly("14 de 18 prontos",
				"4 parados: 1009 (oficina), 1015 (revisão), 1003 (documento vencido), 1011 (documento vencido)");
	}

	@Test
	void ca10_manutencaoSemNadaDeMotorista_eOsCartoesSemAEscalaNemALista() throws Exception {
		String corpo = inicio(entrar("edson.pires@exemplo.com.br"));

		assertThat(JsonPath.<String>read(corpo, "$.cartoes[0].link.rota")).isEqualTo("#notificacoes");
		assertThat(JsonPath.<List<String>>read(corpo, "$.cartoes[0].itens[*].resumo"))
			.containsExactly("1011 parado por documento", "1009 quebrou");
		assertThat(numeros(corpo, "viagens")).first().isEqualTo("10 de 53 feitas");
		assertThat(links(corpo, "viagens")).containsOnlyNulls();
		assertThat(links(corpo, "frota")).first().isEqualTo("/onibus");
		assertThat(numeros(corpo, "frota")).first().isEqualTo("15 de 18 prontos");
		// Os vencimentos sem os documentos dos motoristas.
		assertThat(numeros(corpo, "vencimentos")).containsExactly("4 vencidos", "1 vence em até 15 dias");
		assertThat(quadros(corpo)).containsExactly("4 em viagem", "2 atrasadas hoje", "3 ônibus parados");
		assertThat(corpo).doesNotContain("Rogério", "Paulo Barbosa", "reserva", "Adriano", "Anderson");
	}

	@Test
	void ca11_administrativoVeOsMesmosNumeros_comVerNaEscala_eOTrafegoComResolver() throws Exception {
		String administrativo = inicio(entrar("patricia.moura@exemplo.com.br"));
		assertThat(numeros(administrativo, "frota")).first().isEqualTo("15 de 18 prontos");
		assertThat(numeros(administrativo, "viagens")).first().isEqualTo("10 de 53 feitas");
		assertThat(quadros(administrativo)).containsExactly("4 em viagem", "2 atrasadas hoje", "3 ônibus parados",
				"2 motoristas de reserva livres");
		assertThat(item(JsonPath.read(administrativo, "$.cartoes[0].itens"), "1009 escalado e na oficina"))
			.containsEntry("acao", "Ver na escala")
			.containsEntry("rota", "/escala");

		String trafego = inicio(entrar("julio.ramos@exemplo.com.br"));
		assertThat(item(JsonPath.read(trafego, "$.cartoes[0].itens"), "1009 escalado e na oficina"))
			.containsEntry("acao", "Resolver na escala");
		assertThat(JsonPath.<List<String>>read(trafego, "$.cartoes[0].itens[*].resumo")).hasSize(5);
		assertThat(quadros(trafego)).hasSize(4);
	}

	@Test
	void ca12_clienteNaoEntraNaGestao() throws Exception {
		ClienteDaApi cliente = entrar("renata.duarte@exemplo.com.br");
		assertThat(cliente.inicio().getStatus()).isEqualTo(403);
	}

	@Test
	void ca13_empresaSemOnibusNemMotoristas_tudoZeradoESemNotificacoes() throws Exception {
		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		String corpo = inicio(equipe);

		assertThat(JsonPath.<String>read(corpo, "$.empresa.codigo")).isEqualTo("EVS");
		assertThat(JsonPath.<List<?>>read(corpo, "$.cartoes[0].itens")).isEmpty();
		assertThat(numeros(corpo, "viagens")).containsExactly("0 de 0 feitas", "0 em andamento", "0 chegaram atrasadas");
		assertThat(numeros(corpo, "frota")).containsExactly("0 de 0 prontos", "Nenhum parado");
		assertThat(apoio(corpo, "viagens")).isEqualTo("0 viagens hoje");
		assertThat(apoio(corpo, "frota")).isEqualTo("0 de 0 ônibus prontos");
		assertThat(numeros(corpo, "vencimentos")).containsExactly("0 vencidos", "0 vencem em até 15 dias");
		assertThat(quadros(corpo)).containsExactly("0 em viagem", "0 atrasadas hoje", "0 ônibus parados",
				"0 motoristas de reserva livres");
		assertThat(corpo).doesNotContain("1011", "1009", "Rogério", "Irmãos Lessa");
	}

	// --- apoio ---

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private static String inicio(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = api.inicio();
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private String avisar(ClienteDaApi api, String corpo) throws Exception {
		MockHttpServletResponse r = mvc
			.perform(api.comSessao(post("/api/pendencias"))
				.with(csrf())
				.contentType(MediaType.APPLICATION_JSON)
				.content(corpo))
			.andReturn()
			.getResponse();
		String resposta = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat(r.getStatus()).as(resposta).isEqualTo(201);
		String id = JsonPath.read(resposta, "$.id");
		avisosDoTeste.add(id);
		return id;
	}

	private static String bloco(String chave) {
		return "$.cartoes[*].blocos[?(@.chave == '" + chave + "')]";
	}

	private static Map<String, Object> item(List<Map<String, Object>> itens, String resumo) {
		return itens.stream().filter(i -> resumo.equals(i.get("resumo"))).findFirst().orElseThrow();
	}

	/** "15 de 18 prontos", "4 em andamento": o principal e os detalhes, como a tela os escreve. */
	private static List<String> numeros(String corpo, String chave) {
		List<Map<String, Object>> blocos = JsonPath.read(corpo, bloco(chave));
		assertThat(blocos).as(chave).hasSize(1);
		Map<String, Object> b = blocos.getFirst();
		List<String> textos = new ArrayList<>();
		if (b.get("principal") instanceof Map<?, ?> p) {
			textos.add(texto(p));
		}
		for (Object d : (List<?>) b.get("detalhes")) {
			textos.add(texto((Map<?, ?>) d));
		}
		return textos;
	}

	/** Como a tela: "{valor} {rotulo}", ou só o rótulo quando o valor vem escrito vazio ("Nenhum parado"). */
	private static String texto(Map<?, ?> n) {
		Object formatado = n.get("valorFormatado");
		String valor = formatado != null ? (String) formatado : String.valueOf(n.get("valor"));
		return valor.isEmpty() ? (String) n.get("rotulo") : valor + " " + n.get("rotulo");
	}

	/** O apoio do número principal, que a tela usa na linha-resumo do topo. */
	private static String apoio(String corpo, String chave) {
		List<Map<String, Object>> apoios = JsonPath.read(corpo, bloco(chave) + ".principal.apoio");
		return texto(apoios.getFirst());
	}

	private static List<String> links(String corpo, String chave) {
		Map<String, Object> b = JsonPath.<List<Map<String, Object>>>read(corpo, bloco(chave)).getFirst();
		List<String> links = new ArrayList<>();
		if (b.get("principal") instanceof Map<?, ?> p) {
			links.add((String) p.get("link"));
		}
		for (Object d : (List<?>) b.get("detalhes")) {
			links.add((String) ((Map<?, ?>) d).get("link"));
		}
		return links;
	}

	/** Os quadros de "Agora na operação", na ordem: "4 em viagem". */
	private static List<String> quadros(String corpo) {
		List<Map<String, Object>> blocos = JsonPath.read(corpo,
				"$.cartoes[?(@.chave == 'agora-na-operacao')].blocos[*]");
		return blocos.stream().map(b -> texto((Map<?, ?>) b.get("principal"))).toList();
	}

	private static String veiculo(String prefixo) throws SQLException {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement();
					ResultSet rs = st.executeQuery("select id from movia.veiculo where prefixo = '" + prefixo + "'")) {
				assertThat(rs.next()).isTrue();
				String id = rs.getString(1);
				c.commit();
				return id;
			}
		}
	}

	private static void executar(String sql) throws SQLException {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement()) {
				st.execute(sql);
			}
			c.commit();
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
