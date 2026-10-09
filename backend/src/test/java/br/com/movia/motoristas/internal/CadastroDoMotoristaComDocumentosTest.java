package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;
import tools.jackson.databind.json.JsonMapper;

/** Passo Documentos do painel do motorista (demanda 011c, RN-12), com Postgres e MinIO reais. */
@AutoConfigureMockMvc
class CadastroDoMotoristaComDocumentosTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final LocalDate HOJE = LocalDate.now(ZoneId.of("America/Sao_Paulo"));
	static final JsonMapper JSON = JsonMapper.builder().build();

	@Autowired
	MockMvc mvc;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	HistoricoDeRegistros historico;

	record Cenario(UUID empresa, ClienteDaApi admin) {

		UUID tipo(String nome) {
			return DocumentosDeTeste.idDoTipo(empresa, "motorista", nome);
		}

	}

	Cenario cenario() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		DocumentosDeTeste.criarCatalogo(empresa);
		return new Cenario(empresa, entrarComo(empresa, "administrador"));
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	static Map<String, Object> dados(String nome, String cpf, String cnh) {
		Map<String, Object> d = new HashMap<>(Map.of("nome", nome, "telefone", "31988776655", "cnhCategoria", "D",
				"admissao", "2026-10-01"));
		d.put("cpf", cpf);
		d.put("cnhNumero", cnh);
		d.put("documentos", new ArrayList<Map<String, Object>>());
		return d;
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> comLinha(Map<String, Object> dados, UUID tipo, UUID atual, Integer versao,
			LocalDate validade) {
		Map<String, Object> l = new HashMap<>();
		l.put("tipoId", tipo.toString());
		l.put("documentoAtual", atual == null ? null : atual.toString());
		l.put("versao", versao);
		l.put("validade", validade == null ? "" : validade.toString());
		((List<Map<String, Object>>) dados.get("documentos")).add(l);
		return dados;
	}

	MockHttpServletResponse enviar(ClienteDaApi api, String url, Map<String, Object> dados,
			MockMultipartFile... arquivos) throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart(url);
		req.file(new MockMultipartFile("dados", "", "application/json", JSON.writeValueAsBytes(dados)));
		for (MockMultipartFile a : arquivos) {
			req.file(a);
		}
		req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	MockHttpServletResponse aba(ClienteDaApi api, UUID motorista) throws Exception {
		return mvc.perform(api.comSessao(get("/api/motoristas/" + motorista + "/documentos"))).andReturn().getResponse();
	}

	Map<String, Object> edicao(ClienteDaApi api, UUID motorista) throws Exception {
		String ficha = mvc.perform(api.comSessao(get("/api/motoristas/" + motorista)))
			.andReturn()
			.getResponse()
			.getContentAsString();
		Map<String, Object> d = dados(JsonPath.read(ficha, "$.nome"), null, null);
		d.put("versao", JsonPath.<Integer>read(ficha, "$.versao"));
		return d;
	}

	List<HistoricoDeRegistros.Entrada> historicoDo(UUID empresa, UUID motorista) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("motorista", motorista, 0, 50).itens()));
	}

	static MockMultipartFile pdf(String parte, String nome) {
		byte[] c = new byte[2048];
		Arrays.fill(c, (byte) ' ');
		byte[] cabecalho = "%PDF-1.4\n".getBytes(StandardCharsets.US_ASCII);
		System.arraycopy(cabecalho, 0, c, 0, cabecalho.length);
		return new MockMultipartFile(parte, nome, "application/pdf", c);
	}

	static MockMultipartFile jpg(String parte, String nome) {
		byte[] c = new byte[2048];
		c[0] = (byte) 0xFF;
		c[1] = (byte) 0xD8;
		c[2] = (byte) 0xFF;
		c[3] = (byte) 0xE0;
		return new MockMultipartFile(parte, nome, "image/jpeg", c);
	}

	UUID livia(Cenario c) throws Exception {
		Map<String, Object> d = dados("Lívia Moreira", "12345678909", "12345678900");
		comLinha(d, c.tipo("CNH"), null, null, HOJE.plusYears(4));
		comLinha(d, c.tipo("Curso de transporte coletivo"), null, null, null);
		comLinha(d, c.tipo("Exame toxicológico"), null, null, HOJE.plusYears(1));
		MockHttpServletResponse r = enviar(c.admin(), "/api/motoristas/cadastro", d,
				jpg("arquivo." + c.tipo("CNH"), "cnh-livia.jpg"), pdf("arquivo." + c.tipo("Exame toxicológico"),
						"laudo-livia.pdf"));
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(201);
		return UUID.fromString(JsonPath.read(r.getContentAsString(), "$.id"));
	}

	@Test
	void ca14_novoMotoristaComDocumentos_podeDirigirComOCursoSemData_eHistoricoSemNomesDeArquivo() throws Exception {
		Cenario c = cenario();
		UUID livia = livia(c);

		String abaJson = aba(c.admin(), livia).getContentAsString();
		assertThat(JsonPath.<List<String>>read(abaJson, "$.linhas[*].situacao")).containsExactly("EM_DIA", "SEM_DATA",
				"EM_DIA");
		assertThat(JsonPath.<List<Boolean>>read(abaJson, "$.linhas[*].temArquivo")).containsExactly(true, false, true);
		assertThat((Boolean) JsonPath.read(abaJson, "$.situacao.indisponivel")).isFalse();
		assertThat(JsonPath.<List<String>>read(abaJson, "$.situacao.semData"))
			.containsExactly("Curso de transporte coletivo");
		assertThat(abaJson).doesNotContain("cnh-livia", "laudo-livia");

		List<HistoricoDeRegistros.Entrada> entradas = historicoDo(c.empresa(), livia);
		assertThat(entradas).extracting(HistoricoDeRegistros.Entrada::operacao)
			.containsExactly(Operacao.ALTERACAO, Operacao.ALTERACAO, Operacao.CRIACAO);
		assertThat(entradas.subList(0, 2)).extracting(e -> e.detalhe().get("documento"))
			.containsExactlyInAnyOrder("CNH", "Exame toxicológico");
		assertThat(entradas.toString()).doesNotContain("cnh-livia", "laudo-livia");
	}

	@Test
	void ca15_substituirOLaudo_guardaOAnterior_eORegistroDaFichaNaoTemONome() throws Exception {
		Cenario c = cenario();
		UUID livia = livia(c);
		UUID exame = c.tipo("Exame toxicológico");
		String abaJson = aba(c.admin(), livia).getContentAsString();
		UUID doc = UUID.fromString(JsonPath.read(abaJson, "$.linhas[2].documentoId"));
		int versao = JsonPath.read(abaJson, "$.linhas[2].versao");
		assertThat((Object) JsonPath.read(abaJson, "$.linhas[2].arquivoNome")).isNull();

		MockHttpServletResponse r = enviar(c.admin(), "/api/motoristas/" + livia + "/cadastro",
				comLinha(edicao(c.admin(), livia), exame, doc, versao, HOJE.plusYears(1)),
				pdf("arquivo." + exame, "laudo-livia-2.pdf"));
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
		assertThat((Integer) JsonPath.read(r.getContentAsString(), "$.mudancas")).isEqualTo(1);
		HistoricoDeRegistros.Entrada entrada = historicoDo(c.empresa(), livia).getFirst();
		assertThat(entrada.detalhe()).containsEntry("arquivo", "substituido");
		assertThat(entrada.alteracoes().getFirst().sensivel()).isTrue();
		assertThat(entrada.toString()).doesNotContain("laudo-livia");
		EmpresaContexto.executarComo(c.empresa(), () -> transacao.executeWithoutResult(s -> assertThat(jdbc
			.sql("select count(*) from movia.documento_arquivo_anterior where documento_id = ?")
			.param(doc)
			.query(Long.class)
			.single()).isEqualTo(1)));
	}

	@Test
	void ca16_corrigirACnh_umaMudanca_comAntesEDepois() throws Exception {
		Cenario c = cenario();
		UUID livia = livia(c);
		UUID cnh = c.tipo("CNH");
		String abaJson = aba(c.admin(), livia).getContentAsString();
		UUID doc = UUID.fromString(JsonPath.read(abaJson, "$.linhas[0].documentoId"));
		int versao = JsonPath.read(abaJson, "$.linhas[0].versao");

		MockHttpServletResponse r = enviar(c.admin(), "/api/motoristas/" + livia + "/cadastro",
				comLinha(edicao(c.admin(), livia), cnh, doc, versao, HOJE.plusYears(5)));
		assertThat((Integer) JsonPath.read(r.getContentAsString(), "$.mudancas")).isEqualTo(1);
		HistoricoDeRegistros.Entrada entrada = historicoDo(c.empresa(), livia).getFirst();
		assertThat(entrada.detalhe()).containsEntry("acao", "correcao").containsEntry("documento", "CNH");
		assertThat(entrada.alteracoes().getFirst().depois()).isEqualTo(HOJE.plusYears(5).toString());
	}

	@Test
	void ca17_soOAdministradorAlteraDocumentosDoMotorista() throws Exception {
		Cenario c = cenario();
		UUID livia = livia(c);
		for (String perfil : List.of("diretor", "administrativo", "trafego")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			MockHttpServletResponse r = enviar(api, "/api/motoristas/" + livia + "/cadastro",
					comLinha(edicao(api, livia), c.tipo("Curso de transporte coletivo"), null, null, HOJE.plusYears(1)));
			assertThat(r.getStatus()).as(perfil).isEqualTo(403);
		}
		assertThat(JsonPath.<List<String>>read(aba(c.admin(), livia).getContentAsString(), "$.linhas[*].situacao"))
			.contains("SEM_DATA");
	}

	@Test
	void documentoRenovadoPorOutraPessoa_recusaComAMensagemDoCadastro() throws Exception {
		Cenario c = cenario();
		UUID livia = livia(c);
		Map<String, Object> painel = edicao(c.admin(), livia);
		ClienteDaApi segundo = entrarComo(c.empresa(), "administrador");
		MockMultipartHttpServletRequestBuilder aba = multipart("/api/motoristas/" + livia + "/documentos");
		aba.param("tipoId", c.tipo("Curso de transporte coletivo").toString());
		aba.param("validade", HOJE.plusYears(1).toString());
		aba.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, segundo.cookieDaSessao()));
		assertThat(mvc.perform(aba.with(csrf())).andReturn().getResponse().getStatus()).isEqualTo(200);

		MockHttpServletResponse r = enviar(c.admin(), "/api/motoristas/" + livia + "/cadastro",
				comLinha(painel, c.tipo("Curso de transporte coletivo"), null, null, HOJE.plusYears(2)));
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.title")).startsWith("Este cadastro foi alterado");
	}

}
