package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PlanilhaDeTeste;
import br.com.movia.teste.PostgresDeTeste;
import tools.jackson.databind.json.JsonMapper;

/**
 * Demanda 012 com a massa da HML (seed do perfil local, com o isolamento ligado) e o relógio em
 * 06/10/2026, 06:40 em São Paulo. A planilha de exemplo {@code frota-lessa-exemplo.xlsx} é gerada aqui,
 * com os ônibus 1001 a 1015 lidos do próprio seed. Antes de cada teste, os ônibus e as importações
 * criados por testes anteriores são apagados com o papel dono, no contexto da HML (RLS).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
@Import(ImportacaoComOSeedTest.ComRelogio.class)
class ImportacaoComOSeedTest {

	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String ADMIN = "marcela.bastos@exemplo.com.br";
	static final String ARQUIVO = "frota-lessa-exemplo.xlsx";
	static final String SEED = "('1001','1002','1003','1004','1005','1006','1007','1008','1009','1010','1011','1012',"
			+ "'1013','1014','1015','1016','1017','1018')";
	static final JsonMapper JSON = JsonMapper.builder().build();
	static final String MUDOU = "A frota mudou desde a conferência. Confira de novo antes de importar.";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_importacao_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeEach
	void frotaDoSeed() throws SQLException {
		donoNaHml("""
				delete from movia.historico where entidade = 'onibus'
				   and registro_id in (select id from movia.veiculo where prefixo not in %1$s);
				delete from movia.documento where dono_tipo = 'veiculo'
				   and dono_id in (select id from movia.veiculo where prefixo not in %1$s);
				delete from movia.veiculo where prefixo not in %1$s;
				delete from movia.importacao;
				update movia.veiculo set ativo = true, motivo_desativacao = null, desativado_em = null
				 where prefixo = '1008';
				""".formatted(SEED));
	}

	// ===== A planilha de exemplo =====

	/** Prefixo, placa, tipo, modelo, ano, lugares, km e as validades de CRLV e seguro do seed. */
	record DoSeed(String prefixo, String placa, String tipo, String modelo, int ano, int lugares, int km,
			LocalDate crlv, LocalDate seguro) {
	}

	List<DoSeed> doSeed() throws SQLException {
		List<DoSeed> frota = new ArrayList<>();
		try (Connection c = dono()) {
			c.setAutoCommit(false);
			contexto(c);
			try (PreparedStatement st = c.prepareStatement("""
					select v.prefixo, v.placa, v.tipo, v.modelo, v.ano, v.lugares, v.km_atual,
					       (select d.validade from movia.documento d join movia.tipo_documento t on t.id = d.tipo_id
					         where d.dono_id = v.id and d.atual and t.nome = 'CRLV') as crlv,
					       (select d.validade from movia.documento d join movia.tipo_documento t on t.id = d.tipo_id
					         where d.dono_id = v.id and d.atual and t.nome = 'Seguro APP/RC') as seguro
					  from movia.veiculo v where v.prefixo between '1001' and '1015' order by v.prefixo""");
					ResultSet rs = st.executeQuery()) {
				while (rs.next()) {
					frota.add(new DoSeed(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getInt(5),
							rs.getInt(6), rs.getInt(7), rs.getObject(8, LocalDate.class),
							rs.getObject(9, LocalDate.class)));
				}
			}
			c.commit();
		}
		assertThat(frota).hasSize(15);
		return frota;
	}

	static String rotuloDoTipo(String tipo) {
		return Map.of("onibus", "Ônibus", "micro", "Micro", "van", "Van").get(tipo);
	}

	/** {@code frota-lessa-exemplo.xlsx} da seção "Dados de teste" da demanda. */
	PlanilhaDeTeste exemplo() throws SQLException {
		PlanilhaDeTeste p = PlanilhaDeTeste.nova()
			.linha("Frota", 1, "Prefixo", "Placa", "Tipo", "Modelo", "Ano", "Lugares", "Km", "Vencimento CRLV", "Seguro",
					"Observação");
		int linha = 2;
		for (DoSeed v : doSeed()) {
			Object km = v.prefixo().equals("1009") ? "781.200" : v.km();
			p.linha("Frota", linha++, Integer.parseInt(v.prefixo()), v.placa(), rotuloDoTipo(v.tipo()), v.modelo(), v.ano(),
					v.lugares(), km, v.crlv(), v.seguro(), "Texto livre da linha " + v.prefixo());
		}
		return p.linha("Frota", 17, 1019, "RTA4C21", "Micro", "Volare W9 Fly", 2025, 30, null, LocalDate.of(2027, 3, 10))
			.linha("Frota", 18, 1020, "RTB5F12", "Ônibus", "Mercedes-Benz OF-1721", 2024, 46, "12.430",
					LocalDate.of(2027, 1, 15), LocalDate.of(2027, 2, 20))
			.linha("Frota", 19, 1021, "rtc-7h88", "Van", "Renault Master", 2023, 15, "58400", null,
					LocalDate.of(2026, 10, 1))
			.linha("Frota", 20, 1022, "AB12", "Ônibus", "Marcopolo Torino", 2030, 44)
			.linha("Frota", 21, 1024, "RTF3C45", "Ônibus", "Marcopolo Torino", 2021, 44)
			.linha("Frota", 22, 1024, "RTG4D56", "Ônibus", "Marcopolo Torino", 2021, 44)
			.linha("Frota", 24, 1025, "HDP0R23", "Ônibus", "Marcopolo Torino", 2021, 44);
	}

	// ===== Chamadas =====

	ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	MockHttpServletResponse enviar(ClienteDaApi api, String url, String nome, byte[] arquivo, Object ligacao,
			MockMultipartFile... outras) throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart(url);
		req.file(new MockMultipartFile("arquivo", nome, "application/octet-stream", arquivo));
		if (ligacao != null) {
			req.file(new MockMultipartFile("ligacao", "", MediaType.APPLICATION_JSON_VALUE, JSON.writeValueAsBytes(ligacao)));
		}
		for (MockMultipartFile outra : outras) {
			req.file(outra);
		}
		if (api.cookieDaSessao() != null) {
			req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		}
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	MockHttpServletResponse ler(ClienteDaApi api, String nome, byte[] arquivo) throws Exception {
		return enviar(api, "/api/importacoes/onibus/leitura", nome, arquivo, null);
	}

	MockHttpServletResponse conferir(ClienteDaApi api, String nome, byte[] arquivo, Map<String, Object> ligacao)
			throws Exception {
		return enviar(api, "/api/importacoes/onibus/conferencia", nome, arquivo, ligacao);
	}

	MockHttpServletResponse importar(ClienteDaApi api, String nome, byte[] arquivo, Map<String, Object> ligacao,
			MockMultipartFile... outras) throws Exception {
		return enviar(api, "/api/importacoes/onibus", nome, arquivo, ligacao, outras);
	}

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> corpo(MockHttpServletResponse r) throws Exception {
		return JSON.readValue(r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8), Map.class);
	}

	@SuppressWarnings("unchecked")
	static List<Map<String, Object>> lista(MockHttpServletResponse r) throws Exception {
		return JSON.readValue(r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8), List.class);
	}

	@SuppressWarnings("unchecked")
	static List<Map<String, Object>> linhas(Map<String, Object> conferencia) {
		return (List<Map<String, Object>>) conferencia.get("linhas");
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> linha(Map<String, Object> conferencia, int numero) {
		return linhas(conferencia).stream()
			.filter(l -> ((Number) l.get("linha")).intValue() == numero)
			.findFirst()
			.orElseThrow();
	}

	@SuppressWarnings("unchecked")
	static List<String> mensagens(Map<String, Object> linha) {
		return (List<String>) linha.get("mensagens");
	}

	/** As ligações do CA-6, com o seguro ligado à mão. */
	@SuppressWarnings("unchecked")
	static Map<String, Object> ligacaoDoCa6(Map<String, Object> leitura) {
		List<Map<String, Object>> colunas = (List<Map<String, Object>>) leitura.get("colunas");
		List<String> escolhas = new ArrayList<>(colunas.stream().map(c -> (String) c.get("sugestao")).toList());
		escolhas.set(8, chaveDoCampo(leitura, "Validade: Seguro APP/RC"));
		Map<String, Object> ligacao = new HashMap<>();
		ligacao.put("aba", leitura.get("aba"));
		ligacao.put("colunas", escolhas);
		ligacao.put("padroes", Map.of("tipo", "onibus", "arCondicionado", "com", "acessibilidade", "sem"));
		return ligacao;
	}

	@SuppressWarnings("unchecked")
	static String chaveDoCampo(Map<String, Object> leitura, String rotulo) {
		return ((List<Map<String, Object>>) leitura.get("campos")).stream()
			.filter(c -> rotulo.equals(c.get("rotulo")))
			.map(c -> (String) c.get("chave"))
			.findFirst()
			.orElseThrow();
	}

	/** Lê, liga como no CA-6 e confere; devolve a ligação com a assinatura da conferência. */
	Map<String, Object> ligacaoConferida(ClienteDaApi api, String nome, byte[] arquivo) throws Exception {
		Map<String, Object> ligacao = ligacaoDoCa6(corpo(ler(api, nome, arquivo)));
		MockHttpServletResponse r = conferir(api, nome, arquivo, ligacao);
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
		ligacao.put("assinatura", corpo(r).get("assinatura"));
		return ligacao;
	}

	List<String> prefixosNaFrota(ClienteDaApi api) throws Exception {
		return lista(chamar(api, "/api/onibus")).stream().map(o -> (String) o.get("prefixo")).toList();
	}

	String idDo(ClienteDaApi api, String prefixo) throws Exception {
		return lista(chamar(api, "/api/onibus")).stream()
			.filter(o -> prefixo.equals(o.get("prefixo")))
			.map(o -> (String) o.get("id"))
			.findFirst()
			.orElseThrow();
	}

	// ===== Banco, como dono =====

	Connection dono() throws SQLException {
		return DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

	static void contexto(Connection c) throws SQLException {
		try (Statement st = c.createStatement()) {
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
		}
	}

	void donoNaHml(String sql) throws SQLException {
		try (Connection c = dono()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement()) {
				st.execute(sql);
			}
			c.commit();
		}
	}

	long contarNaHml(String sql) throws SQLException {
		try (Connection c = dono()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
				rs.next();
				long n = rs.getLong(1);
				c.commit();
				return n;
			}
		}
	}

	/** Um usuário criado no teste, com o perfil dado na HML. */
	String criarUsuarioNaHml(String perfil) throws SQLException {
		UUID id = UUID.randomUUID();
		String email = perfil + "." + id.toString().substring(0, 8) + "@exemplo.com.br";
		try (Connection c = dono()) {
			c.setAutoCommit(false);
			try (PreparedStatement st = c.prepareStatement(
					"insert into movia.usuario (id, nome, email, senha_hash, ativo) values (?, ?, ?, ?, true)")) {
				st.setObject(1, id);
				st.setString(2, "Usuário " + perfil);
				st.setString(3, email);
				st.setString(4, PasswordEncoderFactories.createDelegatingPasswordEncoder().encode(BancoComOSeed.SENHA_DO_SEED));
				st.executeUpdate();
			}
			contexto(c);
			try (PreparedStatement st = c.prepareStatement(
					"with d (id, empresa_id, usuario_id, perfil, ativo) as (values (?::uuid, ?::uuid, ?::uuid, ?::text, true)), v as (insert into movia.vinculo (id, empresa_id, usuario_id, ativo) select id, empresa_id, usuario_id, ativo from d returning id, empresa_id) insert into movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id) select v.empresa_id, v.id, p.id from v join d on true join movia.perfil p on p.empresa_id = v.empresa_id and p.codigo = d.perfil")) {
				st.setObject(1, UUID.randomUUID());
				st.setString(2, HML);
				st.setObject(3, id);
				st.setString(4, perfil);
				st.executeUpdate();
			}
			c.commit();
		}
		return email;
	}

	// ===== CA-1: permissão =====

	@Test
	void ca1_soOAdministradorUsaAsRotas_osOutrosPerfisRecebem403EmProblemDetail() throws Exception {
		byte[] planilha = exemplo().xlsx();
		ClienteDaApi admin = entrar(ADMIN);
		Map<String, Object> ligacao = ligacaoConferida(admin, ARQUIVO, planilha);
		assertThat(importar(admin, ARQUIVO, planilha, ligacao).getStatus()).isEqualTo(201);
		String importacao = (String) lista(chamar(admin, "/api/importacoes/onibus")).getFirst().get("id");

		List<String> outros = new ArrayList<>(List.of("diretor.lessa@exemplo.com.br", "patricia.moura@exemplo.com.br",
				"julio.ramos@exemplo.com.br", "edson.pires@exemplo.com.br", "renata.duarte@exemplo.com.br"));
		outros.add(criarUsuarioNaHml("motorista"));
		for (String email : outros) {
			ClienteDaApi api = entrar(email);
			List<MockHttpServletResponse> respostas = List.of(ler(api, ARQUIVO, planilha),
					conferir(api, ARQUIVO, planilha, ligacao), importar(api, ARQUIVO, planilha, ligacao),
					chamar(api, "/api/importacoes/onibus"), chamar(api, "/api/importacoes/onibus/" + importacao));
			for (MockHttpServletResponse r : respostas) {
				assertThat(r.getStatus()).as(email).isEqualTo(403);
				assertThat(r.getContentType()).as(email).startsWith("application/problem+json");
				assertThat(corpo(r).get("title")).as(email).isEqualTo("Seu perfil não tem acesso a esta área.");
			}
		}
		assertThat(contarNaHml("select count(*) from movia.importacao")).isEqualTo(1);
	}

	// ===== CA-3, CA-5 e CA-6: leitura e colunas =====

	@Test
	@SuppressWarnings("unchecked")
	void ca3_ca6_leituraComAs10ColunasExemplosESugestoes_eOsPadroes() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		assertThat(lista(chamar(admin, "/api/importacoes/onibus"))).isEmpty();

		Map<String, Object> leitura = corpo(ler(admin, ARQUIVO, exemplo().xlsx()));

		assertThat(leitura.get("arquivo")).isEqualTo(ARQUIVO);
		assertThat(leitura.get("linhas")).isEqualTo(22);
		List<Map<String, Object>> colunas = (List<Map<String, Object>>) leitura.get("colunas");
		assertThat(colunas).extracting(c -> c.get("titulo")).containsExactly("Prefixo", "Placa", "Tipo", "Modelo", "Ano",
				"Lugares", "Km", "Vencimento CRLV", "Seguro", "Observação");
		assertThat(colunas.get(0).get("exemplos")).isEqualTo(List.of("1001", "1002", "1003"));
		assertThat((List<String>) colunas.get(7).get("exemplos")).hasSize(3).allMatch(t -> t.matches("\\d{2}/\\d{2}/\\d{4}"));
		List<String> rotulos = colunas.stream()
			.map(c -> c.get("sugestao") == null ? "Não importar"
					: ((List<Map<String, Object>>) leitura.get("campos")).stream()
						.filter(f -> f.get("chave").equals(c.get("sugestao")))
						.map(f -> (String) f.get("rotulo"))
						.findFirst()
						.orElseThrow())
			.toList();
		assertThat(rotulos).containsExactly("Prefixo", "Placa", "Tipo", "Modelo", "Ano", "Lugares", "Km atual",
				"Validade: CRLV", "Não importar", "Não importar");
		assertThat(((List<Map<String, Object>>) leitura.get("campos")).stream().map(f -> (String) f.get("rotulo"))
			.filter(r -> r.startsWith("Validade: "))).containsExactly("Validade: CRLV", "Validade: Seguro APP/RC",
					"Validade: Licença de fretamento", "Validade: Aferição do cronotacógrafo");
		assertThat((List<Map<String, Object>>) leitura.get("padroes")).extracting(p -> p.get("campo") + "=" + p.get("valor"))
			.containsExactly("tipo=onibus", "arCondicionado=com", "acessibilidade=sem");
	}

	@Test
	void ca5_csvWindows1252EUtf8DaoOMesmoPasso3QueOXlsx() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		PlanilhaDeTeste p = exemplo();
		Map<String, Object> ligacao = ligacaoDoCa6(corpo(ler(admin, ARQUIVO, p.xlsx())));
		Map<String, Object> doXlsx = corpo(conferir(admin, ARQUIVO, p.xlsx(), ligacao));
		Map<String, Object> csvLigacao = new HashMap<>(ligacao);
		csvLigacao.remove("aba");

		Map<String, Object> latin = corpo(conferir(admin, "frota-lessa-exemplo.csv", p.csvWindows1252(), csvLigacao));
		Map<String, Object> utf8 = corpo(conferir(admin, "frota-lessa-exemplo.csv", p.csvUtf8ComVirgula(), csvLigacao));

		assertThat(latin.get("linhas")).isEqualTo(doXlsx.get("linhas"));
		assertThat(utf8.get("linhas")).isEqualTo(doXlsx.get("linhas"));
		assertThat(latin.get("assinatura")).isEqualTo(doXlsx.get("assinatura"));
		assertThat(mensagens(linha(latin, 17))).containsExactly(
				"Sem data: seguro APP/RC, licença de fretamento e aferição do cronotacógrafo");
	}

	// ===== CA-9 a CA-12: conferir =====

	@Test
	@SuppressWarnings("unchecked")
	void ca9_ca10_ca11_ca12_resumoErrosNovosEJaCadastrados() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		byte[] planilha = exemplo().xlsx();
		Map<String, Object> ligacao = ligacaoDoCa6(corpo(ler(admin, ARQUIVO, planilha)));

		Map<String, Object> c = corpo(conferir(admin, ARQUIVO, planilha, ligacao));

		assertThat(c.get("linhasLidas")).isEqualTo(22);
		assertThat(c.get("novos")).isEqualTo(3);
		assertThat(c.get("jaCadastrados")).isEqualTo(15);
		assertThat(c.get("comErro")).isEqualTo(4);
		assertThat((Map<String, Object>) c.get("marcas")).containsEntry("sem_data", 3).containsEntry("parado", 1);
		assertThat(c.get("identificacao")).isEqualTo(List.of("Prefixo", "Placa"));
		assertThat(linhas(c)).extracting(l -> ((Number) l.get("linha")).intValue()).containsExactly(20, 21, 22, 24, 17,
				18, 19, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16);

		// CA-10
		assertThat(mensagens(linha(c, 20))).containsExactly("Placa no formato ABC1D23; Ano entre 1995 e 2027");
		assertThat(mensagens(linha(c, 21))).containsExactly("Prefixo 1024 repetido na planilha (linhas 21 e 22).");
		assertThat(mensagens(linha(c, 22))).containsExactly("Prefixo 1024 repetido na planilha (linhas 21 e 22).");
		assertThat(mensagens(linha(c, 24))).containsExactly("Essa placa já é do ônibus 1009.");
		assertThat(linha(c, 20).get("situacao")).isEqualTo("COM_ERRO");

		// CA-11
		assertThat(linha(c, 17)).containsEntry("situacao", "NOVO").containsEntry("identificacao", List.of("1019", "RTA4C21"));
		assertThat(mensagens(linha(c, 17)))
			.containsExactly("Sem data: seguro APP/RC, licença de fretamento e aferição do cronotacógrafo");
		assertThat(mensagens(linha(c, 18)))
			.containsExactly("Sem data: licença de fretamento e aferição do cronotacógrafo");
		assertThat(linha(c, 19)).containsEntry("situacao", "NOVO").containsEntry("identificacao", List.of("1021", "RTC7H88"));
		assertThat(mensagens(linha(c, 19))).containsExactly(
				"Sem data: CRLV, licença de fretamento e aferição do cronotacógrafo",
				"Vai entrar parado: seguro APP/RC venceu em 01/10/2026.");

		// CA-12
		for (int n = 2; n <= 16; n++) {
			assertThat(linha(c, n).get("situacao")).as("linha " + n).isEqualTo("JA_CADASTRADO");
			if (n != 10) {
				assertThat(mensagens(linha(c, n))).as("linha " + n).containsExactly("Já cadastrado, sem mudança.");
			}
		}
		assertThat(mensagens(linha(c, 10))).containsExactly("Já cadastrado. A planilha tem outro valor em: Km atual "
				+ "(planilha 781.200; sistema 778.310). Nada muda: para corrigir, use “Editar” na ficha.");
		assertThat(contarNaHml("select count(*) from movia.importacao")).as("conferir não registra (CA-21)").isZero();
	}

	@Test
	void ca12_desativadoAntesDaLeituraAparecesComoJaCadastradoDesativado() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		MockHttpServletResponse desativar = mvc.perform(admin.comSessao(post("/api/onibus/" + idDo(admin, "1008") + "/desativar"))
			.with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"motivo\":\"vendido\"}")).andReturn().getResponse();
		assertThat(desativar.getStatus()).isEqualTo(200);
		byte[] planilha = exemplo().xlsx();

		Map<String, Object> c = corpo(conferir(admin, ARQUIVO, planilha, ligacaoDoCa6(corpo(ler(admin, ARQUIVO, planilha)))));

		assertThat(linha(c, 9)).containsEntry("situacao", "JA_CADASTRADO");
		assertThat(mensagens(linha(c, 9))).containsExactly("Já cadastrado (desativado). Nada muda.");
	}

	// ===== CA-14 a CA-16 e CA-20, CA-21: importar e o registro =====

	@Test
	@SuppressWarnings("unchecked")
	void ca14_ca15_ca20_ca21_importaOsTresNovos_naoMudaOsJaCadastrados_eRegistra() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		byte[] planilha = exemplo().xlsx();
		Map<String, Object> ligacao = ligacaoConferida(admin, ARQUIVO, planilha);
		long historicoAntes = contarNaHml("select count(*) from movia.historico where entidade = 'onibus'");
		String dosQuinze = "select count(*) from movia.historico h join movia.veiculo v on v.id = h.registro_id "
				+ "where h.entidade = 'onibus' and v.prefixo between '1001' and '1015'";
		long dosQuinzeAntes = contarNaHml(dosQuinze);

		MockHttpServletResponse r = importar(admin, ARQUIVO, planilha, ligacao);

		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(201);
		assertThat(corpo(r)).containsEntry("arquivo", ARQUIVO).containsEntry("cadastrados", 3)
			.containsEntry("jaCadastrados", 15).containsEntry("comErro", 4);

		// CA-14: a lista, os contadores, o 1009 e os que não existem
		List<Map<String, Object>> frota = lista(chamar(admin, "/api/onibus"));
		assertThat(frota.stream().map(o -> (String) o.get("prefixo"))).contains("1019", "1020", "1021")
			.doesNotContain("1022", "1024", "1025", "1026");
		assertThat(frota.stream().filter(o -> (Boolean) o.get("ativo"))).hasSize(21);
		assertThat(frota.stream()
			.filter(o -> (Boolean) o.get("ativo")
					&& (Boolean) ((Map<String, Object>) o.get("situacaoDocumental")).get("indisponivel"))
			.map(o -> (String) o.get("prefixo"))).containsExactlyInAnyOrder("1011", "1021");
		assertThat(frota.stream().filter(o -> "1009".equals(o.get("prefixo"))).findFirst().orElseThrow())
			.containsEntry("kmAtual", 778310);
		assertThat(contarNaHml("select count(*) from movia.historico where entidade = 'onibus'")
				- historicoAntes).as("3 criações + 3 documentos do 1019 e do 1020 + 1 do 1021, nada nos 15").isEqualTo(7);
		assertThat(contarNaHml(dosQuinze)).as("nenhum dos 15 já cadastrados ganhou entrada").isEqualTo(dosQuinzeAntes);

		// CA-15: ficha, documentos e histórico do 1020; o 1021 parado
		String id1020 = idDo(admin, "1020");
		Map<String, Object> ficha = corpo(chamar(admin, "/api/onibus/" + id1020));
		assertThat(ficha).containsEntry("tipo", "onibus").containsEntry("modelo", "Mercedes-Benz OF-1721")
			.containsEntry("ano", 2024).containsEntry("lugares", 46).containsEntry("kmAtual", 12430)
			.containsEntry("arCondicionado", true).containsEntry("acessibilidade", false);
		assertThat(((Map<String, Object>) ficha.get("situacaoDocumental")).get("semData"))
			.isEqualTo(List.of("Licença de fretamento", "Aferição do cronotacógrafo"));
		List<Map<String, Object>> documentos = (List<Map<String, Object>>) corpo(
				chamar(admin, "/api/onibus/" + id1020 + "/documentos")).get("linhas");
		assertThat(documentos).extracting(d -> d.get("tipo") + " " + d.get("validade") + " " + d.get("situacao"))
			.containsExactly("CRLV 2027-01-15 EM_DIA", "Seguro APP/RC 2027-02-20 EM_DIA",
					"Licença de fretamento null SEM_DATA", "Aferição do cronotacógrafo null SEM_DATA");
		List<Map<String, Object>> historico = (List<Map<String, Object>>) corpo(
				chamar(admin, "/api/onibus/" + id1020 + "/historico")).get("itens");
		assertThat(historico).hasSize(3).allMatch(e -> "Marcela Bastos".equals(e.get("autorNome")));
		assertThat(historico.get(2)).containsEntry("operacao", "criacao")
			.containsEntry("detalhe", Map.of("planilha", ARQUIVO));
		assertThat(historico.subList(0, 2)).extracting(e -> ((Map<String, String>) e.get("detalhe")).get("documento"))
			.containsExactlyInAnyOrder("CRLV", "Seguro APP/RC");
		Map<String, Object> ficha1021 = corpo(chamar(admin, "/api/onibus/" + idDo(admin, "1021")));
		assertThat((Map<String, Object>) ficha1021.get("situacaoDocumental")).containsEntry("indisponivel", true);

		// CA-20: últimas importações e o detalhe
		List<Map<String, Object>> ultimas = lista(chamar(admin, "/api/importacoes/onibus"));
		assertThat(ultimas).hasSize(1);
		assertThat(ultimas.getFirst()).containsEntry("autorNome", "Marcela Bastos").containsEntry("arquivo", ARQUIVO)
			.containsEntry("importadoEm", "2026-10-06T09:40:00Z").containsEntry("cadastrados", 3)
			.containsEntry("jaCadastrados", 15).containsEntry("comErro", 4);
		Map<String, Object> detalhe = corpo(chamar(admin, "/api/importacoes/onibus/" + ultimas.getFirst().get("id")));
		assertThat((List<Map<String, Object>>) detalhe.get("cadastrados")).extracting(d -> d.get("rotulo"))
			.containsExactly("1019", "1020", "1021");
		assertThat((List<Map<String, Object>>) detalhe.get("cadastrados")).extracting(d -> d.get("id"))
			.contains(id1020);
		List<Map<String, Object>> comErro = (List<Map<String, Object>>) detalhe.get("linhasComErro");
		assertThat(comErro).extracting(l -> l.get("linha")).containsExactly(20, 21, 22, 24);
		assertThat(comErro.getFirst()).containsEntry("identificacao", List.of("1022", "AB12"))
			.containsEntry("mensagens", List.of("Placa no formato ABC1D23; Ano entre 1995 e 2027"));

		// CA-21: o registro no banco, sem objeto no storage (o seed não tem storage: nenhum arquivo foi enviado)
		assertThat(contarNaHml("""
				select count(*) from movia.importacao
				 where arquivo = 'frota-lessa-exemplo.xlsx' and aba = 'Frota' and linhas_lidas = 22 and cadastrados = 3
				   and ja_cadastrados = 15 and com_erro = 4 and autor_nome = 'Marcela Bastos'
				   and jsonb_array_length(lista_cadastrados) = 3 and jsonb_array_length(linhas_com_erro) = 4""")).isEqualTo(1);
		assertThat(contarNaHml("select count(*) from movia.documento d join movia.veiculo v on v.id = d.dono_id "
				+ "where v.prefixo in ('1019', '1020', '1021') and d.arquivo_chave is not null")).isZero();
	}

	@Test
	void ca16_importarDeNovoNaoDuplica_eAPlanilhaCorrigidaTrazOsTresQueFaltavam() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		PlanilhaDeTeste p = exemplo();
		byte[] planilha = p.xlsx();
		assertThat(importar(admin, ARQUIVO, planilha, ligacaoConferida(admin, ARQUIVO, planilha)).getStatus())
			.isEqualTo(201);

		Map<String, Object> ligacao = ligacaoDoCa6(corpo(ler(admin, ARQUIVO, planilha)));
		Map<String, Object> deNovo = corpo(conferir(admin, ARQUIVO, planilha, ligacao));
		assertThat(deNovo).containsEntry("novos", 0).containsEntry("jaCadastrados", 18).containsEntry("comErro", 4);
		ligacao.put("assinatura", deNovo.get("assinatura"));
		MockHttpServletResponse semNovos = importar(admin, ARQUIVO, planilha, ligacao);
		assertThat(semNovos.getStatus()).isEqualTo(422);
		assertThat(corpo(semNovos).get("title")).isEqualTo("Nenhum ônibus novo para importar.");

		byte[] corrigida = p.trocar("Frota", 20, 1, "RTE2B34")
			.trocar("Frota", 20, 4, 2022)
			.trocar("Frota", 22, 0, 1026)
			.remover("Frota", 24)
			.xlsx();
		Map<String, Object> c = corpo(conferir(admin, ARQUIVO, corrigida, ligacao));
		assertThat(c).containsEntry("novos", 3).containsEntry("comErro", 0);
		assertThat(linhas(c).stream().filter(l -> "NOVO".equals(l.get("situacao")))
			.map(l -> (String) ((List<?>) l.get("identificacao")).getFirst())).containsExactly("1022", "1024", "1026");
	}

	// ===== CA-17 a CA-19: concorrência e a API não confia na tela =====

	@Test
	void ca17_outroAdminCadastraO1020NoMeioDoCaminho_409ENadaGravado() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		byte[] planilha = exemplo().xlsx();
		Map<String, Object> ligacao = ligacaoConferida(admin, ARQUIVO, planilha);
		ClienteDaApi outro = entrar(criarUsuarioNaHml("administrador"));
		MockHttpServletResponse painel = mvc.perform(outro.comSessao(post("/api/onibus")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"prefixo":"1020","placa":"RTB5F12","tipo":"onibus","modelo":"Mercedes-Benz OF-1721","ano":2024,
					 "lugares":46,"arCondicionado":true,"acessibilidade":false}""")).andReturn().getResponse();
		assertThat(painel.getStatus()).isEqualTo(201);

		MockHttpServletResponse r = importar(admin, ARQUIVO, planilha, ligacao);

		assertThat(r.getStatus()).isEqualTo(409);
		Map<String, Object> problema = corpo(r);
		assertThat(problema.get("title")).isEqualTo(MUDOU);
		@SuppressWarnings("unchecked")
		Map<String, Object> atualizada = (Map<String, Object>) problema.get("conferencia");
		assertThat(atualizada).containsEntry("novos", 2).containsEntry("jaCadastrados", 16);
		assertThat(linha(atualizada, 18)).containsEntry("situacao", "JA_CADASTRADO");
		assertThat(prefixosNaFrota(admin)).doesNotContain("1019", "1021");
		assertThat(contarNaHml("select count(*) from movia.importacao")).isZero();
	}

	@Test
	void ca17_falhaNaGravacaoDoTerceiroDesfazTudo() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		byte[] planilha = exemplo().xlsx();
		Map<String, Object> ligacao = ligacaoConferida(admin, ARQUIVO, planilha);
		donoNaHml("""
				create function movia.falha_simulada_012() returns trigger language plpgsql as $$
				begin
				  if new.prefixo = '1021' then raise exception 'falha simulada no teste'; end if;
				  return new;
				end $$;
				create trigger falha_simulada_012 before insert on movia.veiculo
				   for each row execute function movia.falha_simulada_012();""");
		try {
			try {
				MockHttpServletResponse r = importar(admin, ARQUIVO, planilha, ligacao);
				assertThat(r.getStatus()).isGreaterThanOrEqualTo(500);
			}
			catch (Exception propagada) {
				// Sem tratador, o MockMvc devolve a exceção: a transação já foi desfeita.
			}
		}
		finally {
			donoNaHml("drop trigger falha_simulada_012 on movia.veiculo; drop function movia.falha_simulada_012();");
		}
		assertThat(prefixosNaFrota(admin)).doesNotContain("1019", "1020", "1021");
		assertThat(contarNaHml("select count(*) from movia.importacao")).isZero();
		assertThat(contarNaHml("select count(*) from movia.documento d where not exists "
				+ "(select 1 from movia.veiculo v where v.id = d.dono_id) and d.dono_tipo = 'veiculo'")).isZero();
	}

	@Test
	void ca17_doisImportarAoMesmoTempo_soUmGrava_oOutroRecebe409() throws Exception {
		ClienteDaApi primeira = entrar(ADMIN);
		ClienteDaApi segunda = entrar(ADMIN);
		byte[] planilha = exemplo().xlsx();
		Map<String, Object> ligacao = ligacaoConferida(primeira, ARQUIVO, planilha);
		ExecutorService duas = Executors.newFixedThreadPool(2);
		try {
			Callable<Integer> a = () -> importar(primeira, ARQUIVO, planilha, ligacao).getStatus();
			Callable<Integer> b = () -> importar(segunda, ARQUIVO, planilha, ligacao).getStatus();
			List<Future<Integer>> resultados = duas.invokeAll(List.of(a, b));
			List<Integer> status = new ArrayList<>();
			for (Future<Integer> f : resultados) {
				status.add(f.get());
			}
			assertThat(status).containsExactlyInAnyOrder(201, 409);
		}
		finally {
			duas.shutdownNow();
		}
		assertThat(contarNaHml("select count(*) from movia.importacao")).isEqualTo(1);
		assertThat(contarNaHml("select count(*) from movia.veiculo where prefixo in ('1019', '1020', '1021')")).isEqualTo(3);
	}

	@Test
	void ca19_aApiConfereALigacao_eIgnoraUmaListaDeLinhasEnviadaPelaTela() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		byte[] planilha = exemplo().xlsx();
		Map<String, Object> ligacao = ligacaoConferida(admin, ARQUIVO, planilha);
		@SuppressWarnings("unchecked")
		List<String> colunas = new ArrayList<>((List<String>) ligacao.get("colunas"));
		colunas.set(5, null);
		Map<String, Object> semLugares = new HashMap<>(ligacao);
		semLugares.put("colunas", colunas);

		MockHttpServletResponse r = importar(admin, ARQUIVO, planilha, semLugares);
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(corpo(r).get("title")).isEqualTo("Escolha a coluna de: Lugares.");
		assertThat(contarNaHml("select count(*) from movia.importacao")).isZero();

		MockMultipartFile linhasDaTela = new MockMultipartFile("linhas", "", MediaType.APPLICATION_JSON_VALUE,
				"[17, 18, 19, 20]".getBytes());
		MockHttpServletResponse ok = importar(admin, ARQUIVO, planilha, ligacao, linhasDaTela);
		assertThat(ok.getStatus()).isEqualTo(201);
		assertThat(corpo(ok)).containsEntry("cadastrados", 3);
		assertThat(prefixosNaFrota(admin)).doesNotContain("1022");
	}

	@Test
	void ca20_seisImportacoes_aparecemSoAsCincoMaisRecentes() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		for (int i = 0; i < 6; i++) {
			byte[] planilha = PlanilhaDeTeste.nova()
				.linha("Frota", 1, "Prefixo", "Placa", "Modelo", "Ano", "Lugares")
				.linha("Frota", 2, "20" + (10 + i), "RTH" + i + "A1" + i, "Marcopolo Torino", 2021, 44)
				.xlsx();
			String nome = "parte-" + (i + 1) + ".xlsx";
			Map<String, Object> leitura = corpo(ler(admin, nome, planilha));
			Map<String, Object> ligacao = new HashMap<>();
			ligacao.put("colunas", List.of("prefixo", "placa", "modelo", "ano", "lugares"));
			ligacao.put("assinatura", corpo(conferir(admin, nome, planilha, ligacao)).get("assinatura"));
			assertThat(leitura.get("arquivo")).isEqualTo(nome);
			assertThat(importar(admin, nome, planilha, ligacao).getStatus()).isEqualTo(201);
			// As seis no mesmo instante do relógio fixo: a ordem vem da gravação.
			donoNaHml("update movia.importacao set importado_em = importado_em + interval '" + i
					+ " minutes' where arquivo = '" + nome + "'");
		}

		List<Map<String, Object>> ultimas = lista(chamar(admin, "/api/importacoes/onibus"));

		assertThat(ultimas).extracting(u -> u.get("arquivo")).containsExactly("parte-6.xlsx", "parte-5.xlsx",
				"parte-4.xlsx", "parte-3.xlsx", "parte-2.xlsx");
	}

	// ===== CA-13: valores aceitos e recusados, sem RENAVAM nem chassi em nenhum lugar =====

	@Test
	void ca13_valoresAceitosERecusados_eNadaRepeteRenavamOuChassi(CapturedOutput saida) throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		LocalDate data = LocalDate.of(2027, 3, 10);
		PlanilhaDeTeste p = PlanilhaDeTeste.nova()
			.linha("Frota", 1, "Prefixo", "Placa", "Tipo", "Modelo", "Ano", "Lugares", "Km", "Ar", "RENAVAM", "Chassi",
					"Vencimento CRLV")
			// aceitos
			.linha("Frota", 2, 1030, "rtd-1a23", "micro-ônibus", "Volare", 2021, 30, "12.430", "S", "123456789", null, data)
			.linha("Frota", 3, "1031", "RTD1A24", "MICRO", "Volare", 2021, 30, "12430", "x", null, null, "10/03/2027")
			.linha("Frota", 4, "1032", "RTD1A25", "van", "Master", 2021, 15, null, "não", null, null, "10/03/27")
			.linha("Frota", 5, "1033", "RTD1A26", null, "Torino", 2021, 44, null, null, null, null, "2027-03-10")
			// recusados
			.linha("Frota", 6, "1040", "RTD1B20", "caminhão", "Torino", 2021, 44)
			.linha("Frota", 7, "1041", "RTD1B21", null, "Torino", 2021, 44, null, "talvez")
			.linha("Frota", 8, "1042", "RTD1B22", null, "Torino", 2021, "46,5")
			.linha("Frota", 9, "1043", "RTD1B23", null, "Torino", 2021, 44, null, null, null, null, "31/02/2027")
			.linha("Frota", 10, "1044", "RTD1B24", null, "Torino", 2021, 44, null, null, null, null, "07/10/2036")
			.linha("Frota", 11, "1045", "RTD1B25", null, "Torino", 2021, 44, null, null, null, null, "31/12/1999")
			.linha("Frota", 12, "1046", "RTD1B26", null, "Torino", 2021, 44, null, null, "00123456780")
			.linha("Frota", 13, "1047", "RTD1B27", null, "Torino", 2021, 44, null, null, null, "9MVTESTI202500019");
		byte[] planilha = p.xlsx();
		Map<String, Object> leitura = corpo(ler(admin, "valores.xlsx", planilha));
		Map<String, Object> ligacao = new HashMap<>();
		ligacao.put("colunas", List.of("prefixo", "placa", "tipo", "modelo", "ano", "lugares", "kmAtual", "arCondicionado",
				"renavam", "chassi", chaveDoCampo(leitura, "Validade: CRLV")));

		MockHttpServletResponse r = conferir(admin, "valores.xlsx", planilha, ligacao);
		Map<String, Object> c = corpo(r);

		for (int n = 2; n <= 5; n++) {
			assertThat(linha(c, n).get("situacao")).as("linha " + n + ": " + mensagens(linha(c, n))).isEqualTo("NOVO");
		}
		assertThat(linha(c, 2).get("identificacao")).isEqualTo(List.of("1030", "RTD1A23"));
		assertThat(mensagens(linha(c, 6))).containsExactly("Tipo: use Ônibus, Micro ou Van");
		assertThat(mensagens(linha(c, 7))).containsExactly("Ar-condicionado: use Sim ou Não");
		assertThat(mensagens(linha(c, 8))).containsExactly("Lugares: use um número inteiro");
		assertThat(mensagens(linha(c, 9))).containsExactly("CRLV: informe uma data válida (dd/mm/aaaa)");
		assertThat(mensagens(linha(c, 10))).containsExactly("CRLV: a validade pode ser no máximo 06/10/2036.");
		assertThat(mensagens(linha(c, 11))).containsExactly("CRLV: a validade precisa ser a partir de 01/01/2000.");
		assertThat(mensagens(linha(c, 12))).containsExactly("RENAVAM inválido. Confira os números.");
		assertThat(mensagens(linha(c, 13))).containsExactly("O chassi tem 17 letras e números, sem I, O e Q.");

		ligacao.put("assinatura", c.get("assinatura"));
		MockHttpServletResponse importada = importar(admin, "valores.xlsx", planilha, ligacao);
		assertThat(importada.getStatus()).isEqualTo(201);
		Map<String, Object> ficha = corpo(chamar(admin, "/api/onibus/" + idDo(admin, "1030")));
		assertThat(ficha).containsEntry("tipo", "micro").containsEntry("kmAtual", 12430)
			.containsEntry("arCondicionado", true).containsEntry("renavamMascarado", "*******6789");
		assertThat(corpo(chamar(admin, "/api/onibus/" + idDo(admin, "1031")))).containsEntry("tipo", "micro")
			.containsEntry("kmAtual", 12430);
		assertThat(corpo(chamar(admin, "/api/onibus/" + idDo(admin, "1032")))).containsEntry("tipo", "van")
			.containsEntry("arCondicionado", false);
		for (String prefixo : List.of("1030", "1031", "1032", "1033")) {
			@SuppressWarnings("unchecked")
			List<Map<String, Object>> aba = (List<Map<String, Object>>) corpo(
					chamar(admin, "/api/onibus/" + idDo(admin, prefixo) + "/documentos")).get("linhas");
			assertThat(aba.getFirst())
				.as(prefixo).containsEntry("validade", "2027-03-10");
		}

		String tudo = r.getContentAsString() + importada.getContentAsString()
				+ chamar(admin, "/api/importacoes/onibus").getContentAsString()
				+ chamar(admin, "/api/importacoes/onibus/" + corpo(importada).get("id")).getContentAsString()
				+ chamar(admin, "/api/onibus/" + idDo(admin, "1030") + "/historico").getContentAsString() + saida.getAll();
		assertThat(tudo).doesNotContain("00123456780", "9MVTESTI202500019");
		assertThat(contarNaHml("select count(*) from movia.historico where alteracoes::text like '%00123456789%' "
				+ "or alteracoes::text like '%00123456780%' or detalhe::text like '%9MVTESTI%'")).isZero();
		assertThat(contarNaHml("select count(*) from movia.importacao where linhas_com_erro::text like '%00123456780%' "
				+ "or linhas_com_erro::text like '%9MVTESTI202500019%'")).isZero();
	}

}
