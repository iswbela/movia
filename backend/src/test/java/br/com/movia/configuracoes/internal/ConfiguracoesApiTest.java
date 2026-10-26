package br.com.movia.configuracoes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.documentos.FaixasDosPrazos;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.manutencao.LimitesDaPreventiva;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/**
 * Demanda 035 com empresas criadas no teste: perfis (CA-7), isolamento (CA-8), concorrência e "sem mudança"
 * (CA-9). Nome, telefone e logo (CA-2 e CA-4) saíram das Configurações na 046: estão em
 * {@code br.com.movia.plataforma.internal.ClientesApiTest}. Os números da massa (CA-1, CA-5 a CA-7) estão em
 * {@link ConfiguracoesComOSeedTest}.
 */
@AutoConfigureMockMvc
class ConfiguracoesApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@Autowired
	MockMvc mvc;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	FaixasDosPrazos faixas;

	@Autowired
	LimitesDaPreventiva limites;

	String sufixo;

	UUID empresa;

	@BeforeEach
	void preparar() {
		sufixo = UUID.randomUUID().toString().substring(0, 8);
		empresa = BancoComoDono.criarEmpresa("Irmãos Lessa", true);
	}

	// --- CA-7: perfis ---

	@Test
	void ca7_soOAdministradorLeEGrava_osOutrosRecebem403_eOLogoSaiParaAGestao() throws Exception {
		ClienteDaApi marcela = pessoa(empresa, "Marcela Bastos", "marcela", "administrador");
		enviarLogoComoEquipe(empresa, png(500));
		// Os dados da empresa saíram das Configurações (046): o administrador da empresa não muda mais nada deles.
		assertThat(chamar(marcela, get("/api/plataforma/clientes/" + empresa), null).getStatus()).isEqualTo(403);
		for (String perfil : List.of("diretor", "administrativo", "trafego", "manutencao", "cliente", "motorista")) {
			ClienteDaApi api = pessoa(empresa, "Pessoa " + perfil, perfil, perfil);
			assertThat(chamar(api, get("/api/configuracoes"), null).getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, get("/api/configuracoes/historico"), null).getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, put("/api/configuracoes/prazos"), "{\"criticoDias\": 7, \"atencaoDias\": 20, \"versao\": 0}")
				.getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, put("/api/configuracoes/preventiva"), "{\"km\": 500, \"dias\": 10, \"versao\": 0}")
				.getStatus()).as(perfil).isEqualTo(403);
			int logo = chamar(api, get("/api/configuracoes/logo"), null).getStatus();
			// O logo do menu: toda a gestão vê; cliente e motorista não entram na gestão.
			assertThat(logo).as(perfil).isEqualTo(List.of("cliente", "motorista").contains(perfil) ? 403 : 200);
		}
		assertThat(JsonPath.<String>read(ler(marcela), "$.empresa.nome")).isEqualTo("Irmãos Lessa");
		assertThat(faixasDe(empresa).versao()).isZero();
	}

	// --- CA-8: isolamento ---

	@Test
	void ca8_oAdministradorDeBMudaTudo_eNadaMudaEmA() throws Exception {
		UUID b = BancoComoDono.criarEmpresa("Empresa B", true);
		ClienteDaApi adminA = pessoa(empresa, "Admin A", "admina", "administrador");
		enviarLogoComoEquipe(empresa, png(300));
		byte[] logoDeA = mvc.perform(adminA.comSessao(get("/api/configuracoes/logo"))).andReturn().getResponse()
			.getContentAsByteArray();
		ClienteDaApi adminB = pessoa(b, "Admin B", "adminb", "administrador");

		// O corpo com o id de A é ignorado: vale a empresa da sessão.
		MockHttpServletResponse r = chamar(adminB, put("/api/configuracoes/prazos"),
				"{\"empresaId\": \"%s\", \"criticoDias\": 7, \"atencaoDias\": 20, \"versao\": 0}".formatted(empresa));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(chamar(adminB, put("/api/configuracoes/preventiva"),
				"{\"empresaId\": \"%s\", \"km\": 400, \"dias\": 10, \"versao\": 0}".formatted(empresa)).getStatus())
			.isEqualTo(200);
		enviarLogoComoEquipe(b, png(400));

		String deA = ler(adminA);
		assertThat(JsonPath.<String>read(deA, "$.empresa.nome")).isEqualTo("Irmãos Lessa");
		assertThat(JsonPath.<Integer>read(deA, "$.prazos.criticoDias")).isEqualTo(15);
		assertThat(JsonPath.<Integer>read(deA, "$.prazos.atencaoDias")).isEqualTo(30);
		assertThat(JsonPath.<Integer>read(deA, "$.preventiva.km")).isEqualTo(1000);
		assertThat(JsonPath.<Integer>read(deA, "$.preventiva.dias")).isEqualTo(15);
		assertThat(faixasDe(empresa)).isEqualTo(new FaixasDosPrazos.Faixas(15, 30, 0));
		assertThat(EmpresaContexto.<LimitesDaPreventiva.Limites>executarComo(empresa, () -> transacao.execute(s -> limites.ler())))
			.isEqualTo(new LimitesDaPreventiva.Limites(1000, 15, 0));
		// Os alertas de A continuam com as faixas dela.
		String alertas = chamar(adminA, get("/api/alertas"), null).getContentAsString();
		assertThat(JsonPath.<Integer>read(alertas, "$.criticoDias")).isEqualTo(15);
		// A rota do logo, na sessão de A, devolve o de A.
		assertThat(mvc.perform(adminA.comSessao(get("/api/configuracoes/logo"))).andReturn().getResponse()
			.getContentAsByteArray()).isEqualTo(logoDeA);
		// O histórico de A não tem as entradas de B (só o logo, mudado pela equipe Movia no cadastro do cliente).
		assertThat(JsonPath.<List<String>>read(historico(adminA, 0), "$.itens[*].autor")).containsOnly("Equipe Movia");
		assertThat(JsonPath.<List<String>>read(historico(adminB, 0), "$.itens[*].autor")).contains("Admin B");
	}

	// --- CA-9: concorrência e sem mudança ---

	@Test
	void ca9_quemSalvaDepoisComATelaVelhaRecebe409_masSalvaOutraSecao_eSemMudancaNadaGrava() throws Exception {
		ClienteDaApi primeira = pessoa(empresa, "Marcela Bastos", "marcela", "administrador");
		ClienteDaApi segunda = pessoa(empresa, "Outra Admin", "outra", "administrador");
		int versao = JsonPath.read(ler(segunda), "$.prazos.versao");

		assertThat(chamar(primeira, put("/api/configuracoes/prazos"),
				"{\"criticoDias\": 7, \"atencaoDias\": 20, \"versao\": %d}".formatted(versao)).getStatus())
			.isEqualTo(200);
		MockHttpServletResponse r = chamar(segunda, put("/api/configuracoes/prazos"),
				"{\"criticoDias\": 10, \"atencaoDias\": 40, \"versao\": %d}".formatted(versao));
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(json(r, "$.title"))
			.isEqualTo("Estas configurações foram alteradas por outra pessoa. Atualize e tente de novo.");
		assertThat(faixasDe(empresa)).isEqualTo(new FaixasDosPrazos.Faixas(7, 20, 1));
		// A outra seção continua livre para a segunda.
		assertThat(chamar(segunda, put("/api/configuracoes/preventiva"), "{\"km\": 900, \"dias\": 15, \"versao\": 0}")
			.getStatus()).isEqualTo(200);

		// Sem mudança, pela API: nada é gravado e o histórico não ganha linha.
		long entradas = JsonPath.<List<Object>>read(historico(primeira, 0), "$.itens").size();
		assertThat(chamar(primeira, put("/api/configuracoes/prazos"), "{\"criticoDias\": 7, \"atencaoDias\": 20, \"versao\": 1}")
			.getStatus()).isEqualTo(200);
		assertThat(chamar(primeira, put("/api/configuracoes/preventiva"), "{\"km\": 900, \"dias\": 15, \"versao\": 1}")
			.getStatus()).isEqualTo(200);
		assertThat(faixasDe(empresa).versao()).isEqualTo(1);
		assertThat(JsonPath.<Integer>read(ler(primeira), "$.preventiva.versao")).isEqualTo(1);
		assertThat(JsonPath.<List<Object>>read(historico(primeira, 0), "$.itens")).hasSize((int) entradas);
	}

	@Test
	void historico_dezPorVez_comVerMaisAntigas() throws Exception {
		ClienteDaApi marcela = pessoa(empresa, "Marcela Bastos", "marcela", "administrador");
		for (int i = 0; i < 11; i++) {
			assertThat(chamar(marcela, put("/api/configuracoes/preventiva"),
					"{\"km\": %d, \"dias\": 15, \"versao\": %d}".formatted(200 + i * 100, i)).getStatus()).isEqualTo(200);
		}
		String primeira = historico(marcela, 0);
		assertThat(JsonPath.<List<Object>>read(primeira, "$.itens")).hasSize(10);
		assertThat(JsonPath.<Boolean>read(primeira, "$.temMais")).isTrue();
		assertThat(JsonPath.<List<String>>read(primeira, "$.itens[0].linhas"))
			.containsExactly("Preventiva próxima: 1.100 → 1.200 km");
		String segunda = historico(marcela, 1);
		assertThat(JsonPath.<List<String>>read(segunda, "$.itens[*].linhas[0]"))
			.containsExactly("Preventiva próxima: 1.000 → 200 km");
		assertThat(JsonPath.<Boolean>read(segunda, "$.temMais")).isFalse();
	}

	// --- 047a, RN-5: jornada dos motoristas ---

	@Test
	void jornada047a_padroes_salvaComHistorico_validaOsCampos_eSoOAdministrador() throws Exception {
		ClienteDaApi marcela = pessoa(empresa, "Marcela Bastos", "marcela", "administrador");
		String antes = ler(marcela);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.jornadaDiaria")).isEqualTo(480);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.jornadaSemanal")).isEqualTo(2640);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.extraUtil")).isEqualTo(50);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.extraDomingo")).isEqualTo(100);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.noturnoInicio")).isEqualTo(1320);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.noturnoFim")).isEqualTo(300);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.horaNoturna")).isEqualTo(3150);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.adicionalNoturno")).isEqualTo(20);

		MockHttpServletResponse invalido = chamar(marcela, put("/api/configuracoes/jornada"), """
				{"jornadaDiaria": 900, "jornadaSemanal": 2640, "extraUtil": 250, "extraDomingo": 100,
				 "noturnoInicio": 300, "noturnoFim": 300, "horaNoturna": 100, "adicionalNoturno": 20, "versao": 0}""");
		assertThat(erro(invalido, "jornadaDiaria")).isEqualTo("Use de 01:00 a 12:00.");
		assertThat(erro(invalido, "extraUtil")).isEqualTo("Use de 0 a 200%.");
		assertThat(erro(invalido, "noturnoFim")).isEqualTo("O início e o fim do noturno precisam ser diferentes.");
		assertThat(erro(invalido, "horaNoturna")).isEqualTo("Use de 30:00 a 60:00.");

		String jornada = """
				{"jornadaDiaria": 440, "jornadaSemanal": 2640, "extraUtil": 60, "extraDomingo": 100,
				 "noturnoInicio": 1320, "noturnoFim": 300, "horaNoturna": 3150, "adicionalNoturno": 20, "versao": 0}""";
		MockHttpServletResponse r = chamar(marcela, put("/api/configuracoes/jornada"), jornada);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.jornada.jornadaDiaria")).isEqualTo("440");
		assertThat(json(r, "$.jornada.versao")).isEqualTo("1");
		assertThat(chamar(marcela, put("/api/configuracoes/jornada"), jornada).getStatus()).as("tela velha, sem mudança")
			.isEqualTo(200);
		assertThat(JsonPath.<List<String>>read(historico(marcela, 0), "$.itens[0].linhas"))
			.containsExactly("Jornada diária: 08:00 → 07:20", "Extra no dia útil e no sábado: 50% → 60%");

		for (String perfil : List.of("diretor", "administrativo", "trafego")) {
			ClienteDaApi api = pessoa(empresa, "Pessoa " + perfil, perfil, perfil);
			assertThat(chamar(api, put("/api/configuracoes/jornada"), jornada.replace("440", "420")).getStatus())
				.as(perfil).isEqualTo(403);
		}
	}

	// --- 047c: limites das infrações, na mesma seção ---

	@Test
	void jornada047c_limitesComPadroes_salvaComHistorico_eValida() throws Exception {
		ClienteDaApi marcela = pessoa(empresa, "Marcela Bastos", "marcela", "administrador");
		String antes = ler(marcela);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.direcaoContinua")).isEqualTo(240);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.pausaDaDirecao")).isEqualTo(30);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.intervaloMinimo")).isEqualTo(60);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.jornadaComIntervalo")).isEqualTo(360);
		assertThat(JsonPath.<Integer>read(antes, "$.jornada.extraMaxima")).isEqualTo(120);
		int versao = JsonPath.read(antes, "$.jornada.versao");
		String regras = """
				"jornadaDiaria": 480, "jornadaSemanal": 2640, "extraUtil": 50, "extraDomingo": 100,
				 "noturnoInicio": 1320, "noturnoFim": 300, "horaNoturna": 3150, "adicionalNoturno": 20""";

		MockHttpServletResponse invalido = chamar(marcela, put("/api/configuracoes/jornada"), "{" + regras + """
				, "direcaoContinua": 30, "pausaDaDirecao": 0, "intervaloMinimo": 300, "jornadaComIntervalo": 800,
				 "extraMaxima": 800, "versao": %d}""".formatted(versao));
		assertThat(erro(invalido, "direcaoContinua")).isEqualTo("Use de 01:00 a 12:00.");
		assertThat(erro(invalido, "pausaDaDirecao")).isEqualTo("Use de 00:05 a 04:00.");
		assertThat(erro(invalido, "intervaloMinimo")).isEqualTo("Use de 00:05 a 04:00.");
		assertThat(erro(invalido, "jornadaComIntervalo")).isEqualTo("Use de 01:00 a 12:00.");
		assertThat(erro(invalido, "extraMaxima")).isEqualTo("Use de 00:00 a 12:00.");

		MockHttpServletResponse r = chamar(marcela, put("/api/configuracoes/jornada"), "{" + regras + """
				, "direcaoContinua": 210, "pausaDaDirecao": 30, "intervaloMinimo": 60, "jornadaComIntervalo": 360,
				 "extraMaxima": 90, "versao": %d}""".formatted(versao));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.jornada.direcaoContinua")).isEqualTo("210");
		assertThat(json(r, "$.jornada.extraMaxima")).isEqualTo("90");
		assertThat(JsonPath.<List<String>>read(historico(marcela, 0), "$.itens[0].linhas"))
			.containsExactly("Direção contínua: 04:00 → 03:30", "Extra máxima no dia: 02:00 → 01:30");

		// A tela de antes da 047c, sem os limites: eles ficam como estão.
		MockHttpServletResponse semLimites = chamar(marcela, put("/api/configuracoes/jornada"),
				"{" + regras.replace("\"jornadaDiaria\": 480", "\"jornadaDiaria\": 470") + ", \"versao\": %d}"
					.formatted(versao + 1));
		assertThat(semLimites.getStatus()).isEqualTo(200);
		assertThat(json(semLimites, "$.jornada.direcaoContinua")).isEqualTo("210");
		assertThat(json(semLimites, "$.jornada.jornadaDiaria")).isEqualTo("470");
	}

	// --- apoio ---

	String email(String apelido) {
		return apelido + "." + sufixo + "@exemplo.com.br";
	}

	ClienteDaApi pessoa(UUID empresa, String nome, String apelido, String perfil) throws Exception {
		UUID id = BancoComoDono.criarUsuario(nome, email(apelido), SENHA, true);
		BancoComoDono.vincular(empresa, id, perfil, true);
		return entrar(apelido);
	}

	ClienteDaApi entrar(String apelido) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email(apelido), SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	FaixasDosPrazos.Faixas faixasDe(UUID e) {
		return EmpresaContexto.executarComo(e, () -> transacao.execute(s -> faixas.ler()));
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo) throws Exception {
		req = api.comSessao(req).with(csrf());
		if (corpo != null) {
			req = req.contentType(MediaType.APPLICATION_JSON).content(corpo);
		}
		return mvc.perform(req).andReturn().getResponse();
	}

	String ler(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = chamar(api, get("/api/configuracoes"), null);
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	String historico(ClienteDaApi api, int pagina) throws Exception {
		MockHttpServletResponse r = chamar(api, get("/api/configuracoes/historico").param("pagina", "" + pagina), null);
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	/** O logo da empresa, enviado por um admin do sistema no cadastro do cliente (046). */
	void enviarLogoComoEquipe(UUID e, byte[] png) throws Exception {
		String apelido = "equipe" + UUID.randomUUID().toString().substring(0, 4);
		UUID id = BancoComoDono.criarUsuario("Equipe Movia", email(apelido), SENHA, true);
		BancoComoDono.marcarAdminDoSistema(id, true);
		ClienteDaApi equipe = entrar(apelido);
		assertThat(equipe.escolher(e).getStatus()).isEqualTo(200);
		String atual = chamar(equipe, get("/api/plataforma/clientes/" + e), null).getContentAsString(StandardCharsets.UTF_8);
		String dados = """
				{"nome": "%s", "sigla": "%s", "telefone": "", "logo": "trocar", "versao": %d}""".formatted(
				JsonPath.<String>read(atual, "$.nome"), JsonPath.<String>read(atual, "$.sigla"),
				JsonPath.<Integer>read(atual, "$.versao"));
		var req = multipart("/api/plataforma/clientes/" + e)
			.file(new MockMultipartFile("dados", "", MediaType.APPLICATION_JSON_VALUE, dados.getBytes(StandardCharsets.UTF_8)))
			.file(new MockMultipartFile("arquivo", "logo.png", "image/png", png));
		assertThat(mvc.perform(req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, equipe.cookieDaSessao())).with(csrf())).andReturn().getResponse().getStatus())
			.isEqualTo(200);
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object v = JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), caminho);
		return v == null ? null : v.toString();
	}

	static String erro(MockHttpServletResponse r, String campo) throws Exception {
		assertThat(r.getStatus()).isEqualTo(422);
		return json(r, "$.erros." + campo);
	}

	/** Um PNG fictício do tamanho dado: a assinatura e bytes de enchimento. */
	static byte[] png(int tamanho) {
		byte[] c = new byte[tamanho];
		Arrays.fill(c, (byte) 7);
		byte[] assinatura = { (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
		System.arraycopy(assinatura, 0, c, 0, assinatura.length);
		return c;
	}

}
