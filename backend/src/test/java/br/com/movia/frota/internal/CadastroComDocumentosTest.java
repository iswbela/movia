package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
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

/** RENAVAM, chassi e o passo Documentos do painel do ônibus (demanda 011c), com Postgres e MinIO reais. */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class CadastroComDocumentosTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final LocalDate HOJE = LocalDate.now(ZoneId.of("America/Sao_Paulo"));
	static final JsonMapper JSON = JsonMapper.builder().build();
	static final String CONFLITO = "Este ônibus foi alterado por outra pessoa enquanto você editava. "
			+ "Feche e abra de novo para ver a versão atual.";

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
			return DocumentosDeTeste.idDoTipo(empresa, "veiculo", nome);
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

	// ===== Chamadas =====

	static Map<String, Object> dados(String prefixo, String placa) {
		Map<String, Object> d = new HashMap<>(Map.of("prefixo", prefixo, "placa", placa, "tipo", "onibus", "modelo",
				"Mercedes-Benz OF-1721", "ano", 2018, "lugares", 46, "arCondicionado", true, "acessibilidade", false));
		d.put("documentos", new ArrayList<Map<String, Object>>());
		return d;
	}

	static Map<String, Object> linha(UUID tipo, UUID atual, Integer versao, LocalDate validade) {
		Map<String, Object> l = new HashMap<>();
		l.put("tipoId", tipo.toString());
		l.put("documentoAtual", atual == null ? null : atual.toString());
		l.put("versao", versao);
		l.put("validade", validade == null ? "" : validade.toString());
		return l;
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> comLinha(Map<String, Object> dados, Map<String, Object> linha) {
		((List<Map<String, Object>>) dados.get("documentos")).add(linha);
		return dados;
	}

	MockHttpServletResponse enviar(ClienteDaApi api, String url, Map<String, Object> dados,
			MockMultipartFile... arquivos) throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart(url);
		req.file(new MockMultipartFile("dados", "", "application/json", JSON.writeValueAsBytes(dados)));
		for (MockMultipartFile a : arquivos) {
			req.file(a);
		}
		if (api.cookieDaSessao() != null) {
			req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		}
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	MockHttpServletResponse cadastrar(ClienteDaApi api, Map<String, Object> dados, MockMultipartFile... arquivos)
			throws Exception {
		return enviar(api, "/api/onibus/cadastro", dados, arquivos);
	}

	MockHttpServletResponse editar(ClienteDaApi api, UUID onibus, Map<String, Object> dados,
			MockMultipartFile... arquivos) throws Exception {
		return enviar(api, "/api/onibus/" + onibus + "/cadastro", dados, arquivos);
	}

	/** Os dados de edição a partir da ficha atual (versão, prefixo e o resto como estão). */
	Map<String, Object> edicao(ClienteDaApi api, UUID onibus) throws Exception {
		String ficha = ficha(api, onibus).getContentAsString();
		Map<String, Object> d = dados(JsonPath.read(ficha, "$.prefixo"), JsonPath.read(ficha, "$.placa"));
		d.put("versao", JsonPath.<Integer>read(ficha, "$.versao"));
		return d;
	}

	MockHttpServletResponse ficha(ClienteDaApi api, UUID onibus) throws Exception {
		return mvc.perform(api.comSessao(get("/api/onibus/" + onibus))).andReturn().getResponse();
	}

	MockHttpServletResponse aba(ClienteDaApi api, UUID onibus) throws Exception {
		return mvc.perform(api.comSessao(get("/api/onibus/" + onibus + "/documentos"))).andReturn().getResponse();
	}

	MockHttpServletResponse mostrar(ClienteDaApi api, UUID onibus, String campo) throws Exception {
		return mvc.perform(api.comSessao(post("/api/onibus/" + onibus + "/mostrar/" + campo)).with(csrf()))
			.andReturn()
			.getResponse();
	}

	UUID novoOnibus(Cenario c, String prefixo, String placa, String renavam, String chassi) throws Exception {
		Map<String, Object> d = dados(prefixo, placa);
		d.put("renavam", renavam);
		d.put("chassi", chassi);
		MockHttpServletResponse r = cadastrar(c.admin(), d);
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(201);
		return UUID.fromString(JsonPath.read(r.getContentAsString(), "$.id"));
	}

	List<HistoricoDeRegistros.Entrada> historicoDo(UUID empresa, UUID onibus) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("onibus", onibus, 0, 50).itens()));
	}

	static MockMultipartFile pdf(String parte, String nome) {
		byte[] c = new byte[2048];
		Arrays.fill(c, (byte) ' ');
		byte[] cabecalho = "%PDF-1.4\n".getBytes(StandardCharsets.US_ASCII);
		System.arraycopy(cabecalho, 0, c, 0, cabecalho.length);
		return new MockMultipartFile(parte, nome, "application/pdf", c);
	}

	private static void executarComoDono(String sql) throws SQLException {
		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement()) {
			st.execute(sql);
		}
	}

	// ===== RENAVAM e chassi =====

	@Test
	void ca1_ca6_cadastroComRenavamChassiECrlv_fichaMascarada_listaSemCrlv_historicoSemValores(CapturedOutput saida)
			throws Exception {
		Cenario c = cenario();
		UUID crlv = c.tipo("CRLV");
		Map<String, Object> d = dados("1019", "ABC1D23");
		d.put("renavam", "123456789");
		d.put("chassi", "9mvteste202500019");
		comLinha(d, linha(crlv, null, null, LocalDate.of(2027, 3, 10)));
		for (String outro : List.of("Seguro APP/RC", "Licença de fretamento", "Aferição do cronotacógrafo")) {
			comLinha(d, linha(c.tipo(outro), null, null, null));
		}
		MockHttpServletResponse r = cadastrar(c.admin(), d, pdf("arquivo." + crlv, "crlv-1019.pdf"));
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(201);
		UUID onibus = UUID.fromString(JsonPath.read(r.getContentAsString(), "$.id"));

		String ficha = ficha(c.admin(), onibus).getContentAsString();
		assertThat((String) JsonPath.read(ficha, "$.renavamMascarado")).isEqualTo("*******6789");
		assertThat((String) JsonPath.read(ficha, "$.chassiMascarado")).isEqualTo("9MV********500019");
		assertThat(JsonPath.<List<String>>read(ficha, "$.situacaoDocumental.semData")).containsExactly("Seguro APP/RC",
				"Licença de fretamento", "Aferição do cronotacógrafo");
		String lista = mvc.perform(c.admin().comSessao(get("/api/onibus"))).andReturn().getResponse().getContentAsString();
		for (String resposta : List.of(ficha, lista)) {
			assertThat(resposta).doesNotContain("00123456789", "9MVTESTE202500019");
		}
		assertThat(JsonPath.<List<Object>>read(lista, "$[*].renavamMascarado")).containsOnlyNulls();

		String abaJson = aba(c.admin(), onibus).getContentAsString();
		assertThat((String) JsonPath.read(abaJson, "$.linhas[0].validade")).isEqualTo("2027-03-10");
		assertThat((Boolean) JsonPath.read(abaJson, "$.linhas[0].temArquivo")).isTrue();
		assertThat(abaJson).doesNotContain("crlv-1019");

		List<HistoricoDeRegistros.Entrada> entradas = historicoDo(c.empresa(), onibus);
		assertThat(entradas).extracting(HistoricoDeRegistros.Entrada::operacao)
			.containsExactly(Operacao.ALTERACAO, Operacao.CRIACAO);
		assertThat(entradas.getFirst().detalhe()).containsEntry("documento", "CRLV").containsEntry("arquivo", "anexado");
		assertThat(entradas.getFirst().autorNome()).isEqualTo(entradas.getLast().autorNome());
		assertThat(entradas.toString()).doesNotContain("00123456789", "9MVTESTE202500019", "crlv-1019");
		assertThat(saida.getAll()).doesNotContain("00123456789", "9MVTESTE202500019");
	}

	@Test
	void ca2_mostrarRenavamEChassi_registraCadaLeitura_semAparecerNaFicha() throws Exception {
		Cenario c = cenario();
		UUID onibus = novoOnibus(c, "1009", "HDP0R23", "00000010090", "9MVSEED0000001009");
		ClienteDaApi manutencao = entrarComo(c.empresa(), "manutencao");

		MockHttpServletResponse r = mostrar(manutencao, onibus, "renavam");
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(r.getHeader("Cache-Control")).contains("no-store");
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.valor")).isEqualTo("00000010090");
		assertThat((String) JsonPath.read(mostrar(manutencao, onibus, "chassi").getContentAsString(), "$.valor"))
			.isEqualTo("9MVSEED0000001009");

		List<HistoricoDeRegistros.Entrada> leituras = historicoDo(c.empresa(), onibus).stream()
			.filter(e -> e.operacao() == Operacao.LEITURA)
			.toList();
		assertThat(leituras).hasSize(2);
		assertThat(leituras).extracting(e -> e.alteracoes().getFirst().campo()).containsExactlyInAnyOrder("renavam",
				"chassi");
		assertThat(leituras.toString()).doesNotContain("00000010090", "9MVSEED0000001009");
		String historicoDaFicha = mvc.perform(manutencao.comSessao(get("/api/onibus/" + onibus + "/historico")))
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(JsonPath.<List<String>>read(historicoDaFicha, "$.itens[*].operacao")).doesNotContain("leitura");
	}

	@Test
	void ca3_seALeituraNaoGrava_oValorNaoSai() throws Exception {
		Cenario c = cenario();
		UUID onibus = novoOnibus(c, "1009", "HDP0R23", "00000010090", null);
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");
		executarComoDono("revoke insert on movia.historico from movia_app");
		Throwable erro;
		MockHttpServletResponse[] resposta = new MockHttpServletResponse[1];
		try {
			erro = org.assertj.core.api.Assertions.catchThrowable(() -> resposta[0] = mostrar(diretor, onibus, "renavam"));
		}
		finally {
			executarComoDono("grant insert on movia.historico to movia_app");
		}
		if (erro == null) {
			assertThat(resposta[0].getStatus()).isGreaterThanOrEqualTo(400);
			assertThat(resposta[0].getContentAsString()).doesNotContain("00000010090");
		}
	}

	@Test
	void ca4_semValorNaoHaOQueMostrar_eClienteEMotoristaRecebem403() throws Exception {
		Cenario c = cenario();
		UUID onibus = novoOnibus(c, "1020", "ABC1D24", null, null);
		String ficha = ficha(c.admin(), onibus).getContentAsString();
		assertThat((Object) JsonPath.read(ficha, "$.renavamMascarado")).isNull();
		assertThat((Object) JsonPath.read(mostrar(c.admin(), onibus, "renavam").getContentAsString(), "$.valor")).isNull();
		assertThat(historicoDo(c.empresa(), onibus)).extracting(HistoricoDeRegistros.Entrada::operacao)
			.doesNotContain(Operacao.LEITURA);

		for (String perfil : List.of("cliente", "motorista")) {
			assertThat(mostrar(entrarComo(c.empresa(), perfil), onibus, "renavam").getStatus()).as(perfil).isEqualTo(403);
		}
	}

	@Test
	void ca7_renavamEChassiInvalidos_comAsMensagensDaTela_semRepetirOValor(CapturedOutput saida) throws Exception {
		Cenario c = cenario();
		for (String renavam : List.of("00123456780", "11111111111", "1234")) {
			Map<String, Object> d = dados("1021", "ABC1D25");
			d.put("renavam", renavam);
			MockHttpServletResponse r = cadastrar(c.admin(), d);
			assertThat(r.getStatus()).isEqualTo(422);
			assertThat((String) JsonPath.read(r.getContentAsString(), "$.erros.renavam"))
				.isEqualTo("RENAVAM inválido. Confira os números.");
			assertThat(r.getContentAsString()).doesNotContain(renavam);
		}
		for (String chassi : List.of("9MVTESTE20250001", "9MVTESTI202500019")) {
			Map<String, Object> d = dados("1021", "ABC1D25");
			d.put("chassi", chassi);
			MockHttpServletResponse r = cadastrar(c.admin(), d);
			assertThat((String) JsonPath.read(r.getContentAsString(), "$.erros.chassi"))
				.isEqualTo("O chassi tem 17 letras e números, sem I, O e Q.");
			assertThat(r.getContentAsString()).doesNotContain(chassi);
		}
		assertThat(saida.getAll()).doesNotContain("00123456780", "9MVTESTI202500019");
	}

	@Test
	void ca8_renavamEChassiRepetidosNaEmpresa_inclusiveDesativado_eAceitosEmOutraEmpresa() throws Exception {
		Cenario c = cenario();
		novoOnibus(c, "1009", "HDP0R23", "00000010090", "9MVSEED0000001009");
		UUID desativado = novoOnibus(c, "1008", "HDP0R24", "00000010081", "9MVSEED0000001008");
		mvc.perform(c.admin().comSessao(post("/api/onibus/" + desativado + "/desativar")).with(csrf())
			.contentType("application/json")
			.content("{\"motivo\":\"vendido\"}"));

		Map<String, Object> d = dados("1022", "ABC1D26");
		d.put("renavam", "00000010090");
		d.put("chassi", "9MVSEED0000001008");
		MockHttpServletResponse r = cadastrar(c.admin(), d);
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.erros.renavam"))
			.isEqualTo("Este RENAVAM já é do ônibus 1009.");
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.erros.chassi"))
			.isEqualTo("Este chassi já é do ônibus 1008 (desativado).");
		assertThat(mvc.perform(c.admin().comSessao(get("/api/onibus"))).andReturn().getResponse().getContentAsString())
			.doesNotContain("1022");

		Cenario b = cenario();
		UUID emB = novoOnibus(b, "1009", "HDP0R23", "00000010090", "9MVSEED0000001009");
		assertThat(ficha(b.admin(), emB).getStatus()).isEqualTo(200);
	}

	@Test
	void ca9_trocarRenavamNoEditar_umaMudanca_eHistoricoSemValores() throws Exception {
		Cenario c = cenario();
		UUID onibus = novoOnibus(c, "1009", "HDP0R23", "00000010090", "9MVSEED0000001009");
		Map<String, Object> d = edicao(c.admin(), onibus);
		d.put("renavam", "00987654322");
		MockHttpServletResponse r = editar(c.admin(), onibus, d);
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
		assertThat((Integer) JsonPath.read(r.getContentAsString(), "$.mudancas")).isEqualTo(1);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.onibus.renavamMascarado")).isEqualTo("*******4322");

		HistoricoDeRegistros.Entrada entrada = historicoDo(c.empresa(), onibus).getFirst();
		assertThat(entrada.alteracoes()).extracting(HistoricoDeRegistros.Alteracao::campo).containsExactly("renavam");
		assertThat(entrada.alteracoes().getFirst().sensivel()).isTrue();
		assertThat(entrada.toString()).doesNotContain("00987654322", "00000010090");
	}

	// ===== Documentos no painel =====

	@Test
	void ca10_corrigirValidade_mesmoDocumento_semRenovacao_eNaoApagar() throws Exception {
		Cenario c = cenario();
		UUID onibus = novoOnibus(c, "1006", "RWH3D25", null, null);
		UUID afericao = c.tipo("Aferição do cronotacógrafo");
		Map<String, Object> primeiro = comLinha(edicao(c.admin(), onibus), linha(afericao, null, null, HOJE.plusDays(22)));
		assertThat(editar(c.admin(), onibus, primeiro).getStatus()).isEqualTo(200);
		String abaJson = aba(c.admin(), onibus).getContentAsString();
		UUID doc = UUID.fromString(JsonPath.read(abaJson, "$.linhas[3].documentoId"));
		int versao = JsonPath.read(abaJson, "$.linhas[3].versao");

		Map<String, Object> correcao = comLinha(edicao(c.admin(), onibus), linha(afericao, doc, versao, HOJE.plusYears(1)));
		MockHttpServletResponse r = editar(c.admin(), onibus, correcao);
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
		assertThat((Integer) JsonPath.read(r.getContentAsString(), "$.mudancas")).isEqualTo(1);

		EmpresaContexto.executarComo(c.empresa(), () -> transacao.executeWithoutResult(s -> assertThat(jdbc
			.sql("select count(*) from movia.documento where dono_id = ?")
			.param(onibus)
			.query(Long.class)
			.single()).isEqualTo(1)));
		HistoricoDeRegistros.Entrada entrada = historicoDo(c.empresa(), onibus).getFirst();
		assertThat(entrada.detalhe()).containsEntry("acao", "correcao");
		assertThat(entrada.alteracoes().getFirst().antes()).isEqualTo(HOJE.plusDays(22).toString());
		assertThat(entrada.alteracoes().getFirst().depois()).isEqualTo(HOJE.plusYears(1).toString());

		// Data já passada vale (fica vencido); apagar não vale.
		int versao2 = JsonPath.read(aba(c.admin(), onibus).getContentAsString(), "$.linhas[3].versao");
		assertThat(editar(c.admin(), onibus,
				comLinha(edicao(c.admin(), onibus), linha(afericao, doc, versao2, HOJE.minusDays(5)))).getStatus())
			.isEqualTo(200);
		assertThat((Boolean) JsonPath.read(ficha(c.admin(), onibus).getContentAsString(),
				"$.situacaoDocumental.indisponivel")).isTrue();
		int versao3 = JsonPath.read(aba(c.admin(), onibus).getContentAsString(), "$.linhas[3].versao");
		MockHttpServletResponse apagar = editar(c.admin(), onibus,
				comLinha(edicao(c.admin(), onibus), linha(afericao, doc, versao3, null)));
		assertThat(apagar.getStatus()).isEqualTo(422);
		assertThat((String) JsonPath.read(apagar.getContentAsString(), "$.erros['documentos." + afericao + ".validade']"))
			.isEqualTo("Informe a validade. Um documento informado não volta a ficar sem data.");
	}

	@Test
	void ca11_substituirArquivo_guardaOAnterior_eArquivoSemValidadeNaoVale() throws Exception {
		Cenario c = cenario();
		UUID onibus = novoOnibus(c, "1003", "QOM3A20", null, null);
		UUID seguro = c.tipo("Seguro APP/RC");
		assertThat(editar(c.admin(), onibus,
				comLinha(edicao(c.admin(), onibus), linha(seguro, null, null, HOJE.plusYears(1))),
				pdf("arquivo." + seguro, "seguro-1003-a.pdf")).getStatus()).isEqualTo(200);
		String abaJson = aba(c.admin(), onibus).getContentAsString();
		UUID doc = UUID.fromString(JsonPath.read(abaJson, "$.linhas[1].documentoId"));
		int versao = JsonPath.read(abaJson, "$.linhas[1].versao");

		MockHttpServletResponse r = editar(c.admin(), onibus,
				comLinha(edicao(c.admin(), onibus), linha(seguro, doc, versao, HOJE.plusYears(1))),
				pdf("arquivo." + seguro, "seguro-1003-b.pdf"));
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
		assertThat((Integer) JsonPath.read(r.getContentAsString(), "$.mudancas")).isEqualTo(1);
		assertThat((String) JsonPath.read(aba(c.admin(), onibus).getContentAsString(), "$.linhas[1].arquivoNome"))
			.isEqualTo("seguro-1003-b.pdf");
		assertThat(historicoDo(c.empresa(), onibus).getFirst().detalhe()).containsEntry("arquivo", "substituido");
		EmpresaContexto.executarComo(c.empresa(), () -> transacao.executeWithoutResult(s -> assertThat(jdbc
			.sql("select arquivo_nome from movia.documento_arquivo_anterior where documento_id = ?")
			.param(doc)
			.query(String.class)
			.list()).containsExactly("seguro-1003-a.pdf")));

		UUID licenca = c.tipo("Licença de fretamento");
		MockHttpServletResponse semValidade = editar(c.admin(), onibus,
				comLinha(edicao(c.admin(), onibus), linha(licenca, null, null, null)), pdf("arquivo." + licenca, "x.pdf"));
		assertThat(semValidade.getStatus()).isEqualTo(422);
		assertThat((String) JsonPath.read(semValidade.getContentAsString(),
				"$.erros['documentos." + licenca + ".validade']")).isEqualTo("Informe a validade para anexar o arquivo.");
	}

	@Test
	void ca12_tudoOuNada_umDocumentoRecusadoNaoDeixaOOnibusMudar() throws Exception {
		Cenario c = cenario();
		UUID onibus = novoOnibus(c, "1009", "HDP0R23", "00000010090", "9MVSEED0000001009");
		int entradas = historicoDo(c.empresa(), onibus).size();
		Map<String, Object> d = edicao(c.admin(), onibus);
		d.put("kmAtual", 800_000);
		d.put("chassi", "9MVTESTE202500019");
		comLinha(d, linha(c.tipo("Seguro APP/RC"), null, null, LocalDate.of(1999, 12, 31)));
		MockHttpServletResponse r = editar(c.admin(), onibus, d, pdf("arquivo." + c.tipo("Seguro APP/RC"), "s.pdf"));
		assertThat(r.getStatus()).isEqualTo(422);

		String ficha = ficha(c.admin(), onibus).getContentAsString();
		assertThat((Object) JsonPath.read(ficha, "$.kmAtual")).isNull();
		assertThat((String) JsonPath.read(ficha, "$.chassiMascarado")).isEqualTo("9MV********001009");
		assertThat(historicoDo(c.empresa(), onibus)).hasSize(entradas);
		assertThat((Boolean) JsonPath.read(aba(c.admin(), onibus).getContentAsString(), "$.linhas[1].temArquivo"))
			.isFalse();
	}

	@Test
	void ca13_documentoRenovadoPorOutraPessoa_recusaTudo_eSemMudancaNaoGravaNada() throws Exception {
		Cenario c = cenario();
		UUID onibus = novoOnibus(c, "1003", "QOM3A20", null, null);
		UUID seguro = c.tipo("Seguro APP/RC");
		Map<String, Object> painelAberto = edicao(c.admin(), onibus);

		// Outro administrador informa o seguro pela aba depois que o painel abriu.
		ClienteDaApi segundo = entrarComo(c.empresa(), "administrador");
		MockMultipartHttpServletRequestBuilder aba = multipart("/api/onibus/" + onibus + "/documentos");
		aba.param("tipoId", seguro.toString());
		aba.param("validade", HOJE.plusYears(1).toString());
		aba.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, segundo.cookieDaSessao()));
		assertThat(mvc.perform(aba.with(csrf())).andReturn().getResponse().getStatus()).isEqualTo(200);

		painelAberto.put("kmAtual", 500_000);
		comLinha(painelAberto, linha(seguro, null, null, HOJE.plusYears(2)));
		MockHttpServletResponse r = editar(c.admin(), onibus, painelAberto);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.title")).isEqualTo(CONFLITO);
		assertThat((Object) JsonPath.read(ficha(c.admin(), onibus).getContentAsString(), "$.kmAtual")).isNull();

		int entradas = historicoDo(c.empresa(), onibus).size();
		String abaJson = aba(c.admin(), onibus).getContentAsString();
		Map<String, Object> igual = comLinha(edicao(c.admin(), onibus), linha(seguro,
				UUID.fromString(JsonPath.read(abaJson, "$.linhas[1].documentoId")),
				JsonPath.read(abaJson, "$.linhas[1].versao"), HOJE.plusYears(1)));
		MockHttpServletResponse semMudanca = editar(c.admin(), onibus, igual);
		assertThat((Integer) JsonPath.read(semMudanca.getContentAsString(), "$.mudancas")).isZero();
		assertThat(historicoDo(c.empresa(), onibus)).hasSize(entradas);
	}

	// ===== Permissões e isolamento =====

	@Test
	void ca17_soOAdministradorAltera() throws Exception {
		Cenario c = cenario();
		UUID onibus = novoOnibus(c, "1009", "HDP0R23", "00000010090", null);
		for (String perfil : List.of("diretor", "administrativo", "trafego", "manutencao")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			Map<String, Object> d = edicao(api, onibus);
			d.put("renavam", "00987654322");
			MockHttpServletResponse r = editar(api, onibus, d);
			assertThat(r.getStatus()).as(perfil).isEqualTo(403);
			assertThat(cadastrar(api, dados("1030", "ABC1D30")).getStatus()).as(perfil).isEqualTo(403);
		}
		assertThat((String) JsonPath.read(ficha(c.admin(), onibus).getContentAsString(), "$.renavamMascarado"))
			.isEqualTo("*******0090");
	}

	@Test
	void ca18_outraEmpresaRecebe404_semMudarNemRegistrar() throws Exception {
		Cenario a = cenario();
		Cenario b = cenario();
		UUID x = novoOnibus(a, "1009", "HDP0R23", "00000010090", "9MVSEED0000001009");
		int entradas = historicoDo(a.empresa(), x).size();
		Map<String, Object> d = dados("1009", "HDP0R23");
		d.put("versao", 0);
		d.put("renavam", "00987654322");
		assertThat(editar(b.admin(), x, d).getStatus()).isEqualTo(404);
		assertThat(mostrar(b.admin(), x, "renavam").getStatus()).isEqualTo(404);
		assertThat(mostrar(b.admin(), x, "chassi").getStatus()).isEqualTo(404);
		assertThat(historicoDo(a.empresa(), x)).hasSize(entradas);
		assertThat((String) JsonPath.read(ficha(a.admin(), x).getContentAsString(), "$.renavamMascarado"))
			.isEqualTo("*******0090");
	}

	@Test
	void tiposDoPainelNovo_soOsAtivosDeVeiculo_naOrdem() throws Exception {
		Cenario c = cenario();
		String json = mvc.perform(c.admin().comSessao(get("/api/onibus/tipos-de-documento")))
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$[*].tipo")).containsExactly("CRLV", "Seguro APP/RC",
				"Licença de fretamento", "Aferição do cronotacógrafo");
		assertThat(JsonPath.<List<Object>>read(json, "$[*].documentoId")).containsOnlyNulls();
	}

}
