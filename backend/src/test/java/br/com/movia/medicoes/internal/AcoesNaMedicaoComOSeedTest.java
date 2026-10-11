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
import java.time.YearMonth;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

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
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;
import br.com.movia.viagens.MedicoesDasViagens;

/**
 * Demanda 026b com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:41 em São Paulo. Antes de cada teste o seed das medições é reaplicado, o que devolve as
 * medições ao estado da massa (versão 1, sem abono, prévia nem envio, e o histórico da massa). A auditoria,
 * imutável, só cresce: os testes conferem as linhas novas.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AcoesNaMedicaoComOSeedTest.ComRelogio.class)
class AcoesNaMedicaoComOSeedTest {

	static final String BANCO = "movia_medicoes_acoes_seed";
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	/** 06/10/2026, 06:41 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:41:00Z");
	static final String BLOCO = "$.cartoes[*].blocos[?(@.chave == 'medicoes')]";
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

	@Autowired
	MedicoesDasViagens medicoesDasViagens;

	@Autowired
	TransactionTemplate transacao;

	@BeforeEach
	void seedLimpo() throws Exception {
		try (Connection c = conectar(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			// O D do seed é o placeholder diaDaMassa (018b), trocado aqui como o Flyway faria.
			st.execute(Files
				.readString(Path.of("src", "main", "resources", "db", "seed-local", "R__viagens_ficticias_medicoes.sql"))
				.replace("${diaDaMassa}", BancoComOSeed.DIA_DA_MASSA.toString()));
			c.commit();
		}
	}

	// --- Abono ---

	@Test
	void ca1_patriciaAbonaAV20260930043_itemTotalVersaoFalhaAtrasosEHistoricoMudamESeMantemAoRecarregar()
			throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = idDe(patricia, "CT-2024-007");
		String antes = ler(patricia, "/api/medicoes/" + id);
		assertThat((Integer) JsonPath.read(antes, "$.versao")).isEqualTo(1);
		// Só a de 30/09 pode ser abonada.
		List<Map<String, Object>> falhas = JsonPath.read(antes, "$.falhas");
		assertThat(falhas.stream().filter(f -> Boolean.TRUE.equals(f.get("abonavel"))).map(f -> f.get("viagem")))
			.containsExactly("V-20260930-043");
		assertThat(falhas).allMatch(f -> Boolean.FALSE.equals(f.get("abonada")));

		MockHttpServletResponse r = abonar(patricia, id, falha(antes, "V-20260930-043"), 1, "em_conferencia",
				JUSTIFICATIVA);

		assertThat(r.getStatus()).isEqualTo(200);
		String depois = r.getContentAsString(StandardCharsets.UTF_8);
		for (String json : List.of(depois, ler(patricia, "/api/medicoes/" + id))) {
			assertThat((Integer) JsonPath.read(json, "$.versao")).isEqualTo(2);
			assertThat(numero(JsonPath.read(json, "$.resumo.valor"))).isEqualByComparingTo("233170.00");
			assertThat(JsonPath.<List<String>>read(json, "$.itens[*].descricao")).containsExactly(
					"Valor mensal — 4 veículos × R$ 58.500,00", "Viagens extras — 3 × R$ 890,00",
					"Glosa — 4 viagens não realizadas × R$ 650,00", "Glosa — 6 atrasos acima da tolerância × R$ 150,00");
			assertThat(JsonPath.<List<String>>read(json, "$.itens[*].abono")).containsExactly(null, null, null,
					"1 abonado");
			assertThat(numero(JsonPath.read(json, "$.itens[3].valor"))).isEqualByComparingTo("-900.00");
			Map<String, Object> abonada = daFalha(json, "V-20260930-043");
			assertThat(abonada).containsEntry("abonada", true).containsEntry("justificativa", JUSTIFICATIVA);
			// RN-7: os números do mês não mudam; a tela mostra "6 de 7" a partir das falhas abonadas.
			assertThat((Integer) JsonPath.read(json, "$.resumo.atrasos")).isEqualTo(7);
			assertThat((Integer) JsonPath.read(json, "$.resumo.naoRealizadas")).isEqualTo(4);
			assertThat(numero(JsonPath.read(json, "$.resumo.pontualidade"))).isEqualByComparingTo("99.0");
			assertThat((String) JsonPath.read(json, "$.historico[0].quem")).isEqualTo("Patrícia Moura");
			assertThat((String) JsonPath.read(json, "$.historico[0].oQue")).isEqualTo("abonou a glosa de 30/09 "
					+ "(V-20260930-043): \"" + JUSTIFICATIVA + "\" · total R$ 233.020,00 → R$ 233.170,00 (versão 2)");
			assertThat((String) JsonPath.read(json, "$.historico[0].data")).isEqualTo("2026-10-06");
			assertThat((String) JsonPath.read(json, "$.historico[0].hora")).isEqualTo("06:41");
			assertThat(JsonPath.<List<Object>>read(json, "$.historico")).hasSize(2);
			assertThat((Boolean) JsonPath.read(json, "$.previaConferida")).isFalse();
		}
	}

	@Test
	void ca2_depoisDoAbono_listaInicioERentabilidadeMostramOValorNovo() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		abonarOCt2024007(patricia);

		List<Map<String, Object>> lista = JsonPath.read(ler(patricia, "/api/medicoes?competencia=2026-09"), "$.medicoes");
		Map<String, Object> pedraAlta = linha(lista, "CT-2024-007");
		assertThat(numero(pedraAlta.get("valor"))).isEqualByComparingTo("233170.00");
		assertThat(pedraAlta).containsEntry("atrasos", 7);
		assertThat(numero(pedraAlta.get("pontualidade"))).isEqualByComparingTo("99.0");
		assertThat(lista.stream().map(m -> numero(m.get("valor"))).reduce(BigDecimal.ZERO, BigDecimal::add))
			.isEqualByComparingTo("410685.00");
		int realizadas = lista.stream().mapToInt(m -> (Integer) m.get("realizadas")).sum();
		int atrasos = lista.stream().mapToInt(m -> (Integer) m.get("atrasos")).sum();
		assertThat(ServicoDeMedicoes.pontualidade(realizadas, atrasos)).isEqualByComparingTo("99.1");

		String inicio = ler(patricia, "/api/inicio");
		assertThat(JsonPath.<List<String>>read(inicio, BLOCO + ".principal.valorFormatado"))
			.containsExactly("R$ 410.685,00");
		assertThat(JsonPath.<List<String>>read(inicio, BLOCO + ".detalhes[*].valorFormatado")).containsExactly("99,1%");

		// A rentabilidade (030c) lê a receita da medição na hora; a margem é calculada na tela.
		List<Map<String, Object>> rentabilidade = JsonPath.read(ler(patricia, "/api/rentabilidade"), "$.contratos");
		Map<String, Object> ct007 = rentabilidade.stream()
			.filter(m -> "CT-2024-007".equals(m.get("numero")))
			.findFirst()
			.orElseThrow();
		assertThat(numero(ct007.get("receita"))).isEqualByComparingTo("233170.00");
	}

	@Test
	void ca3_abonosRecusados_nadaMudaNemNaAuditoria() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String pedra = idDe(patricia, "CT-2024-007");
		String vertente = idDe(patricia, "CT-2025-002");
		String vida = idDe(patricia, "CT-2026-001");
		String jsonPedra = ler(patricia, "/api/medicoes/" + pedra);
		String abonavel = falha(jsonPedra, "V-20260930-043");
		String naoAbonavel = falha(jsonPedra, "V-20260929-048");
		String jsonVertente = ler(patricia, "/api/medicoes/" + vertente);
		String daVertente = JsonPath.read(jsonVertente, "$.falhas[0].id");
		String jsonVida = ler(patricia, "/api/medicoes/" + vida);
		String daVida = JsonPath.read(jsonVida, "$.falhas[0].id");
		long auditoria = linhasDeAuditoria();

		// Não abonável.
		MockHttpServletResponse r = abonar(patricia, pedra, naoAbonavel, 1, "em_conferencia", JUSTIFICATIVA);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("Esta glosa não pode ser abonada.");
		// Justificativa vazia ou só com espaços.
		for (String vazia : List.of("", "   ")) {
			r = abonar(patricia, pedra, abonavel, 1, "em_conferencia", vazia);
			assertThat(r.getStatus()).isEqualTo(422);
			assertThat(titulo(r)).isEqualTo("Informe a justificativa.");
		}
		// Medição enviada ao cliente.
		r = abonar(patricia, vertente, daVertente, 1, "enviada_ao_cliente", JUSTIFICATIVA);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("Esta ação não vale para uma medição enviada ao cliente.");
		// Medição em rascunho.
		r = abonar(patricia, vida, daVida, 1, "rascunho", JUSTIFICATIVA);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("Esta ação não vale para uma medição em rascunho.");

		assertThat(ler(patricia, "/api/medicoes/" + pedra)).isEqualTo(jsonPedra);
		assertThat(ler(patricia, "/api/medicoes/" + vertente)).isEqualTo(jsonVertente);
		assertThat(ler(patricia, "/api/medicoes/" + vida)).isEqualTo(jsonVida);
		assertThat(linhasDeAuditoria()).isEqualTo(auditoria);

		// Abonar de novo a já abonada; abonar levando a versão 1 depois da versão 2.
		assertThat(abonar(patricia, pedra, abonavel, 1, "em_conferencia", JUSTIFICATIVA).getStatus()).isEqualTo(200);
		String abonada = ler(patricia, "/api/medicoes/" + pedra);
		auditoria = linhasDeAuditoria();
		r = abonar(patricia, pedra, abonavel, 2, "em_conferencia", JUSTIFICATIVA);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("Esta glosa já foi abonada.");
		r = abonar(patricia, pedra, abonavel, 1, "em_conferencia", JUSTIFICATIVA);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo(MUDOU);
		assertThat((String) JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.codigo")).isEqualTo("mudou");
		assertThat(ler(patricia, "/api/medicoes/" + pedra)).isEqualTo(abonada);
		assertThat(linhasDeAuditoria()).isEqualTo(auditoria);
	}

	// --- Conferência ---

	@Test
	void ca5_diretorIniciaAConferenciaDoCT2026001_eNaFaturadaRecebe409() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String vida = idDe(diretor, "CT-2026-001");

		MockHttpServletResponse r = postar(diretor, "/api/medicoes/" + vida + "/iniciar-conferencia",
				"{\"versao\": 1, \"status\": \"rascunho\"}");

		assertThat(r.getStatus()).isEqualTo(200);
		String json = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat((String) JsonPath.read(json, "$.resumo.status")).isEqualTo("em_conferencia");
		assertThat((Integer) JsonPath.read(json, "$.versao")).isEqualTo(1);
		assertThat((String) JsonPath.read(json, "$.historico[0].quem")).isEqualTo("Sr. Lessa");
		assertThat((String) JsonPath.read(json, "$.historico[0].oQue"))
			.isEqualTo("iniciou a conferência (Rascunho → Em conferência)");
		List<Map<String, Object>> lista = JsonPath.read(ler(diretor, "/api/medicoes"), "$.medicoes");
		assertThat(linha(lista, "CT-2026-001")).containsEntry("status", "em_conferencia");

		String atlas = idDe(diretor, "CT-2025-009");
		r = postar(diretor, "/api/medicoes/" + atlas + "/iniciar-conferencia", "{\"versao\": 1, \"status\": \"faturada\"}");
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("Esta ação não vale para uma medição faturada.");
	}

	@Test
	void ca6_previaDaVersao2_confirmarRegistraEHabilitaOEnvio() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = abonarOCt2024007(patricia);
		String antes = ler(patricia, "/api/medicoes/" + id);
		assertThat((Boolean) JsonPath.read(antes, "$.previaConferida")).isFalse();
		// O conteúdo da prévia vem do detalhe: os 4 números, os itens, o total e as 11 falhas.
		assertThat((Integer) JsonPath.read(antes, "$.resumo.previstas")).isEqualTo(720);
		assertThat((Integer) JsonPath.read(antes, "$.resumo.realizadas")).isEqualTo(716);
		assertThat((Integer) JsonPath.read(antes, "$.resumo.extras")).isEqualTo(3);
		assertThat(JsonPath.<List<Object>>read(antes, "$.falhas")).hasSize(11);
		assertThat((String) JsonPath.read(antes, "$.resumo.cliente")).isEqualTo("Mineração Pedra Alta");

		MockHttpServletResponse r = postar(patricia, "/api/medicoes/" + id + "/confirmar-previa",
				"{\"versao\": 2, \"status\": \"em_conferencia\"}");

		assertThat(r.getStatus()).isEqualTo(200);
		String json = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat((Boolean) JsonPath.read(json, "$.previaConferida")).isTrue();
		assertThat((String) JsonPath.read(json, "$.historico[0].oQue")).isEqualTo("conferiu a prévia da medição (versão 2)");
		int linhas = JsonPath.<List<Object>>read(json, "$.historico").size();
		// Clique duplo: confirmar de novo a mesma versão não registra outra linha.
		r = postar(patricia, "/api/medicoes/" + id + "/confirmar-previa", "{\"versao\": 2, \"status\": \"em_conferencia\"}");
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<List<Object>>read(r.getContentAsString(StandardCharsets.UTF_8), "$.historico"))
			.hasSize(linhas);
	}

	@Test
	void ca8_enviarSemPreviaResponde409_comAPreviaMarcaComoEnviadaParaRenataEAcendeOAvisoDasViagens()
			throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = abonarOCt2024007(patricia);
		String contrato = (String) linha(JsonPath.read(ler(patricia, "/api/medicoes"), "$.medicoes"), "CT-2024-007")
			.get("contratoId");
		String antes = ler(patricia, "/api/medicoes/" + id);
		assertThat((String) JsonPath.read(antes, "$.contato.nome")).isEqualTo("Renata Duarte");
		assertThat((String) JsonPath.read(antes, "$.contato.cargo")).isEqualTo("Analista de Facilities");
		assertThat((String) JsonPath.read(antes, "$.contato.email")).isEqualTo("renata.duarte@pedraalta.exemplo");
		assertThat((String) JsonPath.read(antes, "$.contato.telefone")).isEqualTo("(31) 90000-0101");

		MockHttpServletResponse r = postar(patricia, "/api/medicoes/" + id + "/enviar",
				"{\"versao\": 2, \"status\": \"em_conferencia\"}");
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("Confira a prévia da versão atual antes de enviar.");
		assertThat(jaSaiu(contrato)).isFalse();

		postar(patricia, "/api/medicoes/" + id + "/confirmar-previa", "{\"versao\": 2, \"status\": \"em_conferencia\"}");
		r = postar(patricia, "/api/medicoes/" + id + "/enviar", "{\"versao\": 2, \"status\": \"em_conferencia\"}");

		assertThat(r.getStatus()).isEqualTo(200);
		String json = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat((String) JsonPath.read(json, "$.resumo.status")).isEqualTo("enviada_ao_cliente");
		assertThat((String) JsonPath.read(json, "$.envio.data")).isEqualTo("2026-10-06");
		assertThat((String) JsonPath.read(json, "$.envio.hora")).isEqualTo("06:41");
		assertThat((String) JsonPath.read(json, "$.envio.para")).isEqualTo("Renata Duarte");
		assertThat((String) JsonPath.read(json, "$.historico[0].quem")).isEqualTo("Patrícia Moura");
		assertThat((String) JsonPath.read(json, "$.historico[0].oQue")).isEqualTo(
				"marcou como enviada ao cliente (Renata Duarte) · Em conferência → Enviada ao cliente (versão 2)");
		assertThat((Integer) JsonPath.read(json, "$.versao")).isEqualTo(2);
		List<Map<String, Object>> lista = JsonPath.read(ler(patricia, "/api/medicoes"), "$.medicoes");
		assertThat(linha(lista, "CT-2024-007")).containsEntry("status", "enviada_ao_cliente");
		// O aviso "mês com medição enviada" das viagens (018b) acende.
		assertThat(jaSaiu(contrato)).isTrue();
		// Clique duplo: o segundo envio é recusado e nada muda.
		r = postar(patricia, "/api/medicoes/" + id + "/enviar", "{\"versao\": 2, \"status\": \"em_conferencia\"}");
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(JsonPath.<List<Object>>read(ler(patricia, "/api/medicoes/" + id), "$.historico"))
			.hasSize(JsonPath.<List<Object>>read(json, "$.historico").size());
	}

	// --- Auditoria ---

	@Test
	void ca11_abonoEEnvioNaAuditoria_comAutorMotivoEAntesDepois() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = idDe(patricia, "CT-2024-007");
		String falha = falha(ler(patricia, "/api/medicoes/" + id), "V-20260930-043");

		abonar(patricia, id, falha, 1, "em_conferencia", JUSTIFICATIVA);

		List<String> medicao = auditoria("medicao", id);
		assertThat(medicao).last()
			.isEqualTo("Patrícia Moura | " + JUSTIFICATIVA + " | valorTotal: 233020.00 → 233170.00; versao: 1 → 2");
		assertThat(auditoria("medicao_falha", falha)).last()
			.isEqualTo("Patrícia Moura | " + JUSTIFICATIVA + " | abonada: false → true");

		postar(patricia, "/api/medicoes/" + id + "/confirmar-previa", "{\"versao\": 2, \"status\": \"em_conferencia\"}");
		postar(patricia, "/api/medicoes/" + id + "/enviar", "{\"versao\": 2, \"status\": \"em_conferencia\"}");
		assertThat(auditoria("medicao", id)).last()
			.isEqualTo("Patrícia Moura | null | status: em_conferencia → enviada_ao_cliente");
	}

	@Test
	void ca11_seAAuditoriaFalhaOAbonoNaoFicaGravado() throws Exception {
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		String id = idDe(patricia, "CT-2024-007");
		String antes = ler(patricia, "/api/medicoes/" + id);
		String falha = falha(antes, "V-20260930-043");
		int auditoriaAntes = auditoria("medicao", id).size();

		executarComoDono("""
				create function movia.falha_simulada_026b() returns trigger language plpgsql as $$
				begin
				    if new.entidade = 'medicao_falha' then raise exception 'falha simulada'; end if;
				    return new;
				end $$;
				create trigger falha_simulada_026b before insert on movia.historico
				    for each row execute function movia.falha_simulada_026b();""");
		// Sem tratador para o erro do banco, o MockMvc devolve 500 ou relança a exceção: os dois são a falha.
		Throwable erro;
		MockHttpServletResponse[] r = new MockHttpServletResponse[1];
		try {
			erro = catchThrowable(() -> r[0] = abonar(patricia, id, falha, 1, "em_conferencia", JUSTIFICATIVA));
		}
		finally {
			executarComoDono("""
					drop trigger falha_simulada_026b on movia.historico;
					drop function movia.falha_simulada_026b();""");
		}

		if (erro == null) {
			assertThat(r[0].getStatus()).isGreaterThanOrEqualTo(500);
		}
		else {
			assertThat(erro).hasStackTraceContaining("falha simulada");
		}
		assertThat(ler(patricia, "/api/medicoes/" + id)).isEqualTo(antes);
		assertThat(auditoria("medicao", id)).hasSize(auditoriaAntes);
	}

	// --- apoio ---

	/** Abona a V-20260930-043 do CT-2024-007 como no CA-1 e devolve o id da medição. */
	private String abonarOCt2024007(ClienteDaApi api) throws Exception {
		String id = idDe(api, "CT-2024-007");
		String falha = falha(ler(api, "/api/medicoes/" + id), "V-20260930-043");
		assertThat(abonar(api, id, falha, 1, "em_conferencia", JUSTIFICATIVA).getStatus()).isEqualTo(200);
		return id;
	}

	private MockHttpServletResponse abonar(ClienteDaApi api, String medicao, String falha, int versao, String status,
			String justificativa) throws Exception {
		return postar(api, "/api/medicoes/" + medicao + "/glosas/" + falha + "/abonar",
				"{\"versao\": %d, \"status\": \"%s\", \"justificativa\": \"%s\"}".formatted(versao, status, justificativa));
	}

	private boolean jaSaiu(String contrato) {
		return EmpresaContexto.executarComo(UUID.fromString(IML), () -> transacao
			.execute(s -> medicoesDasViagens.jaSaiuParaOCliente(UUID.fromString(contrato), YearMonth.of(2026, 9))));
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private String ler(ClienteDaApi api, String url) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
		assertThat(r.getStatus()).as(url).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private MockHttpServletResponse postar(ClienteDaApi api, String url, String corpo) throws Exception {
		return mvc
			.perform(api.comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	private static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.title");
	}

	private String idDe(ClienteDaApi api, String contrato) throws Exception {
		return (String) linha(JsonPath.read(ler(api, "/api/medicoes"), "$.medicoes"), contrato).get("id");
	}

	private static Map<String, Object> linha(List<Map<String, Object>> lista, String contrato) {
		return lista.stream().filter(m -> contrato.equals(m.get("contrato"))).findFirst().orElseThrow();
	}

	private static Map<String, Object> daFalha(String detalhe, String viagem) {
		List<Map<String, Object>> falhas = JsonPath.read(detalhe, "$.falhas");
		return falhas.stream().filter(f -> viagem.equals(f.get("viagem"))).findFirst().orElseThrow();
	}

	private static String falha(String detalhe, String viagem) {
		return (String) daFalha(detalhe, viagem).get("id");
	}

	private static BigDecimal numero(Object valor) {
		return new BigDecimal(String.valueOf(valor));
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
					 where h.entidade = ? and h.registro_id = ?
					 order by h.sequencia""")) {
				st.setString(1, entidade);
				st.setObject(2, UUID.fromString(registro));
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

	private static long linhasDeAuditoria() throws SQLException {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement();
					ResultSet rs = st.executeQuery(
							"select count(*) from movia.historico where entidade in ('medicao', 'medicao_falha')")) {
				rs.next();
				long total = rs.getLong(1);
				c.commit();
				return total;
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
