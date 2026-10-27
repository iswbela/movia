package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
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
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 044 com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o relógio às
 * 06:40 em São Paulo: Rogério Campos com o exame toxicológico vencido em 05/10/2026, dirigindo a 012 (chega às
 * 06:50) e escalado na 042 (21:05). Antes de cada teste, o seed das viagens é reaplicado e as alterações da escala,
 * os envios, os afastamentos e as ausências criadas aqui são apagados com o papel dono, no contexto da IML. A
 * renovação do exame (CA-5) fica por último, porque muda o documento da massa.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AfastarPeloAlertaComOSeedTest.ComRelogio.class)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class AfastarPeloAlertaComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String IML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final LocalDate D = BancoComOSeed.DIA_DA_MASSA;
	static final String ROGERIO = "9607d0b6-0e22-5623-97a7-b44a42f3c448";
	static final String ADRIANO = "c6adea1a-8788-5d49-9551-e559478801d9";
	static final String ANDERSON = "2eb0dd24-3eda-5436-8ced-220aeede45b3";
	static final String JULIO = "julio.ramos@exemplo.com.br";
	static final String MARCELA = "marcela.bastos@exemplo.com.br";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String PATRICIA = "patricia.moura@exemplo.com.br";
	static final String TESTE = "Teste 044";
	static final String CONTEXTO_DO_CA1 = "Dirigindo agora na linha 103, chega às 06:50 · escalado de novo às 21:05";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_afastar_alerta_seed");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeEach
	void massaOriginal() throws Exception {
		String seed;
		try (var arquivo = getClass().getResourceAsStream("/db/seed-local/R__viagens_ficticias.sql")) {
			seed = new String(arquivo.readAllBytes(), StandardCharsets.UTF_8).replace("${diaDaMassa}", D.toString());
		}
		dono("delete from movia.escala_alteracao", "delete from movia.escala_envio",
				"delete from movia.historico where entidade = 'motorista' and detalhe->>'acao' in ('"
						+ ServicoDeTrocas.ACAO_DO_AFASTAMENTO + "', '" + EnvioDasAlteracoes.ACAO_DESFEZ_AFASTAMENTO + "')",
				"delete from movia.ausencia_motorista where observacao = '" + TESTE + "'", seed);
	}

	// --- CA-1: o contexto e a ação na linha ---

	@Test
	void ca1_contextoEAfastarParaQuemTroca_oAdministrativoSoVeOContexto() throws Exception {
		// A linha continua a do documento (033a), no grupo Vencido.
		List<Map<String, Object>> linhas = JsonPath.read(corpo(chamar(entrar(JULIO), "/api/alertas")),
				"$.alertas[?(@.texto == 'Exame toxicológico — Rogério Campos')]");
		assertThat(linhas).hasSize(1);
		assertThat(linhas.getFirst()).containsEntry("severidade", "vencido").containsEntry("donoId", ROGERIO);

		for (String email : List.of(JULIO, MARCELA, DIRETOR)) {
			assertThat(situacao(entrar(email), ROGERIO)).as(email)
				.containsEntry("contexto", CONTEXTO_DO_CA1)
				.containsEntry("afastar", true)
				.containsEntry("afastado", false);
		}
		assertThat(situacao(entrar(PATRICIA), ROGERIO)).containsEntry("contexto", CONTEXTO_DO_CA1)
			.containsEntry("afastar", false);
		// Quem pode dirigir (Adriano) não entra; nem o motorista inexistente.
		List<Map<String, Object>> varios = situacoes(entrar(JULIO), ROGERIO, ADRIANO,
				"00000000-0000-0000-0000-000000000044");
		assertThat(varios).extracting(s -> s.get("motoristaId")).containsExactly(ROGERIO);
	}

	// --- CA-2: o modal ---

	@Test
	void ca2_oModalComAFaixaAViagemDeHojeOSubstitutoEAMensagem() throws Exception {
		Map<String, Object> p = previa(entrar(JULIO), ROGERIO);
		assertThat(p).containsEntry("motorista", "Rogério Campos")
			.containsEntry("documento",
					"O exame toxicológico venceu em 05/10/2026. Volta para a escala quando o documento novo for anexado.")
			.containsEntry("botao", "Afastar e trocar a viagem")
			.containsEntry("podeConfirmar", true);
		assertThat(p.get("semSubstituto")).isNull();
		assertThat(p.get("nenhuma")).isNull();
		assertThat(mapa(p.get("emViagem"))).containsEntry("numero", "012")
			.containsEntry("linha", "103")
			.containsEntry("chegada", "06:50");
		List<Map<String, Object>> viagens = lista(p.get("viagens"));
		assertThat(viagens).hasSize(1);
		assertThat(viagens.getFirst()).containsEntry("numero", "042")
			.containsEntry("saida", "21:05")
			.containsEntry("linha", "103")
			.containsEntry("sentido", "ida")
			.containsEntry("turno", "C")
			.containsEntry("motoristaAtual", ROGERIO);
		assertThat(mapa(viagens.getFirst().get("substituto"))).containsEntry("nome", "Adriano Gomes")
			.containsEntry("id", ADRIANO);
		assertThat((String) p.get("mensagem")).startsWith(
				"após a chegada da viagem 012 (06:50), você fica afastado até regularizar a documentação e falar com o escritório.")
			.contains("ocê não faz mais a viagem 042 (21:05), linha 103.")
			// RN-7: sem o tipo do documento.
			.doesNotContain("toxicol");
		assertThat(lista(p.get("substitutos"))).containsExactly("Adriano Gomes");
		// Nada gravado pela prévia.
		assertThat(JsonPath.<Integer>read(escala(entrar(JULIO)), "$.naoEnviadas")).isZero();
	}

	// --- CA-3: confirmar ---

	@Test
	void ca3_confirmarAfastaAposAChegadaETrocaA042NumaTransacao() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		Map<String, Object> aberta = previa(julio, ROGERIO);
		Map<String, Object> feito = confirmar(julio, ROGERIO, aberta);

		assertThat(feito).containsEntry("aviso",
				"Rogério Campos sai da escala às 06:50. 1 viagem foi trocada, e a mensagem está pronta para enviar na Escala.");
		assertThat(lista(feito.get("acoes"))).hasSize(2);
		assertThat(mapa(feito.get("situacao"))).containsEntry("contexto",
				"Sai da escala às 06:50 · 1 viagem passou para Adriano Gomes")
			.containsEntry("afastar", false)
			.containsEntry("afastado", true);

		String escala = escala(julio);
		assertThat(bloco(escala, "012")).containsEntry("motorista", "Rogério Campos")
			.containsEntry("veiculo", "1003")
			.containsEntry("status", "em_andamento");
		assertThat(bloco(escala, "042")).containsEntry("motorista", "Adriano Gomes").containsEntry("alterada", true);
		assertThat(JsonPath.<List<String>>read(escala, "$.conflitos[*].tipo")).doesNotContain("MOTORISTA_NAO_PODE_DIRIGIR");
		assertThat(JsonPath.<Integer>read(escala, "$.naoEnviadas")).isEqualTo(2);

		Map<String, Object> da042 = historicoDaViagem(julio, (String) bloco(escala, "042").get("id")).getFirst();
		assertThat(da042).containsEntry("autorNome", "Júlio Ramos").containsEntry("motivo", "Alerta: documento vencido");
		assertThat(da042.get("ocorridoEm")).isNotNull();
		assertThat(alteracoes(da042)).containsExactly("motorista: Rogério Campos → Adriano Gomes");
		assertThat(historicoDoMotorista(julio, ROGERIO).getFirst()).containsEntry("motivo",
				"Afastado após a chegada da viagem 012");

		// A prévia de "Enviar alterações" tem a mensagem do Rogério e a do Adriano.
		String texto = JsonPath.read(corpo(chamar(julio, "/api/escala/previa")), "$.texto");
		assertThat(texto).contains("Rogério Campos: após a chegada da viagem 012 (06:50), você fica afastado")
			.contains("ocê não faz mais a viagem 042 (21:05), linha 103.")
			.contains("Adriano Gomes: você assume a viagem 042");

		// A linha: o selo e o contexto novos, para todos os que veem.
		assertThat(situacao(entrar(PATRICIA), ROGERIO)).containsEntry("afastado", true)
			.containsEntry("contexto", "Sai da escala às 06:50 · 1 viagem passou para Adriano Gomes");
		// Confirmar de novo (dois cliques): a escala mudou, nada novo é gravado.
		MockHttpServletResponse deNovo = postar(julio, rota(ROGERIO), corpoDaConfirmacao(aberta));
		assertThat(deNovo.getStatus()).isEqualTo(409);
		assertThat(JsonPath.<Integer>read(escala(julio), "$.naoEnviadas")).isEqualTo(2);
	}

	// --- CA-4: desfazer ---

	@Test
	void ca4_desfazerVoltaTudo_eDepoisDoEnvioNaoDaMais() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		Map<String, Object> feito = confirmar(julio, ROGERIO, previa(julio, ROGERIO));

		MockHttpServletResponse r = postar(julio, rota(ROGERIO) + "/desfazer", desfazer(feito));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(mapa(JsonPath.read(corpo(r), "$"))).containsEntry("contexto", CONTEXTO_DO_CA1)
			.containsEntry("afastar", true)
			.containsEntry("afastado", false);

		String escala = escala(julio);
		assertThat(bloco(escala, "042")).containsEntry("motorista", "Rogério Campos").containsEntry("alterada", false);
		assertThat(JsonPath.<List<String>>read(escala, "$.conflitos[*].tipo")).contains("MOTORISTA_NAO_PODE_DIRIGIR");
		assertThat(JsonPath.<Integer>read(escala, "$.naoEnviadas")).isZero();
		Map<String, Object> da042 = historicoDaViagem(julio, (String) bloco(escala, "042").get("id")).getFirst();
		assertThat(da042).containsEntry("motivo", "Desfeito em Alertas antes do envio");
		assertThat(alteracoes(da042)).containsExactly("motorista: Adriano Gomes → Rogério Campos");
		assertThat(historicoDoMotorista(julio, ROGERIO).getFirst()).containsEntry("motivo",
				"Desfeito em Alertas antes do envio");

		// Confirmar, marcar como enviadas na Escala e tentar desfazer pela rota: 409, nada muda.
		Map<String, Object> outra = confirmar(julio, ROGERIO, previa(julio, ROGERIO));
		List<String> daPrevia = JsonPath.read(corpo(chamar(julio, "/api/escala/previa")), "$.alteracoes");
		String envio = "{\"alteracoes\":[" + String.join(",", daPrevia.stream().map(AfastarPeloAlertaComOSeedTest::json).toList())
				+ "]}";
		assertThat(postar(julio, "/api/escala/envios", envio).getStatus()).isEqualTo(200);
		MockHttpServletResponse tarde = postar(julio, rota(ROGERIO) + "/desfazer", desfazer(outra));
		assertThat(tarde.getStatus()).isEqualTo(409);
		assertThat(titulo(tarde)).isEqualTo(
				"Não dá mais para desfazer: as alterações já foram enviadas ou mudaram. Ajuste na Escala.");
		assertThat(bloco(escala(julio), "042")).containsEntry("motorista", "Adriano Gomes");
		assertThat(situacao(julio, ROGERIO)).containsEntry("afastado", true);
	}

	// --- CA-6: sem estar dirigindo ---

	@Test
	void ca6_comA012ConcluidaSoATrocaSemAfastamento() throws Exception {
		dono("update movia.viagem set status = 'concluida', chegada_real = saida_real + interval '45 minutes'"
				+ " where data = date '" + D + "' and numero = 12");
		ClienteDaApi julio = entrar(JULIO);
		assertThat(situacao(julio, ROGERIO)).containsEntry("contexto", "Escalado hoje às 21:05")
			.containsEntry("afastar", true);
		Map<String, Object> p = previa(julio, ROGERIO);
		assertThat(p.get("emViagem")).isNull();
		assertThat(p).containsEntry("botao", "Trocar a viagem");

		Map<String, Object> feito = confirmar(julio, ROGERIO, p);
		assertThat(feito).containsEntry("aviso",
				"1 viagem de Rogério Campos foi trocada, e a mensagem está pronta para enviar na Escala.");
		assertThat(lista(feito.get("acoes"))).hasSize(1);
		assertThat(mapa(feito.get("situacao"))).containsEntry("contexto", "1 viagem de hoje passou para Adriano Gomes")
			.containsEntry("afastar", false)
			.containsEntry("afastado", false);
		String escala = escala(julio);
		assertThat(bloco(escala, "042")).containsEntry("motorista", "Adriano Gomes");
		assertThat(JsonPath.<Integer>read(escala, "$.naoEnviadas")).isEqualTo(1);
		assertThat(historicoDoMotorista(julio, ROGERIO)).noneMatch(
				h -> String.valueOf(h.get("motivo")).startsWith("Afastado após a chegada"));
	}

	// --- CA-7: só a viagem em andamento (e o diretor afasta como o tráfego, CA-10) ---

	@Test
	void ca7_com042TrocadaPelaEscalaSoOAfastamento() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		trocar042(diretor, ADRIANO);
		assertThat(situacao(diretor, ROGERIO)).containsEntry("contexto", "Dirigindo agora na linha 103, chega às 06:50")
			.containsEntry("afastar", true);
		Map<String, Object> p = previa(diretor, ROGERIO);
		assertThat(p).containsEntry("nenhuma", "Nenhuma outra viagem hoje.").containsEntry("botao", "Afastar após a chegada");
		assertThat(lista(p.get("viagens"))).isEmpty();

		Map<String, Object> feito = confirmar(diretor, ROGERIO, p);
		assertThat(mapa(feito.get("situacao"))).containsEntry("afastado", true)
			.containsEntry("contexto", "Sai da escala às 06:50 · 1 viagem passou para Adriano Gomes");
		assertThat(feito).containsEntry("aviso",
				"Rogério Campos sai da escala às 06:50, e a mensagem está pronta para enviar na Escala.");
	}

	// --- CA-8: sem substituto ---

	@Test
	void ca8_semNenhumMotoristaLivreAs2105_semSubstitutoEBotaoDesabilitado() throws Exception {
		// Folga em D para todos os outros motoristas ativos (Adriano e Anderson inclusive) que ainda não têm ausência.
		dono("""
				insert into movia.ausencia_motorista (id, empresa_id, motorista_id, tipo, inicio, fim, observacao)
				select gen_random_uuid(), m.empresa_id, m.id, 'folga', date '%1$s', date '%1$s', '%2$s'
				  from movia.motorista m
				 where m.ativo and m.id <> '%3$s'
				   and not exists (select 1 from movia.ausencia_motorista a where a.motorista_id = m.id
				                   and a.cancelada_em is null and date '%1$s' between a.inicio and a.fim)"""
			.formatted(D, TESTE, ROGERIO));
		ClienteDaApi julio = entrar(JULIO);
		Map<String, Object> p = previa(julio, ROGERIO);
		assertThat(p).containsEntry("semSubstituto", "Nenhum motorista livre atende estas viagens. Troque pela Escala.")
			.containsEntry("podeConfirmar", false);
		assertThat(AfastarPeloAlertaComOSeedTest.<Map<String, Object>>lista(p.get("viagens")).getFirst().get("substituto"))
			.isNull();
		assertThat(p.get("mensagem")).isNull();
	}

	// --- CA-9: a escala mudou ---

	@Test
	void ca9_oDiretorTrocaA042EnquantoOModalEstaAberto_nadaEGravado() throws Exception {
		ClienteDaApi julio = entrar(JULIO);
		Map<String, Object> aberta = previa(julio, ROGERIO);
		trocar042(entrar(DIRETOR), ANDERSON);
		int antes = JsonPath.read(escala(julio), "$.naoEnviadas");

		MockHttpServletResponse r = postar(julio, rota(ROGERIO), corpoDaConfirmacao(aberta));
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("A escala mudou enquanto você decidia. As trocas foram atualizadas.");
		String escala = escala(julio);
		assertThat(JsonPath.<Integer>read(escala, "$.naoEnviadas")).isEqualTo(antes);
		assertThat(bloco(escala, "042")).containsEntry("motorista", "Anderson Rodrigues");
		assertThat(situacao(julio, ROGERIO)).containsEntry("afastado", false);
		// O modal recalcula: o caso da CA-7.
		assertThat(previa(julio, ROGERIO)).containsEntry("botao", "Afastar após a chegada");
	}

	// --- CA-10: perfis ---

	@Test
	void ca10_administrativoManutencaoEClienteRecebem403() throws Exception {
		Map<String, Object> p = previaDoCa2();
		ClienteDaApi julio = entrar(JULIO);
		for (String email : List.of(PATRICIA, "edson.pires@exemplo.com.br", "renata.duarte@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			assertThat(chamar(api, rota(ROGERIO)).getStatus()).as(email).isEqualTo(403);
			assertThat(postar(api, rota(ROGERIO), corpoDaConfirmacao(p)).getStatus()).as(email).isEqualTo(403);
			assertThat(postar(api, rota(ROGERIO) + "/desfazer", "{\"acoes\":[\"" + ROGERIO + "\"]}").getStatus())
				.as(email)
				.isEqualTo(403);
		}
		for (String email : List.of("edson.pires@exemplo.com.br", "renata.duarte@exemplo.com.br")) {
			assertThat(chamar(entrar(email), "/api/escala/afastar-pelo-alerta?motoristas=" + ROGERIO).getStatus())
				.as(email)
				.isEqualTo(403);
		}
		// A manutenção não vê a linha do Rogério em Alertas (033a CA-5).
		assertThat(corpo(chamar(entrar("edson.pires@exemplo.com.br"), "/api/alertas"))).doesNotContain("Rogério Campos");
		assertThat(JsonPath.<Integer>read(escala(julio), "$.naoEnviadas")).isZero();
	}

	// --- CA-5: o fim pela renovação (por último: muda o documento da massa) ---

	@Test
	@Order(Integer.MAX_VALUE)
	void ca5_aAdminAfastaERenovaOExame_aLinhaSaiERogerioVoltaASerApto() throws Exception {
		ClienteDaApi marcela = entrar(MARCELA);
		confirmar(marcela, ROGERIO, previa(marcela, ROGERIO));
		List<Map<String, Object>> linhas = JsonPath.read(corpo(chamar(marcela, "/api/alertas")),
				"$.alertas[?(@.texto == 'Exame toxicológico — Rogério Campos')]");
		Map<?, ?> detalhe = (Map<?, ?>) linhas.getFirst().get("detalhe");

		MockMultipartHttpServletRequestBuilder req = multipart("/api/motoristas/" + ROGERIO + "/documentos");
		req.param("tipoId", (String) detalhe.get("tipoId"));
		req.param("documentoAtual", (String) detalhe.get("documentoId"));
		req.param("validade", "2027-10-05");
		req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, marcela.cookieDaSessao()));
		assertThat(mvc.perform(req.with(csrf())).andReturn().getResponse().getStatus()).isEqualTo(200);

		assertThat(corpo(chamar(marcela, "/api/alertas"))).doesNotContain("Exame toxicológico — Rogério Campos");
		assertThat(situacoes(marcela, ROGERIO)).isEmpty();
		// Apto de novo para uma viagem de hoje em que está livre (a 042, agora com o Adriano).
		String id042 = (String) bloco(escala(marcela), "042").get("id");
		List<Map<String, Object>> candidatos = JsonPath
			.read(corpo(chamar(marcela, "/api/escala/candidatos?campo=motorista&viagens=" + id042)), "$");
		assertThat(candidatos.stream().filter(c -> "Rogério Campos".equals(c.get("rotulo"))).findFirst().orElseThrow())
			.containsEntry("grupo", "APTO");
		// Nenhuma ausência na aba "Ausências" (RN-11).
		assertThat(JsonPath.<List<Object>>read(corpo(chamar(marcela, "/api/motoristas/" + ROGERIO + "/ausencias")), "$"))
			.isEmpty();
	}

	// --- apoio ---

	private void dono(String... comandos) throws Exception {
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + IML + "', true)");
			for (String comando : comandos) {
				st.execute(comando);
			}
			c.commit();
		}
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	static String rota(String motorista) {
		return "/api/escala/afastar-pelo-alerta/" + motorista;
	}

	private Map<String, Object> previaDoCa2() throws Exception {
		return previa(entrar(JULIO), ROGERIO);
	}

	private Map<String, Object> previa(ClienteDaApi api, String motorista) throws Exception {
		return JsonPath.read(corpo(chamar(api, rota(motorista))), "$");
	}

	private Map<String, Object> confirmar(ClienteDaApi api, String motorista, Map<String, Object> previa)
			throws Exception {
		return JsonPath.read(corpo(postar(api, rota(motorista), corpoDaConfirmacao(previa))), "$");
	}

	/** O que o modal manda: a viagem da faixa e, de cada viagem, o que mostrava e o substituto. */
	static String corpoDaConfirmacao(Map<String, Object> previa) {
		Object emViagem = previa.get("emViagem");
		List<String> viagens = new ArrayList<>();
		for (Map<String, Object> v : AfastarPeloAlertaComOSeedTest.<Map<String, Object>>lista(previa.get("viagens"))) {
			Object sub = v.get("substituto") == null ? null : mapa(v.get("substituto")).get("id");
			viagens.add("{\"id\":%s,\"veiculoAtual\":%s,\"motoristaAtual\":%s,\"substituto\":%s}".formatted(json(v.get("id")),
					json(v.get("veiculoAtual")), json(v.get("motoristaAtual")), json(sub)));
		}
		return "{\"emAndamento\":%s,\"viagens\":[%s]}".formatted(
				json(emViagem == null ? null : mapa(emViagem).get("id")), String.join(",", viagens));
	}

	static String desfazer(Map<String, Object> feito) {
		return "{\"acoes\":[" + String.join(",", lista(feito.get("acoes")).stream().map(AfastarPeloAlertaComOSeedTest::json)
			.toList()) + "]}";
	}

	private Map<String, Object> situacao(ClienteDaApi api, String motorista) throws Exception {
		List<Map<String, Object>> lista = situacoes(api, motorista);
		assertThat(lista).hasSize(1);
		return lista.getFirst();
	}

	private List<Map<String, Object>> situacoes(ClienteDaApi api, String... motoristas) throws Exception {
		return JsonPath.read(
				corpo(chamar(api, "/api/escala/afastar-pelo-alerta?motoristas=" + String.join(",", motoristas))), "$");
	}

	/** A troca do motorista da 042 pela Escala (015b). */
	private void trocar042(ClienteDaApi api, String motorista) throws Exception {
		Map<String, Object> b = bloco(escala(api), "042");
		String corpo = "{\"viagens\":[{\"id\":%s,\"veiculoAtual\":%s,\"motoristaAtual\":%s}],\"motorista\":%s}".formatted(
				json(b.get("id")), json(b.get("veiculoId")), json(b.get("motoristaId")), json(motorista));
		assertThat(postar(api, "/api/escala/trocas", corpo).getStatus()).isEqualTo(200);
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private MockHttpServletResponse postar(ClienteDaApi api, String url, String corpo) throws Exception {
		return mvc.perform(api.comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	private String escala(ClienteDaApi api) throws Exception {
		return corpo(chamar(api, "/api/escala"));
	}

	private List<Map<String, Object>> historicoDaViagem(ClienteDaApi api, String id) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/viagens/" + id + "/historico")), "$");
	}

	private List<Map<String, Object>> historicoDoMotorista(ClienteDaApi api, String id) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/motoristas/" + id + "/historico")), "$.itens");
	}

	static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.title");
	}

	static String json(Object valor) {
		return valor == null ? "null" : "\"" + valor + "\"";
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static Map<String, Object> bloco(String corpo, String numero) {
		List<Map<String, Object>> blocos = JsonPath.read(corpo,
				"$.grupos[*].linhas[*].viagens[?(@.numero == '" + numero + "')]");
		assertThat(blocos).as(numero).hasSize(1);
		return blocos.getFirst();
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> mapa(Object valor) {
		assertThat(valor).isNotNull();
		return (Map<String, Object>) valor;
	}

	@SuppressWarnings("unchecked")
	static <T> List<T> lista(Object valor) {
		return (List<T>) valor;
	}

	/** "motorista: Rogério Campos → Adriano Gomes". */
	private static List<String> alteracoes(Map<String, Object> entrada) {
		return AfastarPeloAlertaComOSeedTest.<Map<String, Object>>lista(entrada.get("alteracoes"))
			.stream()
			.map(a -> a.get("campo") + ": " + (a.get("antes") == null ? "—" : a.get("antes")) + " → "
					+ (a.get("depois") == null ? "—" : a.get("depois")))
			.toList();
	}

}
