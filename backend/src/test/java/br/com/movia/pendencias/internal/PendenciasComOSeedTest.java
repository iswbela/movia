package br.com.movia.pendencias.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.HashMap;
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

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 016b com a massa da HML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo. Cada teste parte do seed sem pendências (o seed não tem nenhuma): antes
 * de cada um, as pendências da HML são apagadas pelo dono do banco. O histórico, imutável, só cresce; os
 * ids das pendências mudam a cada teste.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PendenciasComOSeedTest.ComRelogio.class)
class PendenciasComOSeedTest {

	static final String BANCO = "movia_pendencias_seed";
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String JULIO = "julio.ramos@exemplo.com.br";
	static final String EDSON = "edson.pires@exemplo.com.br";
	static final String PATRICIA = "patricia.moura@exemplo.com.br";
	static final String RENATA = "renata.duarte@exemplo.com.br";
	static final String FROTA = "$.cartoes[*].blocos[?(@.chave == 'frota')]";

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

	private static final Map<String, ClienteDaApi> SESSOES = new HashMap<>();

	@BeforeEach
	void semPendencias() throws SQLException {
		SESSOES.clear();
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement()) {
				st.execute("delete from movia.pendencia");
			}
			c.commit();
		}
	}

	// --- Avisar ---

	@Test
	void ca1_pneuFuradoNoMicro1014_gravaOProblemaManualAbertoComAOficinaEOPrazo() throws Exception {
		String id = avisarPneuFuradoNo1014();

		Map<String, Object> linha = linhaDoBanco(id);
		assertThat(linha).containsEntry("tipo", "problema")
			.containsEntry("origem", "manual")
			.containsEntry("categoria", "pneu_furado")
			.containsEntry("veiculo_id", UUID.fromString(veiculo("1014")))
			.containsEntry("motorista_id", null)
			.containsEntry("impede_rodar", true)
			.containsEntry("responsavel_papel", "manutencao")
			.containsEntry("responsavel_id", null)
			.containsEntry("status", "aberta")
			.containsEntry("avisada_por_nome", "Sr. Lessa");
		assertThat(((OffsetDateTime) linha.get("prazo")).toInstant())
			.isEqualTo(Instant.parse("2026-10-06T15:15:00Z"));
		assertThat(((OffsetDateTime) linha.get("avisada_em")).toInstant()).isEqualTo(DEMO);
		assertThat(contarPendencias()).isEqualTo(1);
	}

	@Test
	void ca2_passo2ListaPrimeiroQuemTemViagemHoje_eMotoristaFaltouImpedeRodarSemPerguntar() throws Exception {
		String corpo = ler(DIRETOR, "/api/pendencias/alvos");
		List<Map<String, Object>> motoristas = JsonPath.read(corpo, "$[?(@.tipo == 'motorista')]");
		List<Map<String, Object>> onibus = JsonPath.read(corpo, "$[?(@.tipo == 'veiculo')]");
		assertThat(onibus).extracting(o -> o.get("rotulo")).contains("micro 1014", "ônibus 1009", "van 1016");
		int primeiroSemViagem = indiceDoPrimeiroSem(motoristas);
		assertThat(motoristas.subList(0, primeiroSemViagem)).extracting(m -> m.get("rotulo")).contains("Thiago Santos");
		assertThat(motoristas.subList(primeiroSemViagem, motoristas.size()))
			.allSatisfy(m -> assertThat(m.get("temViagemHoje")).isEqualTo(false));
		assertThat(indiceDoPrimeiroSem(onibus)).isPositive();

		String id = avisarThiagoFaltou(DIRETOR);

		Map<String, Object> linha = linhaDoBanco(id);
		assertThat(linha).containsEntry("categoria", "motorista_faltou")
			.containsEntry("motorista_id", UUID.fromString(motorista("Thiago Santos")))
			.containsEntry("impede_rodar", true)
			.containsEntry("responsavel_papel", "trafego")
			.containsEntry("status", "aberta");
	}

	@Test
	void ca2_outroComUmMotoristaEEu_gravaAPessoaDaSessaoEmAndamento() throws Exception {
		MockHttpServletResponse r = avisar(DIRETOR, """
				{"categoria": "outro", "motoristaId": "%s", "impedeRodar": false, "eu": true}"""
			.formatted(motorista("Thiago Santos")));

		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(JsonPath.<String>read(corpo(r), "$.responsavel.rotulo")).isEqualTo("Diretor · Sr. Lessa");
		assertThat(JsonPath.<String>read(corpo(r), "$.status")).isEqualTo("em_andamento");
	}

	@Test
	void ca4_validacoes_422ComOErroDoCampo_eNadaGravadoNemNoHistorico() throws Exception {
		String v1014 = veiculo("1014");
		String thiago = motorista("Thiago Santos");
		String desativado = onibusDesativado();
		String edson = idDoUsuario(EDSON);
		long historicoAntes = contarHistoricoDePendencias();
		record Caso(String corpo, String campo, String mensagem) {
		}
		List<Caso> casos = List.of(
				new Caso("{\"veiculoId\": \"" + v1014 + "\", \"impedeRodar\": false, \"papel\": \"manutencao\"}",
						"categoria", "Escolha o que aconteceu."),
				new Caso("{\"categoria\": \"pneu_furado\", \"impedeRodar\": false, \"papel\": \"manutencao\"}", "alvo",
						"Escolha o ônibus ou o motorista."),
				new Caso("{\"categoria\": \"pneu_furado\", \"veiculoId\": \"" + v1014 + "\", \"papel\": \"manutencao\"}",
						"impedeRodar", "Responda se dá para rodar."),
				new Caso("{\"categoria\": \"pneu_furado\", \"motoristaId\": \"" + thiago
						+ "\", \"impedeRodar\": false, \"papel\": \"manutencao\"}", "alvo",
						"Para este problema, escolha um ônibus."),
				new Caso("{\"categoria\": \"pneu_furado\", \"veiculoId\": \"" + desativado
						+ "\", \"impedeRodar\": false, \"papel\": \"manutencao\"}", "alvo", "Este ônibus está desativado."),
				new Caso("{\"categoria\": \"pneu_furado\", \"veiculoId\": \"" + v1014
						+ "\", \"impedeRodar\": false, \"papel\": \"manutencao\", \"observacao\": \"" + "x".repeat(501)
						+ "\"}", "observacao", "Use até 500 caracteres."),
				new Caso("{\"categoria\": \"pneu_furado\", \"veiculoId\": \"" + v1014
						+ "\", \"impedeRodar\": false, \"papel\": \"manutencao\", \"prazo\": \"2026-10-06T06:00\"}", "prazo",
						"O prazo precisa ser depois de agora."),
				new Caso("{\"categoria\": \"pneu_furado\", \"veiculoId\": \"" + v1014
						+ "\", \"impedeRodar\": false, \"papel\": \"trafego\", \"pessoaId\": \"" + edson + "\"}", "pessoa",
						"Escolha uma pessoa da equipe com esse papel."));

		try {
			for (Caso caso : casos) {
				MockHttpServletResponse r = avisar(DIRETOR, caso.corpo());
				assertThat(r.getStatus()).as(caso.campo()).isEqualTo(422);
				assertThat(r.getContentType()).startsWith("application/problem+json");
				assertThat(JsonPath.<String>read(corpo(r), "$.erros." + caso.campo())).isEqualTo(caso.mensagem());
				assertThat(JsonPath.<String>read(corpo(r), "$.title")).isEqualTo(caso.mensagem());
			}
		}
		finally {
			executar("delete from movia.veiculo where id = '" + desativado + "'");
		}
		assertThat(contarPendencias()).isZero();
		assertThat(contarHistoricoDePendencias()).isEqualTo(historicoAntes);
	}

	@Test
	void ca5_avisoRepetidoDaMesmaCategoria_mostraOTexto_eNaoImpedeUmSegundo() throws Exception {
		String primeiro = avisarPneuFuradoNo1014();

		MockHttpServletResponse repetido = chamar(JULIO,
				"/api/pendencias/repetido?categoria=pneu_furado&veiculoId=" + veiculo("1014"));
		assertThat(repetido.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<String>read(corpo(repetido), "$.id")).isEqualTo(primeiro);
		assertThat(JsonPath.<String>read(corpo(repetido), "$.texto"))
			.isEqualTo("Já existe um aviso aberto: pneu furado no micro 1014, às 06:40, com a Oficina.");
		assertThat(chamar(JULIO, "/api/pendencias/repetido?categoria=ar_condicionado&veiculoId=" + veiculo("1014"))
			.getStatus()).isEqualTo(204);

		assertThat(avisar(JULIO, pneuFuradoNo1014()).getStatus()).isEqualTo(201);
		assertThat(contarPendencias()).isEqualTo(2);
	}

	// --- Painel ---

	@Test
	void ca6_painelComTudoDoAviso_eOHistoricoSoComOAviso_ca17() throws Exception {
		String id = avisarPneuFuradoNo1014();

		String corpo = ler(DIRETOR, "/api/pendencias/" + id);
		assertThat(JsonPath.<String>read(corpo, "$.nomeDaCategoria")).isEqualTo("Pneu furado");
		assertThat(JsonPath.<String>read(corpo, "$.alvo.rotulo")).isEqualTo("micro 1014");
		assertThat(JsonPath.<String>read(corpo, "$.alvo.id")).isEqualTo(veiculo("1014"));
		assertThat(JsonPath.<String>read(corpo, "$.status")).isEqualTo("aberta");
		assertThat(JsonPath.<Boolean>read(corpo, "$.impedeRodar")).isTrue();
		assertThat(JsonPath.<String>read(corpo, "$.avisadaPor")).isEqualTo("Sr. Lessa");
		assertThat(JsonPath.<String>read(corpo, "$.avisadaEm")).isEqualTo("2026-10-06T09:40:00Z");
		assertThat(JsonPath.<String>read(corpo, "$.responsavel.rotulo")).isEqualTo("Oficina");
		assertThat(JsonPath.<String>read(corpo, "$.prazo")).isEqualTo("2026-10-06T15:15:00Z");
		assertThat(JsonPath.<Boolean>read(corpo, "$.podeAssumir")).isTrue();

		List<Map<String, Object>> historico = historico(DIRETOR, id);
		assertThat(historico).hasSize(1);
		assertThat(historico.getFirst()).containsEntry("autorNome", "Sr. Lessa").containsEntry("operacao", "criacao");
		assertThat(alteracoes(historico.getFirst())).contains("categoria: null → pneu_furado",
				"impedeRodar: null → true", "responsavel: null → Oficina", "prazo: null → 2026-10-06T12:15",
				"status: null → aberta");
		assertThat(chamar(DIRETOR, "/api/pendencias/" + UUID.randomUUID()).getStatus()).isEqualTo(404);
	}

	@Test
	void ca7_edsonAssume_emAndamentoComAOficinaEOEdson_eNaoPodeAssumirDeNovo() throws Exception {
		String id = avisarPneuFuradoNo1014();

		MockHttpServletResponse r = postar(EDSON, "/api/pendencias/" + id + "/assumir", "{\"versao\": 0}");

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<String>read(corpo(r), "$.status")).isEqualTo("em_andamento");
		assertThat(JsonPath.<String>read(corpo(r), "$.responsavel.rotulo")).isEqualTo("Oficina · Edson Pires");
		assertThat(JsonPath.<Boolean>read(corpo(r), "$.podeAssumir")).isFalse();
		List<Map<String, Object>> historico = historico(EDSON, id);
		assertThat(historico).hasSize(2);
		assertThat(historico.getFirst()).containsEntry("autorNome", "Edson Pires");
		assertThat(alteracoes(historico.getFirst())).containsExactly(
				"responsavel: Oficina → Oficina · Edson Pires", "status: aberta → em_andamento");
		assertThat(JsonPath.<Boolean>read(ler(DIRETOR, "/api/pendencias/" + id), "$.podeAssumir")).isTrue();
	}

	@Test
	void ca8_trocarParaJulioComPrazo_emAndamento_eSoOPapelVoltaParaAberta() throws Exception {
		String id = avisarThiagoFaltou(DIRETOR);
		String julio = idDoUsuario(JULIO);

		MockHttpServletResponse r = postar(DIRETOR, "/api/pendencias/" + id + "/responsavel", """
				{"versao": 0, "papel": "trafego", "pessoaId": "%s", "prazo": "2026-10-06T06:55"}""".formatted(julio));

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<String>read(corpo(r), "$.status")).isEqualTo("em_andamento");
		assertThat(JsonPath.<String>read(corpo(r), "$.responsavel.rotulo")).isEqualTo("Tráfego · Júlio Ramos");
		assertThat(JsonPath.<String>read(corpo(r), "$.prazo")).isEqualTo("2026-10-06T09:55:00Z");
		assertThat(alteracoes(historico(DIRETOR, id).getFirst())).containsExactly(
				"responsavel: Tráfego → Tráfego · Júlio Ramos", "prazo: null → 2026-10-06T06:55",
				"status: aberta → em_andamento");

		MockHttpServletResponse soOPapel = postar(DIRETOR, "/api/pendencias/" + id + "/responsavel", """
				{"versao": 1, "papel": "diretor", "prazo": "2026-10-06T06:55"}""");
		assertThat(soOPapel.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<String>read(corpo(soOPapel), "$.status")).isEqualTo("aberta");
		assertThat(JsonPath.<String>read(corpo(soOPapel), "$.responsavel.rotulo")).isEqualTo("Diretor");
		assertThat(alteracoes(historico(DIRETOR, id).getFirst())).containsExactly(
				"responsavel: Tráfego · Júlio Ramos → Diretor", "status: em_andamento → aberta");
	}

	@Test
	void ca9_juliAssumeComAVersaoAntiga_409_eOHistoricoSoTemATrocaDoDiretor() throws Exception {
		String id = avisarPneuFuradoNo1014();
		assertThat(postar(DIRETOR, "/api/pendencias/" + id + "/responsavel",
				"{\"versao\": 0, \"papel\": \"trafego\", \"prazo\": \"2026-10-06T12:15\"}")
			.getStatus()).isEqualTo(200);

		MockHttpServletResponse r = postar(JULIO, "/api/pendencias/" + id + "/assumir", "{\"versao\": 0}");

		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(JsonPath.<String>read(corpo(r), "$.title"))
			.isEqualTo("Este aviso foi alterado por outra pessoa. Os dados foram atualizados.");
		assertThat(JsonPath.<String>read(ler(JULIO, "/api/pendencias/" + id), "$.responsavel.rotulo"))
			.isEqualTo("Tráfego");
		List<Map<String, Object>> historico = historico(JULIO, id);
		assertThat(historico).hasSize(2);
		assertThat(historico.getFirst()).containsEntry("autorNome", "Sr. Lessa");
	}

	// --- Efeitos ---

	@Test
	void ca10_escala_o1014NaoRodaEmTresViagens_quatroBloqueantes_eEleNoFimDosLivres() throws Exception {
		avisarPneuFuradoNo1014();

		String escala = ler(DIRETOR, "/api/escala");
		assertThat(JsonPath.<Integer>read(escala, "$.resumo.bloqueantes")).isEqualTo(4);
		assertThat(JsonPath.<List<String>>read(escala, "$.conflitos[*].texto")).contains(
				"Micro 1014 não roda (pneu furado, avisado às 06:40) e continua escalado em 3 viagens: 019 (12:35), 025 (13:25) e 045 (21:45).");
		for (String numero : List.of("019", "025", "045")) {
			List<List<String>> conflitos = JsonPath.read(escala,
					"$.grupos[*].linhas[*].viagens[?(@.numero == '" + numero + "')].conflitos");
			assertThat(conflitos.getFirst()).as(numero).isNotEmpty();
		}
		List<Map<String, Object>> livres = JsonPath.read(escala, "$.livres.veiculos[*]");
		Map<String, Object> o1014 = livres.stream().filter(v -> "1014".equals(v.get("prefixo"))).findFirst().orElseThrow();
		assertThat(o1014).containsEntry("disponivel", false).containsEntry("rotulo", "Não roda (pneu furado)");
		assertThat(livres.subList(livres.indexOf(o1014), livres.size()))
			.allSatisfy(v -> assertThat(v.get("disponivel")).isEqualTo(false));
	}

	@Test
	void ca10_arCondicionadoQueRodaNaoGeraConflito_eQuebrouNo1009ContinuaOCf1DaOficina() throws Exception {
		assertThat(avisar(DIRETOR, "{\"categoria\": \"ar_condicionado\", \"veiculoId\": \"" + veiculo("1003")
				+ "\", \"impedeRodar\": false, \"papel\": \"manutencao\"}").getStatus()).isEqualTo(201);
		assertThat(avisar(DIRETOR, "{\"categoria\": \"quebrou\", \"veiculoId\": \"" + veiculo("1009")
				+ "\", \"impedeRodar\": true, \"papel\": \"manutencao\"}").getStatus()).isEqualTo(201);

		String escala = ler(DIRETOR, "/api/escala");
		assertThat(JsonPath.<Integer>read(escala, "$.resumo.bloqueantes")).isEqualTo(3);
		List<String> textos = JsonPath.read(escala, "$.conflitos[*].texto");
		assertThat(textos.stream().filter(t -> t.startsWith("Ônibus 1009"))).singleElement()
			.isEqualTo("Ônibus 1009 está na oficina e continua escalado em 3 viagens: 031 (14:10), 034 (15:05) e 051 (23:53).");
	}

	@Test
	void ca11_thiagoFaltou_conflitoNasDuasViagens_rogerioContinuaComODocumento_eAFichaContinuaPodeDirigir()
			throws Exception {
		avisarThiagoFaltou(DIRETOR);
		assertThat(avisar(DIRETOR, "{\"categoria\": \"outro\", \"motoristaId\": \"" + motorista("Rogério Campos")
				+ "\", \"impedeRodar\": true, \"papel\": \"trafego\"}").getStatus()).isEqualTo(201);

		String escala = ler(DIRETOR, "/api/escala");
		List<String> textos = JsonPath.read(escala, "$.conflitos[*].texto");
		assertThat(textos).contains(
				"Thiago Santos não vai dirigir (faltou, avisado às 06:40) e está escalado em 2 viagens: 015 (07:05) e 036 (18:05).");
		assertThat(textos.stream().filter(t -> t.startsWith("Rogério Campos"))).singleElement()
			.satisfies(t -> assertThat(t).startsWith("Rogério Campos não pode dirigir e está escalado"));
		assertThat(JsonPath.<Integer>read(escala, "$.resumo.bloqueantes")).isEqualTo(4);
		List<Map<String, Object>> livres = JsonPath.read(escala, "$.livres.motoristas[?(@.nome == 'Thiago Santos')]");
		if (!livres.isEmpty()) {
			assertThat(livres.getFirst()).containsEntry("podeDirigir", false)
				.containsEntry("texto", "Não vai dirigir (faltou)");
		}
		String ficha = ler(DIRETOR, "/api/motoristas/" + motorista("Thiago Santos"));
		assertThat(JsonPath.<Boolean>read(ficha, "$.situacaoDocumental.indisponivel")).isFalse();
	}

	@Test
	void ca12_fichaDo1014NaOficinaPeloAviso_eOCartaoFrotaContaUmaVez() throws Exception {
		assertThat(numerosDaFrota()).containsExactly("15 de 18 prontos",
				"3 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido)");
		String id = avisarPneuFuradoNo1014();

		String ficha = ler(DIRETOR, "/api/onibus/" + veiculo("1014"));
		assertThat(JsonPath.<String>read(ficha, "$.problema.pendencia")).isEqualTo(id);
		assertThat(JsonPath.<String>read(ficha, "$.problema.nomeDaCategoria")).isEqualTo("pneu furado");
		assertThat(JsonPath.<String>read(ficha, "$.problema.avisadaPor")).isEqualTo("Sr. Lessa");
		assertThat(JsonPath.<String>read(ficha, "$.problema.responsavel")).isEqualTo("Oficina");
		assertThat(numerosDaFrota()).containsExactly("14 de 18 prontos",
				"4 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido), 1014 (não roda)");

		avisar(DIRETOR, "{\"categoria\": \"quebrou\", \"veiculoId\": \"" + veiculo("1009")
				+ "\", \"impedeRodar\": true, \"papel\": \"manutencao\"}");
		assertThat(numerosDaFrota()).containsExactly("14 de 18 prontos",
				"4 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido), 1014 (não roda)");
		String ficha1009 = ler(DIRETOR, "/api/onibus/" + veiculo("1009"));
		assertThat(JsonPath.<String>read(ficha1009, "$.oficina.numero")).isEqualTo("OS-0241");
		assertThat(JsonPath.<String>read(ficha1009, "$.problema.categoria")).isEqualTo("quebrou");

		avisar(DIRETOR, "{\"categoria\": \"quebrou\", \"veiculoId\": \"" + veiculo("1011")
				+ "\", \"impedeRodar\": true, \"papel\": \"manutencao\"}");
		assertThat(numerosDaFrota()).containsExactly("14 de 18 prontos",
				"4 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido), 1014 (não roda)");

		List<Map<String, Object>> lista = JsonPath.read(ler(DIRETOR, "/api/onibus"), "$[?(@.prefixo == '1014')]");
		assertThat(lista.getFirst().get("problema")).isNotNull();
	}

	@Test
	void ca13_inicio_umItemLaranjaPorProblemaQueImpede_eAmareloQuandoRoda() throws Exception {
		avisarPneuFuradoNo1014();
		avisarThiagoFaltou(DIRETOR);
		avisar(DIRETOR, "{\"categoria\": \"ar_condicionado\", \"veiculoId\": \"" + veiculo("1003")
				+ "\", \"impedeRodar\": false, \"papel\": \"manutencao\"}");

		String inicio = corpo(sessao(DIRETOR).inicio());
		List<Map<String, Object>> itens = JsonPath.read(inicio, "$.cartoes[?(@.chave == 'precisa-de-voce')].itens[*]");
		Map<String, Object> pneu = item(itens, "Problema · pneu furado");
		assertThat(pneu).containsEntry("severidade", "CRITICO")
			.containsEntry("texto", "Micro 1014 com pneu furado, não roda. Quem cuida: Oficina, até 12:15.")
			.containsEntry("acao", "Ver o aviso");
		assertThat((String) pneu.get("rota")).startsWith("/pendencias/");
		assertThat(item(itens, "Problema · motorista faltou")).containsEntry("severidade", "CRITICO")
			.containsEntry("texto", "Thiago Santos faltou. Quem cuida: Tráfego.");
		assertThat(item(itens, "Problema · ar-condicionado")).containsEntry("severidade", "ATENCAO")
			.containsEntry("texto", "Ônibus 1003 com problema no ar-condicionado, roda. Quem cuida: Oficina.");
		assertThat(itens).extracting(i -> (String) i.get("texto"))
			.anyMatch(t -> t.startsWith("Micro 1014 não roda (pneu furado"))
			.anyMatch(t -> t.startsWith("Thiago Santos não vai dirigir (faltou"));
	}

	// --- Perfis ---

	@Test
	void ca14_manutencao_semMotoristas_404NaPendenciaDeMotorista_eVeOItemDoOnibus() throws Exception {
		String thiago = avisarThiagoFaltou(DIRETOR);
		String pneu = avisarPneuFuradoNo1014();

		String alvos = ler(EDSON, "/api/pendencias/alvos");
		assertThat(JsonPath.<List<String>>read(alvos, "$[?(@.tipo == 'motorista')].rotulo")).isEmpty();
		assertThat(avisar(EDSON, "{\"categoria\": \"acidente\", \"motoristaId\": \"" + motorista("Thiago Santos")
				+ "\", \"impedeRodar\": true, \"papel\": \"trafego\"}").getStatus()).isEqualTo(404);
		assertThat(chamar(EDSON, "/api/pendencias/" + thiago).getStatus()).isEqualTo(404);
		assertThat(chamar(EDSON, "/api/pendencias/" + thiago + "/historico").getStatus()).isEqualTo(404);
		assertThat(postar(EDSON, "/api/pendencias/" + thiago + "/assumir", "{\"versao\": 0}").getStatus())
			.isEqualTo(404);
		assertThat(chamar(EDSON, "/api/pendencias/repetido?categoria=motorista_faltou&motoristaId="
				+ motorista("Thiago Santos")).getStatus()).isEqualTo(204);

		List<String> rotulos = JsonPath.read(corpo(sessao(EDSON).inicio()), "$.cartoes[?(@.chave == 'precisa-de-voce')].itens[*].rotulo");
		assertThat(rotulos).contains("Problema · pneu furado").doesNotContain("Problema · motorista faltou");
		assertThat(chamar(EDSON, "/api/pendencias/" + pneu).getStatus()).isEqualTo(200);
	}

	@Test
	void ca15_administrativoETrafegoAvisamTrocamEAssumem_clienteEMotorista403_administradorAvisa() throws Exception {
		for (String email : List.of(PATRICIA, JULIO)) {
			String onibus = avisarPneuFuradoNo1014(email);
			String thiago = avisarThiagoFaltou(email);
			for (String id : List.of(onibus, thiago)) {
				assertThat(postar(email, "/api/pendencias/" + id + "/responsavel",
						"{\"versao\": 0, \"papel\": \"diretor\"}").getStatus()).as(email).isEqualTo(200);
				assertThat(postar(email, "/api/pendencias/" + id + "/assumir", "{\"versao\": 1}").getStatus())
					.as(email)
					.isEqualTo(200);
			}
		}

		String id = avisarPneuFuradoNo1014();
		String motorista = criarUsuarioNaHml("motorista");
		for (String email : List.of(RENATA, motorista)) {
			assertThat(avisar(email, pneuFuradoNo1014()).getStatus()).as(email).isEqualTo(403);
			assertThat(chamar(email, "/api/pendencias/" + id).getStatus()).as(email).isEqualTo(403);
			assertThat(chamar(email, "/api/pendencias/" + id + "/historico").getStatus()).as(email).isEqualTo(403);
			assertThat(postar(email, "/api/pendencias/" + id + "/assumir", "{\"versao\": 0}").getStatus()).as(email)
				.isEqualTo(403);
			MockHttpServletResponse troca = postar(email, "/api/pendencias/" + id + "/responsavel",
					"{\"versao\": 0, \"papel\": \"trafego\"}");
			assertThat(troca.getStatus()).as(email).isEqualTo(403);
			assertThat(troca.getContentType()).startsWith("application/problem+json");
		}

		String administrador = criarUsuarioNaHml("administrador");
		assertThat(avisar(administrador, pneuFuradoNo1014()).getStatus()).isEqualTo(201);
	}

	@Test
	void ca16_outraPessoaSoListaAEquipeDaEmpresa_semAEquipeMovia() throws Exception {
		List<String> nomes = JsonPath.read(ler(DIRETOR, "/api/pendencias/equipe"), "$[*].nome");
		assertThat(nomes).contains("Edson Pires", "Júlio Ramos", "Patrícia Moura", "Sr. Lessa")
			.doesNotContain("Equipe Movia", "Renata Duarte");
	}

	// --- Apoio ---

	private String avisarPneuFuradoNo1014() throws Exception {
		return avisarPneuFuradoNo1014(DIRETOR);
	}

	private String avisarPneuFuradoNo1014(String email) throws Exception {
		MockHttpServletResponse r = avisar(email, pneuFuradoNo1014());
		assertThat(r.getStatus()).as(corpo422(r)).isEqualTo(201);
		return JsonPath.read(corpo(r), "$.id");
	}

	private String pneuFuradoNo1014() throws SQLException {
		return """
				{"categoria": "pneu_furado", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao",
				 "prazo": "2026-10-06T12:15"}""".formatted(veiculo("1014"));
	}

	private String avisarThiagoFaltou(String email) throws Exception {
		MockHttpServletResponse r = avisar(email, """
				{"categoria": "motorista_faltou", "motoristaId": "%s", "papel": "trafego"}"""
			.formatted(motorista("Thiago Santos")));
		assertThat(r.getStatus()).as(corpo422(r)).isEqualTo(201);
		return JsonPath.read(corpo(r), "$.id");
	}

	private MockHttpServletResponse avisar(String email, String corpo) throws Exception {
		return postar(email, "/api/pendencias", corpo);
	}

	private ClienteDaApi sessao(String email) throws Exception {
		ClienteDaApi api = SESSOES.get(email);
		if (api == null) {
			api = new ClienteDaApi(mvc);
			assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).as(email).isEqualTo(200);
			SESSOES.put(email, api);
		}
		return api;
	}

	private MockHttpServletResponse chamar(String email, String url) throws Exception {
		ClienteDaApi api = sessao(email);
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private String ler(String email, String url) throws Exception {
		MockHttpServletResponse r = chamar(email, url);
		assertThat(r.getStatus()).as(url).isEqualTo(200);
		return corpo(r);
	}

	private MockHttpServletResponse postar(String email, String url, String corpo) throws Exception {
		ClienteDaApi api = sessao(email);
		return mvc.perform(api.comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static String corpo422(MockHttpServletResponse r) throws Exception {
		return corpo(r);
	}

	private List<Map<String, Object>> historico(String email, String id) throws Exception {
		return JsonPath.read(ler(email, "/api/pendencias/" + id + "/historico"), "$.itens[*]");
	}

	@SuppressWarnings("unchecked")
	private static List<String> alteracoes(Map<String, Object> entrada) {
		return ((List<Map<String, Object>>) entrada.get("alteracoes")).stream()
			.map(a -> a.get("campo") + ": " + a.get("antes") + " → " + a.get("depois"))
			.toList();
	}

	private static Map<String, Object> item(List<Map<String, Object>> itens, String rotulo) {
		return itens.stream().filter(i -> rotulo.equals(i.get("rotulo"))).findFirst().orElseThrow(() ->
				new AssertionError("sem o item " + rotulo + " em " + itens));
	}

	/** "15 de 18 prontos" e os parados com o motivo (031, RN-8). */
	private List<String> numerosDaFrota() throws Exception {
		String inicio = corpo(sessao(DIRETOR).inicio());
		List<Map<String, Object>> frota = JsonPath.read(inicio, FROTA);
		Map<String, Object> bloco = frota.getFirst();
		@SuppressWarnings("unchecked")
		Map<String, Object> principal = (Map<String, Object>) bloco.get("principal");
		@SuppressWarnings("unchecked")
		List<Map<String, Object>> detalhes = (List<Map<String, Object>>) bloco.get("detalhes");
		java.util.ArrayList<String> numeros = new java.util.ArrayList<>();
		numeros.add(principal.get("valor") + " " + principal.get("rotulo"));
		detalhes.forEach(d -> numeros.add("".equals(d.get("valorFormatado")) ? (String) d.get("rotulo")
				: d.get("valor") + " " + d.get("rotulo")));
		return numeros;
	}

	private static int indiceDoPrimeiroSem(List<Map<String, Object>> opcoes) {
		for (int i = 0; i < opcoes.size(); i++) {
			if (Boolean.FALSE.equals(opcoes.get(i).get("temViagemHoje"))) {
				return i;
			}
		}
		return opcoes.size();
	}

	private static String veiculo(String prefixo) throws SQLException {
		return umValor("select id from movia.veiculo where prefixo = '" + prefixo + "'");
	}

	private static String motorista(String nome) throws SQLException {
		return umValor("select id from movia.motorista where nome = '" + nome + "'");
	}

	/** Um ônibus desativado da HML, criado para o teste e apagado no fim dele (o seed não tem). */
	private static String onibusDesativado() throws SQLException {
		UUID id = UUID.randomUUID();
		executar("""
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo, desativado_em, motivo_desativacao)
				values ('%s', '%s', '9099', 'DES9A99', 'onibus', 'Modelo', 2010, 40, false, false, false, now(), 'vendido')"""
			.formatted(id, HML));
		return id.toString();
	}

	private static void executar(String sql) throws SQLException {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement()) {
				st.execute(sql);
			}
			c.commit();
		}
	}

	private static String idDoUsuario(String email) {
		return BancoComoDonoDoSeed.idDoUsuario(email);
	}

	private static long contarPendencias() throws SQLException {
		return Long.parseLong(umValor("select count(*) from movia.pendencia"));
	}

	private static long contarHistoricoDePendencias() throws SQLException {
		return Long.parseLong(umValor("select count(*) from movia.historico where entidade = 'pendencia'"));
	}

	private static Map<String, Object> linhaDoBanco(String id) throws SQLException {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (PreparedStatement st = c.prepareStatement("select * from movia.pendencia where id = ?")) {
				st.setObject(1, UUID.fromString(id));
				try (ResultSet rs = st.executeQuery()) {
					assertThat(rs.next()).isTrue();
					Map<String, Object> linha = new HashMap<>();
					for (int i = 1; i <= rs.getMetaData().getColumnCount(); i++) {
						String coluna = rs.getMetaData().getColumnName(i);
						Object valor = rs.getMetaData().getColumnTypeName(i).startsWith("timestamptz")
								? rs.getObject(i, OffsetDateTime.class) : rs.getObject(i);
						linha.put(coluna, valor);
					}
					c.commit();
					return linha;
				}
			}
		}
	}

	private static String umValor(String sql) throws SQLException {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
				assertThat(rs.next()).as(sql).isTrue();
				String valor = rs.getString(1);
				c.commit();
				return valor;
			}
		}
	}

	/** Um usuário da HML criado no teste, com o perfil dado; devolve o e-mail. */
	private static String criarUsuarioNaHml(String perfil) throws SQLException {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = UUID.randomUUID();
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement st = c.prepareStatement(
					"insert into movia.usuario (id, nome, email, senha_hash, ativo) values (?, ?, ?, ?, true)")) {
				st.setObject(1, usuario);
				st.setString(2, "Usuário " + perfil);
				st.setString(3, email);
				st.setString(4, org.springframework.security.crypto.factory.PasswordEncoderFactories
					.createDelegatingPasswordEncoder()
					.encode(BancoComOSeed.SENHA_DO_SEED));
				st.executeUpdate();
			}
			contexto(c);
			try (PreparedStatement st = c.prepareStatement(
					"with d (id, empresa_id, usuario_id, perfil, ativo) as (values (?::uuid, ?::uuid, ?::uuid, ?::text, true)), v as (insert into movia.vinculo (id, empresa_id, usuario_id, ativo) select id, empresa_id, usuario_id, ativo from d returning id, empresa_id) insert into movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id) select v.empresa_id, v.id, p.id from v join d on true join movia.perfil p on p.empresa_id = v.empresa_id and p.codigo = d.perfil")) {
				st.setObject(1, UUID.randomUUID());
				st.setObject(2, UUID.fromString(HML));
				st.setObject(3, usuario);
				st.setString(4, perfil);
				st.executeUpdate();
			}
			c.commit();
		}
		return email;
	}

	private static void contexto(Connection c) throws SQLException {
		try (Statement st = c.createStatement()) {
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
		}
	}

	/** O banco do seed, com o papel dono (que também passa pelo RLS forçado). */
	private static Connection conectar() throws SQLException {
		String url = PostgresDeTeste.container().getJdbcUrl().replace("/movia", "/" + BANCO);
		return DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

	/** Os ids dos usuários do seed, lidos com o dono do banco do seed. */
	private static final class BancoComoDonoDoSeed {

		static String idDoUsuario(String email) {
			try (Connection c = conectar();
					PreparedStatement st = c.prepareStatement("select id from movia.usuario where email = ?")) {
				st.setString(1, email);
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					return rs.getString(1);
				}
			}
			catch (SQLException e) {
				throw new IllegalStateException(e);
			}
		}

	}

}
