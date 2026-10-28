package br.com.movia.ponto.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import jakarta.servlet.http.Cookie;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 047a com a massa da HML (seed do perfil local, com o isolamento ligado, D = 06/10/2026) e o AFD fictício de
 * setembro gerado por {@code scripts/gerar_afd_ficticio.py} das viagens da massa: 2.741 batidas de motoristas do
 * cadastro e 44 de um CPF desconhecido (***.***.*89-00). Os casos: dupla pegada (Cícero Valadares, 01/09), viagem
 * fora do ponto (Ademir Pereira, 02/09), batida faltando (Caio Barros, 05/09) e jornada noturna das 21:00 às 05:30
 * (Bruno Carvalho, 05/09). Os testes rodam pelo nome: a importação (ca01) vem antes do resto.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.MethodName.class)
class PontoComOSeedTest {

	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String ADMINISTRATIVO = "patricia.moura@exemplo.com.br";
	static final String ADMINISTRADOR = "marcela.bastos@exemplo.com.br";
	static final String TRAFEGO = "julio.ramos@exemplo.com.br";
	static final String SETEMBRO = "/api/ponto?mes=2026-09";
	static final int RECONHECIDAS = 2741;
	static final int DESCONHECIDAS = 44;

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_ponto_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	byte[] afd;

	@BeforeAll
	void arquivo() throws Exception {
		try (InputStream in = getClass().getResourceAsStream("/ponto/AFD-ficticio-setembro.txt")) {
			afd = in.readAllBytes();
		}
	}

	// --- CA-1 e CA-10 ---

	@Test
	void ca01_importaOAfdDeSetembro_comAsContagens_eAListaPreenchida() throws Exception {
		ClienteDaApi patricia = entrar(ADMINISTRATIVO);
		assertThat(JsonPath.<Boolean>read(ler(patricia, SETEMBRO), "$.temBatidas")).isFalse();

		String previa = enviar(patricia, "/api/ponto/importacoes/previa", afd, 200);
		assertThat(JsonPath.<Integer>read(previa, "$.novas")).isEqualTo(RECONHECIDAS);
		assertThat(JsonPath.<Integer>read(previa, "$.lidas"))
			.isEqualTo(RECONHECIDAS + DESCONHECIDAS);
		assertThat(JsonPath.<Boolean>read(ler(patricia, SETEMBRO), "$.temBatidas")).as("a prévia não grava").isFalse();

		String r = enviar(patricia, "/api/ponto/importacoes", afd, 201);
		assertThat(JsonPath.<Integer>read(r, "$.novas")).isEqualTo(RECONHECIDAS);
		assertThat(JsonPath.<Integer>read(r, "$.repetidas")).isZero();
		assertThat(JsonPath.<Integer>read(r, "$.naoReconhecidas")).isEqualTo(DESCONHECIDAS);
		assertThat(JsonPath.<List<Map<String, Object>>>read(r, "$.naoReconhecidos"))
			.containsExactly(Map.of("cpf", "***.***.*89-00", "batidas", DESCONHECIDAS, "outroCargo", false));

		String mes = ler(patricia, SETEMBRO);
		assertThat(JsonPath.<Boolean>read(mes, "$.temBatidas")).isTrue();
		assertThat(JsonPath.<List<String>>read(mes, "$.motoristas[*].nome")).contains("Cícero Valadares",
				"Ademir Pereira", "Caio Barros", "Bruno Carvalho");
		assertThat(JsonPath.<String>read(mes, "$.ultimaImportacao.autor")).isEqualTo("Patrícia Moura");
		assertThat(JsonPath.<String>read(mes, "$.ultimaImportacao.naoReconhecidos[0].cpf")).isEqualTo("***.***.*89-00");
		assertThat(mes).doesNotContain(cpfDoBanco("Cícero Valadares"));
	}

	@Test
	void ca10_aImportacaoVaiParaOHistorico_comQuemQuandoEAsContagens() throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			try (ResultSet rs = st.executeQuery("""
					select autor_nome, ocorrido_em, operacao, detalhe->>'novas', detalhe->>'repetidas',
					       detalhe->>'naoReconhecidas', detalhe->>'arquivo'
					  from movia.historico where entidade = 'ponto_importacao' order by sequencia limit 1""")) {
				assertThat(rs.next()).isTrue();
				assertThat(rs.getString(1)).isEqualTo("Patrícia Moura");
				assertThat(rs.getTimestamp(2)).isNotNull();
				assertThat(rs.getString(3)).isEqualTo("criacao");
				assertThat(rs.getString(4)).isEqualTo(String.valueOf(RECONHECIDAS));
				assertThat(rs.getString(5)).isEqualTo("0");
				assertThat(rs.getString(6)).isEqualTo(String.valueOf(DESCONHECIDAS));
				assertThat(rs.getString(7)).isEqualTo("AFD-ficticio-setembro.txt");
			}
			c.rollback();
		}
	}

	// --- CA-2 ---

	@Test
	void ca02_reimportarOMesmoArquivo_tudoRepetido_eNadaMuda() throws Exception {
		ClienteDaApi marcela = entrar(ADMINISTRADOR);
		String antes = ler(marcela, SETEMBRO);
		String r = enviar(marcela, "/api/ponto/importacoes", afd, 201);
		assertThat(JsonPath.<Integer>read(r, "$.novas")).isZero();
		assertThat(JsonPath.<Integer>read(r, "$.repetidas")).isEqualTo(RECONHECIDAS);
		String depois = ler(marcela, SETEMBRO);
		assertThat(JsonPath.<Object>read(depois, "$.motoristas")).isEqualTo(JsonPath.read(antes, "$.motoristas"));
	}

	// --- CA-3 ---

	@Test
	void ca03_listaDoMes_totaisPorMotorista() throws Exception {
		String mes = ler(entrar(DIRETOR), SETEMBRO);
		Map<String, Object> caio = linha(mes, "Caio Barros");
		assertThat(caio.get("incompletos")).isEqualTo(1);
		Map<String, Object> ademir = linha(mes, "Ademir Pereira");
		assertThat((Integer) ademir.get("foraDoPonto")).isGreaterThanOrEqualTo(1);
		Map<String, Object> bruno = linha(mes, "Bruno Carvalho");
		assertThat((Integer) bruno.get("noturno")).isGreaterThanOrEqualTo(480);
		assertThat((Integer) bruno.get("trabalhado")).isPositive();
		assertThat(caio.keySet()).contains("dias", "trabalhado", "extraUtil", "extraDomingo", "noturno", "incompletos",
				"foraDoPonto", "cpf");
		assertThat((String) caio.get("cpf")).matches("\\*\\*\\*\\.\\*\\*\\*\\.\\*\\d{2}-\\d{2}");
		assertThat(JsonPath.<Integer>read(mes, "$.regras.extraUtil")).isEqualTo(50);
		assertThat(JsonPath.<String>read(mes, "$.regras.horaNoturna")).isEqualTo("52:30");
	}

	// --- CA-4, CA-5 e CA-6 ---

	@Test
	void ca04_espelhoComDuplaPegada_doisPares_intervalo_eViagensNaRegua() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		Map<String, Object> dia = dia(diretor, "Cícero Valadares", "2026-09-01");
		List<Map<String, Integer>> pares = cast(dia.get("pares"));
		assertThat(pares).hasSize(2);
		int trabalhado = pares.stream().mapToInt(p -> p.get("saida") - p.get("entrada")).sum();
		assertThat(dia.get("trabalhado")).isEqualTo(trabalhado);
		int intervalo = pares.get(1).get("entrada") - pares.get(0).get("saida");
		assertThat(intervalo).isPositive();
		assertThat((Integer) dia.get("trabalhado")).isLessThan(pares.get(1).get("saida") - pares.get(0).get("entrada"));
		List<Map<String, Object>> viagens = cast(dia.get("viagens"));
		assertThat(viagens).hasSizeGreaterThanOrEqualTo(2).allSatisfy(v -> {
			assertThat(v.get("fora")).isEqualTo(false);
			assertThat(v).containsKeys("inicio", "fim", "saida", "chegada", "numero");
		});
	}

	@Test
	void ca05_diaComTresBatidas_incompleto_semTotal() throws Exception {
		Map<String, Object> dia = dia(entrar(DIRETOR), "Caio Barros", "2026-09-05");
		List<Object> batidas = cast(dia.get("batidas"));
		assertThat(batidas).hasSize(3);
		assertThat(dia.get("incompleto")).isEqualTo(true);
		assertThat(dia.get("trabalhado")).isNull();
	}

	@Test
	void ca06_jornadaDas21As0530_noDiaEmQueComecou_comNoturnoReduzido() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		Map<String, Object> dia = dia(diretor, "Bruno Carvalho", "2026-09-05");
		assertThat(JsonPath.<List<String>>read(dia, "$.batidas[*].hora")).containsExactly("21:00", "05:30");
		assertThat(dia.get("trabalhado")).isEqualTo(8 * 60 + 30);
		assertThat(dia.get("noturno")).isEqualTo(8 * 60);
		List<Object> doDiaSeguinte = cast(dia(diretor, "Bruno Carvalho", "2026-09-06").get("batidas"));
		assertThat(doDiaSeguinte).isEmpty();
	}

	@Test
	void ca06b_viagemForaDoPonto_marcadaNoDia() throws Exception {
		Map<String, Object> dia = dia(entrar(DIRETOR), "Ademir Pereira", "2026-09-02");
		assertThat(dia.get("foraDoPonto")).isEqualTo(true);
	}

	// --- CA-7 ---

	@Test
	void ca07_empresaB_importaOsCpfsDaA_todosNaoReconhecidos_eNaoVeAsBatidasDaA() throws Exception {
		ClienteDaApi equipe = new ClienteDaApi(mvc);
		assertThat(equipe.entrar("equipe.movia@exemplo.com.br", BancoComOSeed.SENHA_DO_SEED, false).getStatus())
			.isEqualTo(200);
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		String r = enviar(equipe, "/api/ponto/importacoes", afd, 201);
		assertThat(JsonPath.<Integer>read(r, "$.novas")).isZero();
		assertThat(JsonPath.<Integer>read(r, "$.repetidas")).isZero();
		assertThat(JsonPath.<Integer>read(r, "$.naoReconhecidas")).isEqualTo(RECONHECIDAS + DESCONHECIDAS);

		String mes = ler(equipe, SETEMBRO);
		assertThat(JsonPath.<Boolean>read(mes, "$.temBatidas")).isFalse();
		assertThat(JsonPath.<List<Object>>read(mes, "$.motoristas")).isEmpty();
		String cicero = idDo(entrar(DIRETOR), "Cícero Valadares");
		assertThat(chamar(equipe, get("/api/ponto/motoristas/" + cicero + "?mes=2026-09")).getStatus()).isEqualTo(404);

		// A importação da B não mexe na A.
		assertThat(JsonPath.<Integer>read(linha(ler(entrar(DIRETOR), SETEMBRO), "Caio Barros"), "$.incompletos"))
			.isEqualTo(1);
	}

	// --- CA-8 ---

	@Test
	void ca08_diretorVeMasNaoImporta_trafegoRecebe403() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		assertThat(chamar(diretor, get(SETEMBRO)).getStatus()).isEqualTo(200);
		assertThat(chamar(diretor, multipart("/api/ponto/importacoes").file(arquivo(afd))).getStatus())
			.isEqualTo(403);
		assertThat(chamar(diretor, multipart("/api/ponto/importacoes/previa").file(arquivo(afd))).getStatus())
			.isEqualTo(403);
		ClienteDaApi julio = entrar(TRAFEGO);
		assertThat(chamar(julio, get(SETEMBRO)).getStatus()).isEqualTo(403);
		assertThat(chamar(julio, get("/api/ponto/motoristas/" + idDo(diretor, "Caio Barros"))).getStatus())
			.isEqualTo(403);
		assertThat(chamar(julio, multipart("/api/ponto/importacoes").file(arquivo(afd))).getStatus()).isEqualTo(403);
	}

	// --- CA-9 ---

	@Test
	void ca09_arquivoInvalido_eMesVazio() throws Exception {
		ClienteDaApi patricia = entrar(ADMINISTRATIVO);
		MockHttpServletResponse r = chamar(patricia, multipart("/api/ponto/importacoes")
			.file(new MockMultipartFile("arquivo", "planilha.csv", "text/csv",
					"nome;cpf\nFulano;123\n".getBytes(StandardCharsets.UTF_8))));
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(r.getContentAsString(StandardCharsets.UTF_8), "$.title"))
			.isEqualTo("Este arquivo não parece um AFD.");
		String outubro = ler(patricia, "/api/ponto?mes=2026-08");
		assertThat(JsonPath.<Boolean>read(outubro, "$.temBatidas")).isFalse();
		assertThat(chamar(patricia, get("/api/ponto?mes=setembro")).getStatus()).isEqualTo(400);
	}

	// --- Apoio ---

	private Map<String, Object> dia(ClienteDaApi api, String motorista, String data) throws Exception {
		String espelho = ler(api, "/api/ponto/motoristas/" + idDo(api, motorista) + "?mes=2026-09");
		assertThat(espelho).doesNotContain(cpfDoBanco(motorista));
		List<Map<String, Object>> dias = JsonPath.read(espelho, "$.dias[?(@.data == '" + data + "')]");
		return dias.getFirst();
	}

	private String idDo(ClienteDaApi api, String motorista) throws Exception {
		return (String) linha(ler(api, SETEMBRO), motorista).get("id");
	}

	private static Map<String, Object> linha(String mes, String motorista) {
		List<Map<String, Object>> achados = JsonPath.read(mes, "$.motoristas[?(@.nome == '" + motorista + "')]");
		assertThat(achados).as(motorista).hasSize(1);
		return achados.getFirst();
	}

	private String cpfDoBanco(String motorista) throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			try (ResultSet rs = st.executeQuery("select cpf from movia.motorista where nome = '" + motorista + "'")) {
				assertThat(rs.next()).isTrue();
				return rs.getString(1);
			}
			finally {
				c.rollback();
			}
		}
	}

	@SuppressWarnings("unchecked")
	private static <T> T cast(Object o) {
		return (T) o;
	}

	private static MockMultipartFile arquivo(byte[] conteudo) {
		return new MockMultipartFile("arquivo", "AFD-ficticio-setembro.txt", "text/plain", conteudo);
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private String enviar(ClienteDaApi api, String rota, byte[] conteudo, int status) throws Exception {
		MockHttpServletResponse r = chamar(api, multipart(rota).file(arquivo(conteudo)));
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(status);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req) throws Exception {
		return mvc.perform(api.comSessao(req).with(csrf())).andReturn().getResponse();
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, MockMultipartHttpServletRequestBuilder req)
			throws Exception {
		if (api.cookieDaSessao() != null) {
			req.cookie(new Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		}
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	private String ler(ClienteDaApi api, String rota) throws Exception {
		MockHttpServletResponse r = chamar(api, get(rota));
		assertThat(r.getStatus()).as(rota).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
