package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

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
 * Demanda 015b com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo. Antes de cada teste, o seed das viagens é reaplicado (como na virada do
 * dia, 018b) e as alterações da escala e os afastamentos no histórico dos motoristas são apagados com o
 * papel dono, no contexto da IML.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TrocasNaEscalaComOSeedTest.ComRelogio.class)
class TrocasNaEscalaComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final LocalDate D = BancoComOSeed.DIA_DA_MASSA;
	static final String JULIO = "julio.ramos@exemplo.com.br";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_escala_trocas_seed");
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
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			st.execute("delete from movia.escala_alteracao");
			st.execute("delete from movia.historico where entidade = 'motorista' and detalhe->>'acao' = '"
					+ ServicoDeTrocas.ACAO_DO_AFASTAMENTO + "'");
			st.execute(seed);
			c.commit();
		}
	}

	// --- CA-1 e CA-6: aplicar a sugestão do 1009 ---

	@Test
	void ca1_ca6_julioAplicaASugestaoDo1009NasTresViagens() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		String antes = escala(julio);
		Map<String, Object> cf1 = conflito(antes, "VEICULO_INDISPONIVEL");
		Map<String, Object> sugestao = mapa(cf1.get("sugestao"));
		assertThat(sugestao).containsEntry("texto",
				"Trocar pelo ônibus 1007: 46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.")
			.containsEntry("botao", "Aplicar sugestão nas 3 viagens");
		assertThat(numeros(antes, lista(sugestao.get("viagens")))).containsExactly("031", "034", "051");
		assertThat(JsonPath.<Integer>read(antes, "$.resumo.bloqueantes")).isEqualTo(3);
		assertThat(JsonPath.<Integer>read(antes, "$.naoEnviadas")).isZero();

		String veiculo1007 = (String) mapa(sugestao.get("veiculo")).get("id");
		MockHttpServletResponse r = trocar(julio, List.of("031", "034", "051"), antes, veiculo1007, null,
				"VEICULO_INDISPONIVEL", null);
		assertThat(r.getStatus()).isEqualTo(200);

		String depois = escala(julio);
		for (String numero : List.of("031", "034", "051")) {
			assertThat(bloco(depois, numero)).as(numero)
				.containsEntry("veiculo", "1007")
				.containsEntry("alterada", true);
		}
		assertThat(JsonPath.<List<String>>read(depois, "$.conflitos[*].tipo"))
			.containsExactly("MOTORISTA_NAO_PODE_DIRIGIR", "SOBREPOSICAO");
		assertThat(JsonPath.<Integer>read(depois, "$.resumo.bloqueantes")).isEqualTo(2);
		assertThat(JsonPath.<Integer>read(depois, "$.naoEnviadas")).isEqualTo(3);
		assertThat(bloco(depois, "015")).containsEntry("alterada", false);

		// CA-6: o histórico de cada viagem com o autor, o antes → depois pelo prefixo e o motivo.
		for (String numero : List.of("031", "034", "051")) {
			List<Map<String, Object>> historico = historicoDaViagem(julio, id(antes, numero));
			assertThat(historico).as(numero).hasSize(1);
			assertThat(historico.getFirst()).containsEntry("autorNome", "Júlio Ramos")
				.containsEntry("operacao", "alteracao")
				.containsEntry("motivo", "Escala: veículo indisponível");
			assertThat(historico.getFirst().get("ocorridoEm")).isNotNull();
			assertThat(alteracoes(historico.getFirst())).containsExactly("veiculo: 1009 → 1007");
		}
	}

	// --- CA-2: as sugestões da massa ---

	@Test
	void ca2_asSugestoesDaMassa() throws Exception {
		String corpo = escala(entrar(DIRETOR));

		Map<String, Object> cf2 = conflito(corpo, "MOTORISTA_NAO_PODE_DIRIGIR");
		assertThat(mapa(cf2.get("sugestao"))).containsEntry("texto",
				"Às 21:05, escalar Adriano Gomes: pode dirigir e está livre o dia todo.");
		assertThat(numeros(corpo, lista(mapa(cf2.get("sugestao")).get("viagens")))).containsExactly("042");
		assertThat(mapa(cf2.get("afastar"))).containsEntry("motorista", "Rogério Campos")
			.containsEntry("numero", "012")
			.containsEntry("chegada", "06:50");

		Map<String, Object> cf1 = conflito(corpo, "VEICULO_INDISPONIVEL");
		assertThat(mapa(mapa(cf1.get("sugestao")).get("veiculo"))).containsEntry("rotulo", "1007");
		assertThat(cf1.get("afastar")).isNull();

		Map<String, Object> cf3 = conflito(corpo, "SOBREPOSICAO");
		assertThat(mapa(cf3.get("sugestao"))).containsEntry("texto",
				"Fazer a extra 053 com a van 1018 e o folguista Anderson Rodrigues.")
			.containsEntry("botao", "Aplicar sugestão");
		assertThat(mapa(mapa(cf3.get("sugestao")).get("veiculo"))).containsEntry("rotulo", "1018");
		assertThat(mapa(mapa(cf3.get("sugestao")).get("motorista"))).containsEntry("rotulo", "Anderson Rodrigues");
		assertThat(numeros(corpo, lista(mapa(cf3.get("sugestao")).get("viagens")))).containsExactly("053");
	}

	// --- CA-3: afastar após a chegada e aplicar a sugestão da 042 ---

	@Test
	void ca3_afastarRogerioAposAChegada_eDepoisAplicarASugestaoDa042() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		String antes = escala(julio);
		Map<String, Object> afastar = mapa(conflito(antes, "MOTORISTA_NAO_PODE_DIRIGIR").get("afastar"));
		String rogerio = (String) afastar.get("motoristaId");

		MockHttpServletResponse r = afastar(julio, rogerio, (String) afastar.get("viagemId"));
		assertThat(r.getStatus()).isEqualTo(200);

		String depois = escala(julio);
		assertThat(bloco(depois, "012")).containsEntry("motorista", "Rogério Campos")
			.containsEntry("veiculo", "1003")
			.containsEntry("status", "em_andamento")
			.containsEntry("alterada", false);
		Map<String, Object> cf2 = conflito(depois, "MOTORISTA_NAO_PODE_DIRIGIR");
		assertThat(cf2).containsEntry("texto",
				"Rogério Campos não pode dirigir e está escalado em 1 viagem: 042 (21:05).");
		assertThat(cf2.get("afastar")).isNull();
		assertThat(JsonPath.<Integer>read(depois, "$.naoEnviadas")).isEqualTo(1);
		// Afastar de novo: 409, nada muda.
		assertThat(afastar(julio, rogerio, (String) afastar.get("viagemId")).getStatus()).isEqualTo(409);

		List<Map<String, Object>> doMotorista = JsonPath
			.read(corpo(chamar(julio, "/api/motoristas/" + rogerio + "/historico")), "$.itens");
		assertThat(doMotorista.getFirst()).containsEntry("motivo", "Afastado após a chegada da viagem 012")
			.containsEntry("autorNome", "Júlio Ramos");
		assertThat(doMotorista.getFirst().get("ocorridoEm")).isNotNull();

		// A sugestão da 042 continua sendo o Adriano.
		Map<String, Object> sugestao = mapa(cf2.get("sugestao"));
		assertThat(mapa(sugestao.get("motorista"))).containsEntry("rotulo", "Adriano Gomes");
		assertThat(trocar(julio, List.of("042"), depois, null, (String) mapa(sugestao.get("motorista")).get("id"),
				"MOTORISTA_NAO_PODE_DIRIGIR", null).getStatus()).isEqualTo(200);

		String fim = escala(julio);
		assertThat(JsonPath.<List<String>>read(fim, "$.conflitos[*].tipo"))
			.containsExactly("VEICULO_INDISPONIVEL", "SOBREPOSICAO");
		assertThat(bloco(fim, "042")).containsEntry("motorista", "Adriano Gomes").containsEntry("alterada", true);
		assertThat(JsonPath.<Integer>read(fim, "$.naoEnviadas")).isEqualTo(2);
		assertThat(alteracoes(historicoDaViagem(julio, id(fim, "042")).getFirst()))
			.containsExactly("motorista: Rogério Campos → Adriano Gomes");
	}

	// --- CA-4 e CA-6: a lista de candidatos e a troca manual ---

	@Test
	void ca4_ca6_listaDaTrocaDeMotoristaDa042_eTrocaManualDa015ParaO1013() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String corpo = escala(diretor);

		List<Map<String, Object>> motoristas = candidatos(diretor, "motorista", id(corpo, "042"));
		assertThat(motoristas.subList(0, 2)).extracting(c -> c.get("rotulo"))
			.containsExactly("Adriano Gomes", "Anderson Rodrigues");
		assertThat(motoristas.get(0)).containsEntry("sugerido", true).containsEntry("grupo", "APTO");
		assertThat(candidato(motoristas, "Marcos Nogueira")).containsEntry("grupo", "NAO_PODE")
			.containsEntry("motivo", "Ocupado: viagem 043 (21:20–21:50)");
		assertThat(candidato(motoristas, "Luiz Batista")).containsEntry("grupo", "NAO_PODE")
			.containsEntry("motivo", "Folga");
		assertThat(candidato(motoristas, "Rafael Freitas")).containsEntry("motivo", "Férias até 20/10/2026");

		List<Map<String, Object>> veiculos = candidatos(diretor, "veiculo", id(corpo, "015"));
		assertThat(veiculos).noneMatch(c -> "APTO".equals(c.get("grupo")));
		assertThat(candidato(veiculos, "1013")).containsEntry("grupo", "NAO_ATENDE");
		assertThat((String) candidato(veiculos, "1013").get("motivo"))
			.startsWith("sem ar-condicionado (exigido pelo contrato)");
		assertThat(candidato(veiculos, "1014")).containsEntry("motivo", "sem ar-condicionado (exigido pelo contrato)");
		assertThat(candidato(veiculos, "1018")).containsEntry("motivo", "16 lugares para 25 previstos");
		assertThat((String) candidato(veiculos, "1007").get("motivo")).startsWith("tipo não atende (micro ou van)");
		assertThat((String) candidato(veiculos, "1016").get("motivo")).startsWith("Ocupado: viagem")
			.endsWith("(07:25–07:50)");
		assertThat((String) candidato(veiculos, "1017").get("motivo")).startsWith("Ocupado: viagem")
			.endsWith("(07:05–07:40)");
		assertThat(candidato(veiculos, "1015")).containsEntry("motivo", "Na oficina");
		assertThat(candidato(veiculos, "1011")).containsEntry("motivo", "Parado (documento)");

		String o1013 = (String) candidato(veiculos, "1013").get("id");
		assertThat(trocar(diretor, List.of("015"), corpo, o1013, null, null, null).getStatus()).isEqualTo(200);
		String depois = escala(diretor);
		assertThat(bloco(depois, "015")).containsEntry("veiculo", "1013").containsEntry("alterada", true);
		Map<String, Object> entrada = historicoDaViagem(diretor, id(corpo, "015")).getFirst();
		assertThat(alteracoes(entrada)).containsExactly("veiculo: 1012 → 1013");
		assertThat(entrada.get("motivo")).isNull();
	}

	// --- CA-5: as regras na API ---

	@Test
	void ca5_regrasNaApi_nadaGravadoNasRecusas() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		String corpo = escala(julio);
		List<Map<String, Object>> paraA031 = candidatos(julio, "veiculo", id(corpo, "031"));
		List<Map<String, Object>> paraA015 = candidatos(julio, "veiculo", id(corpo, "015"));
		List<Map<String, Object>> motoristasDa015 = candidatos(julio, "motorista", id(corpo, "015"));
		String o1007 = (String) candidato(paraA031, "1007").get("id");
		String rogerio = (String) bloco(corpo, "042").get("motoristaId");

		// RN-1: em andamento e concluída.
		assertRecusa(trocar(julio, List.of("012"), corpo, o1007, null, null, null), 409,
				"Esta viagem não pode mais ser trocada: está em andamento.");
		assertRecusa(trocar(julio, List.of("007"), corpo, o1007, null, null, null), 409,
				"Esta viagem não pode mais ser trocada: está concluída.");
		// RN-2: veículo e motorista indisponíveis.
		assertRecusa(trocar(julio, List.of("031"), corpo, (String) candidato(paraA031, "1011").get("id"), null, null,
				null), 422, "Parado (documento)");
		assertRecusa(trocar(julio, List.of("015"), corpo, (String) candidato(paraA015, "1015").get("id"), null, null,
				null), 422, "Na oficina");
		assertRecusa(trocar(julio, List.of("015"), corpo, null, rogerio, null, null), 422, "Não pode dirigir");
		assertRecusa(trocar(julio, List.of("015"), corpo, null,
				(String) candidato(motoristasDa015, "Luiz Batista").get("id"), null, null), 422, "Folga");
		// RN-3: ocupado no horário.
		MockHttpServletResponse ocupado = trocar(julio, List.of("015"), corpo,
				(String) candidato(paraA015, "1016").get("id"), null, null, null);
		assertThat(ocupado.getStatus()).isEqualTo(422);
		assertThat(titulo(ocupado)).startsWith("Ocupado: viagem").endsWith("(07:25–07:50)");
		// RN-7: tudo ou nada. O ocupado numa das três não muda nenhuma.
		List<Map<String, Object>> paraAs3 = candidatos(julio, "veiculo", id(corpo, "031"), id(corpo, "034"),
				id(corpo, "051"));
		String ocupadoNaUma = paraAs3.stream()
			.filter(c -> "NAO_PODE".equals(c.get("grupo")) && ((String) c.get("motivo")).startsWith("Ocupado"))
			.map(c -> (String) c.get("id"))
			.findFirst()
			.orElseThrow();
		assertThat(trocar(julio, List.of("031", "034", "051"), corpo, ocupadoNaUma, null, null, null).getStatus())
			.isEqualTo(422);
		// RN-11: o veículo que a tela mostrava não é mais o da viagem.
		MockHttpServletResponse mudou = trocarComAtual(julio, id(corpo, "031"), o1007,
				(String) bloco(corpo, "031").get("motoristaId"), o1007);
		assertRecusa(mudou, 409, "A escala mudou enquanto você decidia. Atualize e tente de novo.");

		String depois = escala(julio);
		for (String numero : List.of("031", "034", "051")) {
			assertThat(bloco(depois, numero)).containsEntry("veiculo", "1009").containsEntry("alterada", false);
		}
		assertThat(bloco(depois, "015")).containsEntry("veiculo", "1012").containsEntry("motorista", "Thiago Santos");
		assertThat(JsonPath.<Integer>read(depois, "$.naoEnviadas")).isZero();
		for (String numero : List.of("012", "007", "031", "034", "051", "015")) {
			assertThat(historicoDaViagem(julio, id(corpo, numero))).as(numero).isEmpty();
		}
	}

	// --- CA-7: perfis ---

	@Test
	void ca7_administrativoVeAsSugestoesMasNaoTroca_eAHomeDizVerNaEscala() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String corpo = escala(patricia);
		assertThat(mapa(conflito(corpo, "VEICULO_INDISPONIVEL").get("sugestao"))).containsKey("texto");
		assertThat(JsonPath.<Integer>read(corpo, "$.livres.veiculosLivres")).isEqualTo(11);
		assertThat(candidatos(patricia, "veiculo", id(corpo, "031"))).isNotEmpty();

		String o1007 = (String) mapa(mapa(conflito(corpo, "VEICULO_INDISPONIVEL").get("sugestao")).get("veiculo"))
			.get("id");
		assertThat(trocar(patricia, List.of("031"), corpo, o1007, null, null, null).getStatus()).isEqualTo(403);
		Map<String, Object> afastar = mapa(conflito(corpo, "MOTORISTA_NAO_PODE_DIRIGIR").get("afastar"));
		assertThat(afastar(patricia, (String) afastar.get("motoristaId"), (String) afastar.get("viagemId")).getStatus())
			.isEqualTo(403);
		assertThat(acoesDaEscalaNoInicio(patricia)).containsOnly("Ver na escala");

		for (String email : List.of(DIRETOR, JULIO)) {
			assertThat(acoesDaEscalaNoInicio(entrar(email))).as(email).containsOnly("Resolver na escala");
		}
		for (String email : List.of("edson.pires@exemplo.com.br", "renata.duarte@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			assertThat(trocar(api, List.of("031"), corpo, o1007, null, null, null).getStatus()).as(email)
				.isEqualTo(403);
			assertThat(afastar(api, (String) afastar.get("motoristaId"), (String) afastar.get("viagemId")).getStatus())
				.as(email)
				.isEqualTo(403);
			assertThat(chamar(api, "/api/escala/candidatos?campo=veiculo&viagens=" + id(corpo, "031")).getStatus())
				.as(email)
				.isEqualTo(403);
		}
		assertThat(JsonPath.<Integer>read(escala(patricia), "$.naoEnviadas")).isZero();
	}

	// --- CA-9: Livres agora ---

	@Test
	void ca9_livresAgoraComOsOnzeVeiculos_osSelosEOsEntreViagens() throws Exception {
		String corpo = escala(entrar(DIRETOR));

		assertThat(JsonPath.<Integer>read(corpo, "$.livres.veiculosLivres")).isEqualTo(11);
		List<Map<String, Object>> veiculos = JsonPath.read(corpo, "$.livres.veiculos");
		assertThat(veiculos).extracting(v -> v.get("prefixo"))
			.containsExactly("1007", "1008", "1010", "1018", "1004", "1005", "1006", "1012", "1013", "1014", "1016",
					"1009", "1015", "1011");
		assertThat(veiculos.subList(0, 4)).extracting(v -> v.get("texto")).containsOnly("livre o dia todo");
		assertThat(veiculos.get(0)).containsEntry("sugerido", "Sugerido: substitui o 1009");
		assertThat(veiculos.get(3)).containsEntry("sugerido", "Sugerido: faz a extra 053");
		assertThat(veiculos.subList(4, 11)).extracting(v -> v.get("quando")).containsOnly("ENTRE_VIAGENS");
		assertThat(veiculos.subList(4, 11)).extracting(v -> (String) v.get("texto"))
			.allMatch(t -> t.startsWith("próxima viagem às "));
		assertThat(veiculos.subList(11, 14)).extracting(v -> v.get("texto"))
			.containsExactly("Na oficina", "Na oficina", "Parado (documento)");
		assertThat(veiculos.subList(11, 14)).extracting(v -> v.get("disponivel")).containsOnly(false);
		assertThat(veiculos).extracting(v -> v.get("prefixo")).doesNotContain("1001", "1002", "1003", "1017");

		List<Map<String, Object>> motoristas = JsonPath.read(corpo, "$.livres.motoristas");
		assertThat(motoristas.subList(0, 2)).extracting(m -> m.get("nome"), m -> m.get("texto"))
			.containsExactly(org.assertj.core.groups.Tuple.tuple("Adriano Gomes", "livre o dia todo"),
					org.assertj.core.groups.Tuple.tuple("Anderson Rodrigues", "livre o dia todo"));
		assertThat(motoristas.get(0)).containsEntry("sugerido", "Sugerido: substitui Rogério Campos");
		assertThat(JsonPath.<List<String>>read(corpo, "$.livres.foraHoje[*].nome")).containsExactly("Luiz Batista",
				"Sérgio Quintino", "Rafael Freitas");
	}

	// --- apoio ---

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

	private List<Map<String, Object>> candidatos(ClienteDaApi api, String campo, String... viagens) throws Exception {
		return JsonPath.read(
				corpo(chamar(api, "/api/escala/candidatos?campo=" + campo + "&viagens=" + String.join(",", viagens))),
				"$");
	}

	/** Troca nas viagens com o veículo e o motorista que a escala mostrava (RN-11). */
	private MockHttpServletResponse trocar(ClienteDaApi api, List<String> numeros, String escala, String veiculo,
			String motorista, String conflito, String motivo) throws Exception {
		List<String> viagens = new ArrayList<>();
		for (String numero : numeros) {
			Map<String, Object> b = bloco(escala, numero);
			viagens.add("{\"id\":\"%s\",\"veiculoAtual\":%s,\"motoristaAtual\":%s}".formatted(b.get("id"),
					json(b.get("veiculoId")), json(b.get("motoristaId"))));
		}
		String corpo = "{\"viagens\":[%s],\"veiculo\":%s,\"motorista\":%s,\"conflito\":%s,\"motivo\":%s}".formatted(
				String.join(",", viagens), json(veiculo), json(motorista), json(conflito), json(motivo));
		return mvc.perform(api.comSessao(post("/api/escala/trocas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	private MockHttpServletResponse trocarComAtual(ClienteDaApi api, String viagem, String veiculoAtual,
			String motoristaAtual, String veiculo) throws Exception {
		String corpo = "{\"viagens\":[{\"id\":\"%s\",\"veiculoAtual\":%s,\"motoristaAtual\":%s}],\"veiculo\":%s}"
			.formatted(viagem, json(veiculoAtual), json(motoristaAtual), json(veiculo));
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

	private List<String> acoesDaEscalaNoInicio(ClienteDaApi api) throws Exception {
		return JsonPath.read(corpo(api.inicio()), "$.cartoes[0].itens[?(@.rota == '/escala')].acao");
	}

	private static void assertRecusa(MockHttpServletResponse r, int status, String titulo) throws Exception {
		assertThat(r.getStatus()).isEqualTo(status);
		assertThat(titulo(r)).isEqualTo(titulo);
	}

	private static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.title");
	}

	private static String json(Object valor) {
		return valor == null ? "null" : "\"" + valor + "\"";
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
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

	/** Os números das viagens pelos ids, na ordem. */
	private static List<String> numeros(String corpo, List<Object> ids) {
		List<Map<String, Object>> blocos = JsonPath.read(corpo, "$.grupos[*].linhas[*].viagens[*]");
		Map<Object, Object> porId = blocos.stream().collect(Collectors.toMap(b -> b.get("id"), b -> b.get("numero")));
		return ids.stream().map(i -> (String) porId.get(i)).toList();
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> mapa(Object valor) {
		assertThat(valor).isNotNull();
		return (Map<String, Object>) valor;
	}

	@SuppressWarnings("unchecked")
	private static List<Object> lista(Object valor) {
		return (List<Object>) valor;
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
