package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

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

import br.com.movia.documentos.DocumentosDosDonos;
import br.com.movia.documentos.DonoTipo;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;
import tools.jackson.databind.json.JsonMapper;

/**
 * QA da demanda 011b, além dos testes do dev: o estado do motorista pelo relógio da aplicação na
 * virada do dia em São Paulo (CA-6), o isolamento A/B em todas as rotas de documento do motorista
 * (CA-16) e a consulta pública por data com as validades do seed (CA-17). Usa um relógio ajustável
 * da aplicação, por isso sobe um contexto próprio.
 */
@AutoConfigureMockMvc
@Import(QaDocumentosDoMotoristaTest.ComRelogio.class)
class QaDocumentosDoMotoristaTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** 06/10/2026, 06:40 em São Paulo: o relógio dos critérios. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final JsonMapper JSON = JsonMapper.builder().build();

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
	Motoristas motoristas;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	DocumentosDosDonos documentos;

	@AfterEach
	void voltarODia() {
		relogio.agora = DEMO;
	}

	// ===== CA-6 =====

	@Test
	void ca6_naViradaDoDiaEmSaoPaulo_aCnhDeSabrinaVenceEElaNaoPodeDirigir_semGravarNada() throws Exception {
		UUID empresa = empresaComCatalogo();
		ClienteDaApi admin = entrarComo(empresa, "administrador");
		UUID rogerio = criarMotorista(empresa, "Rogério Campos", cpfAleatorio());
		UUID sabrina = criarMotorista(empresa, "Sabrina Silva", cpfAleatorio());
		UUID helio = criarMotorista(empresa, "Hélio Correia", cpfAleatorio());
		informar(admin, empresa, rogerio, "CNH", "2030-02-11", null);
		informar(admin, empresa, rogerio, "Curso de transporte coletivo", "2028-09-19", null);
		informar(admin, empresa, rogerio, "Exame toxicológico", "2026-10-05", null);
		informar(admin, empresa, sabrina, "CNH", "2026-10-20", null);
		informar(admin, empresa, sabrina, "Curso de transporte coletivo", "2029-06-01", null);
		informar(admin, empresa, sabrina, "Exame toxicológico", "2027-08-01", null);
		informar(admin, empresa, helio, "CNH", "2031-01-01", null);
		informar(admin, empresa, helio, "Curso de transporte coletivo", "2030-01-01", null);
		informar(admin, empresa, helio, "Exame toxicológico", "2028-01-01", null);
		long entradasSabrina = entradasDoHistorico(empresa, sabrina);
		long todas = todasAsEntradas(empresa);

		// 06/10/2026, 06:40: só Rogério Campos não pode dirigir; a CNH de Sabrina é crítica (14 dias).
		String aba = corpo(get(admin, "/api/motoristas/" + sabrina + "/documentos"));
		assertThat((String) JsonPath.read(aba, "$.linhas[0].situacao")).isEqualTo("CRITICO");
		assertThat((Integer) JsonPath.read(aba, "$.linhas[0].diasParaVencer")).isEqualTo(14);
		assertThat(naoPodemDirigir(admin)).containsExactly("Rogério Campos");

		// 20/10/2026, 23:59 em São Paulo (02:59 em UTC do dia 21): "vence hoje" e pode dirigir.
		relogio.agora = Instant.parse("2026-10-21T02:59:00Z");
		aba = corpo(get(admin, "/api/motoristas/" + sabrina + "/documentos"));
		assertThat((String) JsonPath.read(aba, "$.linhas[0].situacao")).isEqualTo("CRITICO");
		assertThat((Integer) JsonPath.read(aba, "$.linhas[0].diasParaVencer")).isZero();
		assertThat((Boolean) JsonPath.read(aba, "$.situacao.indisponivel")).isFalse();
		assertThat(indisponivelNaFicha(admin, sabrina)).isFalse();
		assertThat(naoPodemDirigir(admin)).containsExactly("Rogério Campos");

		// 21/10/2026, 00:00 em São Paulo: "vencido há 1 dia", não pode dirigir na ficha e na lista.
		relogio.agora = Instant.parse("2026-10-21T03:00:00Z");
		aba = corpo(get(admin, "/api/motoristas/" + sabrina + "/documentos"));
		assertThat((String) JsonPath.read(aba, "$.linhas[0].situacao")).isEqualTo("VENCIDO");
		assertThat((Integer) JsonPath.read(aba, "$.linhas[0].diasParaVencer")).isEqualTo(-1);
		assertThat((Boolean) JsonPath.read(aba, "$.situacao.indisponivel")).isTrue();
		assertThat(JsonPath.<List<String>>read(aba, "$.situacao.vencidos[*].tipo")).containsExactly("CNH");
		assertThat(indisponivelNaFicha(admin, sabrina)).isTrue();
		assertThat(indisponivelNaFicha(admin, helio)).isFalse();
		assertThat(naoPodemDirigir(admin)).containsExactlyInAnyOrder("Rogério Campos", "Sabrina Silva");

		// Nada foi gravado: o histórico dela e o da empresa não ganharam entrada.
		assertThat(entradasDoHistorico(empresa, sabrina)).isEqualTo(entradasSabrina);
		assertThat(todasAsEntradas(empresa)).isEqualTo(todas);

		// "estado" e "situacaoDocumental" no corpo da edição da 013b são ignorados; a edição passa.
		String ficha = corpo(get(admin, "/api/motoristas/" + sabrina));
		Map<String, Object> edicao = new HashMap<>(Map.<String, Object>of("versao", JsonPath.<Integer>read(ficha, "$.versao"), "nome",
				"Sabrina Silva", "telefone", "31988776655", "cnhCategoria", "D", "admissao", "2024-03-01"));
		edicao.put("estado", "pode_dirigir");
		edicao.put("situacaoDocumental", Map.of("indisponivel", false, "vencidos", List.of(), "semData", List.of()));
		MockHttpServletResponse r = mvc.perform(admin.comSessao(put("/api/motoristas/" + sabrina)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(JSON.writeValueAsString(edicao))).andReturn().getResponse();
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		assertThat((Boolean) JsonPath.read(corpo(r), "$.motorista.situacaoDocumental.indisponivel")).isTrue();
		assertThat(indisponivelNaFicha(admin, sabrina)).isTrue();
		// Sem colunas de estado gravado na tabela do motorista.
		assertThat(jdbc.sql("""
				select count(*) from information_schema.columns
				 where table_schema = 'movia' and table_name = 'motorista'
				   and (column_name like '%estado%' or column_name like '%situacao%' or column_name like '%dirigir%')""")
			.query(Long.class)
			.single()).isZero();
	}

	// ===== CA-16, além do teste do dev =====

	@Test
	void ca16_adminEDiretorDeBNaoVeemNemAlteramNemAbremOsDocumentosDeA_eMesmoCpfNaoSeMistura() throws Exception {
		UUID a = empresaComCatalogo();
		UUID b = empresaComCatalogo();
		UUID x = criarMotorista(a, "Rogério Campos", "12345678909");
		UUID y = criarMotorista(b, "Rogério Campos", "12345678909");
		ClienteDaApi adminA = entrarComo(a, "administrador");
		ClienteDaApi adminB = entrarComo(b, "administrador");
		ClienteDaApi diretorB = entrarComo(b, "diretor");
		UUID exameA = informar(adminA, a, x, "Exame toxicológico", "2026-10-05", null);
		UUID laudoA = renovar(adminA, a, x, "Exame toxicológico", exameA, "2028-09-10", pdf("laudo.pdf", "EMPRESA-A"));
		UUID cnhA = informar(adminA, a, x, "CNH", "2030-02-11", jpg("cnh.jpg"));
		UUID exameB = informar(adminB, b, y, "Exame toxicológico", "2026-10-05", null);
		UUID tipoExameA = DocumentosDeTeste.idDoTipo(a, "motorista", "Exame toxicológico");
		UUID tipoCnhA = DocumentosDeTeste.idDoTipo(a, "motorista", "CNH");
		UUID tipoCnhB = DocumentosDeTeste.idDoTipo(b, "motorista", "CNH");
		UUID tipoExameB = DocumentosDeTeste.idDoTipo(b, "motorista", "Exame toxicológico");
		String antesA = estadoDosDocumentos(a);
		String antesB = estadoDosDocumentos(b);
		long historicoA = todasAsEntradas(a);
		long historicoB = todasAsEntradas(b);

		for (ClienteDaApi deB : List.of(adminB, diretorB)) {
			// Listar, ficha e histórico do motorista de A
			assertThat(get(deB, "/api/motoristas/" + x + "/documentos").getStatus()).isEqualTo(404);
			assertThat(get(deB, "/api/motoristas/" + x).getStatus()).isEqualTo(404);
			assertThat(get(deB, "/api/motoristas/" + x + "/historico").getStatus()).isEqualTo(404);
			// Abrir os arquivos de A, pelo motorista de A e pelo de B
			for (UUID doc : List.of(laudoA, cnhA)) {
				assertThat(get(deB, "/api/motoristas/" + x + "/documentos/" + doc + "/arquivo").getStatus())
					.isEqualTo(404);
				assertThat(get(deB, "/api/motoristas/" + y + "/documentos/" + doc + "/arquivo").getStatus())
					.isEqualTo(404);
			}
		}
		// Informar e renovar no motorista de A, com os tipos de A e de B
		assertThat(registrar(adminB, x, tipoCnhB, null, "2030-01-01", null).getStatus()).isEqualTo(404);
		assertThat(registrar(adminB, x, tipoCnhA, null, "2030-01-01", null).getStatus()).isEqualTo(404);
		assertThat(registrar(adminB, x, tipoExameA, laudoA, "2029-01-01", pdf("x.pdf", "INTRUSO")).getStatus())
			.isEqualTo(404);
		// No motorista de B, com o tipo e o documento de A
		assertThat(registrar(adminB, y, tipoExameA, laudoA, "2029-01-01", null).getStatus()).isEqualTo(404);
		assertThat(registrar(adminB, y, tipoCnhA, null, "2029-01-01", null).getStatus()).isEqualTo(404);
		// Lista de B: só o motorista de B, sem situação de A
		String listaB = corpo(get(adminB, "/api/motoristas"));
		assertThat(JsonPath.<List<String>>read(listaB, "$[*].id")).containsExactly(y.toString());

		assertThat(estadoDosDocumentos(a)).isEqualTo(antesA);
		assertThat(estadoDosDocumentos(b)).isEqualTo(antesB);
		assertThat(todasAsEntradas(a)).isEqualTo(historicoA);
		assertThat(todasAsEntradas(b)).isEqualTo(historicoB);

		// Mesmo CPF: cada empresa renova o exame do seu motorista e vê só o seu documento e o seu laudo.
		UUID laudoB = renovar(adminB, b, y, "Exame toxicológico", exameB, "2029-03-03", pdf("laudo.pdf", "EMPRESA-B"));
		String abaA = corpo(get(adminA, "/api/motoristas/" + x + "/documentos"));
		String abaB = corpo(get(adminB, "/api/motoristas/" + y + "/documentos"));
		assertThat((String) JsonPath.read(abaA, "$.linhas[2].documentoId")).isEqualTo(laudoA.toString());
		assertThat((String) JsonPath.read(abaA, "$.linhas[2].validade")).isEqualTo("2028-09-10");
		assertThat((String) JsonPath.read(abaB, "$.linhas[2].documentoId")).isEqualTo(laudoB.toString());
		assertThat((String) JsonPath.read(abaB, "$.linhas[2].validade")).isEqualTo("2029-03-03");
		assertThat(new String(get(adminA, "/api/motoristas/" + x + "/documentos/" + laudoA + "/arquivo")
			.getContentAsByteArray(), StandardCharsets.ISO_8859_1)).contains("EMPRESA-A").doesNotContain("EMPRESA-B");
		assertThat(new String(get(adminB, "/api/motoristas/" + y + "/documentos/" + laudoB + "/arquivo")
			.getContentAsByteArray(), StandardCharsets.ISO_8859_1)).contains("EMPRESA-B").doesNotContain("EMPRESA-A");
		assertThat(get(adminA, "/api/motoristas/" + x + "/documentos/" + laudoB + "/arquivo").getStatus())
			.isEqualTo(404);
		assertThat(chaveDoArquivo(a, laudoA)).startsWith(a + "/").doesNotContain("laudo", "Rog", "12345678909");
		assertThat(chaveDoArquivo(b, laudoB)).startsWith(b + "/").doesNotContain("laudo", "Rog", "12345678909");
		// Tipo de B aplicado no motorista de A, agora pelo admin de A: tipo de outra empresa não existe.
		assertThat(registrar(adminA, x, tipoExameB, laudoA, "2030-01-01", null).getStatus()).isEqualTo(404);
	}

	// ===== CA-17, com as validades do seed =====

	@Test
	void ca17_consultaPorData_comAsValidadesDoSeed_eFalhaFechadaSemRevelarAExistencia() throws Exception {
		UUID iml = empresaComCatalogo();
		ClienteDaApi admin = entrarComo(iml, "administrador");
		UUID rogerio = criarMotorista(iml, "Rogério Campos", cpfAleatorio());
		UUID sabrina = criarMotorista(iml, "Sabrina Silva", cpfAleatorio());
		informar(admin, iml, rogerio, "CNH", "2030-02-11", null);
		informar(admin, iml, rogerio, "Curso de transporte coletivo", "2028-09-19", null);
		informar(admin, iml, rogerio, "Exame toxicológico", "2026-10-05", null);
		informar(admin, iml, sabrina, "CNH", "2026-10-20", null);
		informar(admin, iml, sabrina, "Curso de transporte coletivo", "2029-06-01", null);
		informar(admin, iml, sabrina, "Exame toxicológico", "2027-08-01", null);
		UUID o1011 = criarOnibus(admin);
		informarOnibus(admin, iml, o1011, "CRLV", "2027-04-01");
		informarOnibus(admin, iml, o1011, "Seguro APP/RC", "2027-05-15");
		informarOnibus(admin, iml, o1011, "Licença de fretamento", "2026-09-30");
		informarOnibus(admin, iml, o1011, "Aferição do cronotacógrafo", "2028-08-28");
		UUID o1009 = criarOnibus(admin);
		informarOnibus(admin, iml, o1009, "CRLV", "2027-04-01");
		informarOnibus(admin, iml, o1009, "Seguro APP/RC", "2027-05-15");
		informarOnibus(admin, iml, o1009, "Licença de fretamento", "2027-07-15");
		informarOnibus(admin, iml, o1009, "Aferição do cronotacógrafo", "2028-08-28");

		var r5 = situacao(iml, DonoTipo.MOTORISTA, rogerio, "2026-10-05");
		assertThat(r5.indisponivel()).isFalse();
		assertThat(r5.vencidos()).isEmpty();
		var r6 = situacao(iml, DonoTipo.MOTORISTA, rogerio, "2026-10-06");
		assertThat(r6.indisponivel()).isTrue();
		assertThat(r6.vencidos()).containsExactly(
				new DocumentosDosDonos.Vencido("Exame toxicológico", LocalDate.parse("2026-10-05")));

		assertThat(situacao(iml, DonoTipo.MOTORISTA, sabrina, "2026-10-20").indisponivel()).isFalse();
		var s21 = situacao(iml, DonoTipo.MOTORISTA, sabrina, "2026-10-21");
		assertThat(s21.indisponivel()).isTrue();
		assertThat(s21.vencidos()).extracting(DocumentosDosDonos.Vencido::tipo).containsExactly("CNH");

		assertThat(situacao(iml, DonoTipo.VEICULO, o1011, "2026-09-30").indisponivel()).isFalse();
		var o1 = situacao(iml, DonoTipo.VEICULO, o1011, "2026-10-01");
		assertThat(o1.indisponivel()).isTrue();
		assertThat(o1.vencidos()).containsExactly(
				new DocumentosDosDonos.Vencido("Licença de fretamento", LocalDate.parse("2026-09-30")));
		var o9 = situacao(iml, DonoTipo.VEICULO, o1009, "2026-10-06");
		assertThat(o9.indisponivel()).isFalse();
		assertThat(o9.vencidos()).isEmpty();
		assertThat(o9.semData()).isEmpty();

		// A consulta não depende do relógio: com o relógio em 2027, as datas pedidas valem do mesmo jeito.
		relogio.agora = Instant.parse("2027-06-01T12:00:00Z");
		assertThat(situacao(iml, DonoTipo.MOTORISTA, sabrina, "2026-10-20").indisponivel()).isFalse();
		relogio.agora = DEMO;

		// Em outra empresa: nada de Rogério Campos, e a resposta é a mesma de um id que não existe.
		UUID outra = empresaComCatalogo();
		var deFora = situacao(outra, DonoTipo.MOTORISTA, rogerio, "2026-10-06");
		var inexistente = situacao(outra, DonoTipo.MOTORISTA, UUID.randomUUID(), "2026-10-06");
		assertThat(deFora.indisponivel()).isFalse();
		assertThat(deFora.vencidos()).isEmpty();
		assertThat(deFora).isEqualTo(inexistente);
		// Pela consulta de vários, o veículo de A também não aparece com vencido.
		assertThat(EmpresaContexto.executarComo(outra,
				() -> documentos.situacoes(DonoTipo.VEICULO, List.of(o1011), LocalDate.parse("2026-10-06")))
			.get(o1011)
			.vencidos()).isEmpty();
	}

	// ===== Apoio =====

	DocumentosDosDonos.SituacaoDocumental situacao(UUID empresa, DonoTipo dono, UUID id, String data) {
		return EmpresaContexto.executarComo(empresa, () -> documentos.situacao(dono, id, LocalDate.parse(data)));
	}

	UUID empresaComCatalogo() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		DocumentosDeTeste.criarCatalogo(empresa);
		return empresa;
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

	UUID criarOnibus(ClienteDaApi admin) throws Exception {
		String prefixo = String.valueOf(ThreadLocalRandom.current().nextInt(1000, 9999));
		String placa = "QAA" + ThreadLocalRandom.current().nextInt(1, 9) + "A"
				+ ThreadLocalRandom.current().nextInt(10, 99);
		MockHttpServletResponse r = mvc.perform(admin.comSessao(post("/api/onibus")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(JSON.writeValueAsString(Map.of("prefixo", prefixo, "placa", placa, "tipo", "onibus", "modelo",
					"Mercedes-Benz OF-1721", "ano", 2018, "lugares", 46, "arCondicionado", true, "acessibilidade",
					false))))
			.andReturn()
			.getResponse();
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(201);
		return UUID.fromString(JsonPath.read(corpo(r), "$.id"));
	}

	void informarOnibus(ClienteDaApi api, UUID empresa, UUID onibus, String tipo, String validade) throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart("/api/onibus/" + onibus + "/documentos");
		req.param("tipoId", DocumentosDeTeste.idDoTipo(empresa, "veiculo", tipo).toString());
		req.param("validade", validade);
		req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		MockHttpServletResponse r = mvc.perform(req.with(csrf())).andReturn().getResponse();
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = "qa." + perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("QA " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse get(ClienteDaApi api, String caminho) throws Exception {
		return mvc.perform(api.comSessao(org.springframework.test.web.servlet.request.MockMvcRequestBuilders
			.get(caminho))).andReturn().getResponse();
	}

	MockHttpServletResponse registrar(ClienteDaApi api, UUID motorista, UUID tipo, UUID atual, String validade,
			MockMultipartFile arquivo) throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart("/api/motoristas/" + motorista + "/documentos");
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

	UUID informar(ClienteDaApi api, UUID empresa, UUID motorista, String tipo, String validade,
			MockMultipartFile arquivo) throws Exception {
		return renovar(api, empresa, motorista, tipo, null, validade, arquivo);
	}

	UUID renovar(ClienteDaApi api, UUID empresa, UUID motorista, String tipo, UUID atual, String validade,
			MockMultipartFile arquivo) throws Exception {
		MockHttpServletResponse r = registrar(api, motorista, DocumentosDeTeste.idDoTipo(empresa, "motorista", tipo),
				atual, validade, arquivo);
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		return UUID.fromString(JsonPath.read(corpo(r), "$.linha.documentoId"));
	}

	boolean indisponivelNaFicha(ClienteDaApi api, UUID motorista) throws Exception {
		return JsonPath.read(corpo(get(api, "/api/motoristas/" + motorista)), "$.situacaoDocumental.indisponivel");
	}

	List<String> naoPodemDirigir(ClienteDaApi api) throws Exception {
		return JsonPath.read(corpo(get(api, "/api/motoristas")),
				"$[?(@.ativo == true && @.situacaoDocumental.indisponivel == true)].nome");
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
				select coalesce(string_agg(id || '|' || validade || '|' || atual || '|' || coalesce(arquivo_chave, ''),
				                           ';' order by id), '') from movia.documento""").query(String.class).single()));
	}

	String chaveDoArquivo(UUID empresa, UUID documento) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> jdbc
			.sql("select arquivo_chave from movia.documento where id = ?")
			.param(documento)
			.query(String.class)
			.single()));
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	/** PDF com uma marca no conteúdo, para conferir de que empresa ele saiu. */
	static MockMultipartFile pdf(String nome, String marca) {
		byte[] c = ("%PDF-1.4\n% " + marca + "\n" + " ".repeat(2048) + "\n%%EOF\n").getBytes(StandardCharsets.US_ASCII);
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
