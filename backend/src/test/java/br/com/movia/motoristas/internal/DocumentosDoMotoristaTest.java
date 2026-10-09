package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.Operacao;
import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;
import tools.jackson.databind.json.JsonMapper;

/** Documentos do motorista, laudo protegido e "Pode dirigir" (demanda 011b), com Postgres e MinIO reais. */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class DocumentosDoMotoristaTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final LocalDate HOJE = LocalDate.now(ZoneId.of("America/Sao_Paulo"));
	static final JsonMapper JSON = JsonMapper.builder().build();

	@Autowired
	MockMvc mvc;

	@Autowired
	Motoristas motoristas;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	HistoricoDeRegistros historico;

	@Autowired
	DocumentosDosDonos documentos;

	// ===== Cenário =====

	record Usuario(ClienteDaApi api, UUID id, String nome) {
	}

	/** Empresa com o catálogo padrão, um motorista e a admin. */
	record Cenario(UUID empresa, UUID motorista, Usuario admin) {

		UUID tipo(String nome) {
			return DocumentosDeTeste.idDoTipo(empresa, "motorista", nome);
		}

	}

	Cenario cenario() throws Exception {
		return cenario("Rogério Campos", cpfAleatorio());
	}

	Cenario cenario(String nome, String cpf) throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		DocumentosDeTeste.criarCatalogo(empresa);
		return new Cenario(empresa, criarMotorista(empresa, nome, cpf), entrarComo(empresa, "administrador"));
	}

	UUID criarMotorista(UUID empresa, String nome, String cpf) {
		String cnh = String.format("%011d", ThreadLocalRandom.current().nextLong(1, 99_999_999_999L));
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> motoristas
			.save(new Motorista(empresa, nome, cpf, "31988776655", cnh, "D", LocalDate.of(2024, 3, 1)))
			.getId()));
	}

	static String cpfAleatorio() {
		return String.format("%011d", ThreadLocalRandom.current().nextLong(1, 99_999_999_999L));
	}

	Usuario entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		String nome = "Usuário " + perfil;
		UUID usuario = BancoComoDono.criarUsuario(nome, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return new Usuario(api, usuario, nome);
	}

	// ===== Chamadas =====

	MockHttpServletResponse aba(ClienteDaApi api, UUID motorista) throws Exception {
		return mvc.perform(api.comSessao(get("/api/motoristas/" + motorista + "/documentos"))).andReturn().getResponse();
	}

	MockHttpServletResponse ficha(ClienteDaApi api, UUID motorista) throws Exception {
		return mvc.perform(api.comSessao(get("/api/motoristas/" + motorista))).andReturn().getResponse();
	}

	MockHttpServletResponse lista(ClienteDaApi api) throws Exception {
		return mvc.perform(api.comSessao(get("/api/motoristas"))).andReturn().getResponse();
	}

	MockHttpServletResponse historicoDaFicha(ClienteDaApi api, UUID motorista) throws Exception {
		return mvc.perform(api.comSessao(get("/api/motoristas/" + motorista + "/historico"))).andReturn().getResponse();
	}

	MockHttpServletResponse registrar(ClienteDaApi api, UUID motorista, UUID tipo, UUID atual, LocalDate validade,
			MockMultipartFile arquivo) throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart("/api/motoristas/" + motorista + "/documentos");
		req.param("tipoId", tipo.toString());
		if (atual != null) {
			req.param("documentoAtual", atual.toString());
		}
		if (validade != null) {
			req.param("validade", validade.toString());
		}
		if (arquivo != null) {
			req.file(arquivo);
		}
		if (api.cookieDaSessao() != null) {
			req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		}
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	MockHttpServletResponse abrir(ClienteDaApi api, UUID motorista, UUID documento) throws Exception {
		return mvc.perform(api.comSessao(get("/api/motoristas/" + motorista + "/documentos/" + documento + "/arquivo")))
			.andReturn()
			.getResponse();
	}

	/** Informa (sem documento atual) e devolve o id do documento criado. */
	UUID informar(Cenario c, String tipo, LocalDate validade, MockMultipartFile arquivo) throws Exception {
		MockHttpServletResponse r = registrar(c.admin().api(), c.motorista(), c.tipo(tipo), null, validade, arquivo);
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
		return UUID.fromString(JsonPath.read(r.getContentAsString(), "$.linha.documentoId"));
	}

	/** Os três documentos: CNH e curso em dia, exame toxicológico vencido ontem (o caso do Rogério Campos). */
	UUID comExameVencido(Cenario c) throws Exception {
		informar(c, "CNH", HOJE.plusYears(3), null);
		informar(c, "Curso de transporte coletivo", HOJE.plusYears(2), null);
		return informar(c, "Exame toxicológico", HOJE.minusDays(1), null);
	}

	List<HistoricoDeRegistros.Entrada> historicoDo(UUID empresa, UUID motorista) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("motorista", motorista, 0, 50).itens()));
	}

	long leiturasDo(UUID empresa, UUID documento) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> historico
			.consultar("documento", documento, 0, 50)
			.itens()
			.stream()
			.filter(e -> e.operacao() == Operacao.LEITURA)
			.count()));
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

	private static void executarComoDono(String sql) throws SQLException {
		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement()) {
			st.execute(sql);
		}
	}

	// ===== Aba e estado =====

	@Test
	void ca2_linhasNaOrdemDoCatalogo_todasComAberturaRegistrada() throws Exception {
		Cenario c = cenario();
		comExameVencido(c);
		String json = aba(c.admin().api(), c.motorista()).getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$.linhas[*].tipo")).containsExactly("CNH",
				"Curso de transporte coletivo", "Exame toxicológico");
		assertThat(JsonPath.<List<Boolean>>read(json, "$.linhas[*].aberturaRegistrada")).containsOnly(true);
		assertThat(JsonPath.<List<Boolean>>read(json, "$.linhas[*].obrigatorio")).containsOnly(true);
		assertThat(JsonPath.<List<String>>read(json, "$.linhas[*].situacao")).containsExactly("EM_DIA", "EM_DIA",
				"VENCIDO");
		assertThat((Integer) JsonPath.read(json, "$.linhas[2].diasParaVencer")).isEqualTo(-1);
	}

	@Test
	void ca4_fichaEListaTrazemONaoPodeDirigir_semNomeDeArquivo() throws Exception {
		Cenario c = cenario();
		comExameVencido(c);
		UUID helio = criarMotorista(c.empresa(), "Hélio Correia", cpfAleatorio());
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor").api();

		String ficha = ficha(diretor, c.motorista()).getContentAsString();
		assertThat((Boolean) JsonPath.read(ficha, "$.situacaoDocumental.indisponivel")).isTrue();
		assertThat((String) JsonPath.read(ficha, "$.situacaoDocumental.vencidos[0].tipo")).isEqualTo("Exame toxicológico");
		assertThat((String) JsonPath.read(ficha, "$.situacaoDocumental.vencidos[0].validade"))
			.isEqualTo(HOJE.minusDays(1).toString());

		String lista = lista(diretor).getContentAsString();
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[?(@.id == '" + c.motorista() + "')].situacaoDocumental.indisponivel"))
			.containsExactly(true);
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[?(@.id == '" + helio + "')].situacaoDocumental.indisponivel"))
			.containsExactly(false);
	}

	@Test
	void ca5_semDocumentos_podeDirigirComOsTresSemData() throws Exception {
		Cenario c = cenario("Lívia Moreira", "12345678909");
		String aba = aba(c.admin().api(), c.motorista()).getContentAsString();
		assertThat(JsonPath.<List<String>>read(aba, "$.linhas[*].situacao")).containsOnly("SEM_DATA").hasSize(3);
		assertThat((Boolean) JsonPath.read(aba, "$.situacao.indisponivel")).isFalse();
		assertThat(JsonPath.<List<String>>read(aba, "$.situacao.semData")).containsExactly("CNH",
				"Curso de transporte coletivo", "Exame toxicológico");
	}

	@Test
	void ca6_estadoCalculadoPelaData_semGravarNada_eNaoEditavel() throws Exception {
		Cenario c = cenario("Sabrina Silva", cpfAleatorio());
		LocalDate validade = HOJE.plusDays(14);
		informar(c, "CNH", validade, null);
		int entradas = historicoDo(c.empresa(), c.motorista()).size();

		assertThat(EmpresaContexto.executarComo(c.empresa(),
				() -> documentos.situacao(DonoTipo.MOTORISTA, c.motorista(), validade).indisponivel())).isFalse();
		assertThat(EmpresaContexto.executarComo(c.empresa(),
				() -> documentos.situacao(DonoTipo.MOTORISTA, c.motorista(), validade.plusDays(1)).indisponivel()))
			.isTrue();
		assertThat(historicoDo(c.empresa(), c.motorista())).hasSize(entradas);

		// Um campo de estado no corpo da edição da 013b não muda nada.
		String fichaJson = ficha(c.admin().api(), c.motorista()).getContentAsString();
		Map<String, Object> edicao = new HashMap<>(Map.<String, Object>of("versao", JsonPath.<Integer>read(fichaJson, "$.versao"), "nome",
				"Sabrina Silva", "telefone", "31988776655", "cnhCategoria", "D", "admissao", "2024-03-01"));
		edicao.put("estado", "nao_pode_dirigir");
		edicao.put("situacaoDocumental", Map.of("indisponivel", true));
		mvc.perform(c.admin().api().comSessao(put("/api/motoristas/" + c.motorista())).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(JSON.writeValueAsString(edicao)));
		assertThat((Boolean) JsonPath.read(ficha(c.admin().api(), c.motorista()).getContentAsString(),
				"$.situacaoDocumental.indisponivel")).isFalse();
	}

	@Test
	void ca8_motoristaDesativadoNaoInformaNemRenova() throws Exception {
		Cenario c = cenario();
		UUID exame = comExameVencido(c);
		mvc.perform(c.admin().api().comSessao(post("/api/motoristas/" + c.motorista() + "/desativar")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"motivo\":\"outros\"}"));

		MockHttpServletResponse r = registrar(c.admin().api(), c.motorista(), c.tipo("Exame toxicológico"), exame,
				HOJE.plusYears(2), null);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.title"))
			.isEqualTo("Cadastro desativado não pode ser editado. Reative antes.");
		// A aba continua visível, com o exame vencido.
		assertThat(JsonPath.<List<String>>read(aba(c.admin().api(), c.motorista()).getContentAsString(),
				"$.linhas[*].situacao")).contains("VENCIDO");
	}

	// ===== Informar e renovar =====

	@Test
	void ca9_renovarOExameComLaudo_voltaAPoderDirigir_eOLaudoNaoApareceEmLugarNenhum(CapturedOutput saida)
			throws Exception {
		Cenario c = cenario();
		UUID vencido = comExameVencido(c);
		LocalDate nova = HOJE.plusYears(2);

		MockHttpServletResponse r = registrar(c.admin().api(), c.motorista(), c.tipo("Exame toxicológico"), vencido,
				nova, pdf("laudo-rogerio.pdf"));
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
		String json = r.getContentAsString();
		assertThat((Boolean) JsonPath.read(json, "$.renovacao")).isTrue();
		assertThat((Boolean) JsonPath.read(json, "$.situacao.indisponivel")).isFalse();
		assertThat((Boolean) JsonPath.read(json, "$.linha.temArquivo")).isTrue();
		assertThat((Object) JsonPath.read(json, "$.linha.arquivoNome")).isNull();
		assertThat(json).doesNotContain("laudo-rogerio");

		HistoricoDeRegistros.Entrada entrada = historicoDo(c.empresa(), c.motorista()).getFirst();
		assertThat(entrada.detalhe()).containsEntry("documento", "Exame toxicológico");
		assertThat(entrada.alteracoes()).extracting(HistoricoDeRegistros.Alteracao::campo)
			.containsExactly("validade", "arquivo");
		assertThat(entrada.alteracoes().get(1).sensivel()).isTrue();
		assertThat(entrada.alteracoes().toString()).doesNotContain("laudo-rogerio");

		EmpresaContexto.executarComo(c.empresa(), () -> transacao.executeWithoutResult(s -> assertThat(jdbc
			.sql("select count(*) from movia.documento where id = ? and not atual and substituido_em is not null")
			.param(vencido)
			.query(Long.class)
			.single()).isEqualTo(1)));

		String historicoJson = historicoDaFicha(c.admin().api(), c.motorista()).getContentAsString();
		assertThat((String) JsonPath.read(historicoJson, "$.itens[0].detalhe.documento")).isEqualTo("Exame toxicológico");
		for (String resposta : List.of(historicoJson, lista(c.admin().api()).getContentAsString(),
				ficha(c.admin().api(), c.motorista()).getContentAsString(),
				aba(c.admin().api(), c.motorista()).getContentAsString())) {
			assertThat(resposta).doesNotContain("laudo-rogerio");
		}
		assertThat(saida.getAll()).as("log da aplicação").doesNotContain("laudo-rogerio");
	}

	@Test
	void ca10_renovarACnhComFoto() throws Exception {
		Cenario c = cenario("Sabrina Silva", cpfAleatorio());
		UUID cnh = informar(c, "CNH", HOJE.plusDays(14), null);
		MockHttpServletResponse r = registrar(c.admin().api(), c.motorista(), c.tipo("CNH"), cnh, HOJE.plusYears(5),
				jpg("cnh-sabrina.jpg"));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.linha.situacao")).isEqualTo("EM_DIA");
		assertThat(r.getContentAsString()).doesNotContain("cnh-sabrina");
	}

	@Test
	void ca11_informarComDataPassada_naoPodeDirigir() throws Exception {
		Cenario c = cenario("Lívia Moreira", "12345678909");
		MockHttpServletResponse r = registrar(c.admin().api(), c.motorista(), c.tipo("CNH"), null, HOJE.minusDays(5),
				null);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((Boolean) JsonPath.read(r.getContentAsString(), "$.renovacao")).isFalse();
		assertThat((Boolean) JsonPath.read(r.getContentAsString(), "$.situacao.indisponivel")).isTrue();
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.situacao.vencidos[0].tipo")).isEqualTo("CNH");
	}

	// ===== Laudo protegido =====

	@Test
	void ca12_ca14_abrirOLaudoRegistraCadaLeitura_semONomeNoCabecalho() throws Exception {
		Cenario c = cenario();
		UUID vencido = comExameVencido(c);
		MockHttpServletResponse renovado = registrar(c.admin().api(), c.motorista(), c.tipo("Exame toxicológico"),
				vencido, HOJE.plusYears(2), pdf("laudo-rogerio.pdf"));
		UUID laudo = UUID.fromString(JsonPath.read(renovado.getContentAsString(), "$.linha.documentoId"));
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor").api();
		ClienteDaApi trafego = entrarComo(c.empresa(), "trafego").api();

		MockHttpServletResponse r = abrir(diretor, c.motorista(), laudo);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(r.getContentType()).isEqualTo("application/pdf");
		assertThat(r.getHeader("Cache-Control")).contains("no-store");
		assertThat(r.getHeader("Content-Disposition")).contains("documento.pdf").doesNotContain("laudo-rogerio");
		assertThat(abrir(diretor, c.motorista(), laudo).getStatus()).isEqualTo(200);
		assertThat(abrir(trafego, c.motorista(), laudo).getStatus()).isEqualTo(200);
		assertThat(leiturasDo(c.empresa(), laudo)).isEqualTo(3);

		String historicoJson = historicoDaFicha(diretor, c.motorista()).getContentAsString();
		assertThat(JsonPath.<List<String>>read(historicoJson, "$.itens[*].operacao")).doesNotContain("leitura");

		String chave = EmpresaContexto.executarComo(c.empresa(), () -> transacao.execute(s -> jdbc
			.sql("select arquivo_chave from movia.documento where id = ?")
			.param(laudo)
			.query(String.class)
			.single()));
		assertThat(chave).startsWith(c.empresa() + "/").doesNotContain("laudo", "Rogério", "Rogerio");
	}

	@Test
	void ca13_seALeituraNaoGrava_oLaudoNaoSai() throws Exception {
		Cenario c = cenario();
		UUID laudo = informar(c, "Exame toxicológico", HOJE.plusYears(2), pdf("laudo.pdf"));
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor").api();

		executarComoDono("revoke insert on movia.historico from movia_app");
		Throwable erro;
		try {
			erro = org.assertj.core.api.Assertions.catchThrowable(() -> abrir(diretor, c.motorista(), laudo));
		}
		finally {
			executarComoDono("grant insert on movia.historico to movia_app");
		}
		assertThat(erro).isNotNull();
		assertThat(leiturasDo(c.empresa(), laudo)).isZero();
	}

	// ===== Permissões e isolamento =====

	@Test
	void ca15_soOAdministradorInforma_manutencaoClienteEMotoristaNemVeem() throws Exception {
		Cenario c = cenario();
		UUID laudo = informar(c, "Exame toxicológico", HOJE.plusYears(2), pdf("laudo.pdf"));

		for (String perfil : List.of("diretor", "administrativo", "trafego")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil).api();
			assertThat(aba(api, c.motorista()).getStatus()).as(perfil).isEqualTo(200);
			MockHttpServletResponse r = registrar(api, c.motorista(), c.tipo("CNH"), null, HOJE.plusYears(1), null);
			assertThat(r.getStatus()).as(perfil).isEqualTo(403);
			assertThat(r.getContentAsString()).contains("\"title\"");
		}
		// Nada mudou: a CNH continua sem data.
		assertThat((String) JsonPath.read(aba(c.admin().api(), c.motorista()).getContentAsString(),
				"$.linhas[0].situacao")).isEqualTo("SEM_DATA");

		for (String perfil : List.of("manutencao", "cliente", "motorista")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil).api();
			assertThat(aba(api, c.motorista()).getStatus()).as(perfil).isEqualTo(403);
			assertThat(abrir(api, c.motorista(), laudo).getStatus()).as(perfil).isEqualTo(403);
		}
		assertThat(leiturasDo(c.empresa(), laudo)).isZero();
	}

	@Test
	void ca16_outraEmpresaRecebe404_eMesmoCpfEmDuasEmpresasNaoSeMistura() throws Exception {
		Cenario a = cenario("Rogério Campos", "12345678909");
		Cenario b = cenario("Rogério Campos", "12345678909");
		UUID laudoA = informar(a, "Exame toxicológico", HOJE.plusYears(2), pdf("laudo-a.pdf"));
		UUID laudoB = informar(b, "Exame toxicológico", HOJE.plusYears(3), jpg("laudo-b.jpg"));
		int entradasA = historicoDo(a.empresa(), a.motorista()).size();

		ClienteDaApi adminB = b.admin().api();
		assertThat(aba(adminB, a.motorista()).getStatus()).isEqualTo(404);
		assertThat(abrir(adminB, a.motorista(), laudoA).getStatus()).isEqualTo(404);
		assertThat(abrir(adminB, b.motorista(), laudoA).getStatus()).isEqualTo(404);
		assertThat(registrar(adminB, a.motorista(), b.tipo("CNH"), null, HOJE.plusYears(1), null).getStatus())
			.isEqualTo(404);
		assertThat(registrar(adminB, a.motorista(), b.tipo("Exame toxicológico"), laudoA, HOJE.plusYears(4), null)
			.getStatus()).isEqualTo(404);
		assertThat(historicoDo(a.empresa(), a.motorista())).hasSize(entradasA);
		assertThat(leiturasDo(a.empresa(), laudoA)).isZero();

		assertThat(abrir(a.admin().api(), a.motorista(), laudoA).getContentType()).isEqualTo("application/pdf");
		assertThat(abrir(adminB, b.motorista(), laudoB).getContentType()).isEqualTo("image/jpeg");
		assertThat((String) JsonPath.read(aba(adminB, b.motorista()).getContentAsString(), "$.linhas[2].validade"))
			.isEqualTo(HOJE.plusYears(3).toString());
	}

	// ===== Consulta pública =====

	@Test
	void ca17_situacaoDocumentalPorData_paraMotoristaEVeiculo_eFalhaFechadaEmOutraEmpresa() throws Exception {
		Cenario c = cenario();
		LocalDate venceu = HOJE.minusDays(1);
		comExameVencido(c);
		DocumentosDosDonos.SituacaoDocumental antes = EmpresaContexto.executarComo(c.empresa(),
				() -> documentos.situacao(DonoTipo.MOTORISTA, c.motorista(), venceu));
		DocumentosDosDonos.SituacaoDocumental depois = EmpresaContexto.executarComo(c.empresa(),
				() -> documentos.situacao(DonoTipo.MOTORISTA, c.motorista(), venceu.plusDays(1)));
		assertThat(antes.indisponivel()).isFalse();
		assertThat(depois.indisponivel()).isTrue();
		assertThat(depois.vencidos()).extracting(DocumentosDosDonos.Vencido::tipo).containsExactly("Exame toxicológico");
		assertThat(depois.vencidos()).extracting(DocumentosDosDonos.Vencido::validade).containsExactly(venceu);

		// Veículo, pela mesma consulta: um ônibus cadastrado pela API com a licença vencendo hoje.
		String onibusJson = mvc.perform(c.admin().api().comSessao(post("/api/onibus")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(JSON.writeValueAsString(Map.of("prefixo", "1011", "placa", "PFG9J23", "tipo", "onibus", "modelo",
					"Mercedes-Benz OF-1721", "ano", 2018, "lugares", 46, "arCondicionado", true, "acessibilidade",
					false))))
			.andReturn()
			.getResponse()
			.getContentAsString();
		UUID onibus = UUID.fromString(JsonPath.read(onibusJson, "$.id"));
		MockMultipartHttpServletRequestBuilder req = multipart("/api/onibus/" + onibus + "/documentos");
		req.param("tipoId", DocumentosDeTeste.idDoTipo(c.empresa(), "veiculo", "Licença de fretamento").toString());
		req.param("validade", HOJE.toString());
		req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, c.admin().api().cookieDaSessao()));
		assertThat(mvc.perform(req.with(csrf())).andReturn().getResponse().getStatus()).isEqualTo(200);
		assertThat(EmpresaContexto.executarComo(c.empresa(),
				() -> documentos.situacao(DonoTipo.VEICULO, onibus, HOJE).indisponivel())).isFalse();
		assertThat(EmpresaContexto.executarComo(c.empresa(),
				() -> documentos.situacao(DonoTipo.VEICULO, onibus, HOJE.plusDays(1)).vencidos()))
			.extracting(DocumentosDosDonos.Vencido::tipo)
			.containsExactly("Licença de fretamento");

		// No contexto de outra empresa, nada do motorista aparece.
		UUID outra = BancoComoDono.criarEmpresa(true);
		DocumentosDosDonos.SituacaoDocumental deFora = EmpresaContexto.executarComo(outra,
				() -> documentos.situacao(DonoTipo.MOTORISTA, c.motorista(), venceu.plusDays(1)));
		assertThat(deFora.indisponivel()).isFalse();
		assertThat(deFora.vencidos()).isEmpty();
	}

}
