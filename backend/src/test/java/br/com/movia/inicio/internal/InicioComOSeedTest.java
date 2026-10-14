package br.com.movia.inicio.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 019a: o {@code GET /api/inicio} com a massa da IML (seed do perfil local, com o
 * isolamento ligado) e o relógio dos testes, 06/10/2026, 06:40 em São Paulo. A conferência de prazos das
 * 04:30 concluiu (017b): sem ela, o administrador e o diretor veriam o item "Sistema · prazos" às 06:40.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(InicioComOSeedTest.ComRelogio.class)
class InicioComOSeedTest {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";

	static final class RelogioAjustavel extends Clock {

		volatile Instant agora = DEMO;

		@Override
		public ZoneId getZone() {
			return FUSO;
		}

		@Override
		public Clock withZone(ZoneId zona) {
			return Clock.fixed(agora, zona);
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

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_inicio_seed");
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	RelogioAjustavel relogio;

	@AfterEach
	void voltarODia() {
		relogio.agora = DEMO;
	}

	/** 017b: a conferência de prazos das 04:30 concluiu na IML e na EVS, como no dia normal. */
	@BeforeEach
	void conferenciaDasQuatroEMeiaConcluida() throws java.sql.SQLException {
		String url = PostgresDeTeste.container().getJdbcUrl().replace("/movia", "/movia_inicio_seed");
		for (String empresa : List.of("6f1c2a40-1e55-4a7a-9c1d-000000000001", EVS)) {
			try (java.sql.Connection c = java.sql.DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO,
					PostgresDeTeste.SENHA_DONO); java.sql.Statement st = c.createStatement()) {
				c.setAutoCommit(false);
				st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
				st.execute("""
						insert into movia.conferencia_de_prazos (id, empresa_id, dia, iniciada_em, terminada_em, inicio,
						    resultado)
						select gen_random_uuid(), movia.empresa_atual(), date '2026-10-06',
						       timestamptz '2026-10-06 04:30-03', timestamptz '2026-10-06 04:30-03', 'agendada', 'concluida'
						 where not exists (select 1 from movia.conferencia_de_prazos where dia = date '2026-10-06')""");
				c.commit();
			}
		}
	}

	@Test
	void ca1_diretorVeOsSeteCartoesNaOrdemComOsNumerosDaMassa() throws Exception {
		String corpo = inicio(entrar("diretor.lessa@exemplo.com.br"));

		assertThat(JsonPath.<String>read(corpo, "$.empresa.codigo")).isEqualTo("IML");
		assertThat(JsonPath.<String>read(corpo, "$.atualizadoEm")).isEqualTo("2026-10-06T09:40:00Z");
		assertThat(JsonPath.<List<String>>read(corpo, "$.cartoes[*].titulo")).containsExactly("Precisa de você agora",
				"Viagens de hoje", "Em viagem agora", "Frota e motoristas", "Alertas e ocorrências", "Setembro",
				"Próximos 30 dias");
		assertThat(JsonPath.<List<Integer>>read(corpo, "$.cartoes[*].ordem")).containsExactly(0, 1, 2, 3, 4, 5, 6);

		// Frota e motoristas (com a oficina da 024: o 1009 e o 1015)
		assertThat(numeros(corpo, "frota")).containsExactly("15 de 18 aptos", "2 na oficina", "1 parado por documento");
		assertThat(links(corpo, "frota")).containsExactly("/cadastros/onibus", "/manutencao?aba=os",
				"/cadastros/onibus?situacao=parado");
		assertThat(numeros(corpo, "motoristas")).containsExactly("31 motoristas", "30 podem dirigir",
				"1 não pode dirigir");
		assertThat(links(corpo, "motoristas")).containsExactly(null, "/cadastros/motoristas?situacao=pode",
				"/cadastros/motoristas?situacao=nao-pode");

		// Alertas: 5 vencidos · 2 críticos · 4 atenção (com as 3 preventivas da 017a e o aviso do 1009 da 016c),
		// cada um leva ao grupo da tela (016a), e os 3 documentos mais urgentes
		assertThat(numeros(corpo, "alertas")).containsExactly("5 vencidos", "2 críticos", "4 atenção");
		assertThat(links(corpo, "alertas")).containsExactly("/alertas?severidade=vencido",
				"/alertas?severidade=critico", "/alertas?severidade=atencao");
		assertThat(JsonPath.<List<String>>read(corpo, bloco("alertas") + ".lista[*].texto")).containsExactly(
				"Licença de fretamento — ônibus 1011", "Exame toxicológico — Rogério Campos",
				"Seguro APP/RC — ônibus 1003");
		assertThat(JsonPath.<List<String>>read(corpo, bloco("alertas") + ".lista[*].complemento"))
			.containsExactly("vencido há 6 dias", "vencido há 1 dia", "vence em 9 dias");

		// Precisa de você agora
		List<Map<String, Object>> itens = JsonPath.read(corpo, "$.cartoes[0].itens");
		// Os bloqueantes primeiro, do mais antigo para o mais novo (os da escala, 015a, pela saída da primeira
		// viagem); depois a quebra em tratamento (023, CA-7), que é crítica e, ligada ao aviso e à OS-0241, aparece
		// uma vez só, com o conserto e "Ver ordem de serviço" (016c, CA-1). O documento e a escala de Rogério
		// Campos viram um cartão só (polimento do Início).
		assertThat(itens).extracting(i -> i.get("texto")).containsExactly(
				"Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.",
				"Rogério Campos não pode dirigir: exame toxicológico venceu em 05/10/2026. Está escalado em 2 viagens: 012 (06:05, em andamento) e 042 (21:05).",
				"Ônibus 1009 está na oficina e continua escalado em 3 viagens: 031 (14:10), 034 (15:05) e 051 (23:53).",
				"Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: 053 (extra, 17:40–18:20) e 037 (18:05–18:30).",
				"Ônibus 1009 quebrou na linha 302 às 05:28. Conserto: OS-0241, em diagnóstico.");
		assertThat(itens.get(4)).containsEntry("rotulo", "Quebra · em tratamento")
			.containsEntry("acao", "Ver ordem de serviço")
			.containsEntry("severidade", "CRITICO");
		assertThat((String) itens.get(4).get("rota")).matches("/manutencao/os/[0-9a-f-]{36}");
		assertThat(itens.get(0)).containsEntry("rotulo", "Bloqueante · documento")
			.containsEntry("acao", "Ver documentos");
		assertThat((String) itens.get(0).get("rota")).matches("/cadastros/onibus/[0-9a-f-]{36}\\?aba=documentos");
		// O cartão de Rogério Campos: o rótulo do documento e a ação da escala, que é o problema de hoje.
		assertThat(itens.get(1)).containsEntry("rotulo", "Bloqueante · documento")
			.containsEntry("acao", "Resolver na escala")
			.containsEntry("rota", "/escala");
		// Nomes e prefixos em negrito.
		assertThat(itens).extracting(i -> i.get("destaques")).containsExactly(List.of("1011"),
				List.of("Rogério Campos", "2 viagens"), List.of("1009", "3 viagens"), List.of("Paulo Barbosa", "1016"),
				List.of("1009"));
		// Links no título dos cartões, como no design.
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[*].link.texto")).containsExactly("ver todos",
				"medições", "contas");
		assertThat(JsonPath.<List<Object>>read(corpo, "$.cartoes[*].link.rota")).containsExactly("/alertas",
				"/financeiro/medicoes", "/financeiro");
	}

	@Test
	void ca2_cartoesSemDonoVemEmBreveESemNenhumNumero() throws Exception {
		String corpo = inicio(entrar("diretor.lessa@exemplo.com.br"));

		// "viagens" deixou de ser "em breve" com a 018a, "ocorrencias" com a 023 (CA-7 de cada uma),
		// "medicoes" com a 026 (CA-6), "em-viagem" com a 025 e "contas" com a 027 (CA-6).
		for (String chave : List.of("avisos")) {
			Map<String, Object> b = JsonPath.<List<Map<String, Object>>>read(corpo, bloco(chave)).getFirst();
			assertThat(b.get("emBreve")).as(chave).isEqualTo(true);
			assertThat(b.get("principal")).as(chave).isNull();
			assertThat((List<?>) b.get("detalhes")).as(chave).isEmpty();
			assertThat((List<?>) b.get("lista")).as(chave).isEmpty();
		}
		for (String chave : List.of("viagens", "em-viagem", "frota", "motoristas", "alertas", "ocorrencias",
				"medicoes", "contas")) {
			assertThat(JsonPath.<List<Boolean>>read(corpo, bloco(chave) + ".emBreve")).as(chave).containsExactly(false);
		}
	}

	@Test
	void ca4_trafegoEManutencaoNaoRecebemOsCartoesDeDinheiro_administrativoRecebe() throws Exception {
		for (String email : List.of("julio.ramos@exemplo.com.br", "edson.pires@exemplo.com.br")) {
			String corpo = inicio(entrar(email));
			assertThat(JsonPath.<List<String>>read(corpo, "$.cartoes[*].chave")).as(email)
				.doesNotContain("mes-anterior", "proximos-30-dias")
				.hasSize(5);
		}
		String administrativo = inicio(entrar("patricia.moura@exemplo.com.br"));
		assertThat(JsonPath.<List<String>>read(administrativo, "$.cartoes[*].chave")).containsExactly(
				"precisa-de-voce", "viagens-de-hoje", "em-viagem-agora", "frota-e-motoristas",
				"alertas-e-ocorrencias", "mes-anterior", "proximos-30-dias");
		assertThat(JsonPath.<List<Boolean>>read(administrativo, bloco("medicoes") + ".emBreve")).containsExactly(false);
		assertThat(JsonPath.<List<Boolean>>read(administrativo, bloco("contas") + ".emBreve")).containsExactly(false);
	}

	@Test
	void ca4_clienteNaoEntraNaGestao() throws Exception {
		ClienteDaApi cliente = entrar("renata.duarte@exemplo.com.br");
		assertThat(cliente.inicio().getStatus()).isEqualTo(403);
	}

	@Test
	void ca5_manutencaoVeAFrotaSemMotoristas() throws Exception {
		String corpo = inicio(entrar("edson.pires@exemplo.com.br"));

		assertThat(numeros(corpo, "frota")).containsExactly("15 de 18 aptos", "2 na oficina", "1 parado por documento");
		assertThat(JsonPath.<List<?>>read(corpo, bloco("motoristas"))).isEmpty();
		assertThat(numeros(corpo, "alertas")).containsExactly("4 vencidos", "1 crítico", "3 atenção");
		assertThat(corpo).doesNotContain("Rogério");
		// 016c, CA-1: o Edson vê o mesmo item da quebra e não vê o da escala.
		assertThat(JsonPath.<List<String>>read(corpo, "$.cartoes[0].itens[*].texto")).containsExactly(
				"Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.",
				"Ônibus 1009 quebrou na linha 302 às 05:28. Conserto: OS-0241, em diagnóstico.");
	}

	@Test
	void ca6_empresaSemOnibusNemMotoristas_zeradaESemPrecisaDeVoce() throws Exception {
		ClienteDaApi equipe = entrar("equipe.movia@exemplo.com.br");
		assertThat(equipe.escolher(UUID.fromString(EVS)).getStatus()).isEqualTo(200);
		String corpo = inicio(equipe);

		assertThat(JsonPath.<String>read(corpo, "$.empresa.codigo")).isEqualTo("EVS");
		assertThat(numeros(corpo, "frota")).containsExactly("0 de 0 aptos", "0 na oficina", "0 parados por documento");
		assertThat(numeros(corpo, "motoristas")).containsExactly("0 motoristas", "0 podem dirigir",
				"0 não podem dirigir");
		assertThat(numeros(corpo, "alertas")).containsExactly("0 vencidos", "0 críticos", "0 atenção");
		assertThat(JsonPath.<List<?>>read(corpo, "$.cartoes[0].itens")).isEmpty();
		// 018a, CA-7: sem viagens, o cartão mostra 0 e nenhuma barra.
		assertThat(numeros(corpo, "viagens")).containsExactly("0 viagens", "0 concluídas", "0 em andamento",
				"0 programadas", "0 atrasadas acima da tolerância");
		assertThat(JsonPath.<List<Object>>read(corpo, bloco("viagens") + ".linhaDoTempo[*]")).isEmpty();
		// 023, CA-7: sem ocorrências, 0 abertas.
		assertThat(numeros(corpo, "ocorrencias")).containsExactly("0 ocorrências abertas");
		assertThat(corpo).doesNotContain("1011", "1009", "Rogério", "Irmãos Lessa");
	}

	@Test
	void ca7_oTempoPassa_em16DeOutubroO1003TambemFicaParado() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		relogio.agora = Instant.parse("2026-10-16T03:00:00Z");

		String corpo = inicio(diretor);

		assertThat(numeros(corpo, "frota")).containsExactly("14 de 18 aptos", "2 na oficina", "2 parados por documento");
		assertThat(JsonPath.<List<String>>read(corpo, "$.cartoes[0].itens[*].texto")).contains(
				"Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.",
				"Ônibus 1003 está parado: seguro APP/RC venceu em 15/10/2026.");
	}

	// --- apoio ---

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private static String inicio(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = api.inicio();
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
	}

	private static String bloco(String chave) {
		return "$.cartoes[*].blocos[?(@.chave == '" + chave + "')]";
	}

	/** "17 de 18 aptos", "1 parado por documento": o principal e os detalhes, como a tela mostra. */
	private static List<String> numeros(String corpo, String chave) {
		List<Map<String, Object>> blocos = JsonPath.read(corpo, bloco(chave));
		assertThat(blocos).as(chave).hasSize(1);
		Map<String, Object> b = blocos.getFirst();
		List<String> textos = new java.util.ArrayList<>();
		if (b.get("principal") instanceof Map<?, ?> p) {
			textos.add(p.get("valor") + " " + p.get("rotulo"));
		}
		for (Object d : (List<?>) b.get("detalhes")) {
			Map<?, ?> m = (Map<?, ?>) d;
			textos.add(m.get("valor") + " " + m.get("rotulo"));
		}
		return textos;
	}

	private static List<String> links(String corpo, String chave) {
		Map<String, Object> b = JsonPath.<List<Map<String, Object>>>read(corpo, bloco(chave)).getFirst();
		List<String> links = new java.util.ArrayList<>();
		if (b.get("principal") instanceof Map<?, ?> p) {
			links.add((String) p.get("link"));
		}
		for (Object d : (List<?>) b.get("detalhes")) {
			links.add((String) ((Map<?, ?>) d).get("link"));
		}
		return links;
	}

}
