package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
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
 * Demanda 012b com a massa da HML (seed do perfil local, com o isolamento ligado) e o relógio em
 * 06/10/2026, 06:40 em São Paulo. A planilha de exemplo {@code motoristas-lessa-exemplo.xlsx} é gerada
 * aqui, com Rogério Campos, Hélio Correia e Sabrina Silva lidos do próprio seed. Antes de cada teste,
 * os motoristas, os ônibus e as importações criados por testes anteriores são apagados com o papel
 * dono, no contexto da HML (RLS).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
@Import(ImportacaoDeMotoristasComOSeedTest.ComRelogio.class)
class ImportacaoDeMotoristasComOSeedTest {

	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String ADMIN = "marcela.bastos@exemplo.com.br";
	static final String ARQUIVO = "motoristas-lessa-exemplo.xlsx";
	static final String ROGERIO = "9607d0b6-0e22-5623-97a7-b44a42f3c448";
	static final String SABRINA = "54aefc52-550c-5eb9-8414-3949410caad2";
	static final String HELIO = "b742f945-e924-5255-a8ea-2ae224937869";
	/** Os motoristas do seed têm telefone 319000010NN; os criados nos testes, não. */
	static final String CRIADOS = "select id from movia.motorista where telefone not like '319000010%'";
	static final JsonMapper JSON = JsonMapper.builder().build();
	static final String MUDOU = "O cadastro de motoristas mudou desde a conferência. Confira de novo antes de importar.";
	/** CPFs e números de CNH completos da planilha de exemplo, que nunca podem sair (RN-10). */
	static final List<String> SENSIVEIS = List.of("12345678909", "98765432100", "12345678900", "11122233396",
			"55544433322", "11122233344", "00000094535", "00933990731");

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_importacao_motoristas_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeEach
	void cadastroDoSeed() throws SQLException {
		donoNaHml("""
				delete from movia.historico where entidade = 'motorista' and registro_id in (%1$s);
				delete from movia.documento where dono_tipo = 'motorista' and dono_id in (%1$s);
				delete from movia.motorista where id in (%1$s);
				delete from movia.historico where entidade = 'onibus'
				   and registro_id in (select id from movia.veiculo where prefixo = '2090');
				delete from movia.veiculo where prefixo = '2090';
				delete from movia.importacao;
				""".formatted(CRIADOS));
	}

	// ===== A planilha de exemplo =====

	record DoSeed(String nome, String cpf, String telefone, String cnh, String categoria, LocalDate admissao,
			LocalDate validadeCnh, LocalDate toxicologico, LocalDate curso) {
	}

	DoSeed doSeed(String id) throws SQLException {
		try (Connection c = dono()) {
			c.setAutoCommit(false);
			contexto(c);
			try (PreparedStatement st = c.prepareStatement("""
					select m.nome, m.cpf, m.telefone, m.cnh_numero, m.cnh_categoria, m.admissao,
					       (select d.validade from movia.documento d join movia.tipo_documento t on t.id = d.tipo_id
					         where d.dono_id = m.id and d.atual and t.nome = 'CNH'),
					       (select d.validade from movia.documento d join movia.tipo_documento t on t.id = d.tipo_id
					         where d.dono_id = m.id and d.atual and t.nome = 'Exame toxicológico'),
					       (select d.validade from movia.documento d join movia.tipo_documento t on t.id = d.tipo_id
					         where d.dono_id = m.id and d.atual and t.nome = 'Curso de transporte coletivo')
					  from movia.motorista m where m.id = ?::uuid""")) {
				st.setString(1, id);
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					DoSeed d = new DoSeed(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4),
							rs.getString(5), rs.getObject(6, LocalDate.class), rs.getObject(7, LocalDate.class),
							rs.getObject(8, LocalDate.class), rs.getObject(9, LocalDate.class));
					c.commit();
					return d;
				}
			}
		}
	}

	static String cpfComPontos(String cpf) {
		return cpf.substring(0, 3) + "." + cpf.substring(3, 6) + "." + cpf.substring(6, 9) + "-" + cpf.substring(9);
	}

	static Object[] linhaDoSeed(DoSeed d, LocalDate validadeCnh) {
		return new Object[] { d.nome(), cpfComPontos(d.cpf()), d.telefone(), d.cnh(), d.categoria(), d.admissao(),
				validadeCnh, d.toxicologico(), d.curso() };
	}

	/** {@code motoristas-lessa-exemplo.xlsx} da seção "Dados de teste" da demanda. */
	PlanilhaDeTeste exemplo() throws SQLException {
		DoSeed rogerio = doSeed(ROGERIO);
		DoSeed sabrina = doSeed(SABRINA);
		assertThat(rogerio.toxicologico()).isEqualTo(LocalDate.of(2026, 10, 5));
		assertThat(sabrina.validadeCnh()).isEqualTo(LocalDate.of(2026, 10, 20));
		return PlanilhaDeTeste.nova()
			.linha("Motoristas", 1, "Nome", "CPF", "Celular", "CNH", "Cat.", "Admissão", "Validade CNH", "Toxicológico",
					"Curso")
			.linha("Motoristas", 2, linhaDoSeed(rogerio, rogerio.validadeCnh()))
			.linha("Motoristas", 3, linhaDoSeed(doSeed(HELIO), doSeed(HELIO).validadeCnh()))
			.linha("Motoristas", 4, linhaDoSeed(sabrina, LocalDate.of(2027, 10, 20)))
			.linha("Motoristas", 5, "Lívia Moreira", "123.456.789-09", "31 98877-6655", "12345678900", "D",
					LocalDate.of(2026, 10, 1), LocalDate.of(2030, 8, 15), LocalDate.of(2027, 9, 1), null)
			.linha("Motoristas", 6, "Otávio Prado", new BigDecimal("98765432100"), new BigDecimal("31977665544"),
					"55544433322", "AD", LocalDate.of(2024, 3, 15), LocalDate.of(2029, 5, 10), LocalDate.of(2026, 9, 20),
					LocalDate.of(2027, 6, 30))
			.linha("Motoristas", 7, "Joana Ribeiro", "123.456.789-00", "31 96655-4433", "11122233344", "B", null,
					LocalDate.of(2030, 2, 1), LocalDate.of(2027, 2, 1), LocalDate.of(2027, 2, 1))
			.linha("Motoristas", 8, "Marcos Teles", "111.222.333-96", "31 95544-3322", rogerio.cnh(), "E", null,
					LocalDate.of(2030, 3, 1), LocalDate.of(2027, 3, 1), LocalDate.of(2027, 3, 1));
	}

	// ===== Chamadas =====

	ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	MockHttpServletResponse enviar(ClienteDaApi api, String url, String nome, byte[] arquivo, Object ligacao)
			throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart(url);
		req.file(new MockMultipartFile("arquivo", nome, "application/octet-stream", arquivo));
		if (ligacao != null) {
			req.file(new MockMultipartFile("ligacao", "", MediaType.APPLICATION_JSON_VALUE, JSON.writeValueAsBytes(ligacao)));
		}
		req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	MockHttpServletResponse ler(ClienteDaApi api, String nome, byte[] arquivo) throws Exception {
		return enviar(api, "/api/importacoes/motoristas/leitura", nome, arquivo, null);
	}

	MockHttpServletResponse conferir(ClienteDaApi api, String nome, byte[] arquivo, Map<String, Object> ligacao)
			throws Exception {
		return enviar(api, "/api/importacoes/motoristas/conferencia", nome, arquivo, ligacao);
	}

	MockHttpServletResponse importar(ClienteDaApi api, String nome, byte[] arquivo, Map<String, Object> ligacao)
			throws Exception {
		return enviar(api, "/api/importacoes/motoristas", nome, arquivo, ligacao);
	}

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	static String texto(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> corpo(MockHttpServletResponse r) throws Exception {
		return JSON.readValue(texto(r), Map.class);
	}

	@SuppressWarnings("unchecked")
	static List<Map<String, Object>> lista(MockHttpServletResponse r) throws Exception {
		return JSON.readValue(texto(r), List.class);
	}

	@SuppressWarnings("unchecked")
	static List<Map<String, Object>> linhas(Map<String, Object> conferencia) {
		return (List<Map<String, Object>>) conferencia.get("linhas");
	}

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

	@SuppressWarnings("unchecked")
	static String chaveDoCampo(Map<String, Object> leitura, String rotulo) {
		return ((List<Map<String, Object>>) leitura.get("campos")).stream()
			.filter(c -> rotulo.equals(c.get("rotulo")))
			.map(c -> (String) c.get("chave"))
			.findFirst()
			.orElseThrow();
	}

	@SuppressWarnings("unchecked")
	static String rotuloDaSugestao(Map<String, Object> leitura, Map<String, Object> coluna) {
		if (coluna.get("sugestao") == null) {
			return "Não importar";
		}
		return ((List<Map<String, Object>>) leitura.get("campos")).stream()
			.filter(f -> f.get("chave").equals(coluna.get("sugestao")))
			.map(f -> (String) f.get("rotulo"))
			.findFirst()
			.orElseThrow();
	}

	/** As ligações do CA-3: as sugestões, com Toxicológico e Curso ligados à mão. */
	@SuppressWarnings("unchecked")
	static Map<String, Object> ligacaoDoCa3(Map<String, Object> leitura) {
		List<Map<String, Object>> colunas = (List<Map<String, Object>>) leitura.get("colunas");
		List<String> escolhas = new ArrayList<>(colunas.stream().map(c -> (String) c.get("sugestao")).toList());
		escolhas.set(7, chaveDoCampo(leitura, "Validade: Exame toxicológico"));
		escolhas.set(8, chaveDoCampo(leitura, "Validade: Curso de transporte coletivo"));
		Map<String, Object> ligacao = new HashMap<>();
		ligacao.put("aba", leitura.get("aba"));
		ligacao.put("colunas", escolhas);
		return ligacao;
	}

	Map<String, Object> ligacaoConferida(ClienteDaApi api, byte[] arquivo) throws Exception {
		Map<String, Object> ligacao = ligacaoDoCa3(corpo(ler(api, ARQUIVO, arquivo)));
		MockHttpServletResponse r = conferir(api, ARQUIVO, arquivo, ligacao);
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(200);
		ligacao.put("assinatura", corpo(r).get("assinatura"));
		return ligacao;
	}

	Map<String, Object> doCadastro(ClienteDaApi api, String nome) throws Exception {
		return lista(chamar(api, "/api/motoristas")).stream()
			.filter(m -> nome.equals(m.get("nome")))
			.findFirst()
			.orElseThrow();
	}

	List<String> nomes(ClienteDaApi api) throws Exception {
		return lista(chamar(api, "/api/motoristas")).stream().map(m -> (String) m.get("nome")).toList();
	}

	static void semSensiveis(String tudo) {
		for (String numero : SENSIVEIS) {
			assertThat(tudo).as("não pode conter " + numero).doesNotContain(numero);
		}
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

	String textoNaHml(String sql) throws SQLException {
		try (Connection c = dono()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
				StringBuilder s = new StringBuilder();
				while (rs.next()) {
					s.append(rs.getString(1)).append('\n');
				}
				c.commit();
				return s.toString();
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
		Map<String, Object> ligacao = ligacaoConferida(admin, planilha);
		assertThat(importar(admin, ARQUIVO, planilha, ligacao).getStatus()).isEqualTo(201);
		String importacao = (String) lista(chamar(admin, "/api/importacoes/motoristas")).getFirst().get("id");

		List<String> outros = new ArrayList<>(List.of("diretor.lessa@exemplo.com.br", "patricia.moura@exemplo.com.br",
				"julio.ramos@exemplo.com.br", "edson.pires@exemplo.com.br", "renata.duarte@exemplo.com.br"));
		outros.add(criarUsuarioNaHml("motorista"));
		for (String email : outros) {
			ClienteDaApi api = entrar(email);
			List<MockHttpServletResponse> respostas = List.of(ler(api, ARQUIVO, planilha),
					conferir(api, ARQUIVO, planilha, ligacao), importar(api, ARQUIVO, planilha, ligacao),
					chamar(api, "/api/importacoes/motoristas"),
					chamar(api, "/api/importacoes/motoristas/" + importacao));
			for (MockHttpServletResponse r : respostas) {
				assertThat(r.getStatus()).as(email).isEqualTo(403);
				assertThat(r.getContentType()).as(email).startsWith("application/problem+json");
				assertThat(corpo(r).get("title")).as(email).isEqualTo("Seu perfil não tem acesso a esta área.");
			}
		}
		assertThat(contarNaHml("select count(*) from movia.importacao")).isEqualTo(1);
	}

	// ===== CA-2: separadas da frota =====

	@Test
	void ca2_aImportacaoDeOnibusNaoApareceNasDeMotoristas_eContinuaNaDaFrota() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		byte[] frota = PlanilhaDeTeste.nova()
			.linha("Frota", 1, "Prefixo", "Placa", "Modelo", "Ano", "Lugares")
			.linha("Frota", 2, "2090", "RTJ9A90", "Marcopolo Torino", 2021, 44)
			.xlsx();
		Map<String, Object> ligacao = new HashMap<>();
		ligacao.put("colunas", List.of("prefixo", "placa", "modelo", "ano", "lugares"));
		ligacao.put("assinatura",
				corpo(enviar(admin, "/api/importacoes/onibus/conferencia", "frota.xlsx", frota, ligacao)).get("assinatura"));
		assertThat(enviar(admin, "/api/importacoes/onibus", "frota.xlsx", frota, ligacao).getStatus()).isEqualTo(201);

		assertThat(lista(chamar(admin, "/api/importacoes/motoristas"))).isEmpty();
		assertThat(lista(chamar(admin, "/api/importacoes/onibus"))).extracting(u -> u.get("arquivo"))
			.containsExactly("frota.xlsx");
	}

	// ===== CA-3 e CA-4: ligação e amostras mascaradas =====

	@Test
	@SuppressWarnings("unchecked")
	void ca3_ca4_sugestoesSemBlocoDePadroes_eAmostrasMascaradasNoServidor() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		MockHttpServletResponse r = ler(admin, ARQUIVO, exemplo().xlsx());
		Map<String, Object> leitura = corpo(r);

		// CA-3
		assertThat(leitura.get("linhas")).isEqualTo(7);
		List<Map<String, Object>> colunas = (List<Map<String, Object>>) leitura.get("colunas");
		assertThat(colunas).extracting(c -> c.get("titulo")).containsExactly("Nome", "CPF", "Celular", "CNH", "Cat.",
				"Admissão", "Validade CNH", "Toxicológico", "Curso");
		assertThat(colunas.stream().map(c -> rotuloDaSugestao(leitura, c))).containsExactly("Nome completo", "CPF",
				"Telefone", "Número da CNH", "Categoria da CNH", "Admissão", "Validade: CNH", "Não importar",
				"Não importar");
		assertThat((List<?>) leitura.get("padroes")).as("sem bloco 'Para as linhas sem essa informação'").isEmpty();
		assertThat(((List<Map<String, Object>>) leitura.get("campos")).stream().filter(f -> (Boolean) f.get("obrigatorio"))
			.map(f -> f.get("rotulo"))).containsExactly("Nome completo", "CPF", "Telefone", "Número da CNH",
					"Categoria da CNH");
		Map<String, Object> ligacao = ligacaoDoCa3(leitura);
		assertThat(conferir(admin, ARQUIVO, exemplo().xlsx(), ligacao).getStatus()).isEqualTo(200);

		// CA-4
		DoSeed rogerio = doSeed(ROGERIO);
		DoSeed helio = doSeed(HELIO);
		DoSeed sabrina = doSeed(SABRINA);
		for (int i : List.of(1, 2, 3)) {
			assertThat((List<String>) colunas.get(i).get("exemplos")).as(colunas.get(i).get("titulo").toString())
				.hasSize(3)
				.allMatch(t -> t.matches("\\*{7}\\d{4}"));
		}
		assertThat(colunas.get(1).get("exemplos")).isEqualTo(List.of("*******" + rogerio.cpf().substring(7),
				"*******" + helio.cpf().substring(7), "*******" + sabrina.cpf().substring(7)));
		assertThat(colunas.get(0).get("exemplos")).isEqualTo(List.of("Rogério Campos", "Hélio Correia", "Sabrina Silva"));
		assertThat(colunas.get(4).get("exemplos")).isEqualTo(List.of(rogerio.categoria(), helio.categoria(),
				sabrina.categoria()));
		assertThat((List<String>) colunas.get(6).get("exemplos")).hasSize(3).allMatch(t -> t.matches("\\d{2}/\\d{2}/\\d{4}"));
		assertThat(texto(r)).doesNotContain("12345678909", "98765432100", "12345678900", "31988776655",
				rogerio.cpf(), rogerio.cnh(), rogerio.telefone());
	}

	// ===== CA-5: resumo e linhas =====

	@Test
	@SuppressWarnings("unchecked")
	void ca5_resumoELinhas_semCpfNemCnhCompletosNaRespostaNemNoLog(CapturedOutput saida) throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		byte[] planilha = exemplo().xlsx();
		Map<String, Object> ligacao = ligacaoDoCa3(corpo(ler(admin, ARQUIVO, planilha)));

		MockHttpServletResponse r = conferir(admin, ARQUIVO, planilha, ligacao);
		Map<String, Object> c = corpo(r);

		assertThat(c).containsEntry("linhasLidas", 7).containsEntry("novos", 2).containsEntry("jaCadastrados", 3)
			.containsEntry("comErro", 2);
		assertThat((Map<String, Object>) c.get("marcas")).containsEntry("sem_data", 1)
			.containsEntry("nao_pode_dirigir", 1);
		assertThat(c.get("identificacao")).isEqualTo(List.of("Nome", "CPF"));
		assertThat(linhas(c)).extracting(l -> ((Number) l.get("linha")).intValue()).containsExactly(7, 8, 5, 6, 2, 3, 4);

		assertThat(linha(c, 7)).containsEntry("situacao", "COM_ERRO")
			.containsEntry("identificacao", List.of("Joana Ribeiro", ""));
		assertThat(mensagens(linha(c, 7))).containsExactly("CPF inválido. Confira os números.; Categoria da CNH: use D ou E");
		assertThat(linha(c, 8)).containsEntry("situacao", "COM_ERRO")
			.containsEntry("identificacao", List.of("Marcos Teles", "***.222.333-**"));
		assertThat(mensagens(linha(c, 8))).containsExactly("Esta CNH já é de Rogério Campos.");
		assertThat(linha(c, 5)).containsEntry("situacao", "NOVO")
			.containsEntry("identificacao", List.of("Lívia Moreira", "***.456.789-**"));
		assertThat(mensagens(linha(c, 5))).containsExactly("Sem data: curso de transporte coletivo");
		assertThat(linha(c, 6)).containsEntry("situacao", "NOVO")
			.containsEntry("identificacao", List.of("Otávio Prado", "***.654.321-**"));
		assertThat(mensagens(linha(c, 6)))
			.containsExactly("Vai entrar como “Não pode dirigir”: exame toxicológico venceu em 20/09/2026.");
		for (int n : List.of(2, 3, 4)) {
			assertThat(linha(c, n).get("situacao")).as("linha " + n).isEqualTo("JA_CADASTRADO");
			assertThat(((List<String>) linha(c, n).get("identificacao")).get(1)).matches("\\*{3}\\.\\d{3}\\.\\d{3}-\\*{2}");
		}
		assertThat(mensagens(linha(c, 2))).containsExactly("Já cadastrado, sem mudança.");
		assertThat(mensagens(linha(c, 3))).containsExactly("Já cadastrado, sem mudança.");
		assertThat(mensagens(linha(c, 4))).containsExactly("Já cadastrado. A planilha tem outro valor em: Validade da CNH "
				+ "(planilha 20/10/2027; sistema 20/10/2026). Nada muda: para corrigir, use “Editar” na ficha.");

		semSensiveis(texto(r) + saida.getAll());
		assertThat(contarNaHml("select count(*) from movia.importacao")).as("conferir não registra").isZero();
	}

	// ===== CA-6: valores aceitos e recusados =====

	/** Um CPF com os dígitos verificadores certos, a partir dos 9 primeiros. */
	static String cpf(String nove) {
		String cpf = nove;
		for (int tamanho = 9; tamanho <= 10; tamanho++) {
			int soma = 0;
			for (int i = 0; i < tamanho; i++) {
				soma += (cpf.charAt(i) - '0') * (tamanho + 1 - i);
			}
			int resto = soma % 11;
			cpf += resto < 2 ? 0 : 11 - resto;
		}
		return cpf;
	}

	@Test
	void ca6_valoresAceitosERecusados() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		DoSeed rogerio = doSeed(ROGERIO);
		assertThat(rogerio.cpf()).isEqualTo("00933990731");
		LocalDate admissao = LocalDate.of(2025, 2, 3);
		PlanilhaDeTeste p = PlanilhaDeTeste.nova()
			.linha("Motoristas", 1, "Nome", "CPF", "Celular", "CNH", "Cat.", "Admissão")
			// aceitos
			.linha("Motoristas", 2, "Rogério Campos", new BigDecimal("933990731"), rogerio.telefone(), rogerio.cnh(), "D",
					rogerio.admissao())
			.linha("Motoristas", 3, "Teste Um", cpf("710000001"), new BigDecimal("31988776655"), new BigDecimal("123456789"),
					"d", admissao)
			.linha("Motoristas", 4, "Teste Dois", cpf("710000002"), "(31) 98877-6601", "71000000002", "AD", null)
			.linha("Motoristas", 5, "Teste Três", cpf("710000003"), "31 98877-6602", "71000000003", "AE", null)
			// recusados
			.linha("Motoristas", 6, "Teste Quatro", cpf("710000004"), "31 98877-6603", "71000000004", "B", null)
			.linha("Motoristas", 7, "Teste Cinco", cpf("710000005"), "8877-6655", "71000000005", "D", null)
			.linha("Motoristas", 8, "Teste Seis", cpf("710000006"), "31 98877-6604", "71000000006", "D", "07/10/2026")
			.linha("Motoristas", 9, "Teste Sete", cpf("710000007"), "31 98877-6605", "71000000007", "D", null)
			.linha("Motoristas", 10, "Teste Oito", cpf("710000007"), "31 98877-6606", "71000000008", "D", null);
		byte[] planilha = p.xlsx();
		Map<String, Object> ligacao = new HashMap<>();
		ligacao.put("colunas", List.of("nome", "cpf", "telefone", "cnhNumero", "cnhCategoria", "admissao"));

		MockHttpServletResponse r = conferir(admin, "valores.xlsx", planilha, ligacao);
		Map<String, Object> c = corpo(r);

		assertThat(linha(c, 2).get("situacao")).as(mensagens(linha(c, 2)).toString()).isEqualTo("JA_CADASTRADO");
		assertThat(mensagens(linha(c, 2))).containsExactly("Já cadastrado, sem mudança.");
		for (int n = 3; n <= 5; n++) {
			assertThat(linha(c, n).get("situacao")).as("linha " + n + ": " + mensagens(linha(c, n))).isEqualTo("NOVO");
		}
		assertThat(mensagens(linha(c, 6))).containsExactly("Categoria da CNH: use D ou E");
		assertThat(mensagens(linha(c, 7))).containsExactly("Telefone com DDD, ex.: (31) 91234-5678");
		assertThat(mensagens(linha(c, 8))).containsExactly("Admissão: a admissão não pode ser depois de hoje");
		assertThat(mensagens(linha(c, 9))).containsExactly("CPF repetido na planilha (linhas 9 e 10).");
		assertThat(mensagens(linha(c, 10))).containsExactly("CPF repetido na planilha (linhas 9 e 10).");
		assertThat(texto(r)).doesNotContain(cpf("710000007"));

		ligacao.put("assinatura", c.get("assinatura"));
		assertThat(importar(admin, "valores.xlsx", planilha, ligacao).getStatus()).isEqualTo(201);
		Map<String, Object> um = corpo(chamar(admin, "/api/motoristas/" + doCadastro(admin, "Teste Um").get("id")));
		assertThat(um).containsEntry("cnhCategoria", "D").containsEntry("telefone", "31988776655")
			.containsEntry("cnhNumeroMascarado", "*******6789").containsEntry("admissao", "2025-02-03");
		assertThat(doCadastro(admin, "Teste Dois")).containsEntry("cnhCategoria", "D");
		assertThat(doCadastro(admin, "Teste Três")).containsEntry("cnhCategoria", "E");
		assertThat(contarNaHml("select count(*) from movia.motorista where cnh_numero = '00123456789'")).isEqualTo(1);
	}

	// ===== CA-7, CA-8 e CA-10: importar, ficha, histórico e registro =====

	@Test
	@SuppressWarnings("unchecked")
	void ca7_ca8_ca10_importaOsDoisNovos_naoMudaOsJaCadastrados_eRegistraSemDadoPessoalDosErros(CapturedOutput saida)
			throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		byte[] planilha = exemplo().xlsx();
		Map<String, Object> ligacao = ligacaoConferida(admin, planilha);
		String dosTres = "select count(*) from movia.historico where entidade = 'motorista' and registro_id in ('"
				+ ROGERIO + "', '" + HELIO + "', '" + SABRINA + "')";
		long dosTresAntes = contarNaHml(dosTres);
		int antes = nomes(admin).size();

		MockHttpServletResponse r = importar(admin, ARQUIVO, planilha, ligacao);

		// CA-7
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(201);
		assertThat(corpo(r)).containsEntry("arquivo", ARQUIVO).containsEntry("cadastrados", 2)
			.containsEntry("jaCadastrados", 3).containsEntry("comErro", 2);
		assertThat(antes).isEqualTo(31);
		assertThat(nomes(admin)).hasSize(33).contains("Lívia Moreira", "Otávio Prado")
			.doesNotContain("Joana Ribeiro", "Marcos Teles");
		Map<String, Object> livia = doCadastro(admin, "Lívia Moreira");
		Map<String, Object> otavio = doCadastro(admin, "Otávio Prado");
		assertThat((Map<String, Object>) livia.get("situacaoDocumental")).containsEntry("indisponivel", false);
		assertThat(otavio).containsEntry("cnhCategoria", "D");
		assertThat((Map<String, Object>) otavio.get("situacaoDocumental")).containsEntry("indisponivel", true)
			.containsEntry("vencidos",
					List.of(Map.of("tipo", "Exame toxicológico", "validade", "2026-09-20", "aberturaRegistrada", true)));
		List<Map<String, Object>> docsDaSabrina = (List<Map<String, Object>>) corpo(
				chamar(admin, "/api/motoristas/" + SABRINA + "/documentos")).get("linhas");
		assertThat(docsDaSabrina.stream().filter(d -> "CNH".equals(d.get("tipo"))).findFirst().orElseThrow())
			.containsEntry("validade", "2026-10-20");
		assertThat(contarNaHml(dosTres)).as("nenhum dos 3 já cadastrados ganhou entrada").isEqualTo(dosTresAntes);

		// CA-8
		String idOtavio = (String) otavio.get("id");
		Map<String, Object> ficha = corpo(chamar(admin, "/api/motoristas/" + idOtavio));
		assertThat(ficha).containsEntry("cpfMascarado", "***.654.321-**")
			.containsEntry("cnhNumeroMascarado", "*******3322");
		List<Map<String, Object>> documentos = (List<Map<String, Object>>) corpo(
				chamar(admin, "/api/motoristas/" + idOtavio + "/documentos")).get("linhas");
		assertThat(documentos).extracting(d -> d.get("tipo") + " " + d.get("validade") + " " + d.get("situacao"))
			.containsExactly("CNH 2029-05-10 EM_DIA", "Curso de transporte coletivo 2027-06-30 EM_DIA",
					"Exame toxicológico 2026-09-20 VENCIDO");
		MockHttpServletResponse respostaDoHistorico = chamar(admin, "/api/motoristas/" + idOtavio + "/historico");
		List<Map<String, Object>> historico = (List<Map<String, Object>>) corpo(respostaDoHistorico).get("itens");
		assertThat(historico).hasSize(4).allMatch(e -> "Marcela Bastos".equals(e.get("autorNome")));
		assertThat(historico.get(3)).containsEntry("operacao", "criacao").containsEntry("detalhe", Map.of("planilha", ARQUIVO));
		assertThat(historico.subList(0, 3)).extracting(e -> ((Map<String, String>) e.get("detalhe")).get("documento"))
			.containsExactlyInAnyOrder("CNH", "Curso de transporte coletivo", "Exame toxicológico");
		List<Map<String, Object>> alteracoes = (List<Map<String, Object>>) historico.get(3).get("alteracoes");
		assertThat(alteracoes.stream().filter(a -> List.of("cpf", "cnhNumero").contains(a.get("campo"))))
			.hasSize(2)
			.allMatch(a -> Boolean.TRUE.equals(a.get("sensivel")));
		assertThat(contarNaHml("select count(*) from movia.historico where entidade = 'motorista' and registro_id = '"
				+ idOtavio + "' and (alteracoes::text like '%98765432100%' or alteracoes::text like '%55544433322%')"))
			.isZero();

		// CA-10: o registro no banco
		String idLivia = (String) livia.get("id");
		assertThat(contarNaHml("""
				select count(*) from movia.importacao
				 where o_que = 'motoristas' and arquivo = 'motoristas-lessa-exemplo.xlsx' and linhas_lidas = 7
				   and cadastrados = 2 and ja_cadastrados = 3 and com_erro = 2 and autor_nome = 'Marcela Bastos'
				   and importado_em = '2026-10-06T09:40:00Z' and autor_id is not null
				   and lista_cadastrados @> '[{"id": "%s"}, {"id": "%s"}]'::jsonb
				   and jsonb_array_length(lista_cadastrados) = 2""".formatted(idLivia, idOtavio))).isEqualTo(1);
		String registro = textoNaHml("select lista_cadastrados::text || linhas_com_erro::text from movia.importacao");
		assertThat(registro).doesNotContain("Joana Ribeiro", "Marcos Teles", "Lívia", "Otávio", "***");
		semSensiveis(registro);
		assertThat(registro).doesNotContain("96655", "95544", "31988776655", "31977665544");
		assertThat(textoNaHml("select linhas_com_erro::text from movia.importacao")).contains("\"linha\": 7")
			.contains("\"linha\": 8")
			.contains("\"identificacao\": []")
			.contains("Esta CNH já é de Rogério Campos.");
		assertThat(contarNaHml("select count(*) from movia.documento where dono_id in ('" + idLivia + "', '" + idOtavio
				+ "') and arquivo_chave is not null")).as("o storage não ganhou objeto").isZero();

		// CA-10: o detalhe em "Últimas importações"
		List<Map<String, Object>> ultimas = lista(chamar(admin, "/api/importacoes/motoristas"));
		assertThat(ultimas).hasSize(1);
		assertThat(ultimas.getFirst()).containsEntry("autorNome", "Marcela Bastos").containsEntry("cadastrados", 2)
			.containsEntry("jaCadastrados", 3).containsEntry("comErro", 2);
		MockHttpServletResponse detalhe = chamar(admin, "/api/importacoes/motoristas/" + ultimas.getFirst().get("id"));
		Map<String, Object> d = corpo(detalhe);
		assertThat((List<Map<String, Object>>) d.get("cadastrados")).extracting(x -> x.get("id") + " " + x.get("rotulo"))
			.containsExactly(idLivia + " Lívia Moreira", idOtavio + " Otávio Prado");
		List<Map<String, Object>> comErro = (List<Map<String, Object>>) d.get("linhasComErro");
		assertThat(comErro).extracting(l -> l.get("linha")).containsExactly(7, 8);
		assertThat(comErro.get(0)).containsEntry("identificacao", List.of()).containsEntry("mensagens",
				List.of("CPF inválido. Confira os números.; Categoria da CNH: use D ou E"));
		assertThat(comErro.get(1)).containsEntry("mensagens", List.of("Esta CNH já é de Rogério Campos."));

		semSensiveis(texto(r) + texto(detalhe) + texto(respostaDoHistorico) + saida.getAll());
	}

	// ===== CA-9: todos ou nenhum e mudança no meio =====

	@Test
	void ca9_outroAdminCadastraLiviaNoMeioDoCaminho_409ENadaGravado() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		byte[] planilha = exemplo().xlsx();
		Map<String, Object> ligacao = ligacaoConferida(admin, planilha);
		ClienteDaApi outro = entrar(criarUsuarioNaHml("administrador"));
		MockHttpServletResponse painel = mvc.perform(outro.comSessao(post("/api/motoristas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"nome":"Lívia Moreira","cpf":"123.456.789-09","telefone":"(31) 98877-6655",
					 "cnhNumero":"12345678900","cnhCategoria":"D","admissao":"2026-10-01"}""")).andReturn().getResponse();
		assertThat(painel.getStatus()).as(texto(painel)).isEqualTo(201);

		MockHttpServletResponse r = importar(admin, ARQUIVO, planilha, ligacao);

		assertThat(r.getStatus()).isEqualTo(409);
		Map<String, Object> problema = corpo(r);
		assertThat(problema.get("title")).isEqualTo(MUDOU);
		@SuppressWarnings("unchecked")
		Map<String, Object> atualizada = (Map<String, Object>) problema.get("conferencia");
		assertThat(atualizada).containsEntry("novos", 1).containsEntry("jaCadastrados", 4);
		assertThat(linha(atualizada, 5)).containsEntry("situacao", "JA_CADASTRADO");
		assertThat(nomes(admin)).doesNotContain("Otávio Prado");
		assertThat(contarNaHml("select count(*) from movia.importacao")).isZero();
		semSensiveis(texto(r));
	}

}
