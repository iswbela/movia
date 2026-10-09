package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.escala.VeiculosIndisponiveis;
import br.com.movia.escala.internal.ServicoDaEscala.ConflitoDoDia;
import br.com.movia.escala.internal.ServicoDaEscala.EscalaDoDia;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 015a com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo. Os cenários que mudam a massa (CA-3) rodam numa transação desfeita
 * no fim.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(EscalaComOSeedTest.Configuracao.class)
class EscalaComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final UUID IML = UUID.fromString("6f1c2a40-1e55-4a7a-9c1d-000000000001");
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final LocalDate D = BancoComOSeed.DIA_DA_MASSA;

	/**
	 * Faz o papel da 024 pelo ponto de extensão: os veículos daqui ficam "Na oficina". Vazio, não muda
	 * nada.
	 */
	static final class OficinaDeTeste implements VeiculosIndisponiveis {

		final Set<UUID> naOficina = ConcurrentHashMap.newKeySet();

		@Override
		public Map<UUID, Motivo> naData(Collection<UUID> veiculos, LocalDate dia) {
			Map<UUID, Motivo> motivos = new LinkedHashMap<>();
			veiculos.stream()
				.filter(naOficina::contains)
				.forEach(v -> motivos.put(v,
						new Motivo("na_oficina", "Na oficina", "está na oficina", "está na oficina")));
			return motivos;
		}

	}

	@TestConfiguration
	static class Configuracao {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

		@Bean
		OficinaDeTeste oficinaDeTeste() {
			return new OficinaDeTeste();
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_escala_seed");
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	ServicoDaEscala servico;

	@Autowired
	JdbcClient jdbc;

	@Autowired
	PlatformTransactionManager transacoes;

	@Autowired
	OficinaDeTeste oficina;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@AfterEach
	void esvaziarAOficina() {
		oficina.naOficina.clear();
	}

	@Test
	void ca1_quadroCom5Grupos12Fileiras53BlocosEOsChips_a007_a053_ea012() throws Exception {
		String corpo = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/escala"));

		assertThat(JsonPath.<String>read(corpo, "$.dia")).isEqualTo("2026-10-06");
		assertThat(JsonPath.<String>read(corpo, "$.agora")).isEqualTo("06:40");
		assertThat(JsonPath.<List<String>>read(corpo, "$.grupos[*].cliente")).hasSize(5)
			.startsWith("Mineração Pedra Alta");
		assertThat(JsonPath.<String>read(corpo, "$.grupos[0].turnos")).startsWith("A 06:00–14:00 · B 14:00–22:00");
		assertThat(JsonPath.<List<String>>read(corpo, "$.grupos[*].linhas[*].codigo")).hasSize(12)
			.startsWith("101", "102", "103", "104");
		assertThat(JsonPath.<List<Object>>read(corpo, "$.grupos[*].linhas[*].viagens[*]")).hasSize(53);
		assertThat(JsonPath.<List<String>>read(corpo, "$.grupos[*].linhas[?(@.codigo == '302')].veiculo"))
			.containsExactly("1009");
		assertThat(JsonPath.<Integer>read(corpo, "$.resumo.viagens")).isEqualTo(53);
		assertThat(JsonPath.<Integer>read(corpo, "$.resumo.concluidas")).isEqualTo(10);
		assertThat(JsonPath.<Integer>read(corpo, "$.resumo.emAndamento")).isEqualTo(4);
		assertThat(JsonPath.<Integer>read(corpo, "$.resumo.programadas")).isEqualTo(39);
		assertThat(JsonPath.<Integer>read(corpo, "$.resumo.bloqueantes")).isEqualTo(2);

		Map<String, Object> v007 = bloco(corpo, "007");
		assertThat(v007).containsEntry("veiculo", "1007")
			.containsEntry("status", "concluida")
			.containsEntry("atrasoMin", 41)
			.containsEntry("saida", "05:10");
		assertThat((List<?>) v007.get("conflitos")).isEmpty();
		assertThat(bloco(corpo, "053")).containsEntry("tipo", "extra")
			.containsEntry("saida", "17:40")
			.containsEntry("chegada", "18:20");
		Map<String, Object> v012 = bloco(corpo, "012");
		assertThat(v012).containsEntry("motorista", "Rogério Campos")
			.containsEntry("veiculo", "1003")
			.containsEntry("status", "em_andamento");
		assertThat((List<?>) v012.get("conflitos")).hasSize(1);
		assertThat(v012.get("id")).isNotNull();
	}

	@Test
	void ca2_exatamenteCf2ECf3ComOsTextos_blocosVermelhos_semCf1NemCf4_eNadaGravado() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		Map<String, String> antes = fotografia();

		String corpo = corpo(chamar(diretor, "/api/escala"));

		assertThat(fotografia()).as("nenhuma linha gravada").isEqualTo(antes);
		assertThat(JsonPath.<List<String>>read(corpo, "$.conflitos[*].texto")).containsExactly(
				"Rogério Campos não pode dirigir e está escalado em 2 viagens: 012 (06:05, em andamento) e 042 (21:05).",
				"Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: 053 (extra, 17:40–18:20) e 037 (18:05–18:30).");
		assertThat(JsonPath.<List<String>>read(corpo, "$.conflitos[*].tipo"))
			.containsExactly("MOTORISTA_NAO_PODE_DIRIGIR", "SOBREPOSICAO");
		assertThat(JsonPath.<List<String>>read(corpo, "$.conflitos[0].viagens[*].numero")).containsExactly("012",
				"042");
		assertThat(JsonPath.<List<String>>read(corpo, "$.conflitos[1].viagens[*].numero")).containsExactly("053",
				"037");
		for (String numero : List.of("012", "042", "053", "037")) {
			assertThat((List<?>) bloco(corpo, numero).get("conflitos")).as(numero).isNotEmpty();
		}
		for (String numero : List.of("031", "034", "051")) {
			assertThat((List<?>) bloco(corpo, numero).get("conflitos")).as(numero).isEmpty();
		}
		assertThat(corpo).doesNotContain("1002 (2018)", "completa 8 anos", "AVISO");
	}

	@Test
	void ca3_o1011NaViagem015GeraOConflitoDoParado() {
		EscalaDoDia escala = naImlDesfazendo(() -> {
			jdbc.sql("""
					update movia.viagem set veiculo_id = (select id from movia.veiculo where prefixo = '1011')
					 where data = ? and numero = 15""").param(D).update();
			return servico.montar(D, "06:40");
		});

		assertThat(escala.conflitos()).extracting(ConflitoDoDia::texto)
			.contains("Ônibus 1011 está parado (documento vencido) e continua escalado em 1 viagem: 015 (07:05).");
		assertThat(escala.resumo().bloqueantes()).isEqualTo(3);
	}

	@Test
	void ca3_a012ConcluidaFazOCf2CitarSoA042() {
		EscalaDoDia escala = naImlDesfazendo(() -> {
			jdbc.sql("update movia.viagem set status = 'concluida' where data = ? and numero = 12").param(D).update();
			return servico.montar(D, "06:40");
		});

		assertThat(escala.conflitos()).extracting(ConflitoDoDia::texto)
			.contains("Rogério Campos não pode dirigir e está escalado em 1 viagem: 042 (21:05).");
	}

	@Test
	void ca3_em16DeOutubroOSeguroDo1003VenceuEOConflitoCitaAsCincoViagens() {
		LocalDate dia16 = LocalDate.of(2026, 10, 16);
		EscalaDoDia escala = naImlDesfazendo(() -> {
			jdbc.sql("""
					update movia.viagem set data = ?, saida_prevista = saida_prevista + interval '10 days',
					       chegada_prevista = chegada_prevista + interval '10 days'
					 where data = ?""").param(dia16).param(D).update();
			return servico.montar(dia16, "06:40");
		});

		ConflitoDoDia do1003 = escala.conflitos()
			.stream()
			.filter(c -> c.texto().startsWith("Ônibus 1003 está parado"))
			.findFirst()
			.orElseThrow();
		assertThat(do1003.viagens()).extracting(ServicoDaEscala.ViagemCitada::numero)
			.containsExactly("012", "022", "028", "042", "048");
	}

	@Test
	void ca3_comA024ONaOficinaDo1009GeraOCf1() {
		EscalaDoDia escala = naImlDesfazendo(() -> {
			oficina.naOficina
				.add(jdbc.sql("select id from movia.veiculo where prefixo = '1009'").query(UUID.class).single());
			return servico.montar(D, "06:40");
		});

		assertThat(escala.conflitos()).extracting(ConflitoDoDia::texto).containsExactly(
				"Rogério Campos não pode dirigir e está escalado em 2 viagens: 012 (06:05, em andamento) e 042 (21:05).",
				"Ônibus 1009 está na oficina e continua escalado em 3 viagens: 031 (14:10), 034 (15:05) e 051 (23:53).",
				"Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: 053 (extra, 17:40–18:20) e 037 (18:05–18:30).");
	}

	@Test
	void ca4_livresComOsVeiculosOMotoristasEForaHoje() throws Exception {
		String corpo = corpo(chamar(entrar("diretor.lessa@exemplo.com.br"), "/api/escala"));

		assertThat(JsonPath.<List<String>>read(corpo, "$.livres.veiculos[*].prefixo")).containsExactly("1007", "1008",
				"1010", "1015", "1018", "1011");
		assertThat(JsonPath.<List<Boolean>>read(corpo, "$.livres.veiculos[*].disponivel")).containsExactly(true, true,
				true, true, true, false);
		assertThat(JsonPath.<String>read(corpo, "$.livres.veiculos[5].rotulo")).isEqualTo("Parado (documento)");
		assertThat(JsonPath.<String>read(corpo, "$.livres.veiculos[0].tipo")).isEqualTo("onibus");
		assertThat(JsonPath.<List<String>>read(corpo, "$.livres.motoristas[*].nome")).containsExactly("Adriano Gomes",
				"Anderson Rodrigues");
		assertThat(JsonPath.<List<Boolean>>read(corpo, "$.livres.motoristas[*].podeDirigir")).containsOnly(true);
		assertThat(JsonPath.<List<String>>read(corpo, "$.livres.foraHoje[*].nome")).containsExactly("Luiz Batista",
				"Sérgio Quintino", "Rafael Freitas");
		assertThat(JsonPath.<List<String>>read(corpo, "$.livres.foraHoje[*].texto")).containsExactly("Folga", "Folga",
				"Férias até 20/10/2026");
	}

	@Test
	void ca5_trafegoEAdministrativoVeem_manutencaoEClienteRecebem403() throws Exception {
		for (String email : List.of("julio.ramos@exemplo.com.br", "patricia.moura@exemplo.com.br")) {
			assertThat(chamar(entrar(email), "/api/escala").getStatus()).as(email).isEqualTo(200);
		}
		for (String email : List.of("edson.pires@exemplo.com.br", "renata.duarte@exemplo.com.br")) {
			assertThat(chamar(entrar(email), "/api/escala").getStatus()).as(email).isEqualTo(403);
		}
	}

	@Test
	void ca7_precisaDeVoceComOsDoisConflitos_manutencaoSemEles_evsSemNenhum() throws Exception {
		String corpo = corpo(entrar("diretor.lessa@exemplo.com.br").inicio());
		List<Map<String, Object>> daEscala = JsonPath.read(corpo, "$.cartoes[0].itens[?(@.rota == '/escala')]");

		assertThat(daEscala).extracting(i -> i.get("rotulo"))
			.containsExactly("Bloqueante · escala", "Bloqueante · horário");
		assertThat(daEscala).extracting(i -> (String) i.get("texto"))
			.satisfiesExactly(t -> assertThat(t).startsWith("Rogério Campos"),
					t -> assertThat(t).startsWith("Paulo Barbosa e a van 1016"));
		assertThat(daEscala).extracting(i -> i.get("acao")).containsOnly("Ver na escala");
		assertThat(daEscala).extracting(i -> i.get("severidade")).containsOnly("BLOQUEANTE");
		assertThat(JsonPath.<List<String>>read(corpo, "$.cartoes[0].itens[*].rotulo"))
			.contains("Bloqueante · documento");

		String manutencao = corpo(entrar("edson.pires@exemplo.com.br").inicio());
		assertThat(JsonPath.<List<Object>>read(manutencao, "$.cartoes[0].itens[?(@.rota == '/escala')]")).isEmpty();

		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		String evs = corpo(equipe.inicio());
		assertThat(JsonPath.<List<Object>>read(evs, "$.cartoes[0].itens[?(@.rota == '/escala')]")).isEmpty();
	}

	@Test
	void ca8_seedTem3AusenciasNaIml() throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			try (ResultSet rs = st.executeQuery("""
					select count(*), count(*) filter (where tipo = 'folga' and inicio = date '2026-10-06'
					                                  and fim = date '2026-10-06'),
					       count(*) filter (where tipo = 'ferias' and inicio = date '2026-09-21'
					                        and fim = date '2026-10-20')
					  from movia.ausencia_motorista""")) {
				rs.next();
				assertThat(rs.getInt(1)).isEqualTo(3);
				assertThat(rs.getInt(2)).isEqualTo(2);
				assertThat(rs.getInt(3)).isEqualTo(1);
			}
			c.rollback();
		}
	}

	// --- apoio ---

	/** Roda na IML numa transação que é desfeita no fim: a massa não muda para os outros testes. */
	private <T> T naImlDesfazendo(Supplier<T> acao) {
		TransactionTemplate transacao = new TransactionTemplate(transacoes);
		return EmpresaContexto.executarComo(IML, () -> transacao.execute(s -> {
			s.setRollbackOnly();
			return acao.get();
		}));
	}

	/** O conteúdo das tabelas que a escala lê, na IML, para provar que nada foi gravado. */
	private Map<String, String> fotografia() throws Exception {
		Map<String, String> foto = new LinkedHashMap<>();
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			for (String tabela : List.of("viagem", "viagem_trecho", "ausencia_motorista", "veiculo", "motorista",
					"documento", "historico", "linha", "escala_padrao", "ocorrencia")) {
				try (ResultSet rs = st.executeQuery("select count(*) || ':' || coalesce(md5(string_agg(t::text, '|' "
						+ "order by t::text)), '') from movia." + tabela + " t")) {
					rs.next();
					foto.put(tabela, rs.getString(1));
				}
			}
			c.rollback();
		}
		return foto;
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static Map<String, Object> bloco(String corpo, String numero) {
		List<Map<String, Object>> blocos = JsonPath.read(corpo,
				"$.grupos[*].linhas[*].viagens[?(@.numero == '" + numero + "')]");
		assertThat(blocos).as(numero).hasSize(1);
		return blocos.getFirst();
	}

}
