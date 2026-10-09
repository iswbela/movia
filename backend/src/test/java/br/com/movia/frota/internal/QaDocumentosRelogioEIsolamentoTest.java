package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;
import tools.jackson.databind.json.JsonMapper;

/**
 * QA da demanda 011a: a situação calculada pelo relógio da aplicação, na virada do dia em São Paulo
 * (CA-10), e o isolamento A/B nas rotas de documento além do que o teste do dev cobre (CA-24).
 * Usa um relógio ajustável da aplicação, por isso sobe um contexto próprio.
 */
@AutoConfigureMockMvc
@Import(QaDocumentosRelogioEIsolamentoTest.ComRelogio.class)
class QaDocumentosRelogioEIsolamentoTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** 06/10/2026, 06:40 em São Paulo: o relógio da demo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");

	/** Relógio que o teste avança. */
	static final class RelogioAjustavel extends Clock {

		volatile Instant agora = DEMO;

		@Override
		public ZoneId getZone() {
			return FUSO;
		}

		@Override
		public Clock withZone(ZoneId zone) {
			return Clock.fixed(agora, zone);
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

	@Autowired
	MockMvc mvc;

	@Autowired
	RelogioAjustavel relogio;

	@Autowired
	Veiculos veiculos;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@AfterEach
	void voltarODia() {
		relogio.agora = DEMO;
	}

	// ===== CA-10 =====

	@Test
	void ca10_naViradaDoDiaEmSaoPaulo_oSeguroVenceEO1003FicaParado_semGravarNada() throws Exception {
		UUID empresa = empresaComCatalogo();
		UUID o1003 = criarOnibus(empresa, "1003", "QOM3A20");
		UUID o1011 = criarOnibus(empresa, "1011", "PFG9J23");
		ClienteDaApi admin = entrarComo(empresa, "administrador");
		informar(admin, empresa, o1003, "CRLV", "2027-04-01", null);
		informar(admin, empresa, o1003, "Seguro APP/RC", "2026-10-15", null);
		informar(admin, empresa, o1003, "Licença de fretamento", "2027-07-15", null);
		informar(admin, empresa, o1003, "Aferição do cronotacógrafo", "2028-08-28", null);
		informar(admin, empresa, o1011, "Licença de fretamento", "2026-09-30", null);
		long entradas = entradasDoHistorico(empresa, o1003);

		// 15/10/2026, 23:59 em São Paulo (02:59 em UTC do dia 16)
		relogio.agora = Instant.parse("2026-10-16T02:59:00Z");
		String aba = corpo(mvc.perform(admin.comSessao(get("/api/onibus/" + o1003 + "/documentos"))).andReturn()
			.getResponse());
		assertThat((String) JsonPath.read(aba, "$.linhas[1].situacao")).isEqualTo("CRITICO");
		assertThat((Integer) JsonPath.read(aba, "$.linhas[1].diasParaVencer")).isZero();
		assertThat((Boolean) JsonPath.read(aba, "$.situacao.indisponivel")).isFalse();
		assertThat(indisponivelNaFicha(admin, o1003)).isFalse();
		assertThat(paradosNaLista(admin)).containsExactly("1011");

		// 16/10/2026, 00:00 em São Paulo
		relogio.agora = Instant.parse("2026-10-16T03:00:00Z");
		aba = corpo(mvc.perform(admin.comSessao(get("/api/onibus/" + o1003 + "/documentos"))).andReturn()
			.getResponse());
		assertThat((String) JsonPath.read(aba, "$.linhas[1].situacao")).isEqualTo("VENCIDO");
		assertThat((Integer) JsonPath.read(aba, "$.linhas[1].diasParaVencer")).isEqualTo(-1);
		assertThat(indisponivelNaFicha(admin, o1003)).isTrue();
		assertThat(paradosNaLista(admin)).containsExactlyInAnyOrder("1003", "1011");

		// Nada foi gravado: o histórico do 1003 não ganhou entrada.
		assertThat(entradasDoHistorico(empresa, o1003)).isEqualTo(entradas);

		// "situacao" (e "situacaoDocumental") no corpo da edição da 006 é ignorado; a edição passa.
		String ficha = corpo(mvc.perform(admin.comSessao(get("/api/onibus/" + o1003))).andReturn().getResponse());
		Map<String, Object> edicao = new HashMap<>(Map.of("versao", JsonPath.read(ficha, "$.versao"), "prefixo",
				"1003", "placa", "QOM3A20", "tipo", "onibus", "modelo", "Mercedes-Benz OF-1721", "ano", 2018,
				"lugares", 46, "arCondicionado", true, "acessibilidade", false));
		edicao.put("kmAtual", 721_400);
		edicao.put("situacao", "frota");
		edicao.put("situacaoDocumental", Map.of("indisponivel", false, "vencidos", List.of(), "semData", List.of()));
		MockHttpServletResponse r = mvc.perform(admin.comSessao(put("/api/onibus/" + o1003)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(JsonMapper.builder().build().writeValueAsString(edicao))).andReturn().getResponse();
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		assertThat(indisponivelNaFicha(admin, o1003)).isTrue();
	}

	// ===== CA-24, além do teste do dev =====

	@Test
	void ca24_adminDeBNaoRenovaNemAbreNemInformaComIdsDeA_eNinguemGanhaHistoricoOuLeitura() throws Exception {
		UUID a = empresaComCatalogo();
		UUID b = empresaComCatalogo();
		UUID onibusA = criarOnibus(a, "1011", "PFG9J23");
		UUID onibusB = criarOnibus(b, "1011", "PFG9J23");
		ClienteDaApi adminA = entrarComo(a, "administrador");
		ClienteDaApi adminB = entrarComo(b, "administrador");
		UUID crlvA = informar(adminA, a, onibusA, "CRLV", "2027-03-10", jpg("crlv.jpg"));
		UUID licencaA = informar(adminA, a, onibusA, "Licença de fretamento", "2026-09-30", pdf("crlv.pdf"));
		UUID tipoCrlvA = DocumentosDeTeste.idDoTipo(a, "veiculo", "CRLV");
		UUID tipoLicencaA = DocumentosDeTeste.idDoTipo(a, "veiculo", "Licença de fretamento");
		UUID tipoCrlvB = DocumentosDeTeste.idDoTipo(b, "veiculo", "CRLV");
		String antesA = estadoDosDocumentos(a);
		long historicoA = todasAsEntradas(a);
		long historicoB = todasAsEntradas(b);

		// Renovar o documento de A, no ônibus de A, com o tipo e o documento de A
		assertThat(registrar(adminB, onibusA, tipoLicencaA, licencaA, "2027-09-30", pdf("x.pdf")).getStatus())
			.isEqualTo(404);
		// No ônibus de B, com o tipo e o documento de A
		assertThat(registrar(adminB, onibusB, tipoLicencaA, licencaA, "2027-09-30", null).getStatus())
			.isEqualTo(404);
		assertThat(registrar(adminB, onibusB, tipoCrlvA, null, "2027-09-30", null).getStatus()).isEqualTo(404);
		// No ônibus de A, com o tipo de B
		assertThat(registrar(adminB, onibusA, tipoCrlvB, null, "2027-09-30", null).getStatus()).isEqualTo(404);
		// Abrir o arquivo protegido de A, pelos dois caminhos
		assertThat(abrir(adminB, onibusA, crlvA).getStatus()).isEqualTo(404);
		assertThat(abrir(adminB, onibusB, crlvA).getStatus()).isEqualTo(404);
		// Ficha, aba e histórico do ônibus de A
		assertThat(mvc.perform(adminB.comSessao(get("/api/onibus/" + onibusA))).andReturn().getResponse()
			.getStatus()).isEqualTo(404);
		assertThat(mvc.perform(adminB.comSessao(get("/api/onibus/" + onibusA + "/documentos"))).andReturn()
			.getResponse().getStatus()).isEqualTo(404);
		assertThat(mvc.perform(adminB.comSessao(get("/api/onibus/" + onibusA + "/historico"))).andReturn()
			.getResponse().getStatus()).isEqualTo(404);
		// A lista de B não traz nada de A
		String listaB = corpo(mvc.perform(adminB.comSessao(get("/api/onibus"))).andReturn().getResponse());
		assertThat(JsonPath.<List<String>>read(listaB, "$[*].id")).containsExactly(onibusB.toString());

		assertThat(estadoDosDocumentos(a)).isEqualTo(antesA);
		assertThat(todasAsEntradas(a)).isEqualTo(historicoA);
		assertThat(todasAsEntradas(b)).isEqualTo(historicoB);
		// O arquivo de A continua o mesmo para A
		assertThat(abrir(adminA, onibusA, licencaA).getContentAsByteArray()).startsWith("%PDF-".getBytes());
	}

	// ===== Apoio =====

	UUID empresaComCatalogo() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		DocumentosDeTeste.criarCatalogo(empresa);
		return empresa;
	}

	UUID criarOnibus(UUID empresa, String prefixo, String placa) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> veiculos
			.save(new Veiculo(empresa, prefixo, placa, "onibus", "Mercedes-Benz OF-1721", "Caio Apache Vip", 2018, 46,
					721_312, true, false))
			.getId()));
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = "qa." + perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("QA " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse registrar(ClienteDaApi api, UUID onibus, UUID tipo, UUID atual, String validade,
			MockMultipartFile arquivo) throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart("/api/onibus/" + onibus + "/documentos");
		req.param("tipoId", tipo.toString());
		if (atual != null) {
			req.param("documentoAtual", atual.toString());
		}
		req.param("validade", validade);
		if (arquivo != null) {
			req.file(arquivo);
		}
		req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	UUID informar(ClienteDaApi api, UUID empresa, UUID onibus, String tipo, String validade,
			MockMultipartFile arquivo) throws Exception {
		MockHttpServletResponse r = registrar(api, onibus, DocumentosDeTeste.idDoTipo(empresa, "veiculo", tipo), null,
				validade, arquivo);
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		return UUID.fromString(JsonPath.read(corpo(r), "$.linha.documentoId"));
	}

	MockHttpServletResponse abrir(ClienteDaApi api, UUID onibus, UUID documento) throws Exception {
		return mvc.perform(api.comSessao(get("/api/onibus/" + onibus + "/documentos/" + documento + "/arquivo")))
			.andReturn()
			.getResponse();
	}

	boolean indisponivelNaFicha(ClienteDaApi api, UUID onibus) throws Exception {
		return JsonPath.read(corpo(mvc.perform(api.comSessao(get("/api/onibus/" + onibus))).andReturn().getResponse()),
				"$.situacaoDocumental.indisponivel");
	}

	List<String> paradosNaLista(ClienteDaApi api) throws Exception {
		return JsonPath.read(corpo(mvc.perform(api.comSessao(get("/api/onibus"))).andReturn().getResponse()),
				"$[?(@.situacaoDocumental.indisponivel == true)].prefixo");
	}

	long entradasDoHistorico(UUID empresa, UUID registro) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> jdbc
			.sql("select count(*) from movia.historico where registro_id = ?")
			.param(registro)
			.query(Long.class)
			.single()));
	}

	long todasAsEntradas(UUID empresa) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(
				s -> jdbc.sql("select count(*) from movia.historico").query(Long.class).single()));
	}

	String estadoDosDocumentos(UUID empresa) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> jdbc.sql("""
				select string_agg(id || '|' || validade || '|' || atual || '|' || coalesce(arquivo_chave, ''), ';'
				                  order by id) from movia.documento""").query(String.class).single()));
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	static MockMultipartFile pdf(String nome) {
		byte[] c = new byte[2048];
		Arrays.fill(c, (byte) ' ');
		byte[] cabecalho = "%PDF-1.4\n".getBytes(StandardCharsets.US_ASCII);
		System.arraycopy(cabecalho, 0, c, 0, cabecalho.length);
		return new MockMultipartFile("arquivo", nome, "application/pdf", c);
	}

	static MockMultipartFile jpg(String nome) {
		byte[] c = new byte[2048];
		c[0] = (byte) 0xFF;
		c[1] = (byte) 0xD8;
		c[2] = (byte) 0xFF;
		c[3] = (byte) 0xE0;
		return new MockMultipartFile("arquivo", nome, "image/jpeg", c);
	}

}
