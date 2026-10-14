package br.com.movia.inicio.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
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
 * Demanda 031b ("Diário de hoje" no Início) com a massa da IML (seed do perfil local, com o isolamento ligado) e
 * o relógio dos testes, 06/10/2026, 06:40 em São Paulo. Antes de cada teste, o seed das viagens é reaplicado e
 * as trocas, os envios e os avisos criados nos testes são apagados com o papel dono, no contexto da IML.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(DiarioDeHojeComOSeedTest.ComRelogio.class)
class DiarioDeHojeComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	/** O aviso do 1009 do seed (016c), que fica. */
	static final String AVISO_DO_SEED = "3bc341af-d265-5fcb-b141-cbcc0ff6ce11";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String MANUTENCAO = "edson.pires@exemplo.com.br";

	/** As 5 linhas do diretor com a massa de hoje (CA-1): destaque, texto, selo e hora. */
	static final List<List<String>> DO_CA1 = List.of(
			List.of("Linha 302", "chegou 41 min atrasada", "Atraso", "06:31"),
			List.of("Linha 102", "chegou 14 min atrasada", "Atraso", "06:04"),
			List.of("Conserto do 1009", "aberto na oficina", "Em andamento", "05:40"),
			List.of("Ônibus 1009", "quebrou na linha 302", "Problema", "05:28"),
			List.of("Passageiro", "ocorrência registrada na linha 201", "Registrado", "04:31"));

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_diario_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeEach
	void massaOriginal() throws Exception {
		String seed;
		try (var arquivo = getClass().getResourceAsStream("/db/seed-local/R__viagens_ficticias.sql")) {
			seed = new String(arquivo.readAllBytes(), StandardCharsets.UTF_8).replace("${diaDaMassa}",
					BancoComOSeed.DIA_DA_MASSA.toString());
		}
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			st.execute("delete from movia.escala_alteracao");
			st.execute("delete from movia.escala_envio");
			st.execute("delete from movia.historico where entidade = 'escala_envio'");
			st.execute("delete from movia.historico where entidade = 'pendencia' and registro_id <> '" + AVISO_DO_SEED
					+ "'");
			st.execute("delete from movia.pendencia where id <> '" + AVISO_DO_SEED + "'");
			st.execute(seed);
			c.commit();
		}
	}

	@Test
	void ca1_diretorVeAsCincoLinhasDeHoje_semALinhaDaOc0406_eOAvisoDo1009NaoRepeteAQuebra() throws Exception {
		List<Map<String, Object>> linhas = diario(entrar(DIRETOR));

		assertThat(linhas).extracting(DiarioDeHojeComOSeedTest::resumo).containsExactlyElementsOf(DO_CA1);
		assertThat(linhas).extracting(l -> l.get("tipo")).containsExactly("ATRASO", "ATRASO", "CONSERTO", "QUEBRA",
				"OCORRENCIA");
		assertThat(linhas).extracting(l -> l.get("corDoSelo")).containsExactly("CRITICO", "CRITICO", "INFORMATIVO",
				"BLOQUEANTE", "NEUTRO");
		// A OC-0406 (atraso da viagem 004) não tem linha própria: o atraso já entrou pela viagem.
		assertThat(linhas).extracting(l -> l.get("destaque")).doesNotContain("Atraso");
	}

	@Test
	void ca5_ontemNaoEntra_nemAOs0240NemAOc0403() throws Exception {
		List<Map<String, Object>> linhas = diario(entrar(DIRETOR));

		assertThat(linhas).extracting(l -> l.get("destaque")).doesNotContain("Revisão do 1015", "Objeto esquecido");
		assertThat(linhas).extracting(l -> l.get("hora")).doesNotContain("16:10", "22:41");
	}

	@Test
	void ca2_avisoETrocaDeHoje_comNaoEnviadoEDepoisEnviado() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		aplicarSugestaoDo1009(diretor);
		avisar(diretor, """
				{"categoria": "pneu_furado", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao"}"""
			.formatted(id("select id from movia.veiculo where prefixo = '1014'")));

		List<Map<String, Object>> linhas = diario(diretor);
		assertThat(linhas).hasSize(7);
		assertThat(resumo(linhas.get(0))).containsExactly("Micro 1014", "pneu furado, não roda", "Problema", "06:40");
		assertThat(linhas.get(0)).containsEntry("tipo", "AVISO").containsEntry("corDoSelo", "BLOQUEANTE");
		assertThat(resumo(linhas.get(1))).containsExactly("Ônibus 1007", "assume as viagens 031, 034 e 051 da linha 302",
				"Não enviado", "06:40");
		assertThat(linhas.get(1)).containsEntry("tipo", "TROCA").containsEntry("corDoSelo", "CRITICO");
		assertThat(linhas.subList(2, 7)).extracting(DiarioDeHojeComOSeedTest::resumo).containsExactlyElementsOf(DO_CA1);

		String previa = corpo(mvc.perform(diretor.comSessao(get("/api/escala/previa"))).andReturn().getResponse());
		List<String> alteracoes = JsonPath.read(previa, "$.alteracoes");
		String pedido = "{\"alteracoes\":[" + String.join(",", alteracoes.stream().map(a -> "\"" + a + "\"").toList())
				+ "]}";
		corpo(mvc.perform(diretor.comSessao(post("/api/escala/envios")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(pedido)).andReturn().getResponse());

		Map<String, Object> troca = diario(diretor).get(1);
		assertThat(resumo(troca)).containsExactly("Ônibus 1007", "assume as viagens 031, 034 e 051 da linha 302",
				"Enviado", "06:40");
		assertThat(troca).containsEntry("corDoSelo", "POSITIVO");
	}

	@Test
	void ca3_manutencaoSemAvisoDeMotoristaNemTroca_eSemOsNomes() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String thiago = id("select id from movia.motorista where nome = 'Thiago Santos'");
		avisar(diretor, """
				{"categoria": "motorista_faltou", "motoristaId": "%s", "papel": "trafego"}""".formatted(thiago));
		trocarMotoristaDa031(diretor);

		// O diretor vê as duas linhas novas.
		List<Map<String, Object>> doDiretor = diario(diretor);
		assertThat(doDiretor).hasSize(7);
		assertThat(resumo(doDiretor.get(0))).containsExactly("Thiago Santos", "faltou", "Problema", "06:40");
		assertThat(doDiretor.get(1)).containsEntry("tipo", "TROCA").containsEntry("selo", "Não enviado");
		assertThat((String) doDiretor.get(1).get("texto")).isEqualTo("assume a viagem 031 da linha 302");

		String corpo = corpo(entrar(MANUTENCAO).inicio());
		List<Map<String, Object>> daManutencao = JsonPath.read(corpo,
				"$.cartoes[*].blocos[?(@.chave == 'diario')].diario[*]");
		assertThat(daManutencao).extracting(DiarioDeHojeComOSeedTest::resumo).containsExactly(DO_CA1.get(0),
				DO_CA1.get(1), DO_CA1.get(2), DO_CA1.get(3));
		assertThat(corpo).doesNotContain("Thiago", (String) doDiretor.get(1).get("destaque"));
	}

	@Test
	void ca4_empresaSemNadaHoje_nadaRegistrado() throws Exception {
		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);

		String corpo = corpo(equipe.inicio());
		assertThat(JsonPath.<List<Boolean>>read(corpo, "$.cartoes[*].blocos[?(@.chave == 'diario')].emBreve"))
			.containsExactly(false);
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[*].blocos[?(@.chave == 'diario')].diario[*]"))
			.isEmpty();
	}

	// --- apoio ---

	private Connection dono() throws Exception {
		return DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

	private String id(String sql) throws Exception {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			try (ResultSet rs = st.executeQuery(sql)) {
				assertThat(rs.next()).as(sql).isTrue();
				String id = rs.getString(1);
				c.commit();
				return id;
			}
		}
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private static List<Map<String, Object>> diario(ClienteDaApi api) throws Exception {
		return JsonPath.read(corpo(api.inicio()), "$.cartoes[*].blocos[?(@.chave == 'diario')].diario[*]");
	}

	/** Destaque, texto, selo e hora, como a tela os escreve. */
	private static List<String> resumo(Map<String, Object> linha) {
		return List.of((String) linha.get("destaque"), (String) linha.get("texto"), (String) linha.get("selo"),
				(String) linha.get("hora"));
	}

	private void avisar(ClienteDaApi api, String corpo) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(post("/api/pendencias"))
			.with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(201);
	}

	private String escala(ClienteDaApi api) throws Exception {
		return corpo(mvc.perform(api.comSessao(get("/api/escala"))).andReturn().getResponse());
	}

	/** "Aplicar sugestão" do conflito do 1009 na oficina (015b): o 1007 nas viagens 031, 034 e 051. */
	private void aplicarSugestaoDo1009(ClienteDaApi api) throws Exception {
		String escala = escala(api);
		List<Map<String, Object>> conflitos = JsonPath.read(escala,
				"$.conflitos[?(@.tipo == 'VEICULO_INDISPONIVEL')]");
		assertThat(conflitos).hasSize(1);
		Map<String, Object> sugestao = mapa(conflitos.getFirst().get("sugestao"));
		List<String> numeros = new ArrayList<>();
		List<Map<String, Object>> blocos = JsonPath.read(escala, "$.grupos[*].linhas[*].viagens[*]");
		for (Object viagem : (List<?>) sugestao.get("viagens")) {
			blocos.stream().filter(b -> viagem.equals(b.get("id"))).forEach(b -> numeros.add((String) b.get("numero")));
		}
		String veiculo = (String) mapa(sugestao.get("veiculo")).get("id");
		trocar(api, numeros, escala, veiculo, null, "VEICULO_INDISPONIVEL");
	}

	/** Troca manual do motorista da viagem 031 pelo primeiro apto (015b). */
	private void trocarMotoristaDa031(ClienteDaApi api) throws Exception {
		String escala = escala(api);
		String viagem = (String) bloco(escala, "031").get("id");
		String resposta = corpo(mvc
			.perform(api.comSessao(get("/api/escala/candidatos?campo=motorista&viagens=" + viagem)))
			.andReturn()
			.getResponse());
		List<Map<String, Object>> aptos = JsonPath.read(resposta, "$[?(@.grupo == 'APTO')]");
		assertThat(aptos).isNotEmpty();
		trocar(api, List.of("031"), escala, null, (String) aptos.getFirst().get("id"), null);
	}

	private void trocar(ClienteDaApi api, List<String> numeros, String escala, String veiculo, String motorista,
			String conflito) throws Exception {
		List<String> viagens = new ArrayList<>();
		for (String numero : numeros) {
			Map<String, Object> b = bloco(escala, numero);
			viagens.add("{\"id\":\"%s\",\"veiculoAtual\":%s,\"motoristaAtual\":%s}".formatted(b.get("id"),
					json(b.get("veiculoId")), json(b.get("motoristaId"))));
		}
		String corpo = "{\"viagens\":[%s],\"veiculo\":%s,\"motorista\":%s,\"conflito\":%s,\"motivo\":null}"
			.formatted(String.join(",", viagens), json(veiculo), json(motorista), json(conflito));
		corpo(mvc.perform(api.comSessao(post("/api/escala/trocas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse());
	}

	private static Map<String, Object> bloco(String corpo, String numero) {
		List<Map<String, Object>> blocos = JsonPath.read(corpo,
				"$.grupos[*].linhas[*].viagens[?(@.numero == '" + numero + "')]");
		assertThat(blocos).as(numero).hasSize(1);
		return blocos.getFirst();
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> mapa(Object valor) {
		return (Map<String, Object>) valor;
	}

	private static String json(Object valor) {
		return valor == null ? "null" : "\"" + valor + "\"";
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		String corpo = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat(r.getStatus()).as(corpo).isEqualTo(200);
		return corpo;
	}

}
