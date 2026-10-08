package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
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
import br.com.movia.teste.ArmazenamentoDeTeste;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;
import tools.jackson.databind.json.JsonMapper;

/** Documentos do ônibus, anexo e "Parado (documento)" (demanda 011a), com Postgres e MinIO reais. */
@AutoConfigureMockMvc
class DocumentosDoOnibusTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final DateTimeFormatter BR = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	static final LocalDate HOJE = LocalDate.now(ZoneId.of("America/Sao_Paulo"));

	@Autowired
	MockMvc mvc;

	@Autowired
	Veiculos veiculos;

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

	/** Empresa com o catálogo padrão e um ônibus. */
	record Cenario(UUID empresa, UUID onibus, Usuario admin) {

		UUID tipo(String nome) {
			return DocumentosDeTeste.idDoTipo(empresa, "veiculo", nome);
		}

	}

	Cenario cenario() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		DocumentosDeTeste.criarCatalogo(empresa);
		return new Cenario(empresa, criarOnibus(empresa, "1011", "PFG9J23"), entrarComo(empresa, "administrador"));
	}

	UUID criarOnibus(UUID empresa, String prefixo, String placa) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> veiculos
			.save(new Veiculo(empresa, prefixo, placa, "onibus", "Mercedes-Benz OF-1721", "Caio Apache Vip", 2018, 46,
					721_312, true, false))
			.getId()));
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

	MockHttpServletResponse aba(ClienteDaApi api, UUID onibus) throws Exception {
		return mvc.perform(api.comSessao(get("/api/onibus/" + onibus + "/documentos"))).andReturn().getResponse();
	}

	MockHttpServletResponse ficha(ClienteDaApi api, UUID onibus) throws Exception {
		return mvc.perform(api.comSessao(get("/api/onibus/" + onibus))).andReturn().getResponse();
	}

	MockHttpServletResponse registrar(ClienteDaApi api, UUID onibus, UUID tipo, UUID atual, LocalDate validade,
			MockMultipartFile arquivo, String... extras) throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart("/api/onibus/" + onibus + "/documentos");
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
		for (int i = 0; i < extras.length; i += 2) {
			req.param(extras[i], extras[i + 1]);
		}
		if (api.cookieDaSessao() != null) {
			req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		}
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	MockHttpServletResponse abrir(ClienteDaApi api, UUID onibus, UUID documento) throws Exception {
		return mvc.perform(api.comSessao(get("/api/onibus/" + onibus + "/documentos/" + documento + "/arquivo")))
			.andReturn()
			.getResponse();
	}

	/** Informa (sem documento atual) e devolve o id do documento criado. */
	UUID informar(Cenario c, String tipo, LocalDate validade, MockMultipartFile arquivo) throws Exception {
		MockHttpServletResponse r = registrar(c.admin().api(), c.onibus(), c.tipo(tipo), null, validade, arquivo);
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
		return UUID.fromString(JsonPath.read(r.getContentAsString(), "$.linha.documentoId"));
	}

	List<HistoricoDeRegistros.Entrada> historicoDo(UUID empresa, UUID onibus) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("onibus", onibus, 0, 50).itens()));
	}

	long leiturasDo(UUID empresa, UUID documento) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> historico
			.consultar("documento", documento, 0, 50)
			.itens()
			.stream()
			.filter(e -> e.operacao() == Operacao.LEITURA)
			.count()));
	}

	static MockMultipartFile pdf(String nome, int tamanho) {
		byte[] c = new byte[tamanho];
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

	static String erro(MockHttpServletResponse r, String campo) throws Exception {
		return JsonPath.read(r.getContentAsString(), "$.erros." + campo);
	}

	// ===== Configuração =====

	@Test
	void ca1_catalogoPadraoEFaixasCoerentes() throws Exception {
		Cenario c = cenario();
		String json = aba(c.admin().api(), c.onibus()).getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$.linhas[*].tipo")).containsExactly("CRLV", "Seguro APP/RC",
				"Licença de fretamento", "Aferição do cronotacógrafo");
		assertThat(JsonPath.<List<Boolean>>read(json, "$.linhas[*].obrigatorio")).containsOnly(true);
		assertThat(JsonPath.<List<Boolean>>read(json, "$.linhas[*].aberturaRegistrada")).containsExactly(true, false,
				false, false);
		EmpresaContexto.executarComo(c.empresa(), () -> transacao.executeWithoutResult(s -> {
			assertThat(jdbc.sql("select count(*) from movia.tipo_documento where dono_tipo = 'motorista'")
				.query(Long.class)
				.single()).isEqualTo(3);
			assertThat(jdbc.sql("select critico_dias || '/' || atencao_dias from movia.faixa_severidade")
				.query(String.class)
				.single()).isEqualTo("15/30");
		}));
		assertThatThrownBy(() -> DocumentosDeTeste.definirFaixas(c.empresa(), 30, 15))
			.rootCause()
			.hasMessageContaining("faixa_severidade_coerente");
	}

	@Test
	void ca2_cadaEmpresaComSuasFaixasETipos_semCodigoFixo() throws Exception {
		Cenario c = cenario();
		DocumentosDeTeste.definirFaixas(c.empresa(), 7, 20);
		DocumentosDeTeste.desativarTipo(c.empresa(), "Aferição do cronotacógrafo");
		UUID vistoria = DocumentosDeTeste.criarTipo(c.empresa(), "Vistoria do cliente", "veiculo", false, false, 5);
		informar(c, "Seguro APP/RC", HOJE.plusDays(10), null);
		registrar(c.admin().api(), c.onibus(), vistoria, null, HOJE.minusDays(3), null);

		String json = aba(c.admin().api(), c.onibus()).getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$.linhas[*].tipo")).containsExactly("CRLV", "Seguro APP/RC",
				"Licença de fretamento", "Vistoria do cliente");
		assertThat((String) JsonPath.read(json, "$.linhas[1].situacao")).isEqualTo("ATENCAO");
		assertThat((String) JsonPath.read(json, "$.linhas[3].situacao")).isEqualTo("VENCIDO");
		assertThat((Boolean) JsonPath.read(json, "$.linhas[3].obrigatorio")).isFalse();
		assertThat((Boolean) JsonPath.read(json, "$.situacao.indisponivel")).isFalse();
	}

	// ===== Aba e situação =====

	@Test
	void ca5_ca9_linhasNaOrdemComSituacaoEDias_eOParadoPelaLicencaVencida() throws Exception {
		Cenario c = cenario();
		informar(c, "CRLV", HOJE.plusMonths(6), null);
		informar(c, "Seguro APP/RC", HOJE.plusDays(9), null);
		informar(c, "Licença de fretamento", HOJE.minusDays(6), null);
		informar(c, "Aferição do cronotacógrafo", HOJE.plusDays(22), null);

		String json = aba(c.admin().api(), c.onibus()).getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$.linhas[*].situacao")).containsExactly("EM_DIA", "CRITICO",
				"VENCIDO", "ATENCAO");
		assertThat(JsonPath.<List<Integer>>read(json, "$.linhas[*].diasParaVencer").subList(1, 4))
			.containsExactly(9, -6, 22);
		assertThat(JsonPath.<List<Boolean>>read(json, "$.linhas[*].temArquivo")).containsOnly(false);

		String fichaJson = ficha(c.admin().api(), c.onibus()).getContentAsString();
		assertThat((Boolean) JsonPath.read(fichaJson, "$.situacaoDocumental.indisponivel")).isTrue();
		assertThat((String) JsonPath.read(fichaJson, "$.situacaoDocumental.vencidos[0].tipo"))
			.isEqualTo("Licença de fretamento");
		assertThat((String) JsonPath.read(fichaJson, "$.situacaoDocumental.vencidos[0].validade"))
			.isEqualTo(HOJE.minusDays(6).toString());
	}

	@Test
	void ca7_onibusSemDocumentosFicaNaFrotaComOsObrigatoriosSemData() throws Exception {
		Cenario c = cenario();
		String json = aba(c.admin().api(), c.onibus()).getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$.linhas[*].situacao")).containsOnly("SEM_DATA");
		assertThat((Boolean) JsonPath.read(json, "$.situacao.indisponivel")).isFalse();
		assertThat(JsonPath.<List<String>>read(json, "$.situacao.semData")).containsExactly("CRLV", "Seguro APP/RC",
				"Licença de fretamento", "Aferição do cronotacógrafo");
	}

	@Test
	void ca10_situacaoCalculadaPelaData_semGravarNada_eNaoEditavel() throws Exception {
		Cenario c = cenario();
		LocalDate validade = HOJE.plusDays(9);
		informar(c, "Seguro APP/RC", validade, null);
		int entradas = historicoDo(c.empresa(), c.onibus()).size();

		DocumentosDosDonos.SituacaoDocumental noDia = EmpresaContexto.executarComo(c.empresa(),
				() -> documentos.situacao(DonoTipo.VEICULO, c.onibus(), validade));
		DocumentosDosDonos.SituacaoDocumental noDiaSeguinte = EmpresaContexto.executarComo(c.empresa(),
				() -> documentos.situacao(DonoTipo.VEICULO, c.onibus(), validade.plusDays(1)));
		assertThat(noDia.indisponivel()).isFalse();
		assertThat(noDiaSeguinte.indisponivel()).isTrue();
		assertThat(historicoDo(c.empresa(), c.onibus())).hasSize(entradas);

		// Um campo "situacao" no corpo da edição da 006 não muda nada.
		String fichaJson = ficha(c.admin().api(), c.onibus()).getContentAsString();
		Map<String, Object> edicao = new java.util.HashMap<>(Map.of("versao", JsonPath.read(fichaJson, "$.versao"),
				"prefixo", "1011", "placa", "PFG9J23", "tipo", "onibus", "modelo", "Mercedes-Benz OF-1721", "ano", 2018,
				"lugares", 46, "arCondicionado", true, "acessibilidade", false));
		edicao.put("situacaoDocumental", Map.of("indisponivel", true));
		mvc.perform(c.admin().api().comSessao(put("/api/onibus/" + c.onibus())).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(JsonMapper.builder().build().writeValueAsString(edicao)));
		assertThat((Boolean) JsonPath.read(ficha(c.admin().api(), c.onibus()).getContentAsString(),
				"$.situacaoDocumental.indisponivel")).isFalse();
	}

	@Test
	void ca11_listaTrazASituacaoDocumentalDeCadaOnibus() throws Exception {
		Cenario c = cenario();
		UUID outro = criarOnibus(c.empresa(), "1009", "HDP0R23");
		informar(c, "Licença de fretamento", HOJE.minusDays(6), null);

		String json = mvc.perform(c.admin().api().comSessao(get("/api/onibus"))).andReturn().getResponse()
			.getContentAsString();
		assertThat(JsonPath.<List<Boolean>>read(json, "$[?(@.prefixo == '1011')].situacaoDocumental.indisponivel"))
			.containsExactly(true);
		assertThat(JsonPath.<List<Boolean>>read(json, "$[?(@.id == '" + outro + "')].situacaoDocumental.indisponivel"))
			.containsExactly(false);
	}

	@Test
	void ca12_onibusDesativadoNaoInformaNemRenova() throws Exception {
		Cenario c = cenario();
		informar(c, "Licença de fretamento", HOJE.minusDays(6), null);
		mvc.perform(c.admin().api().comSessao(post("/api/onibus/" + c.onibus() + "/desativar")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"motivo\": \"sucata\"}"));

		MockHttpServletResponse r = registrar(c.admin().api(), c.onibus(), c.tipo("CRLV"), null, HOJE.plusYears(1),
				null);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.title"))
			.isEqualTo("Ônibus desativado não pode ser editado. Reative antes.");
		assertThat(aba(c.admin().api(), c.onibus()).getStatus()).isEqualTo(200);
	}

	// ===== Informar e renovar =====

	@Test
	void ca13_renovarComArquivo_substituiOAnterior_eVaiParaOHistorico() throws Exception {
		Cenario c = cenario();
		UUID antigo = informar(c, "Licença de fretamento", HOJE.minusDays(6), null);

		MockHttpServletResponse r = registrar(c.admin().api(), c.onibus(), c.tipo("Licença de fretamento"), antigo,
				HOJE.plusYears(1), pdf("licenca-1011.pdf", 300 * 1024));
		assertThat(r.getStatus()).isEqualTo(200);
		String json = r.getContentAsString();
		assertThat((Boolean) JsonPath.read(json, "$.renovacao")).isTrue();
		assertThat((String) JsonPath.read(json, "$.linha.situacao")).isEqualTo("EM_DIA");
		assertThat((String) JsonPath.read(json, "$.linha.arquivoNome")).isEqualTo("licenca-1011.pdf");
		assertThat((Boolean) JsonPath.read(json, "$.situacao.indisponivel")).isFalse();

		HistoricoDeRegistros.Entrada topo = historicoDo(c.empresa(), c.onibus()).getFirst();
		assertThat(topo.autorNome()).isEqualTo(c.admin().nome());
		assertThat(topo.detalhe()).containsEntry("documento", "Licença de fretamento");
		assertThat(topo.alteracoes()).containsExactly(
				new HistoricoDeRegistros.Alteracao("validade", HOJE.minusDays(6).toString(),
						HOJE.plusYears(1).toString(), false),
				new HistoricoDeRegistros.Alteracao("arquivo", null, "licenca-1011.pdf", false));
		EmpresaContexto.executarComo(c.empresa(), () -> transacao.executeWithoutResult(s -> assertThat(jdbc
			.sql("select atual from movia.documento where id = ?")
			.param(antigo)
			.query(Boolean.class)
			.single()).isFalse()));
	}

	@Test
	void ca14_renovarSemArquivo() throws Exception {
		Cenario c = cenario();
		UUID antigo = informar(c, "Seguro APP/RC", HOJE.plusDays(9), null);

		MockHttpServletResponse r = registrar(c.admin().api(), c.onibus(), c.tipo("Seguro APP/RC"), antigo,
				HOJE.plusYears(1), null);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((Boolean) JsonPath.read(r.getContentAsString(), "$.linha.temArquivo")).isFalse();
		assertThat(historicoDo(c.empresa(), c.onibus()).getFirst().alteracoes())
			.extracting(HistoricoDeRegistros.Alteracao::campo)
			.containsExactly("validade");
	}

	@Test
	void ca15_informarCrlvProtegido_semONomeDoArquivoNaTelaNemNoHistorico() throws Exception {
		Cenario c = cenario();
		MockHttpServletResponse r = registrar(c.admin().api(), c.onibus(), c.tipo("CRLV"), null, HOJE.plusMonths(5),
				jpg("crlv-1019.jpg"));
		assertThat(r.getStatus()).isEqualTo(200);
		String json = r.getContentAsString();
		assertThat((Boolean) JsonPath.read(json, "$.renovacao")).isFalse();
		assertThat((Boolean) JsonPath.read(json, "$.linha.temArquivo")).isTrue();
		assertThat((Object) JsonPath.read(json, "$.linha.arquivoNome")).isNull();
		assertThat(aba(c.admin().api(), c.onibus()).getContentAsString()).doesNotContain("crlv-1019.jpg");

		HistoricoDeRegistros.Entrada topo = historicoDo(c.empresa(), c.onibus()).getFirst();
		assertThat(topo.alteracoes()).containsExactly(
				new HistoricoDeRegistros.Alteracao("validade", null, HOJE.plusMonths(5).toString(), false),
				new HistoricoDeRegistros.Alteracao("arquivo", null, null, true));
		String bruto = EmpresaContexto.executarComo(c.empresa(), () -> transacao.execute(s -> jdbc
			.sql("select string_agg(alteracoes::text || coalesce(detalhe::text, ''), '') from movia.historico where registro_id = ?")
			.param(c.onibus())
			.query(String.class)
			.single()));
		assertThat(bruto).doesNotContain("crlv-1019");

		// Informar com data já passada deixa o ônibus parado (o aviso é da tela).
		MockHttpServletResponse passada = registrar(c.admin().api(), c.onibus(), c.tipo("Licença de fretamento"), null,
				HOJE.minusDays(5), null);
		assertThat((Boolean) JsonPath.read(passada.getContentAsString(), "$.situacao.indisponivel")).isTrue();
	}

	@Test
	void ca16_validadeComAsMensagensDaTela() throws Exception {
		Cenario c = cenario();
		LocalDate atual = HOJE.plusMonths(6);
		UUID crlv = informar(c, "CRLV", atual, null);

		Map<LocalDate, String> casos = Map.of(
				HOJE, "A nova validade precisa ser depois de hoje (" + BR.format(HOJE) + ").",
				atual.minusDays(1), "A nova validade precisa ser depois da validade atual (" + BR.format(atual) + ").",
				HOJE.plusYears(10).plusDays(1), "A validade pode ser no máximo " + BR.format(HOJE.plusYears(10)) + ".");
		for (var caso : casos.entrySet()) {
			MockHttpServletResponse r = registrar(c.admin().api(), c.onibus(), c.tipo("CRLV"), crlv, caso.getKey(), null);
			assertThat(r.getStatus()).as(caso.getKey().toString()).isEqualTo(422);
			assertThat(erro(r, "validade")).isEqualTo(caso.getValue());
		}
		MockHttpServletResponse invalida = registrar(c.admin().api(), c.onibus(), c.tipo("CRLV"), crlv, null, null,
				"validade", "2027-02-31");
		assertThat(erro(invalida, "validade")).isEqualTo("Informe uma data válida (dd/mm/aaaa)");
		assertThat((String) JsonPath.read(aba(c.admin().api(), c.onibus()).getContentAsString(),
				"$.linhas[0].validade")).isEqualTo(atual.toString());
	}

	@Test
	void ca17_soPdfJpgOuPngAte10Mb_conferidosPeloConteudo() throws Exception {
		Cenario c = cenario();
		MockMultipartFile planilha = new MockMultipartFile("arquivo", "planilha.xlsx",
				"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", new byte[] { 0x50, 0x4B, 3, 4 });
		MockMultipartFile falso = new MockMultipartFile("arquivo", "falso.pdf", "application/pdf",
				"isto é só texto".getBytes(StandardCharsets.UTF_8));
		for (MockMultipartFile arquivo : List.of(planilha, falso)) {
			MockHttpServletResponse r = registrar(c.admin().api(), c.onibus(), c.tipo("Seguro APP/RC"), null,
					HOJE.plusYears(1), arquivo);
			assertThat(r.getStatus()).isEqualTo(422);
			assertThat(erro(r, "arquivo")).isEqualTo("Envie um PDF ou uma foto (JPG ou PNG).");
		}
		MockHttpServletResponse grande = registrar(c.admin().api(), c.onibus(), c.tipo("Seguro APP/RC"), null,
				HOJE.plusYears(1), pdf("grande.pdf", 11 * 1024 * 1024));
		assertThat(grande.getStatus()).isEqualTo(422);
		assertThat(erro(grande, "arquivo")).isEqualTo("O arquivo passa de 10 MB. Envie um arquivo menor.");
		assertThat(JsonPath.<List<String>>read(aba(c.admin().api(), c.onibus()).getContentAsString(),
				"$.linhas[*].situacao")).containsOnly("SEM_DATA");
		EmpresaContexto.executarComo(c.empresa(), () -> transacao.executeWithoutResult(s -> assertThat(
				jdbc.sql("select count(*) from movia.documento").query(Long.class).single()).isZero()));
	}

	@Test
	void ca19_renovacaoSimultanea_oSegundoRecebe409() throws Exception {
		Cenario c = cenario();
		UUID atual = informar(c, "Seguro APP/RC", HOJE.plusDays(9), null);
		Usuario outro = entrarComo(c.empresa(), "administrador");

		assertThat(registrar(outro.api(), c.onibus(), c.tipo("Seguro APP/RC"), atual, HOJE.plusYears(1), null)
			.getStatus()).isEqualTo(200);
		MockHttpServletResponse r = registrar(c.admin().api(), c.onibus(), c.tipo("Seguro APP/RC"), atual,
				HOJE.plusYears(2), null);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.title")).isEqualTo(
				"Este documento foi atualizado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.");
		assertThat((String) JsonPath.read(aba(c.admin().api(), c.onibus()).getContentAsString(),
				"$.linhas[1].validade")).isEqualTo(HOJE.plusYears(1).toString());
		assertThat(historicoDo(c.empresa(), c.onibus()).getFirst().autorNome()).isEqualTo(outro.nome());
	}

	// ===== Abrir arquivo =====

	@Test
	void ca20_abrirArquivoComum_semCacheENemLeitura() throws Exception {
		Cenario c = cenario();
		UUID doc = informar(c, "Licença de fretamento", HOJE.plusYears(1), pdf("licenca-1011.pdf", 4096));
		Usuario manutencao = entrarComo(c.empresa(), "manutencao");

		MockHttpServletResponse r = abrir(manutencao.api(), c.onibus(), doc);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(r.getContentType()).isEqualTo("application/pdf");
		assertThat(r.getHeader("X-Content-Type-Options")).isEqualTo("nosniff");
		assertThat(r.getHeader("Cache-Control")).contains("no-store");
		assertThat(r.getHeader("Content-Disposition")).startsWith("inline");
		assertThat(r.getContentAsByteArray()).startsWith("%PDF-".getBytes(StandardCharsets.US_ASCII));
		assertThat(leiturasDo(c.empresa(), doc)).isZero();
	}

	@Test
	void ca21_abrirArquivoProtegidoRegistraCadaLeitura_eFalhaFechada() throws Exception {
		Cenario c = cenario();
		UUID doc = informar(c, "CRLV", HOJE.plusYears(1), jpg("crlv-1019.jpg"));
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor").api();

		MockHttpServletResponse primeira = abrir(diretor, c.onibus(), doc);
		assertThat(primeira.getStatus()).isEqualTo(200);
		// QA 011a O-4: o nome original do arquivo protegido não sai nem no cabeçalho.
		assertThat(primeira.getHeader("Content-Disposition")).contains("documento.jpg").doesNotContain("crlv-1019");
		assertThat(abrir(diretor, c.onibus(), doc).getStatus()).isEqualTo(200);
		assertThat(leiturasDo(c.empresa(), doc)).isEqualTo(2);
		assertThat(historicoDo(c.empresa(), c.onibus())).extracting(HistoricoDeRegistros.Entrada::operacao)
			.doesNotContain(Operacao.LEITURA);

		executarComoDono("revoke insert on movia.historico from movia_app");
		Throwable erro;
		try {
			erro = org.assertj.core.api.Assertions.catchThrowable(() -> abrir(diretor, c.onibus(), doc));
		}
		finally {
			executarComoDono("grant insert on movia.historico to movia_app");
		}
		// A exceção sobe e vira o erro 500 padrão: o arquivo não sai.
		assertThat(erro).isNotNull();
		assertThat(leiturasDo(c.empresa(), doc)).isEqualTo(2);
	}

	@Test
	void ca22_chaveDoArquivoPorEmpresaSemDadoPessoal_bucketPrivado_eChaveDoCorpoIgnorada() throws Exception {
		Cenario c = cenario();
		MockHttpServletResponse r = registrar(c.admin().api(), c.onibus(), c.tipo("Licença de fretamento"), null,
				HOJE.plusYears(1), pdf("licenca-1011.pdf", 2048), "arquivoChave", "outra-empresa/roubo.pdf");
		UUID doc = UUID.fromString(JsonPath.read(r.getContentAsString(), "$.linha.documentoId"));
		String chave = EmpresaContexto.executarComo(c.empresa(), () -> transacao.execute(s -> jdbc
			.sql("select arquivo_chave from movia.documento where id = ?")
			.param(doc)
			.query(String.class)
			.single()));
		assertThat(chave).startsWith(c.empresa() + "/").doesNotContain("licenca", "1011", "PFG9J23", "roubo");

		HttpResponse<String> anonimo = HttpClient.newHttpClient()
			.send(HttpRequest.newBuilder(URI.create(ArmazenamentoDeTeste.container().getS3URL() + "/"
					+ ArmazenamentoDeTeste.BUCKET + "/" + chave)).build(), HttpResponse.BodyHandlers.ofString());
		assertThat(anonimo.statusCode()).isEqualTo(403);
	}

	// ===== Permissões e isolamento =====

	@Test
	void ca23_soOAdministradorInformaERenova_clienteEMotoristaNemVeem() throws Exception {
		Cenario c = cenario();
		UUID doc = informar(c, "Licença de fretamento", HOJE.minusDays(6), pdf("licenca.pdf", 2048));

		for (String perfil : List.of("diretor", "administrativo", "trafego", "manutencao")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil).api();
			assertThat(aba(api, c.onibus()).getStatus()).as(perfil).isEqualTo(200);
			MockHttpServletResponse r = registrar(api, c.onibus(), c.tipo("Licença de fretamento"), doc,
					HOJE.plusYears(1), null);
			assertThat(r.getStatus()).as(perfil).isEqualTo(403);
			assertThat(r.getContentType()).startsWith("application/problem+json");
		}
		for (String perfil : List.of("cliente", "motorista")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil).api();
			assertThat(aba(api, c.onibus()).getStatus()).as(perfil).isEqualTo(403);
			assertThat(abrir(api, c.onibus(), doc).getStatus()).as(perfil).isEqualTo(403);
		}
		assertThat((String) JsonPath.read(aba(c.admin().api(), c.onibus()).getContentAsString(),
				"$.linhas[2].situacao")).isEqualTo("VENCIDO");
	}

	@Test
	void ca24_ca25_outraEmpresaRecebe404_eArquivosDeMesmoNomeNaoSeMisturam() throws Exception {
		Cenario a = cenario();
		Cenario b = cenario();
		UUID docA = informar(a, "Licença de fretamento", HOJE.plusYears(1), pdf("crlv.pdf", 2048));
		UUID docB = informar(b, "Licença de fretamento", HOJE.plusYears(1), pdf("crlv.pdf", 4096));
		int entradasA = historicoDo(a.empresa(), a.onibus()).size();

		ClienteDaApi adminB = b.admin().api();
		assertThat(aba(adminB, a.onibus()).getStatus()).isEqualTo(404);
		assertThat(abrir(adminB, a.onibus(), docA).getStatus()).isEqualTo(404);
		assertThat(abrir(adminB, b.onibus(), docA).getStatus()).isEqualTo(404);
		assertThat(registrar(adminB, a.onibus(), b.tipo("CRLV"), null, HOJE.plusYears(1), null).getStatus())
			.isEqualTo(404);
		assertThat(historicoDo(a.empresa(), a.onibus())).hasSize(entradasA);

		assertThat(abrir(a.admin().api(), a.onibus(), docA).getContentAsByteArray()).hasSize(2048);
		assertThat(abrir(adminB, b.onibus(), docB).getContentAsByteArray()).hasSize(4096);

		EmpresaContexto.executarComo(b.empresa(), () -> transacao.executeWithoutResult(s -> {
			for (String tabela : List.of("documento", "tipo_documento", "faixa_severidade")) {
				assertThat(jdbc.sql("select distinct empresa_id from movia." + tabela).query(UUID.class).list())
					.as(tabela)
					.containsOnly(b.empresa());
			}
		}));
	}

	@Test
	void ca26_historicoDoOnibusTrazSoOsDocumentosDele() throws Exception {
		Cenario c = cenario();
		UUID outro = criarOnibus(c.empresa(), "1003", "QOM3A20");
		informar(c, "Seguro APP/RC", HOJE.plusDays(9), null);
		registrar(c.admin().api(), outro, c.tipo("Seguro APP/RC"), null, HOJE.plusDays(30), null);

		ClienteDaApi trafego = entrarComo(c.empresa(), "trafego").api();
		String json = mvc.perform(trafego.comSessao(get("/api/onibus/" + c.onibus() + "/historico")))
			.andReturn()
			.getResponse()
			.getContentAsString();
		assertThat(JsonPath.<List<String>>read(json, "$.itens[*].detalhe.documento")).containsExactly("Seguro APP/RC");
		assertThat((String) JsonPath.read(json, "$.itens[0].alteracoes[0].depois")).isEqualTo(HOJE.plusDays(9).toString());
	}

	private static void executarComoDono(String sql) throws SQLException {
		try (Connection c = BancoComoDono.conectar(); Statement st = c.createStatement()) {
			st.execute(sql);
		}
	}

}
