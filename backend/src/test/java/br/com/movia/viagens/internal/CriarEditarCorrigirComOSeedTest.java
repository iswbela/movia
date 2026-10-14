package br.com.movia.viagens.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 018d com a massa da IML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo. Antes de cada teste, o seed das viagens é reaplicado como na virada do
 * dia: as viagens da massa voltam ao original e as criadas à mão somem (RN-16).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(CriarEditarCorrigirComOSeedTest.ComRelogio.class)
class CriarEditarCorrigirComOSeedTest {

	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	static final LocalDate D = BancoComOSeed.DIA_DA_MASSA;
	static final LocalDate D1 = D.plusDays(1);
	static final String TRECHOS = "Esta viagem trocou de ônibus no meio. Os trechos não são corrigidos aqui.";
	static final String OUTRA_PESSOA = "Esta viagem foi alterada por outra pessoa enquanto você editava."
			+ " Feche e abra de novo para ver a versão atual.";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_viagens_edicao_seed");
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
		try (Connection c = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO,
				PostgresDeTeste.SENHA_DONO); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute(seed);
			c.commit();
		}
	}

	// --- Criar ---

	@Test
	void ca1_extraDa402As1750_listasComOsOcupadosEsmaecidos_ePauloPelaApi422SemGravar() throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		Base base = base(julio);
		assertThat(base.duracao()).isEqualTo(25);

		List<Map<String, Object>> motoristas = sugestoes(julio, "motorista", D1, "17:50", "18:15", base);
		assertThat(opcao(motoristas, "Paulo Barbosa")).containsEntry("grupo", "INDISPONIVEL")
			.containsEntry("motivo", "já está na volta das 18:05");
		assertThat(opcao(motoristas, "Rogério Campos")).containsEntry("grupo", "INDISPONIVEL")
			.containsEntry("motivo", "exame toxicológico vencido");
		assertThat(opcao(motoristas, "Anderson Rodrigues")).containsEntry("grupo", "SUGERIDO");
		// Sugeridos primeiro, depois os indisponíveis.
		assertThat(motoristas.stream().map(m -> (String) m.get("grupo")).toList())
			.isSortedAccordingTo((a, b) -> ordem(a) - ordem(b));

		List<Map<String, Object>> veiculos = sugestoes(julio, "veiculo", D1, "17:50", "18:15", base);
		assertThat(opcao(veiculos, "1016")).containsEntry("grupo", "INDISPONIVEL")
			.containsEntry("motivo", "já está na volta das 18:05");
		assertThat(opcao(veiculos, "1009")).containsEntry("grupo", "INDISPONIVEL").containsEntry("motivo", "na oficina");
		assertThat(opcao(veiculos, "1018")).containsEntry("grupo", "SUGERIDO");

		int antes = lista(julio, "marcadas").size();
		MockHttpServletResponse paulo = criar(julio,
				nova(base, D1, "17:50", id(motoristas, "Paulo Barbosa"), id(veiculos, "1018")));
		assertThat(paulo.getStatus()).isEqualTo(422);
		assertThat(titulo(paulo)).isEqualTo("Paulo Barbosa já está na volta das 18:05 — escolha outro.");
		MockHttpServletResponse onibus = criar(julio,
				nova(base, D1, "17:50", id(motoristas, "Anderson Rodrigues"), id(veiculos, "1016")));
		assertThat(onibus.getStatus()).isEqualTo(422);
		assertThat(titulo(onibus)).isEqualTo("O ônibus 1016 já está na volta das 18:05 — escolha outro.");
		assertThat(lista(julio, "marcadas")).hasSize(antes);
	}

	@Test
	void ca2_ca3_julioSalvaComA1018EOAnderson_aNovaApareceEmMarcadas_eDesfazerExcluiComoCriadaPorEngano()
			throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		Base base = base(julio);
		List<Map<String, Object>> marcadas = lista(julio, "marcadas");
		int maior = marcadas.stream()
			.filter(v -> D1.toString().equals(v.get("data")))
			.mapToInt(v -> Integer.parseInt((String) v.get("numero")))
			.max()
			.orElseThrow();
		String esperado = String.format("%03d", maior + 1);

		MockHttpServletResponse r = criar(julio, nova(base, D1, "17:50",
				id(sugestoes(julio, "motorista", D1, "17:50", "18:15", base), "Anderson Rodrigues"),
				id(sugestoes(julio, "veiculo", D1, "17:50", "18:15", base), "1018")));
		assertThat(r.getStatus()).isEqualTo(200);
		String criada = corpo(r);
		assertThat((String) JsonPath.read(criada, "$.numero")).isEqualTo(esperado);
		assertThat((String) JsonPath.read(criada, "$.data")).isEqualTo(D1.toString());
		String id = JsonPath.read(criada, "$.id");

		Map<String, Object> naLista = daViagem(lista(julio, "marcadas"), D1, esperado);
		assertThat(naLista).containsEntry("id", id)
			.containsEntry("status", "programada")
			.containsEntry("tipo", "extra")
			.containsEntry("nova", true)
			.containsEntry("veiculo", "1018")
			.containsEntry("motorista", "Anderson Rodrigues")
			.containsEntry("saidaPrevista", "17:50")
			.containsEntry("chegadaPrevista", "18:15");
		List<Map<String, Object>> historico = historico(julio, id);
		assertThat(historico).hasSize(1);
		assertThat(historico.getFirst()).containsEntry("autorNome", "Júlio Ramos").containsEntry("operacao", "criacao");
		assertThat(alteracoes(historico.getFirst())).contains("motorista: — → Anderson Rodrigues",
				"veiculo: — → 1018", "saidaPrevista: — → 17:50", "chegadaPrevista: — → 18:15");

		// CA-3: "Desfazer" exclui a viagem como "Criada por engano".
		MockHttpServletResponse desfazer = mvc.perform(julio.comSessao(post("/api/viagens/" + id + "/excluir"))
			.with(csrf())).andReturn().getResponse();
		assertThat(desfazer.getStatus()).isEqualTo(200);
		assertThat(lista(julio, "marcadas")).noneMatch(v -> id.equals(v.get("id")));
		historico = historico(julio, id);
		assertThat(historico.getFirst()).containsEntry("operacao", "exclusao").containsEntry("motivo",
				"Criada por engano");
	}

	@Test
	void ca4_extraDeHojeAs20hEntraNaAbaHojeNaEscalaENoInicio() throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		Base base = base(julio);
		List<Map<String, Object>> motoristas = sugestoes(julio, "motorista", D, "20:00", "20:25", base);
		List<Map<String, Object>> veiculos = sugestoes(julio, "veiculo", D, "20:00", "20:25", base);
		String motorista = (String) primeiroSugerido(motoristas).get("id");
		String veiculo = (String) primeiroSugerido(veiculos).get("id");

		MockHttpServletResponse r = criar(julio, nova(base, D, "20:00", motorista, veiculo));
		assertThat(r.getStatus()).isEqualTo(200);
		String numero = JsonPath.read(corpo(r), "$.numero");
		assertThat(numero).isEqualTo("054");

		List<Map<String, Object>> hoje = lista(julio, "hoje");
		assertThat(hoje).hasSize(54);
		assertThat(daViagem(hoje, D, "054")).containsEntry("tipo", "extra").containsEntry("status", "programada");

		String escala = corpo(chamar(julio, "/api/escala"));
		assertThat(JsonPath.<List<Object>>read(escala, "$.grupos[*].linhas[*].viagens[?(@.numero == '054')]"))
			.hasSize(1);

		String inicio = corpo(entrar("diretor.lessa@exemplo.com.br").inicio());
		assertThat(JsonPath.<List<String>>read(inicio, blocoDasViagens() + ".principal.rotulo"))
			.containsExactly("de 54 feitas");
		assertThat(JsonPath.<List<Integer>>read(inicio, blocoDasViagens() + ".principal.apoio.valor"))
			.containsExactly(54);
	}

	@Test
	void ca5_semMotoristaFicaADefinir_eDataPassadaPassageirosZeroELinhaDeOutroContrato422SemGravar()
			throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		Base base = base(julio);
		int antes = lista(julio, "marcadas").size();

		MockHttpServletResponse semMotorista = criar(julio, nova(base, D1, "17:50", null, null));
		assertThat(semMotorista.getStatus()).isEqualTo(200);
		String numero = JsonPath.read(corpo(semMotorista), "$.numero");
		assertThat(daViagem(lista(julio, "marcadas"), D1, numero)).containsEntry("motorista", null)
			.containsEntry("veiculo", null);

		Map<String, Object> ontem = nova(base, D.minusDays(1), "17:50", null, null);
		assertCampo(criar(julio, ontem), "data", "A data precisa ser de hoje em diante.");
		Map<String, Object> zero = nova(base, D1, "17:50", null, null);
		zero.put("passageirosPrevistos", 0);
		assertCampo(criar(julio, zero), "passageirosPrevistos", "Informe de 1 a 99 passageiros previstos.");
		Map<String, Object> outraLinha = nova(base, D1, "17:50", null, null);
		outraLinha.put("linhaId", base.linhaDeOutroContrato());
		assertCampo(criar(julio, outraLinha), "linha", "Escolha uma linha do contrato.");

		assertThat(lista(julio, "marcadas")).hasSize(antes + 1);
	}

	// --- Editar a marcada ---

	@Test
	void ca6_trocaDeMotoristaDa037ParaOAnderson_semMotivo_eRogerioPelaApi422() throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		String id037 = id(julio, "marcadas", D1, "037");
		Base base = base(julio);
		String anderson = id(sugestoes(julio, "motorista", D1, "18:05", "18:30", base), "Anderson Rodrigues");

		MockHttpServletResponse r = editar(julio, id037, edicao(detalhe(julio, id037), Map.of("motoristaId", anderson)));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((Boolean) JsonPath.read(corpo(r), "$.mudou")).isTrue();
		assertThat(daViagem(lista(julio, "marcadas"), D1, "037")).containsEntry("motorista", "Anderson Rodrigues");
		List<Map<String, Object>> historico = historico(julio, id037);
		assertThat(historico).hasSize(1);
		assertThat(historico.getFirst()).containsEntry("operacao", "alteracao")
			.containsEntry("autorNome", "Júlio Ramos")
			.containsEntry("motivo", null);
		assertThat(alteracoes(historico.getFirst())).containsExactly("motorista: Paulo Barbosa → Anderson Rodrigues");
		assertThat(detalhe(historico.getFirst())).containsEntry("acao", "edicao");

		String rogerio = id(sugestoes(julio, "motorista", D1, "18:05", "18:30", base), "Rogério Campos");
		MockHttpServletResponse recusa = editar(julio, id037,
				edicao(detalhe(julio, id037), Map.of("motoristaId", rogerio)));
		assertThat(recusa.getStatus()).isEqualTo(422);
		assertThat(titulo(recusa)).contains("exame toxicológico vencido");
		assertThat(historico(julio, id037)).hasSize(1);
	}

	@Test
	void ca6_015c_trocarOMotoristaDaDeHojeNaEdicaoEntraEmEnviarAlteracoes() throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		String id037 = id(julio, "hoje", D, "037");
		Base base = base(julio);
		String anderson = id(sugestoes(julio, "motorista", D, "18:05", "18:30", base), "Anderson Rodrigues");
		int antes = JsonPath.read(corpo(chamar(julio, "/api/escala")), "$.naoEnviadas");

		assertThat(editar(julio, id037, edicao(detalhe(julio, id037), Map.of("motoristaId", anderson))).getStatus())
			.isEqualTo(200);

		String escala = corpo(chamar(julio, "/api/escala"));
		assertThat((Integer) JsonPath.read(escala, "$.naoEnviadas")).isEqualTo(antes + 1);
		assertThat(JsonPath.<List<Boolean>>read(escala,
				"$.grupos[*].linhas[*].viagens[?(@.numero == '037')].alterada")).containsExactly(true);
	}

	@Test
	void ca7_salvarSemMudarNaoGravaEntrada_eQuemSalvaDepoisDoDiretorRecebe409() throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String id037 = id(julio, "marcadas", D1, "037");

		MockHttpServletResponse nada = editar(julio, id037, edicao(detalhe(julio, id037), Map.of()));
		assertThat(nada.getStatus()).isEqualTo(200);
		assertThat((Boolean) JsonPath.read(corpo(nada), "$.mudou")).isFalse();
		assertThat((String) JsonPath.read(corpo(nada), "$.numero")).isEqualTo("037");
		assertThat(historico(julio, id037)).isEmpty();

		// Os dois abrem o painel; o diretor salva primeiro.
		String abertoPeloJulio = detalhe(julio, id037);
		String abertoPeloDiretor = detalhe(diretor, id037);
		assertThat(editar(diretor, id037, edicao(abertoPeloDiretor, Map.of("observacao", "Ajuste do diretor")))
			.getStatus()).isEqualTo(200);
		MockHttpServletResponse depois = editar(julio, id037,
				edicao(abertoPeloJulio, Map.of("observacao", "Ajuste do Júlio")));
		assertThat(depois.getStatus()).isEqualTo(409);
		assertThat(titulo(depois)).isEqualTo(OUTRA_PESSOA);
		assertThat((String) JsonPath.read(detalhe(julio, id037), "$.observacao")).isEqualTo("Ajuste do diretor");
		assertThat(historico(julio, id037)).hasSize(1);
	}

	// --- Corrigir ---

	@Test
	void ca8_oDiretorCorrigeAChegadaDa004_tiraOAtrasoDaTolerancia_eOInicioPassaA1Atrasada() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String id004 = id(diretor, "hoje", D, "004");
		assertThat(daViagem(lista(diretor, "hoje"), D, "004")).containsEntry("atrasoMin", 14)
			.containsEntry("acimaDaTolerancia", true);

		MockHttpServletResponse r = corrigir(diretor, id004, correcao(detalhe(diretor, id004),
				Map.of("chegadaReal", "05:58", "motivo", "Horário anotado errado pelo motorista")));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((Integer) JsonPath.read(corpo(r), "$.atrasoMin")).isEqualTo(8);

		List<Map<String, Object>> hoje = lista(diretor, "hoje");
		assertThat(daViagem(hoje, D, "004")).containsEntry("atrasoMin", 8).containsEntry("acimaDaTolerancia", false);
		assertThat(hoje.stream().filter(v -> (Boolean) v.get("acimaDaTolerancia"))).hasSize(1);
		assertThat(numeros(corpo(diretor.inicio()))).contains("1 chegou atrasada");

		List<Map<String, Object>> historico = historico(diretor, id004);
		assertThat(historico).hasSize(1);
		assertThat(historico.getFirst()).containsEntry("operacao", "alteracao")
			.containsEntry("motivo", "Horário anotado errado pelo motorista");
		assertThat(detalhe(historico.getFirst())).containsEntry("acao", "correcao");
		assertThat(alteracoes(historico.getFirst())).containsExactly("chegadaReal: 06:04 → 05:58",
				"atrasoMin: 14 → 8");
	}

	@Test
	void ca9_semMotivo422_eA007ComTrechosNaoCorrigeOnibusNemKm() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String id004 = id(diretor, "hoje", D, "004");
		MockHttpServletResponse semMotivo = corrigir(diretor, id004,
				correcao(detalhe(diretor, id004), Map.of("chegadaReal", "05:58")));
		assertThat(semMotivo.getStatus()).isEqualTo(422);
		assertThat(titulo(semMotivo)).isEqualTo("Informe o motivo.");

		String id007 = id(diretor, "hoje", D, "007");
		String detalhe007 = detalhe(diretor, id007);
		assertThat(JsonPath.<List<Object>>read(detalhe007, "$.trechos")).hasSize(2);
		Integer kmFinal = JsonPath.read(detalhe007, "$.kmFinal");
		Map<String, Object> mudaKm = new LinkedHashMap<>(Map.of("motivo", "Km anotado errado"));
		mudaKm.put("kmFinal", kmFinal == null ? 1 : kmFinal + 1);
		MockHttpServletResponse km = corrigir(diretor, id007, correcao(detalhe007, mudaKm));
		assertThat(km.getStatus()).isEqualTo(422);
		assertThat(titulo(km)).isEqualTo(TRECHOS);

		// Os outros campos da 007 podem ser corrigidos.
		assertThat(corrigir(diretor, id007,
				correcao(detalhe007, Map.of("observacao", "Quebra no Anel", "motivo", "Faltou a observação")))
			.getStatus()).isEqualTo(200);
		assertThat(historico(diretor, id004)).isEmpty();
	}

	@Test
	void ca10_corrigirUmaDaFerrovaleDe29DeSetembroPedeACiencia_eAMedicaoNaoMuda() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		Map<String, Object> viagem = lista(diretor, "aconteceram").stream()
			.filter(v -> "2026-09-29".equals(v.get("data")) && "Metalúrgica Ferrovale".equals(v.get("cliente"))
					&& "concluida".equals(v.get("status")))
			.findFirst()
			.orElseThrow();
		String id = (String) viagem.get("id");
		String aviso = "Isso altera a medição de setembro/2026, já enviada à Metalúrgica Ferrovale.";
		assertThat((String) JsonPath.read(corpo(chamar(diretor, "/api/viagens/" + id + "/aviso-de-medicao")), "$.texto"))
			.isEqualTo(aviso);
		String medicoesAntes = corpo(chamar(diretor, "/api/medicoes?competencia=2026-09"));

		Map<String, Object> mudanca = Map.of("observacao", "Passageiro a mais no ponto 3", "motivo",
				"Faltou registrar a observação");
		MockHttpServletResponse semCiencia = corrigir(diretor, id, correcao(detalhe(diretor, id), mudanca));
		assertThat(semCiencia.getStatus()).isEqualTo(409);
		assertThat(titulo(semCiencia)).isEqualTo(aviso);
		assertThat(historico(diretor, id)).isEmpty();

		Map<String, Object> comCiencia = new LinkedHashMap<>(mudanca);
		comCiencia.put("cienteDaMedicao", true);
		assertThat(corrigir(diretor, id, correcao(detalhe(diretor, id), comCiencia)).getStatus()).isEqualTo(200);
		List<Map<String, Object>> historico = historico(diretor, id);
		assertThat(historico).hasSize(1);
		assertThat(detalhe(historico.getFirst())).containsEntry("medicao", "medição de setembro/2026 já enviada");
		assertThat(corpo(chamar(diretor, "/api/medicoes?competencia=2026-09"))).isEqualTo(medicoesAntes);
	}

	@Test
	void ca11_emAndamentoNaoRealizadaECanceladaRespondem409() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String id010 = id(diretor, "hoje", D, "010");
		String id015 = id(diretor, "hoje", D, "015");
		String id053 = id(diretor, "hoje", D, "053");
		assertThat(acao(diretor, id015, "nao-realizada", "{\"motivo\":\"Motorista faltou\"}").getStatus()).isEqualTo(200);
		assertThat(acao(diretor, id053, "cancelar", "{\"motivo\":\"Cliente cancelou\"}").getStatus()).isEqualTo(200);

		for (String id : List.of(id010, id015, id053)) {
			String d = detalhe(diretor, id);
			assertThat(editar(diretor, id, edicao(d, Map.of())).getStatus()).as(id).isEqualTo(409);
			assertThat(corrigir(diretor, id, correcao(d, Map.of("motivo", "Horário anotado errado"))).getStatus())
				.as(id)
				.isEqualTo(409);
		}
		assertThat(historico(diretor, id010)).isEmpty();
	}

	// --- Perfis ---

	@Test
	void ca12_administrativoManutencaoEClienteRecebem403_eDiretorEAdminCriamEditamECorrigem() throws Exception {
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		Base base = base(julio);
		String id037 = id(julio, "marcadas", D1, "037");
		String id004 = id(julio, "hoje", D, "004");
		String detalhe037 = detalhe(julio, id037);
		String detalhe004 = detalhe(julio, id004);

		for (String email : List.of("patricia.moura@exemplo.com.br", "edson.pires@exemplo.com.br",
				"renata.duarte@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			assertThat(chamar(api, "/api/viagens/opcoes-da-nova").getStatus()).as(email).isEqualTo(403);
			assertThat(criar(api, nova(base, D1, "17:50", null, null)).getStatus()).as(email).isEqualTo(403);
			assertThat(editar(api, id037, edicao(detalhe037, Map.of("observacao", "x"))).getStatus()).as(email)
				.isEqualTo(403);
			assertThat(corrigir(api, id004, correcao(detalhe004, Map.of("motivo", "Horário anotado errado")))
				.getStatus()).as(email).isEqualTo(403);
		}
		assertThat(historico(julio, id037)).isEmpty();
		assertThat(historico(julio, id004)).isEmpty();

		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		MockHttpServletResponse criada = criar(marcela, nova(base, D1, "17:50", null, null));
		assertThat(criada.getStatus()).isEqualTo(200);
		String id = JsonPath.read(corpo(criada), "$.id");
		assertThat(editar(diretor, id, edicao(detalhe(diretor, id), Map.of("observacao", "Pedido por e-mail")))
			.getStatus()).isEqualTo(200);
		assertThat(corrigir(marcela, id004,
				correcao(detalhe(marcela, id004), Map.of("observacao", "Trânsito", "motivo", "Faltou a observação")))
			.getStatus()).isEqualTo(200);
		assertThat(historico(diretor, id)).hasSize(2);
	}

	// --- apoio ---

	/** Contrato, linha 402 e turno da 037 de D+1 (Atlas Log), a duração da linha e uma linha de outro contrato. */
	record Base(String contrato, String linha, String turno, int duracao, String linhaDeOutroContrato) {
	}

	private Base base(ClienteDaApi api) throws Exception {
		String detalhe = detalhe(api, id(api, "marcadas", D1, "037"));
		String contrato = JsonPath.read(detalhe, "$.resumo.contratoId");
		String linha = JsonPath.read(detalhe, "$.resumo.linhaId");
		String turno = JsonPath.read(detalhe, "$.turnoId");
		String opcoes = corpo(chamar(api, "/api/viagens/opcoes-da-nova"));
		List<Integer> duracao = JsonPath.read(opcoes,
				"$[?(@.id == '" + contrato + "')].linhas[?(@.id == '" + linha + "')].duracaoMin");
		List<String> outras = JsonPath.read(opcoes, "$[?(@.id != '" + contrato + "')].linhas[*].id");
		return new Base(contrato, linha, turno, duracao.getFirst(), outras.getFirst());
	}

	private static Map<String, Object> nova(Base b, LocalDate data, String saida, String motorista, String veiculo) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("tipo", "extra");
		m.put("contratoId", b.contrato());
		m.put("linhaId", b.linha());
		m.put("turnoId", b.turno());
		m.put("data", data.toString());
		m.put("saidaPrevista", saida);
		m.put("sentido", "volta");
		m.put("passageirosPrevistos", 12);
		m.put("veiculoId", veiculo);
		m.put("motoristaId", motorista);
		m.put("observacao", null);
		return m;
	}

	/** O pedido de edição com os dados do detalhe e as {@code mudancas}. */
	private static Map<String, Object> edicao(String detalhe, Map<String, Object> mudancas) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("versao", JsonPath.read(detalhe, "$.versao"));
		m.put("linhaId", JsonPath.read(detalhe, "$.resumo.linhaId"));
		m.put("turnoId", JsonPath.read(detalhe, "$.turnoId"));
		m.put("sentido", JsonPath.read(detalhe, "$.resumo.sentido"));
		m.put("data", JsonPath.read(detalhe, "$.resumo.data"));
		m.put("saidaPrevista", JsonPath.read(detalhe, "$.resumo.saidaPrevista"));
		m.put("chegadaPrevista", JsonPath.read(detalhe, "$.chegadaPrevista"));
		m.put("passageirosPrevistos", JsonPath.read(detalhe, "$.resumo.passageirosPrevistos"));
		m.put("veiculoId", JsonPath.read(detalhe, "$.resumo.veiculoId"));
		m.put("motoristaId", JsonPath.read(detalhe, "$.resumo.motoristaId"));
		m.put("observacao", JsonPath.read(detalhe, "$.observacao"));
		m.putAll(mudancas);
		return m;
	}

	/** O pedido de correção com os dados do detalhe e as {@code mudancas}. */
	private static Map<String, Object> correcao(String detalhe, Map<String, Object> mudancas) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("versao", JsonPath.read(detalhe, "$.versao"));
		m.put("saidaReal", JsonPath.read(detalhe, "$.resumo.saidaReal"));
		m.put("chegadaReal", JsonPath.read(detalhe, "$.chegadaReal"));
		m.put("passageirosEmbarcados", JsonPath.read(detalhe, "$.resumo.passageirosEmbarcados"));
		m.put("veiculoId", JsonPath.read(detalhe, "$.resumo.veiculoId"));
		m.put("motoristaId", JsonPath.read(detalhe, "$.resumo.motoristaId"));
		m.put("kmInicial", JsonPath.read(detalhe, "$.kmInicial"));
		m.put("kmFinal", JsonPath.read(detalhe, "$.kmFinal"));
		m.put("observacao", JsonPath.read(detalhe, "$.observacao"));
		m.put("motivo", null);
		m.put("cienteDaMedicao", false);
		m.putAll(mudancas);
		return m;
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private MockHttpServletResponse enviar(ClienteDaApi api, String url, Map<String, Object> corpo) throws Exception {
		return mvc.perform(api.comSessao(post(url)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(Json.de(corpo))).andReturn().getResponse();
	}

	private MockHttpServletResponse criar(ClienteDaApi api, Map<String, Object> corpo) throws Exception {
		return enviar(api, "/api/viagens", corpo);
	}

	private MockHttpServletResponse editar(ClienteDaApi api, String id, Map<String, Object> corpo) throws Exception {
		return enviar(api, "/api/viagens/" + id + "/editar", corpo);
	}

	private MockHttpServletResponse corrigir(ClienteDaApi api, String id, Map<String, Object> corpo) throws Exception {
		return enviar(api, "/api/viagens/" + id + "/corrigir", corpo);
	}

	private MockHttpServletResponse acao(ClienteDaApi api, String id, String acao, String json) throws Exception {
		return mvc.perform(api.comSessao(post("/api/viagens/" + id + "/" + acao)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(json)).andReturn().getResponse();
	}

	private List<Map<String, Object>> sugestoes(ClienteDaApi api, String campo, LocalDate data, String saida,
			String chegada, Base b) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/viagens/sugestoes?campo=" + campo + "&data=" + data + "&saida="
				+ saida + "&chegada=" + chegada + "&passageiros=12&linha=" + b.linha() + "&turno=" + b.turno())), "$");
	}

	private static Map<String, Object> opcao(List<Map<String, Object>> opcoes, String rotulo) {
		return opcoes.stream()
			.filter(o -> rotulo.equals(o.get("rotulo")))
			.findFirst()
			.orElseThrow(() -> new AssertionError("Sem a opção " + rotulo));
	}

	private static String id(List<Map<String, Object>> opcoes, String rotulo) {
		return (String) opcao(opcoes, rotulo).get("id");
	}

	private static Map<String, Object> primeiroSugerido(List<Map<String, Object>> opcoes) {
		return opcoes.stream().filter(o -> "SUGERIDO".equals(o.get("grupo"))).findFirst().orElseThrow();
	}

	private static int ordem(String grupo) {
		return switch (grupo) {
			case "SUGERIDO" -> 0;
			case "OUTRO" -> 1;
			default -> 2;
		};
	}

	private static void assertCampo(MockHttpServletResponse r, String campo, String mensagem) throws Exception {
		assertThat(r.getStatus()).isEqualTo(422);
		String corpo = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat((String) JsonPath.read(corpo, "$.campo")).isEqualTo(campo);
		assertThat((String) JsonPath.read(corpo, "$.title")).isEqualTo(mensagem);
	}

	private static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.title");
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private String detalhe(ClienteDaApi api, String id) throws Exception {
		return corpo(chamar(api, "/api/viagens/" + id));
	}

	private List<Map<String, Object>> lista(ClienteDaApi api, String aba) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/viagens?aba=" + aba)), "$");
	}

	private List<Map<String, Object>> historico(ClienteDaApi api, String id) throws Exception {
		return JsonPath.read(corpo(chamar(api, "/api/viagens/" + id + "/historico")), "$");
	}

	private String id(ClienteDaApi api, String aba, LocalDate dia, String numero) throws Exception {
		return (String) daViagem(lista(api, aba), dia, numero).get("id");
	}

	private static Map<String, Object> daViagem(List<Map<String, Object>> viagens, LocalDate dia, String numero) {
		return viagens.stream()
			.filter(v -> numero.equals(v.get("numero")) && dia.toString().equals(v.get("data")))
			.findFirst()
			.orElseThrow(() -> new AssertionError("Sem a viagem " + numero + " de " + dia));
	}

	/** "status: programada → cancelada"; o vazio vira "—". */
	@SuppressWarnings("unchecked")
	private static List<String> alteracoes(Map<String, Object> entrada) {
		return ((List<Map<String, Object>>) entrada.get("alteracoes")).stream()
			.map(a -> a.get("campo") + ": " + (a.get("antes") == null ? "—" : a.get("antes")) + " → "
					+ (a.get("depois") == null ? "—" : a.get("depois")))
			.toList();
	}

	@SuppressWarnings("unchecked")
	private static Map<String, String> detalhe(Map<String, Object> entrada) {
		return entrada.get("detalhe") == null ? Map.of() : (Map<String, String>) entrada.get("detalhe");
	}

	private static String blocoDasViagens() {
		return "$.cartoes[*].blocos[?(@.chave == 'viagens')]";
	}

	/** A descrição do cartão "Viagens de hoje" ("4 em andamento", "2 chegaram atrasadas"), como a tela mostra. */
	private static List<String> numeros(String inicio) {
		List<Map<String, Object>> detalhes = JsonPath.<List<List<Map<String, Object>>>>read(inicio,
				blocoDasViagens() + ".detalhes").getFirst();
		return detalhes.stream().map(d -> d.get("valor") + " " + d.get("rotulo")).toList();
	}

}
