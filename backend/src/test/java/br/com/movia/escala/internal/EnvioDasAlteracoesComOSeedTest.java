package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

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
 * Demanda 015c com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo, sempre depois das ações da 015b. Antes de cada teste, o seed das viagens
 * é reaplicado e as alterações, os envios e as entradas de histórico da escala são apagados com o papel
 * dono, no contexto da IML.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(EnvioDasAlteracoesComOSeedTest.ComRelogio.class)
class EnvioDasAlteracoesComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final LocalDate D = BancoComOSeed.DIA_DA_MASSA;
	static final String JULIO = "julio.ramos@exemplo.com.br";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String PREVIA_DO_FLUXO_1 = """
			*Irmãos Lessa — escala de hoje (06/10) alterada*
			Bruno Carvalho: viagens 031 (14:10) e 051 (23:53), linha 302 — veículo agora é o *1007* (antes 1009).
			Vinícius Lima: viagem 034 (15:05), linha 302 — veículo agora é o *1007* (antes 1009).""";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_escala_envio_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeEach
	void massaOriginal() throws Exception {
		String seed;
		try (var arquivo = getClass().getResourceAsStream("/db/seed-local/R__viagens_ficticias.sql")) {
			seed = new String(arquivo.readAllBytes(), StandardCharsets.UTF_8).replace("${diaDaMassa}", D.toString());
		}
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			st.execute("delete from movia.escala_alteracao");
			st.execute("delete from movia.escala_envio");
			st.execute("delete from movia.historico where entidade = 'escala_envio' or (entidade = 'motorista' and "
					+ "detalhe->>'acao' in ('afastado_apos_a_chegada', 'desfez_afastamento'))");
			st.execute(seed);
			c.commit();
		}
	}

	// --- CA-1, CA-4 e CA-5: o fluxo 1 de ponta a ponta ---

	@Test
	void ca1_ca4_ca5_fluxo1_doInicioAoEnvio_eOInicioFicaComDoisBloqueantes() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		List<Map<String, Object>> noInicio = itensDaEscalaNoInicio(julio);
		assertThat(noInicio).extracting(i -> (String) i.get("texto")).anyMatch(t -> t.startsWith("Ônibus 1009"));
		String antes = escala(julio);
		assertThat(JsonPath.<Integer>read(antes, "$.naoEnviadas")).isZero();
		assertThat(JsonPath.<Object>read(antes, "$.ultimoEnvio")).isNull();
		aplicarSugestao(julio, antes, "VEICULO_INDISPONIVEL");

		// CA-1: a prévia.
		String previa = previa(julio);
		assertThat(JsonPath.<Integer>read(previa, "$.quantidade")).isEqualTo(3);
		assertThat(JsonPath.<String>read(previa, "$.texto")).isEqualTo(PREVIA_DO_FLUXO_1);
		assertThat(JsonPath.<List<String>>read(previa, "$.motoristas[*].nome")).containsExactly("Bruno Carvalho",
				"Vinícius Lima");
		assertThat(JsonPath.<Integer>read(previa, "$.alertas")).isEqualTo(2);
		List<String> alteracoes = JsonPath.read(previa, "$.alteracoes");
		assertThat(alteracoes).hasSize(3);

		// CA-4: telefone do cadastro e o link de cada um, só com a linha dele.
		Map<String, Object> bruno = JsonPath.<List<Map<String, Object>>>read(previa, "$.motoristas").getFirst();
		assertThat(bruno).containsEntry("telefone", "(31) 90000-1020");
		String link = (String) bruno.get("whatsapp");
		assertThat(link).startsWith("https://wa.me/5531900001020?text=");
		assertThat(URLDecoder.decode(link.substring(link.indexOf("?text=") + 6), StandardCharsets.UTF_8))
			.isEqualTo(PREVIA_DO_FLUXO_1.substring(0, PREVIA_DO_FLUXO_1.lastIndexOf('\n')));
		// Pedir a prévia não marca nada.
		assertThat(JsonPath.<Integer>read(escala(julio), "$.naoEnviadas")).isEqualTo(3);

		// CA-5: marcar como enviadas.
		MockHttpServletResponse r = marcar(julio, alteracoes);
		String enviado = corpo(r);
		assertThat(JsonPath.<Integer>read(enviado, "$.quantidade")).isEqualTo(3);
		assertThat(JsonPath.<List<String>>read(enviado, "$.motoristas")).containsExactly("Bruno Carvalho",
				"Vinícius Lima");
		assertThat(JsonPath.<String>read(enviado, "$.hora")).isEqualTo("06:40");
		assertThat(JsonPath.<Integer>read(enviado, "$.alertas")).isEqualTo(2);

		String depois = escala(julio);
		for (String numero : List.of("031", "034", "051")) {
			assertThat(bloco(depois, numero)).as(numero).containsEntry("veiculo", "1007").containsEntry("alterada", false);
		}
		assertThat(JsonPath.<Integer>read(depois, "$.naoEnviadas")).isZero();
		assertThat(JsonPath.<Map<String, Object>>read(depois, "$.ultimoEnvio")).containsEntry("quantidade", 3)
			.containsEntry("hora", "06:40");
		assertThat(JsonPath.<List<Object>>read(depois, "$.acoes")).isEmpty();
		assertThat(JsonPath.<Integer>read(previa(julio), "$.quantidade")).isZero();

		// RN-8: o envio no histórico da empresa, sem o texto; o texto fica no registro do envio.
		Map<String, String> historico = umaLinha("""
				select autor_nome, operacao, detalhe->>'alteracoes' as alteracoes, detalhe->>'motoristas' as motoristas,
				       detalhe::text as detalhe, ocorrido_em::text as quando
				  from movia.historico where entidade = 'escala_envio'""");
		assertThat(historico).containsEntry("autor_nome", "Júlio Ramos")
			.containsEntry("operacao", "criacao")
			.containsEntry("alteracoes", "3")
			.containsEntry("motoristas", "Bruno Carvalho e Vinícius Lima");
		assertThat(historico.get("quando")).isNotNull();
		assertThat(historico.get("detalhe")).doesNotContain("1007");
		assertThat(umaLinha("select autor_nome, quantidade::text as q, texto from movia.escala_envio"))
			.containsEntry("autor_nome", "Júlio Ramos")
			.containsEntry("q", "3")
			.containsEntry("texto", PREVIA_DO_FLUXO_1);

		// O fluxo 1 volta ao painel com 2 conflitos bloqueantes.
		assertThat(itensDaEscalaNoInicio(julio)).hasSize(noInicio.size() - 1)
			.extracting(i -> (String) i.get("texto"))
			.noneMatch(t -> t.startsWith("Ônibus 1009"));
		assertThat(JsonPath.<Integer>read(depois, "$.resumo.bloqueantes")).isEqualTo(2);
	}

	@Test
	void ca5_aTrocaFeitaDepoisDeAPreviaAbrirContinuaPendente() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		aplicarSugestao(julio, escala(julio), "VEICULO_INDISPONIVEL");
		List<String> daPrevia = JsonPath.read(previa(julio), "$.alteracoes");

		// Outra pessoa troca a 015 com a prévia aberta.
		ClienteDaApi diretor = entrar(DIRETOR);
		String escala = escala(diretor);
		String o1013 = (String) candidato(candidatos(diretor, "veiculo", id(escala, "015")), "1013").get("id");
		assertThat(trocar(diretor, List.of("015"), escala, o1013, null, null).getStatus()).isEqualTo(200);

		assertThat(JsonPath.<Integer>read(corpo(marcar(julio, daPrevia)), "$.quantidade")).isEqualTo(3);
		String depois = escala(julio);
		assertThat(JsonPath.<Integer>read(depois, "$.naoEnviadas")).isEqualTo(1);
		assertThat(bloco(depois, "015")).containsEntry("alterada", true);
		assertThat(bloco(depois, "031")).containsEntry("alterada", false);
		assertThat(JsonPath.<String>read(previa(julio), "$.texto"))
			.endsWith("Thiago Santos: viagem 015 (07:05), linha 401 — veículo agora é o *1013* (antes 1012).");
		// Marcar de novo as mesmas: já enviadas.
		assertThat(marcar(julio, daPrevia).getStatus()).isEqualTo(409);
	}

	// --- CA-2: a prévia do fluxo 2 ---

	@Test
	void ca2_previaDoFluxo2_semOTipoDoDocumento() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		String antes = escala(julio);
		Map<String, Object> afastar = mapa(conflito(antes, "MOTORISTA_NAO_PODE_DIRIGIR").get("afastar"));
		assertThat(afastar(julio, (String) afastar.get("motoristaId"), (String) afastar.get("viagemId")).getStatus())
			.isEqualTo(200);
		aplicarSugestao(julio, escala(julio), "MOTORISTA_NAO_PODE_DIRIGIR");

		String previa = previa(julio);
		assertThat(JsonPath.<String>read(previa, "$.texto")).isEqualTo("""
				*Irmãos Lessa — escala de hoje (06/10) alterada*
				Rogério Campos: após a chegada da viagem 012 (06:50), você fica afastado até regularizar a documentação e falar com o escritório. Você não faz mais a viagem 042 (21:05), linha 103.
				Adriano Gomes: você assume a viagem 042 — linha 103, ida do turno C, *21:05*, ônibus 1003.""");
		assertThat(previa.toLowerCase()).doesNotContain("toxicológico");
		assertThat(JsonPath.<Integer>read(previa, "$.quantidade")).isEqualTo(2);
	}

	// --- Demanda 035, CA-3: o telefone da empresa no fim da mensagem ---

	@Test
	void ca3_035_comTelefoneDaEmpresa_aPreviaEOWhatsAppTerminamComDuvidas_eSemTelefoneVoltaA015c() throws Exception {
		donoNaIml("update movia.empresa set nome = 'Irmãos Lessa Transportes'",
				"insert into movia.empresa_dados (empresa_id, telefone, versao) values ('" + IML + "', '3133334444', 1)");
		try {
			ClienteDaApi julio = entrar(JULIO);
			aplicarSugestao(julio, escala(julio), "VEICULO_INDISPONIVEL");
			String previa = previa(julio);
			assertThat(JsonPath.<String>read(previa, "$.texto")).isEqualTo(
					PREVIA_DO_FLUXO_1.replace("Irmãos Lessa", "Irmãos Lessa Transportes") + "\nDúvidas: (31) 3333-4444.");
			for (String link : JsonPath.<List<String>>read(previa, "$.motoristas[*].whatsapp")) {
				assertThat(URLDecoder.decode(link.substring(link.indexOf("?text=") + 6), StandardCharsets.UTF_8))
					.startsWith("*Irmãos Lessa Transportes — escala de hoje (06/10) alterada*")
					.endsWith("\nDúvidas: (31) 3333-4444.");
			}

			donoNaIml("update movia.empresa_dados set telefone = null, versao = 2");
			assertThat(JsonPath.<String>read(previa(julio), "$.texto"))
				.isEqualTo(PREVIA_DO_FLUXO_1.replace("Irmãos Lessa", "Irmãos Lessa Transportes"));
		}
		finally {
			donoNaIml("delete from movia.empresa_dados", "update movia.empresa set nome = 'Irmãos Lessa'");
		}
	}

	private void donoNaIml(String... comandos) throws Exception {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			for (String comando : comandos) {
				st.execute(comando);
			}
			c.commit();
		}
	}

	// --- CA-3: consolidação ---

	@Test
	void ca3_duasTrocasNa015ViramUmaFrase_eVoltarAoQueEraTiraDaPrevia() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		trocarVeiculo(julio, "015", "1013");
		trocarVeiculo(julio, "015", "1014");
		String previa = previa(julio);
		assertThat(JsonPath.<Integer>read(previa, "$.quantidade")).isEqualTo(1);
		assertThat(JsonPath.<String>read(previa, "$.texto")).isEqualTo("""
				*Irmãos Lessa — escala de hoje (06/10) alterada*
				Thiago Santos: viagem 015 (07:05), linha 401 — veículo agora é o *1014* (antes 1012).""");

		trocarVeiculo(julio, "015", "1012");
		String escala = escala(julio);
		assertThat(JsonPath.<Integer>read(escala, "$.naoEnviadas")).isZero();
		assertThat(bloco(escala, "015")).containsEntry("alterada", false);
		String vazia = previa(julio);
		assertThat(JsonPath.<Integer>read(vazia, "$.quantidade")).isZero();
		assertThat(JsonPath.<List<Object>>read(vazia, "$.motoristas")).isEmpty();
		// Nada a enviar: o envio recusa.
		assertThat(marcar(julio, JsonPath.read(vazia, "$.alteracoes")).getStatus()).isEqualTo(422);
	}

	@Test
	void ca3_depoisDoEnvioComO1007NaTroca031Para1010_aFraseDizAntes1007() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		aplicarSugestao(julio, escala(julio), "VEICULO_INDISPONIVEL");
		corpo(marcar(julio, JsonPath.read(previa(julio), "$.alteracoes")));

		trocarVeiculo(julio, "031", "1010");
		String previa = previa(julio);
		assertThat(JsonPath.<Integer>read(previa, "$.quantidade")).isEqualTo(1);
		assertThat(JsonPath.<String>read(previa, "$.texto"))
			.endsWith("Bruno Carvalho: viagem 031 (14:10), linha 302 — veículo agora é o *1010* (antes 1007).");
	}

	@Test
	void d036_ca8_enviadasHojeSomaTodosOsEnviosDoDia() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		assertThat(JsonPath.<Integer>read(escala(julio), "$.enviadasHoje")).isZero();
		aplicarSugestao(julio, escala(julio), "VEICULO_INDISPONIVEL");
		assertThat(JsonPath.<Integer>read(escala(julio), "$.enviadasHoje")).isZero();
		corpo(marcar(julio, JsonPath.read(previa(julio), "$.alteracoes")));
		assertThat(JsonPath.<Integer>read(escala(julio), "$.enviadasHoje")).isEqualTo(3);

		// Mais uma troca enviada no mesmo dia: 3 + 1.
		trocarVeiculo(julio, "031", "1010");
		corpo(marcar(julio, JsonPath.read(previa(julio), "$.alteracoes")));
		String depois = escala(julio);
		assertThat(JsonPath.<Integer>read(depois, "$.enviadasHoje")).isEqualTo(4);
		assertThat(JsonPath.<Integer>read(depois, "$.naoEnviadas")).isZero();
	}

	// --- CA-6: desfazer ---

	@Test
	void ca6_desfazerASugestaoDo1009_voltaAs3Viagens_oConflitoEOHistorico() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		aplicarSugestao(julio, escala(julio), "VEICULO_INDISPONIVEL");
		String depois = escala(julio);
		List<Map<String, Object>> acoes = JsonPath.read(depois, "$.acoes");
		assertThat(acoes).hasSize(1);
		assertThat(acoes.getFirst()).containsEntry("texto", "1009 → 1007 nas viagens 031, 034 e 051");

		assertThat(desfazer(julio, (String) acoes.getFirst().get("id")).getStatus()).isEqualTo(200);
		String desfeita = escala(julio);
		for (String numero : List.of("031", "034", "051")) {
			assertThat(bloco(desfeita, numero)).as(numero).containsEntry("veiculo", "1009").containsEntry("alterada", false);
			Map<String, Object> entrada = historicoDaViagem(julio, id(desfeita, numero)).getFirst();
			assertThat(entrada).containsEntry("motivo", "Desfeito na escala antes do envio")
				.containsEntry("autorNome", "Júlio Ramos");
			assertThat(alteracoes(entrada)).containsExactly("veiculo: 1007 → 1009");
		}
		assertThat(JsonPath.<List<String>>read(desfeita, "$.conflitos[*].tipo")).contains("VEICULO_INDISPONIVEL");
		assertThat(JsonPath.<Integer>read(desfeita, "$.resumo.bloqueantes")).isEqualTo(3);
		assertThat(JsonPath.<Integer>read(desfeita, "$.naoEnviadas")).isZero();
		assertThat(JsonPath.<List<Object>>read(desfeita, "$.acoes")).isEmpty();
		// Desfazer de novo: já desfeita.
		assertThat(desfazer(julio, (String) acoes.getFirst().get("id")).getStatus()).isEqualTo(409);
	}

	@Test
	void ca6_aViagemTrocadaDepois_impedeDesfazer_tudoOuNada() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		aplicarSugestao(julio, escala(julio), "VEICULO_INDISPONIVEL");
		String acao = JsonPath.<List<String>>read(escala(julio), "$.acoes[*].id").getFirst();
		trocarVeiculo(julio, "034", "1010");

		MockHttpServletResponse r = desfazer(julio, acao);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("Não dá para desfazer: a viagem 034 mudou depois.");
		String escala = escala(julio);
		assertThat(bloco(escala, "031")).containsEntry("veiculo", "1007");
		assertThat(bloco(escala, "034")).containsEntry("veiculo", "1010");
		assertThat(bloco(escala, "051")).containsEntry("veiculo", "1007");
		assertThat(historicoDaViagem(julio, id(escala, "031"))).hasSize(1);
		assertThat(JsonPath.<List<Object>>read(escala, "$.acoes")).hasSize(2);
	}

	@Test
	void ca6_desfazerOAfastamento_oConflitoVoltaACitarA012EA042() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		Map<String, Object> afastar = mapa(conflito(escala(julio), "MOTORISTA_NAO_PODE_DIRIGIR").get("afastar"));
		String rogerio = (String) afastar.get("motoristaId");
		assertThat(afastar(julio, rogerio, (String) afastar.get("viagemId")).getStatus()).isEqualTo(200);
		Map<String, Object> acao = JsonPath.<List<Map<String, Object>>>read(escala(julio), "$.acoes").getFirst();
		assertThat(acao).containsEntry("texto", "Rogério Campos afastado após a chegada da viagem 012");

		assertThat(desfazer(julio, (String) acao.get("id")).getStatus()).isEqualTo(200);
		String depois = escala(julio);
		Map<String, Object> cf2 = conflito(depois, "MOTORISTA_NAO_PODE_DIRIGIR");
		assertThat((String) cf2.get("texto")).contains("012").contains("042");
		assertThat(cf2.get("afastar")).isNotNull();
		assertThat(JsonPath.<Integer>read(depois, "$.naoEnviadas")).isZero();
		List<Map<String, Object>> doMotorista = JsonPath
			.read(corpo(chamar(julio, "/api/motoristas/" + rogerio + "/historico")), "$.itens");
		assertThat(doMotorista.getFirst()).containsEntry("motivo", "Desfeito na escala antes do envio");
		// O registro do afastamento fica, marcado como desfeito; dá para afastar de novo.
		assertThat(umaLinha("select count(*)::text as n from movia.escala_alteracao where desfeita_em is not null"))
			.containsEntry("n", "1");
		assertThat(afastar(julio, rogerio, (String) afastar.get("viagemId")).getStatus()).isEqualTo(200);
	}

	@Test
	void ca6_depoisDoEnvio_naoHaDesfazer() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		aplicarSugestao(julio, escala(julio), "VEICULO_INDISPONIVEL");
		String acao = JsonPath.<List<String>>read(escala(julio), "$.acoes[*].id").getFirst();
		corpo(marcar(julio, JsonPath.read(previa(julio), "$.alteracoes")));

		assertThat(JsonPath.<List<Object>>read(escala(julio), "$.acoes")).isEmpty();
		assertThat(desfazer(julio, acao).getStatus()).isEqualTo(409);
		assertThat(bloco(escala(julio), "031")).containsEntry("veiculo", "1007");
	}

	// --- CA-7: perfis ---

	@Test
	void ca7_administrativoVeASituacao_masNaoVeAPreviaNemEnviaNemDesfaz() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		aplicarSugestao(julio, escala(julio), "VEICULO_INDISPONIVEL");
		String acao = JsonPath.<List<String>>read(escala(julio), "$.acoes[*].id").getFirst();
		List<String> alteracoes = JsonPath.read(previa(julio), "$.alteracoes");

		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String escala = escala(patricia);
		assertThat(JsonPath.<Integer>read(escala, "$.naoEnviadas")).isEqualTo(3);
		assertThat(bloco(escala, "031")).containsEntry("alterada", true);
		assertThat(chamar(patricia, "/api/escala/previa").getStatus()).isEqualTo(403);
		assertThat(marcar(patricia, alteracoes).getStatus()).isEqualTo(403);
		assertThat(desfazer(patricia, acao).getStatus()).isEqualTo(403);

		for (String email : List.of("edson.pires@exemplo.com.br", "renata.duarte@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			assertThat(chamar(api, "/api/escala/previa").getStatus()).as(email).isEqualTo(403);
			assertThat(marcar(api, alteracoes).getStatus()).as(email).isEqualTo(403);
			assertThat(desfazer(api, acao).getStatus()).as(email).isEqualTo(403);
		}
		String depois = escala(julio);
		assertThat(JsonPath.<Integer>read(depois, "$.naoEnviadas")).isEqualTo(3);
		assertThat(bloco(depois, "031")).containsEntry("veiculo", "1007");
	}

	// --- apoio ---

	private Connection dono() throws Exception {
		return DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

	/** Uma linha de uma consulta no contexto da IML, como o dono vê. */
	private Map<String, String> umaLinha(String sql) throws Exception {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			try (ResultSet rs = st.executeQuery(sql)) {
				assertThat(rs.next()).as(sql).isTrue();
				Map<String, String> linha = new HashMap<>();
				for (int i = 1; i <= rs.getMetaData().getColumnCount(); i++) {
					linha.put(rs.getMetaData().getColumnLabel(i), rs.getString(i));
				}
				assertThat(rs.next()).as("uma linha só: " + sql).isFalse();
				c.commit();
				return linha;
			}
		}
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private String escala(ClienteDaApi api) throws Exception {
		return corpo(chamar(api, "/api/escala"));
	}

	private String previa(ClienteDaApi api) throws Exception {
		return corpo(chamar(api, "/api/escala/previa"));
	}

	private MockHttpServletResponse marcar(ClienteDaApi api, List<String> alteracoes) throws Exception {
		String corpo = "{\"alteracoes\":[" + String.join(",", alteracoes.stream().map(a -> "\"" + a + "\"").toList())
				+ "]}";
		return mvc.perform(api.comSessao(post("/api/escala/envios")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	private MockHttpServletResponse desfazer(ClienteDaApi api, String acao) throws Exception {
		return mvc.perform(api.comSessao(post("/api/escala/acoes/" + acao + "/desfazer")).with(csrf()))
			.andReturn()
			.getResponse();
	}

	private List<Map<String, Object>> itensDaEscalaNoInicio(ClienteDaApi api) throws Exception {
		return JsonPath.read(corpo(api.inicio()), "$.cartoes[0].itens[?(@.rota == '/escala')]");
	}

	/** "Aplicar sugestão" do conflito, como a tela faz (015b). */
	private void aplicarSugestao(ClienteDaApi api, String escala, String tipo) throws Exception {
		Map<String, Object> sugestao = mapa(conflito(escala, tipo).get("sugestao"));
		List<String> numeros = new ArrayList<>();
		List<Map<String, Object>> blocos = JsonPath.read(escala, "$.grupos[*].linhas[*].viagens[*]");
		for (Object viagem : (List<?>) sugestao.get("viagens")) {
			blocos.stream().filter(b -> viagem.equals(b.get("id"))).forEach(b -> numeros.add((String) b.get("numero")));
		}
		String veiculo = sugestao.get("veiculo") == null ? null : (String) mapa(sugestao.get("veiculo")).get("id");
		String motorista = sugestao.get("motorista") == null ? null
				: (String) mapa(sugestao.get("motorista")).get("id");
		assertThat(trocar(api, numeros, escala, veiculo, motorista, tipo).getStatus()).isEqualTo(200);
	}

	/** Troca manual do veículo de uma viagem pelo prefixo (015b). */
	private void trocarVeiculo(ClienteDaApi api, String numero, String prefixo) throws Exception {
		String escala = escala(api);
		String veiculo = (String) candidato(candidatos(api, "veiculo", id(escala, numero)), prefixo).get("id");
		assertThat(trocar(api, List.of(numero), escala, veiculo, null, null).getStatus()).as(numero + " → " + prefixo)
			.isEqualTo(200);
	}

	private List<Map<String, Object>> candidatos(ClienteDaApi api, String campo, String viagem) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/escala/candidatos?campo=" + campo + "&viagens=" + viagem)), "$");
	}

	private MockHttpServletResponse trocar(ClienteDaApi api, List<String> numeros, String escala, String veiculo,
			String motorista, String conflito) throws Exception {
		List<String> viagens = new ArrayList<>();
		for (String numero : numeros) {
			Map<String, Object> b = bloco(escala, numero);
			viagens.add("{\"id\":\"%s\",\"veiculoAtual\":%s,\"motoristaAtual\":%s}".formatted(b.get("id"),
					json(b.get("veiculoId")), json(b.get("motoristaId"))));
		}
		String corpo = "{\"viagens\":[%s],\"veiculo\":%s,\"motorista\":%s,\"conflito\":%s,\"motivo\":null}"
			.formatted(String.join(",", viagens), json(veiculo), json(motorista), json(conflito));
		return mvc.perform(api.comSessao(post("/api/escala/trocas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	private MockHttpServletResponse afastar(ClienteDaApi api, String motorista, String viagem) throws Exception {
		return mvc.perform(api.comSessao(post("/api/escala/afastamentos")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"motorista\":\"%s\",\"viagem\":\"%s\"}".formatted(motorista, viagem))).andReturn().getResponse();
	}

	private List<Map<String, Object>> historicoDaViagem(ClienteDaApi api, String id) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/viagens/" + id + "/historico")), "$");
	}

	private static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.title");
	}

	private static String json(Object valor) {
		return valor == null ? "null" : "\"" + valor + "\"";
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static Map<String, Object> bloco(String corpo, String numero) {
		List<Map<String, Object>> blocos = JsonPath.read(corpo,
				"$.grupos[*].linhas[*].viagens[?(@.numero == '" + numero + "')]");
		assertThat(blocos).as(numero).hasSize(1);
		return blocos.getFirst();
	}

	private static String id(String corpo, String numero) {
		return (String) bloco(corpo, numero).get("id");
	}

	private static Map<String, Object> conflito(String corpo, String tipo) {
		List<Map<String, Object>> conflitos = JsonPath.read(corpo, "$.conflitos[?(@.tipo == '" + tipo + "')]");
		assertThat(conflitos).as(tipo).hasSize(1);
		return conflitos.getFirst();
	}

	private static Map<String, Object> candidato(List<Map<String, Object>> lista, String rotulo) {
		return lista.stream()
			.filter(c -> rotulo.equals(c.get("rotulo")))
			.findFirst()
			.orElseThrow(() -> new AssertionError("Sem o candidato " + rotulo));
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> mapa(Object valor) {
		assertThat(valor).isNotNull();
		return (Map<String, Object>) valor;
	}

	/** "veiculo: 1009 → 1007"; o vazio vira "—". */
	@SuppressWarnings("unchecked")
	private static List<String> alteracoes(Map<String, Object> entrada) {
		return ((List<Map<String, Object>>) entrada.get("alteracoes")).stream()
			.map(a -> a.get("campo") + ": " + (a.get("antes") == null ? "—" : a.get("antes")) + " → "
					+ (a.get("depois") == null ? "—" : a.get("depois")))
			.toList();
	}

}
