package br.com.movia.viagens.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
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
 * Demanda 032b com a massa da HML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o relógio
 * às 06:40 em São Paulo: o complemento do detalhe (RN-21), os km da linha e o tipo, os lugares, o ano e a CNH
 * nas sugestões (RN-22) e a saída de hoje que já passou (RN-13). Antes de cada teste, o seed das viagens é
 * reaplicado: as viagens da massa voltam ao original e as criadas à mão somem.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(ViagensNoDesignComOSeedTest.ComRelogio.class)
class ViagensNoDesignComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final LocalDate D = BancoComOSeed.DIA_DA_MASSA;
	static final LocalDate D1 = D.plusDays(1);
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String DEPOIS_DAS_0640 = "Para hoje, a saída precisa ser depois das 06:40.";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_viagens_032b_seed");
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
			st.execute(seed);
			c.commit();
		}
	}

	@Test
	void c032b_ca1_a007TrazContatoOsDoisOnibusDosTrechosEOMotoristaComCnhEDocumentosEmDia() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String d = detalhe(diretor, id(diretor, "hoje", D, "007"));

		assertThat((String) JsonPath.read(d, "$.resumo.numero")).isEqualTo("007");
		assertThat((String) JsonPath.read(d, "$.linhaNome")).isEqualTo("Contagem (Cidade Industrial) → Ferrovale");
		assertThat((String) JsonPath.read(d, "$.complemento.contatoDoCliente")).isEqualTo("Sílvia Rangel");
		assertThat((String) JsonPath.read(d, "$.resumo.cliente")).isEqualTo("Metalúrgica Ferrovale");
		assertThat((Boolean) JsonPath.read(d, "$.complemento.avulsa")).isFalse();
		List<String> prefixos = JsonPath.read(d, "$.complemento.onibus[*].prefixo");
		assertThat(prefixos).contains("1009", "1007");
		for (String prefixo : List.of("1009", "1007")) {
			Map<String, Object> o = onibus(d, prefixo);
			assertThat(o.get("tipo")).isIn("onibus", "micro", "van");
			assertThat((Integer) o.get("lugares")).isPositive();
			assertThat((Integer) o.get("ano")).isBetween(1990, 2030);
		}
		assertThat((String) JsonPath.read(d, "$.complemento.motorista.cnh")).isEqualTo("D");
		assertThat((String) JsonPath.read(d, "$.complemento.motorista.situacao")).isEqualTo("documentos em dia");
		assertThat((String) JsonPath.read(d, "$.resumo.motorista")).isEqualTo("Vinícius Lima");
		assertThat((Integer) JsonPath.read(d, "$.kmRodado")).isEqualTo(23);
	}

	@Test
	void c032b_ca2_a037DeD1TrazAVan1016De2023OContatoDaAtlasEOPauloComACnhDoCadastro() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String d = detalhe(diretor, id(diretor, "marcadas", D1, "037"));

		assertThat((String) JsonPath.read(d, "$.complemento.contatoDoCliente")).isEqualTo("Diego Furtado");
		assertThat((String) JsonPath.read(d, "$.resumo.veiculo")).isEqualTo("1016");
		assertThat(onibus(d, "1016")).containsEntry("tipo", "van").containsEntry("lugares", 16).containsEntry("ano", 2023);
		assertThat((String) JsonPath.read(d, "$.resumo.motorista")).isEqualTo("Paulo Barbosa");
		assertThat((String) JsonPath.read(d, "$.complemento.motorista.cnh")).isIn("D", "E");
		assertThat((String) JsonPath.read(d, "$.complemento.motorista.situacao")).isEqualTo("documentos em dia");
	}

	@Test
	void c032b_rn21_oMotoristaComExameVencidoTrazOMotivo_eARegularCriadaAMaoVemComoAvulsa() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String id037 = id(diretor, "marcadas", D1, "037");
		// A massa não tem viagem com o Rogério Campos (exame vencido): ele entra direto no banco, só neste teste.
		try (Connection c = dono()) {
			c.setAutoCommit(false);
			try (PreparedStatement ctx = c.prepareStatement("select set_config('app.empresa_id', ?, true)")) {
				ctx.setString(1, HML);
				ctx.execute();
			}
			try (PreparedStatement up = c.prepareStatement("""
					update movia.viagem set motorista_id = (select id from movia.motorista where nome = 'Rogério Campos')
					 where id = ?""")) {
				up.setObject(1, UUID.fromString(id037));
				assertThat(up.executeUpdate()).isEqualTo(1);
			}
			c.commit();
		}
		String d = detalhe(diretor, id037);
		assertThat((String) JsonPath.read(d, "$.complemento.motorista.situacao")).isEqualTo("exame toxicológico vencido");

		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		Map<String, Object> pedido = nova(julio, D1, "17:50");
		pedido.put("tipo", "regular");
		MockHttpServletResponse criada = criar(julio, pedido);
		assertThat(criada.getStatus()).isEqualTo(200);
		String nova = detalhe(julio, JsonPath.read(corpo(criada), "$.id"));
		assertThat((Boolean) JsonPath.read(nova, "$.complemento.avulsa")).isTrue();
		assertThat((Object) JsonPath.read(nova, "$.complemento.motorista")).isNull();
		assertThat((List<?>) JsonPath.read(nova, "$.complemento.onibus")).isEmpty();
	}

	@Test
	void c032b_ca4_rn22_aLinha402Tem11KmE25Min_aVan1018VemComTipoLugaresEAno_eOAndersonComACnh() throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		Base b = base(julio);
		String opcoes = corpo(chamar(julio, "/api/viagens/opcoes-da-nova"));
		List<Number> km = JsonPath.read(opcoes,
				"$[?(@.id == '" + b.contrato() + "')].linhas[?(@.id == '" + b.linha() + "')].km");
		assertThat(km.getFirst().doubleValue()).isEqualTo(11.0);
		List<Integer> duracao = JsonPath.read(opcoes,
				"$[?(@.id == '" + b.contrato() + "')].linhas[?(@.id == '" + b.linha() + "')].duracaoMin");
		assertThat(duracao.getFirst()).isEqualTo(25);

		Map<String, Object> van = opcao(sugestoes(julio, "veiculo", b), "1018");
		assertThat(van).containsEntry("grupo", "SUGERIDO")
			.containsEntry("tipo", "van")
			.containsEntry("lugares", 16)
			.containsEntry("ano", 2024);
		assertThat(opcao(sugestoes(julio, "veiculo", b), "1009")).containsEntry("motivo", "na oficina");
		// RN-11: os cartões mostram os 4 primeiros sugeridos, pelos lugares mais próximos dos 12 previstos.
		List<String> cartoes = sugestoes(julio, "veiculo", b).stream()
			.filter(o -> "SUGERIDO".equals(o.get("grupo")))
			.limit(4)
			.map(o -> (String) o.get("rotulo"))
			.toList();
		assertThat(cartoes).contains("1018");
		Map<String, Object> anderson = opcao(sugestoes(julio, "motorista", b), "Anderson Rodrigues");
		assertThat(anderson).containsEntry("grupo", "SUGERIDO").containsEntry("cnh", "D");
		assertThat(opcao(sugestoes(julio, "motorista", b), "Rogério Campos")).containsEntry("motivo",
				"exame toxicológico vencido");
	}

	@Test
	void c032b_ca6_rn13_paraHojeASaidaPrecisaSerDepoisDaHoraAtual_naCriacaoENaEdicao_eNadaEGravado() throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		int hoje = lista(julio, "hoje").size();

		for (String saida : List.of("06:00", "06:40")) {
			MockHttpServletResponse r = criar(julio, nova(julio, D, saida));
			assertThat(r.getStatus()).as(saida).isEqualTo(422);
			String corpo = r.getContentAsString(StandardCharsets.UTF_8);
			assertThat((String) JsonPath.read(corpo, "$.campo")).isEqualTo("saidaPrevista");
			assertThat((String) JsonPath.read(corpo, "$.title")).isEqualTo(DEPOIS_DAS_0640);
		}
		assertThat(lista(julio, "hoje")).hasSize(hoje);
		assertThat(criar(julio, nova(julio, D, "06:41")).getStatus()).isEqualTo(200);
		assertThat(lista(julio, "hoje")).hasSize(hoje + 1);

		// Editar a 037 de D+1 para hoje às 06:30: recusa, e a viagem fica como estava.
		String id037 = id(julio, "marcadas", D1, "037");
		String antes = detalhe(julio, id037);
		MockHttpServletResponse edicao = enviar(julio, "/api/viagens/" + id037 + "/editar",
				edicao(antes, Map.of("data", D.toString(), "saidaPrevista", "06:30")));
		assertThat(edicao.getStatus()).isEqualTo(422);
		assertThat((String) JsonPath.read(edicao.getContentAsString(StandardCharsets.UTF_8), "$.title"))
			.isEqualTo(DEPOIS_DAS_0640);
		assertThat((String) JsonPath.read(detalhe(julio, id037), "$.resumo.data")).isEqualTo(D1.toString());
	}

	// --- apoio ---

	/** Contrato, linha 402 e turno da 037 de D+1 (Atlas Log). */
	record Base(String contrato, String linha, String turno) {
	}

	private Base base(ClienteDaApi api) throws Exception {
		String d = detalhe(api, id(api, "marcadas", D1, "037"));
		return new Base(JsonPath.read(d, "$.resumo.contratoId"), JsonPath.read(d, "$.resumo.linhaId"),
				JsonPath.read(d, "$.turnoId"));
	}

	private Map<String, Object> nova(ClienteDaApi api, LocalDate data, String saida) throws Exception {
		Base b = base(api);
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("tipo", "extra");
		m.put("contratoId", b.contrato());
		m.put("linhaId", b.linha());
		m.put("turnoId", b.turno());
		m.put("data", data.toString());
		m.put("saidaPrevista", saida);
		m.put("sentido", "volta");
		m.put("passageirosPrevistos", 12);
		m.put("veiculoId", null);
		m.put("motoristaId", null);
		m.put("observacao", null);
		return m;
	}

	private static Map<String, Object> edicao(String detalhe, Map<String, Object> mudancas) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("versao", JsonPath.read(detalhe, "$.versao"));
		m.put("linhaId", JsonPath.read(detalhe, "$.resumo.linhaId"));
		m.put("turnoId", JsonPath.read(detalhe, "$.turnoId"));
		m.put("sentido", JsonPath.read(detalhe, "$.resumo.sentido"));
		m.put("data", JsonPath.read(detalhe, "$.resumo.data"));
		m.put("saidaPrevista", JsonPath.read(detalhe, "$.resumo.saidaPrevista"));
		m.put("chegadaPrevista", JsonPath.read(detalhe, "$.chegadaPrevista"));
		m.put("passageirosPrevistos", JsonPath.read(detalhe, "$.resumo.passageirosPrevistos"));
		m.put("veiculoId", JsonPath.read(detalhe, "$.resumo.veiculoId"));
		m.put("motoristaId", JsonPath.read(detalhe, "$.resumo.motoristaId"));
		m.put("observacao", JsonPath.read(detalhe, "$.observacao"));
		m.putAll(mudancas);
		return m;
	}

	private List<Map<String, Object>> sugestoes(ClienteDaApi api, String campo, Base b) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/viagens/sugestoes?campo=" + campo + "&data=" + D1
				+ "&saida=17:50&chegada=18:15&passageiros=12&linha=" + b.linha() + "&turno=" + b.turno())), "$");
	}

	private static Map<String, Object> opcao(List<Map<String, Object>> opcoes, String rotulo) {
		return opcoes.stream()
			.filter(o -> rotulo.equals(o.get("rotulo")))
			.findFirst()
			.orElseThrow(() -> new AssertionError("Sem a opção " + rotulo));
	}

	private static Map<String, Object> onibus(String detalhe, String prefixo) {
		List<Map<String, Object>> lista = JsonPath.read(detalhe, "$.complemento.onibus[?(@.prefixo == '" + prefixo + "')]");
		assertThat(lista).as(prefixo).hasSize(1);
		return lista.getFirst();
	}

	private Connection dono() throws Exception {
		return DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private MockHttpServletResponse enviar(ClienteDaApi api, String url, Map<String, Object> corpo) throws Exception {
		return mvc.perform(api.comSessao(post(url)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(Json.de(corpo))).andReturn().getResponse();
	}

	private MockHttpServletResponse criar(ClienteDaApi api, Map<String, Object> corpo) throws Exception {
		return enviar(api, "/api/viagens", corpo);
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private String detalhe(ClienteDaApi api, String id) throws Exception {
		return corpo(chamar(api, "/api/viagens/" + id));
	}

	private List<Map<String, Object>> lista(ClienteDaApi api, String aba) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/viagens?aba=" + aba)), "$");
	}

	private String id(ClienteDaApi api, String aba, LocalDate dia, String numero) throws Exception {
		return (String) lista(api, aba).stream()
			.filter(v -> numero.equals(v.get("numero")) && dia.toString().equals(v.get("data")))
			.findFirst()
			.orElseThrow(() -> new AssertionError("Sem a viagem " + numero + " de " + dia))
			.get("id");
	}

}
