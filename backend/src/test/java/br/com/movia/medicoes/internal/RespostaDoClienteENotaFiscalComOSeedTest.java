package br.com.movia.medicoes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowable;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 026c com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:45 em São Paulo. Antes de cada teste o seed das medições é reaplicado: as medições voltam
 * ao estado da massa (sem aprovação, contestação nem NF do Movia) e as contas a receber lançadas por elas
 * saem, com a CR-1284 ligada ao CT-2025-009. A auditoria, imutável, só cresce: os testes conferem as linhas
 * novas.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(RespostaDoClienteENotaFiscalComOSeedTest.ComRelogio.class)
class RespostaDoClienteENotaFiscalComOSeedTest {

	static final String BANCO = "movia_medicoes_nf_seed";
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	/** 06/10/2026, 06:45 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:45:00Z");
	static final String BLOCO = "$.cartoes[*].blocos[?(@.chave == 'medicoes')]";
	static final String APROVACAO = "e-mail da Renata Duarte em 06/10";
	static final String CONTESTACAO = "Cliente diz que a viagem de 07/09 foi feita por outro veículo";
	static final String JUSTIFICATIVA = "Bloqueio na via autorizado pela Mineração Pedra Alta (e-mail de 30/09)";
	static final String MUDOU = "A medição mudou desde que você a abriu. Abra de novo para ver a versão atual.";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, BANCO);
	}

	@Autowired
	MockMvc mvc;

	@BeforeEach
	void seedLimpo() throws Exception {
		try (Connection c = conectar(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute(Files
				.readString(Path.of("src", "main", "resources", "db", "seed-local", "R__viagens_ficticias_medicoes.sql"))
				.replace("${diaDaMassa}", BancoComOSeed.DIA_DA_MASSA.toString()));
			c.commit();
		}
	}

	// --- Aprovação e contestação ---

	@Test
	void ca1_patriciaRegistraAAprovacaoDoCT2025002_statusProximoPassoEHistorico() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = idDe(patricia, "CT-2025-002");
		String antes = ler(patricia, "/api/medicoes/" + id);
		assertThat((String) JsonPath.read(antes, "$.resumo.status")).isEqualTo("enviada_ao_cliente");
		assertThat(numero(JsonPath.read(antes, "$.resumo.valor"))).isEqualByComparingTo("44935.00");
		assertThat((Object) JsonPath.read(antes, "$.aprovacao")).isNull();

		MockHttpServletResponse r = acao(patricia, id, "aprovacao", 1, "enviada_ao_cliente", campos("texto", APROVACAO));

		assertThat(r.getStatus()).isEqualTo(200);
		for (String json : List.of(corpo(r), ler(patricia, "/api/medicoes/" + id))) {
			assertThat((String) JsonPath.read(json, "$.resumo.status")).isEqualTo("aprovada");
			assertThat((String) JsonPath.read(json, "$.aprovacao.quem")).isEqualTo("Patrícia Moura");
			assertThat((String) JsonPath.read(json, "$.aprovacao.data")).isEqualTo("2026-10-06");
			assertThat((String) JsonPath.read(json, "$.aprovacao.texto")).isEqualTo(APROVACAO);
			assertThat((Integer) JsonPath.read(json, "$.proximaNotaFiscal")).isEqualTo(1285);
			assertThat((String) JsonPath.read(json, "$.historico[0].quem")).isEqualTo("Patrícia Moura");
			assertThat((String) JsonPath.read(json, "$.historico[0].oQue")).isEqualTo("registrou a aprovação do cliente: \""
					+ APROVACAO + "\" · Enviada ao cliente → Aprovada pelo cliente");
			assertThat((String) JsonPath.read(json, "$.historico[0].hora")).isEqualTo("06:45");
		}
		assertThat(linha(JsonPath.read(ler(patricia, "/api/medicoes"), "$.medicoes"), "CT-2025-002"))
			.containsEntry("status", "aprovada");
	}

	@Test
	void ca2_contestacaoEDepoisRetomarAConferencia_versaoContinua1ESemPrevia() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = idDe(patricia, "CT-2025-002");

		MockHttpServletResponse r = acao(patricia, id, "contestacao", 1, "enviada_ao_cliente",
				campos("texto", CONTESTACAO));

		assertThat(r.getStatus()).isEqualTo(200);
		String json = corpo(r);
		assertThat((String) JsonPath.read(json, "$.resumo.status")).isEqualTo("contestada");
		assertThat((String) JsonPath.read(json, "$.contestacao.texto")).isEqualTo(CONTESTACAO);
		assertThat((String) JsonPath.read(json, "$.contestacao.data")).isEqualTo("2026-10-06");
		assertThat((String) JsonPath.read(json, "$.historico[0].oQue")).isEqualTo("registrou a contestação do cliente: \""
				+ CONTESTACAO + "\" · Enviada ao cliente → Contestada pelo cliente");

		r = acao(patricia, id, "retomar-conferencia", 1, "contestada", Map.of());

		assertThat(r.getStatus()).isEqualTo(200);
		json = corpo(r);
		assertThat((String) JsonPath.read(json, "$.resumo.status")).isEqualTo("em_conferencia");
		assertThat((Integer) JsonPath.read(json, "$.versao")).isEqualTo(1);
		assertThat((Boolean) JsonPath.read(json, "$.previaConferida")).isFalse();
		assertThat((Object) JsonPath.read(json, "$.contestacao")).isNull();
		assertThat((String) JsonPath.read(json, "$.historico[0].oQue"))
			.isEqualTo("retomou a conferência · Contestada pelo cliente → Em conferência");
		assertThat((String) JsonPath.read(json, "$.historico[1].oQue")).startsWith("registrou a contestação");
		// Daí valem de novo as ações da 026b: a prévia desta versão.
		r = acao(patricia, id, "confirmar-previa", 1, "em_conferencia", Map.of());
		assertThat(r.getStatus()).isEqualTo(200);
	}

	// --- Fluxo 4 até "Faturada" ---

	@Test
	void ca3_ca4_fluxo4DoCT2024007_aprovacaoNF1285FaturadaContaCR1285ForaDaJanelaEInicio() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = levarOCt2024007AteEnviada(patricia);
		String resumoDeContasAntes = JsonPath.read(ler(patricia, "/api/contas"), "$.resumo").toString();

		assertThat(acao(patricia, id, "aprovacao", 2, "enviada_ao_cliente", campos("texto", APROVACAO)).getStatus())
			.isEqualTo(200);
		String aprovada = ler(patricia, "/api/medicoes/" + id);
		assertThat((Integer) JsonPath.read(aprovada, "$.proximaNotaFiscal")).isEqualTo(1285);
		assertThat(numero(JsonPath.read(aprovada, "$.resumo.valor"))).isEqualByComparingTo("233170.00");

		MockHttpServletResponse r = acao(patricia, id, "nota-fiscal", 2, "aprovada",
				campos("numero", "1.285", "vencimento", "2026-11-10"));

		assertThat(r.getStatus()).isEqualTo(200);
		for (String json : List.of(corpo(r), ler(patricia, "/api/medicoes/" + id))) {
			assertThat((String) JsonPath.read(json, "$.resumo.status")).isEqualTo("faturada");
			assertThat((String) JsonPath.read(json, "$.resumo.notaFiscal")).isEqualTo("NF 1.285");
			assertThat((String) JsonPath.read(json, "$.faturamento.notaFiscal")).isEqualTo("NF 1.285");
			assertThat((String) JsonPath.read(json, "$.faturamento.vencimento")).isEqualTo("2026-11-10");
			assertThat((String) JsonPath.read(json, "$.faturamento.contaReceber")).isEqualTo("CR-1285");
			assertThat((String) JsonPath.read(json, "$.historico[0].quem")).isEqualTo("Patrícia Moura");
			assertThat((String) JsonPath.read(json, "$.historico[0].oQue")).isEqualTo(
					"registrou a NF 1.285 — R$ 233.170,00, vencimento 10/11/2026 · Aprovada pelo cliente → Faturada");
		}
		Map<String, Object> naLista = linha(JsonPath.read(ler(patricia, "/api/medicoes"), "$.medicoes"), "CT-2024-007");
		assertThat(naLista).containsEntry("status", "faturada").containsEntry("notaFiscal", "NF 1.285");

		// Início: "Só 2 de 5 medições foram faturadas" e o valor medido com o abono.
		String inicio = corpo(patricia.inicio());
		assertThat(JsonPath.<List<String>>read(inicio, BLOCO + ".principal.valorFormatado"))
			.containsExactly("R$ 410.685,00");
		Map<String, Object> faixa = JsonPath.<List<Map<String, Object>>>read(inicio, BLOCO + ".faixa").getFirst();
		assertThat(faixa).containsEntry("total", 5).containsEntry("cheios", 2);
		@SuppressWarnings("unchecked")
		Map<String, Object> legenda = (Map<String, Object>) faixa.get("legenda");
		assertThat(legenda.get("valorFormatado") + " " + legenda.get("rotulo"))
			.isEqualTo("Só 2 de 5 medições foram faturadas");

		// CA-4: a conta existe, ligada à medição, e não aparece na janela de 30 dias (RN-7).
		assertThat(contaReceber("CR-1285")).isEqualTo("Mineração Pedra Alta | NF 1.285 — medição set/2026 | 233170.00"
				+ " | 2026-11-10 | null | " + id);
		String contas = ler(patricia, "/api/contas");
		assertThat(JsonPath.<List<String>>read(contas, "$.receber[*].numero")).doesNotContain("CR-1285");
		assertThat(JsonPath.read(contas, "$.resumo").toString()).isEqualTo(resumoDeContasAntes);
	}

	@Test
	void ca4_comVencimento31_10ACR1285EntraEmAVencer_eOResumoDeContasSoma() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = levarOCt2024007AteEnviada(patricia);
		acao(patricia, id, "aprovacao", 2, "enviada_ao_cliente", campos("texto", APROVACAO));

		MockHttpServletResponse r = acao(patricia, id, "nota-fiscal", 2, "aprovada",
				campos("numero", "1285", "vencimento", "31/10/2026"));

		assertThat(r.getStatus()).isEqualTo(200);
		String contas = ler(patricia, "/api/contas");
		List<Map<String, Object>> receber = JsonPath.read(contas, "$.receber");
		Map<String, Object> cr1285 = receber.stream().filter(c -> "CR-1285".equals(c.get("numero"))).findFirst()
			.orElseThrow();
		assertThat(cr1285).containsEntry("situacao", "a_vencer")
			.containsEntry("vencimento", "2026-10-31")
			.containsEntry("cliente", "Mineração Pedra Alta")
			.containsEntry("descricao", "NF 1.285 — medição set/2026");
		Map<String, Object> cr1284 = receber.stream().filter(c -> "CR-1284".equals(c.get("numero"))).findFirst()
			.orElseThrow();
		assertThat(cr1284.get("vencimento")).isEqualTo(cr1285.get("vencimento"));
		assertThat(numero(JsonPath.read(contas, "$.resumo.aReceber"))).isEqualByComparingTo("643788.00");
		assertThat(numero(JsonPath.read(contas, "$.resumo.saldoPrevisto"))).isEqualByComparingTo("588958.00");
	}

	@Test
	void ca4_oCT2025009DoSeedMostraACR1284() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String json = ler(patricia, "/api/medicoes/" + idDe(patricia, "CT-2025-009"));

		assertThat((String) JsonPath.read(json, "$.faturamento.notaFiscal")).isEqualTo("NF 1.284");
		assertThat((String) JsonPath.read(json, "$.faturamento.contaReceber")).isEqualTo("CR-1284");
		assertThat((String) JsonPath.read(json, "$.faturamento.vencimento")).isEqualTo("2026-10-31");
	}

	@Test
	void ca5_aAprovadaDoSeedSugere1285_eFaturaComACR1285DaFerrovale() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = idDe(patricia, "CT-2023-011");
		String antes = ler(patricia, "/api/medicoes/" + id);
		assertThat((String) JsonPath.read(antes, "$.resumo.status")).isEqualTo("aprovada");
		assertThat((Integer) JsonPath.read(antes, "$.proximaNotaFiscal")).isEqualTo(1285);

		MockHttpServletResponse r = acao(patricia, id, "nota-fiscal", 1, "aprovada",
				campos("numero", "1.285", "vencimento", "15/11/2026"));

		assertThat(r.getStatus()).isEqualTo(200);
		String json = corpo(r);
		assertThat((String) JsonPath.read(json, "$.resumo.status")).isEqualTo("faturada");
		assertThat((String) JsonPath.read(json, "$.resumo.notaFiscal")).isEqualTo("NF 1.285");
		assertThat(numero(JsonPath.read(json, "$.resumo.valor"))).isEqualByComparingTo("85680.00");
		assertThat(contaReceber("CR-1285")).startsWith("Metalúrgica Ferrovale | NF 1.285 — medição set/2026 | 85680.00"
				+ " | 2026-11-15 | null");
	}

	// --- Recusas ---

	@Test
	void ca6_recusas_nadaMudaNemNasContasNoHistoricoOuNaAuditoria() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String ferrovale = idDe(patricia, "CT-2023-011");
		String vertente = idDe(patricia, "CT-2025-002");
		String pedra = idDe(patricia, "CT-2024-007");
		String atlas = idDe(patricia, "CT-2025-009");
		Map<String, String> antes = new LinkedHashMap<>();
		for (String id : List.of(ferrovale, vertente, pedra, atlas)) {
			antes.put(id, ler(patricia, "/api/medicoes/" + id));
		}
		long contas = contasAReceber();
		long auditoria = linhasDeAuditoria();
		Map<String, String> nf = campos("numero", "1.284", "vencimento", "15/11/2026");

		recusa(acao(patricia, ferrovale, "nota-fiscal", 1, "aprovada", nf), 409,
				"A NF 1.284 já está registrada na medição do CT-2025-009.");
		recusa(acao(patricia, ferrovale, "nota-fiscal", 1, "aprovada",
				campos("numero", "1276", "vencimento", "15/11/2026")), 409, "Já existe a conta a receber CR-1276.");
		for (String vazio : List.of("", "  ")) {
			recusa(acao(patricia, ferrovale, "nota-fiscal", 1, "aprovada",
					campos("numero", vazio, "vencimento", "15/11/2026")), 422, "Informe o número da NF.");
		}
		for (String vencimento : List.of("", "31/02/2026", "2026-02-31")) {
			recusa(acao(patricia, ferrovale, "nota-fiscal", 1, "aprovada",
					campos("numero", "1.285", "vencimento", vencimento)), 422, "Informe o vencimento.");
		}
		recusa(acao(patricia, vertente, "aprovacao", 1, "enviada_ao_cliente", campos("texto", " ")), 422,
				"Conte como o cliente aprovou.");
		recusa(acao(patricia, vertente, "contestacao", 1, "enviada_ao_cliente", campos("texto", "")), 422,
				"Conte o que o cliente contestou.");
		recusa(acao(patricia, pedra, "aprovacao", 1, "em_conferencia", campos("texto", APROVACAO)), 409,
				"Esta ação não vale para uma medição em conferência.");
		recusa(acao(patricia, pedra, "contestacao", 1, "em_conferencia", campos("texto", CONTESTACAO)), 409,
				"Esta ação não vale para uma medição em conferência.");
		recusa(acao(patricia, vertente, "nota-fiscal", 1, "enviada_ao_cliente", nf), 409,
				"Esta ação não vale para uma medição enviada ao cliente.");
		recusa(acao(patricia, ferrovale, "retomar-conferencia", 1, "aprovada", Map.of()), 409,
				"Esta ação não vale para uma medição aprovada pelo cliente.");
		for (String acao : List.of("aprovacao", "contestacao", "retomar-conferencia", "nota-fiscal")) {
			recusa(acao(patricia, atlas, acao, 1, "faturada",
					campos("texto", APROVACAO, "numero", "1.290", "vencimento", "15/11/2026")), 409,
					"Esta ação não vale para uma medição faturada.");
		}
		// Versão ou status desatualizados (026b, RN-13).
		MockHttpServletResponse r = acao(patricia, vertente, "aprovacao", 2, "enviada_ao_cliente",
				campos("texto", APROVACAO));
		recusa(r, 409, MUDOU);
		assertThat((String) JsonPath.read(corpo(r), "$.codigo")).isEqualTo("mudou");
		recusa(acao(patricia, ferrovale, "nota-fiscal", 1, "enviada_ao_cliente",
				campos("numero", "1.285", "vencimento", "15/11/2026")), 409, MUDOU);

		for (Map.Entry<String, String> e : antes.entrySet()) {
			assertThat(ler(patricia, "/api/medicoes/" + e.getKey())).isEqualTo(e.getValue());
		}
		assertThat(contasAReceber()).isEqualTo(contas);
		assertThat(linhasDeAuditoria()).isEqualTo(auditoria);

		// Clique duplo: a segunda aprovação vê o status mudado.
		assertThat(acao(patricia, vertente, "aprovacao", 1, "enviada_ao_cliente", campos("texto", APROVACAO))
			.getStatus()).isEqualTo(200);
		recusa(acao(patricia, vertente, "aprovacao", 1, "enviada_ao_cliente", campos("texto", APROVACAO)), 409, MUDOU);
	}

	// --- Auditoria e transação ---

	@Test
	void ca9_aNotaFiscalNaAuditoria_daMedicaoEDaContaAReceber() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = levarOCt2024007AteEnviada(patricia);
		acao(patricia, id, "aprovacao", 2, "enviada_ao_cliente", campos("texto", APROVACAO));
		assertThat(auditoria("medicao", id)).last()
			.isEqualTo("Patrícia Moura | " + APROVACAO + " | status: enviada_ao_cliente → aprovada");

		acao(patricia, id, "nota-fiscal", 2, "aprovada", campos("numero", "1.285", "vencimento", "10/11/2026"));

		assertThat(auditoria("medicao", id)).last().isEqualTo("Patrícia Moura | null | status: aprovada → faturada; "
				+ "notaFiscal: null → NF 1.285; vencimento: null → 2026-11-10");
		String conta = idDaConta("CR-1285");
		assertThat(auditoria("conta_receber", conta)).containsExactly("Patrícia Moura | null | numero: null → CR-1285; "
				+ "descricao: null → NF 1.285 — medição set/2026; valor: null → 233170.00; vencimento: null → 2026-11-10");
	}

	@Test
	void ca9_seOLancamentoDaContaFalhaAMedicaoContinuaAprovadaSemNFNemHistorico() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = idDe(patricia, "CT-2023-011");
		String antes = ler(patricia, "/api/medicoes/" + id);
		int auditoriaAntes = auditoria("medicao", id).size();
		long contas = contasAReceber();

		executarComoDono("""
				create function movia.falha_simulada_026c() returns trigger language plpgsql as $$
				begin
				    raise exception 'falha simulada';
				end $$;
				create trigger falha_simulada_026c before insert on movia.conta_receber
				    for each row execute function movia.falha_simulada_026c();""");
		Throwable erro;
		MockHttpServletResponse[] r = new MockHttpServletResponse[1];
		try {
			erro = catchThrowable(() -> r[0] = acao(patricia, id, "nota-fiscal", 1, "aprovada",
					campos("numero", "1.285", "vencimento", "15/11/2026")));
		}
		finally {
			executarComoDono("""
					drop trigger falha_simulada_026c on movia.conta_receber;
					drop function movia.falha_simulada_026c();""");
		}

		if (erro == null) {
			assertThat(r[0].getStatus()).isGreaterThanOrEqualTo(500);
		}
		else {
			assertThat(erro).hasStackTraceContaining("falha simulada");
		}
		String depois = ler(patricia, "/api/medicoes/" + id);
		assertThat(depois).isEqualTo(antes);
		assertThat((String) JsonPath.read(depois, "$.resumo.status")).isEqualTo("aprovada");
		assertThat((Object) JsonPath.read(depois, "$.resumo.notaFiscal")).isNull();
		assertThat(auditoria("medicao", id)).hasSize(auditoriaAntes);
		assertThat(contasAReceber()).isEqualTo(contas);
	}

	// --- apoio ---

	/**
	 * O CT-2024-007 como a 026b o deixa: abono de 30/09 (versão 2), prévia conferida e enviada. Devolve o id
	 * da medição.
	 */
	private String levarOCt2024007AteEnviada(ClienteDaApi api) throws Exception {
		String id = idDe(api, "CT-2024-007");
		List<Map<String, Object>> falhas = JsonPath.read(ler(api, "/api/medicoes/" + id), "$.falhas");
		String falha = (String) falhas.stream()
			.filter(f -> "V-20260930-043".equals(f.get("viagem")))
			.findFirst()
			.orElseThrow()
			.get("id");
		assertThat(postar(api, "/api/medicoes/" + id + "/glosas/" + falha + "/abonar",
				"{\"versao\": 1, \"justificativa\": \"" + JUSTIFICATIVA + "\"}").getStatus()).isEqualTo(200);
		assertThat(acao(api, id, "confirmar-previa", 2, "em_conferencia", Map.of()).getStatus()).isEqualTo(200);
		assertThat(acao(api, id, "enviar", 2, "em_conferencia", Map.of()).getStatus()).isEqualTo(200);
		return id;
	}

	private static Map<String, String> campos(String... pares) {
		Map<String, String> mapa = new LinkedHashMap<>();
		for (int i = 0; i < pares.length; i += 2) {
			mapa.put(pares[i], pares[i + 1]);
		}
		return mapa;
	}

	private MockHttpServletResponse acao(ClienteDaApi api, String medicao, String acao, int versao, String status,
			Map<String, String> campos) throws Exception {
		StringBuilder corpo = new StringBuilder("{\"versao\": " + versao + ", \"status\": \"" + status + "\"");
		campos.forEach((k, v) -> corpo.append(", \"").append(k).append("\": \"").append(v.replace("\"", "\\\"")).append('"'));
		return postar(api, "/api/medicoes/" + medicao + "/" + acao, corpo.append('}').toString());
	}

	private static void recusa(MockHttpServletResponse r, int status, String titulo) throws Exception {
		assertThat(r.getStatus()).as(titulo).isEqualTo(status);
		assertThat((String) JsonPath.read(corpo(r), "$.title")).isEqualTo(titulo);
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private String ler(ClienteDaApi api, String url) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
		assertThat(r.getStatus()).as(url).isEqualTo(200);
		return corpo(r);
	}

	private MockHttpServletResponse postar(ClienteDaApi api, String url, String corpo) throws Exception {
		return mvc
			.perform(api.comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private String idDe(ClienteDaApi api, String contrato) throws Exception {
		return (String) linha(JsonPath.read(ler(api, "/api/medicoes"), "$.medicoes"), contrato).get("id");
	}

	private static Map<String, Object> linha(List<Map<String, Object>> lista, String contrato) {
		return lista.stream().filter(m -> contrato.equals(m.get("contrato"))).findFirst().orElseThrow();
	}

	private static BigDecimal numero(Object valor) {
		return new BigDecimal(String.valueOf(valor));
	}

	/** "cliente | descrição | valor | vencimento | recebido em | medição", da IML. */
	private static String contaReceber(String numero) throws SQLException {
		return umValor("""
				select cl.nome || ' | ' || c.descricao || ' | ' || c.valor || ' | ' || c.vencimento || ' | '
				       || coalesce(c.recebido_em::text, 'null') || ' | ' || coalesce(c.medicao_id::text, 'null')
				  from movia.conta_receber c join movia.cliente cl on cl.id = c.cliente_id
				 where c.numero = ?""", numero);
	}

	private static String idDaConta(String numero) throws SQLException {
		return umValor("select id::text from movia.conta_receber where numero = ?", numero);
	}

	private static long contasAReceber() throws SQLException {
		return Long.parseLong(umValor("select count(*)::text from movia.conta_receber where numero <> ?", ""));
	}

	private static long linhasDeAuditoria() throws SQLException {
		return Long.parseLong(umValor(
				"select count(*)::text from movia.historico where entidade in ('medicao', 'conta_receber', ?)",
				"medicao_falha"));
	}

	/** As linhas da auditoria do registro, da mais antiga para a mais recente: "autor | motivo | alterações". */
	private static List<String> auditoria(String entidade, String registro) throws SQLException {
		List<String> linhas = new ArrayList<>();
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (PreparedStatement st = c.prepareStatement("""
					select h.autor_nome, h.motivo,
					       (select string_agg((a->>'campo') || ': ' || coalesce(a->>'antes', 'null') || ' → '
					                          || coalesce(a->>'depois', 'null'), '; ')
					          from jsonb_array_elements(h.alteracoes) a) as alteracoes
					  from movia.historico h
					 where h.entidade = ? and h.registro_id = ?::uuid
					 order by h.sequencia""")) {
				st.setString(1, entidade);
				st.setString(2, registro);
				try (ResultSet rs = st.executeQuery()) {
					while (rs.next()) {
						linhas.add(rs.getString(1) + " | " + rs.getString(2) + " | " + rs.getString(3));
					}
				}
			}
			c.commit();
		}
		return linhas;
	}

	private static String umValor(String sql, String parametro) throws SQLException {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (PreparedStatement st = c.prepareStatement(sql)) {
				st.setString(1, parametro);
				try (ResultSet rs = st.executeQuery()) {
					String valor = rs.next() ? rs.getString(1) : null;
					c.commit();
					return valor;
				}
			}
		}
	}

	private static void executarComoDono(String sql) throws SQLException {
		try (Connection c = conectar(); Statement st = c.createStatement()) {
			st.execute(sql);
		}
	}

	private static void contexto(Connection c) throws SQLException {
		try (Statement st = c.createStatement()) {
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
		}
	}

	/** O banco do seed, com o papel dono (que também passa pelo RLS forçado). */
	private static Connection conectar() throws SQLException {
		String url = PostgresDeTeste.container().getJdbcUrl().replace("/movia", "/" + BANCO);
		return DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

}
