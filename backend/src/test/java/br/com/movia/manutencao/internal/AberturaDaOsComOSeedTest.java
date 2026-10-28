package br.com.movia.manutencao.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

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
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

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
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 024c com a massa da HML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo. Cada teste parte do seed sem alterações: antes de cada um, as OS
 * criadas pelos testes e as ligações com o plano são apagadas, o seed da manutenção é reaplicado e o
 * km dos ônibus volta ao do início (o histórico, imutável, só cresce; os testes conferem as entradas
 * novas).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AberturaDaOsComOSeedTest.ComRelogio.class)
class AberturaDaOsComOSeedTest {

	static final String BANCO = "movia_abrir_os_seed";
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	/** Amanhã (07/10) às 18:00 em São Paulo. */
	static final String AMANHA_18H = "2026-10-07T21:00:00Z";
	/** Depois de amanhã (08/10) às 18:00 em São Paulo. */
	static final String DEPOIS_DE_AMANHA_18H = "2026-10-08T21:00:00Z";
	static final String FROTA = "$.cartoes[*].blocos[?(@.chave == 'frota')]";
	static final String CORRIJA = "Corrija os campos marcados para continuar.";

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

	private static Map<UUID, Integer> kmDoSeed;

	@BeforeEach
	void seedSemAlteracoes() throws Exception {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			if (kmDoSeed == null) {
				kmDoSeed = new HashMap<>();
				try (Statement st = c.createStatement();
						ResultSet rs = st.executeQuery("select id, km_atual from movia.veiculo")) {
					while (rs.next()) {
						kmDoSeed.put(rs.getObject(1, UUID.class), (Integer) rs.getObject(2));
					}
				}
			}
			try (Statement st = c.createStatement()) {
				// As ligações voltam com o seed; as OS acima da OS-0241 são as criadas pelos testes.
				st.execute("delete from movia.ordem_servico_plano");
				st.execute("delete from movia.ordem_servico where numero > 241");
				// O D do seed é o placeholder diaDaMassa (018b), trocado aqui como o Flyway faria.
				st.execute(Files.readString(
						Path.of("src", "main", "resources", "db", "seed-local", "R__veiculos_ficticios_manutencao.sql"))
					.replace("${diaDaMassa}", BancoComOSeed.DIA_DA_MASSA.toString()));
			}
			contexto(c);
			try (PreparedStatement st = c.prepareStatement("update movia.veiculo set km_atual = ? where id = ?")) {
				for (Map.Entry<UUID, Integer> km : kmDoSeed.entrySet()) {
					st.setObject(1, km.getValue());
					st.setObject(2, km.getKey());
					st.addBatch();
				}
				st.executeBatch();
			}
			c.commit();
		}
	}

	// --- Abrir ---

	@Test
	void ca1_novaOsDo1017_OS0242PrimeiraNaAberta_naOficinaNaHora_home14de18E3NaOficina() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");

		MockHttpServletResponse r = abrir(edson, """
				{"onibus": "%s", "tipo": "corretiva", "descricao": "Porta traseira não fecha.",
				 "origem": "checklist", "impedeRodar": true, "oficina": "propria", "responsavel": "Edson Pires",
				 "previsao": "%s"}""".formatted(onibus(edson, "1017"), AMANHA_18H));

		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		String os = corpo(r);
		assertThat(JsonPath.<String>read(os, "$.numero")).isEqualTo("OS-0242");
		assertThat(JsonPath.<String>read(os, "$.veiculo")).isEqualTo("1017");
		assertThat(JsonPath.<String>read(os, "$.status")).isEqualTo("aberta");
		assertThat(JsonPath.<String>read(os, "$.origem")).isEqualTo("checklist do motorista");
		assertThat(JsonPath.<String>read(os, "$.abertura")).isEqualTo("2026-10-06T09:40:00Z");
		assertThat(JsonPath.<String>read(os, "$.previsao")).isEqualTo(AMANHA_18H);
		assertThat(JsonPath.<String>read(os, "$.responsavel")).isEqualTo("Edson Pires");
		assertThat(JsonPath.<Boolean>read(os, "$.retrabalho")).isFalse();
		assertThat(JsonPath.<Boolean>read(os, "$.deixaNaOficina")).isTrue();
		assertThat(JsonPath.<Integer>read(os, "$.paradoHoras")).isZero();

		List<Map<String, Object>> kanban = kanban(edson);
		assertThat(kanban.stream().filter(o -> "aberta".equals(o.get("status"))).map(o -> o.get("numero")))
			.containsExactly("OS-0242", "OS-0239", "OS-0240");
		assertThat(contagens(edson)).containsExactly(3, 1, 1, 1, 3);
		assertThat(abertas(edson)).isEqualTo(6);
		assertThat(JsonPath.<String>read(ler(edson, "/api/onibus/" + onibus(edson, "1017")), "$.oficina.numero"))
			.isEqualTo("OS-0242");
		String inicio = entrar("diretor.lessa@exemplo.com.br").inicio().getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<List<Integer>>read(inicio, FROTA + ".principal.valor")).containsExactly(14);
		// 031, RN-8: os parados com o motivo; a OS corretiva é "oficina".
		assertThat(JsonPath.<List<String>>read(inicio, FROTA + ".detalhes[*].rotulo")).containsExactly(
				"parados: 1009 (oficina), 1015 (revisão), 1017 (oficina), 1011 (documento vencido)");

		// RN-10: "Abriu a OS" com os valores iniciais, autor da sessão.
		List<Map<String, Object>> historico = historico(edson, "OS-0242");
		assertThat(historico).hasSize(1);
		assertThat(historico.getFirst()).containsEntry("autorNome", "Edson Pires").containsEntry("operacao", "criacao");
		assertThat(alteracoes(historico.getFirst())).containsExactly("onibus: null → 1017", "tipo: null → corretiva",
				"descricao: null → Porta traseira não fecha.", "origem: null → checklist do motorista",
				"impedeRodar: null → true", "oficina: null → Própria", "responsavel: null → Edson Pires",
				"previsao: null → " + AMANHA_18H);
	}

	@Test
	void ca2_gerarPeloPlanoO1003Alinhamento_origemDoPlano_linhaComAOs_eConcluirRecalculaOItem() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		Map<String, Object> antes = item(plano(edson), "1003", "Alinhamento e balanceamento");
		assertThat(antes).containsEntry("faltamKm", -1200).containsEntry("situacao", "vencida").containsEntry("osAberta",
				null);

		MockHttpServletResponse r = abrir(edson, """
				{"onibus": "%s", "tipo": "preventiva", "itensDoPlano": ["%s"], "descricao": "Alinhamento e balanceamento",
				 "origem": "plano", "impedeRodar": false, "oficina": "propria", "responsavel": "Edson Pires"}"""
			.formatted(onibus(edson, "1003"), antes.get("id")));

		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		String os = corpo(r);
		assertThat(JsonPath.<String>read(os, "$.numero")).isEqualTo("OS-0242");
		assertThat(JsonPath.<String>read(os, "$.origem"))
			.isEqualTo("plano (alinhamento e balanceamento — vencida há 1.200 km)");
		assertThat(JsonPath.<List<String>>read(os, "$.itensDoPlano[*].item")).containsExactly("Alinhamento e balanceamento");
		assertThat(JsonPath.<Boolean>read(os, "$.deixaNaOficina")).isFalse();
		Map<String, Object> depois = item(plano(edson), "1003", "Alinhamento e balanceamento");
		assertThat(depois.get("osAberta")).isEqualTo(Map.of("id", JsonPath.read(os, "$.id"), "numero", "OS-0242"));

		String id = JsonPath.read(os, "$.id");
		assertThat(postar(edson, "/api/manutencao/os/" + id + "/mover", "{\"de\": \"aberta\", \"para\": \"em_execucao\"}")
			.getStatus()).isEqualTo(200);
		MockHttpServletResponse concluida = postar(edson, "/api/manutencao/os/" + id + "/concluir",
				"{\"de\": \"em_execucao\", \"custoPecas\": 0, \"custoMaoObra\": 180.00, \"km\": 420046}");
		assertThat(concluida.getStatus()).as(corpo(concluida)).isEqualTo(200);
		assertThat(item(plano(edson), "1003", "Alinhamento e balanceamento")).containsEntry("faltamKm", 20000)
			.containsEntry("situacao", "em_dia")
			.containsEntry("osAberta", null);
	}

	@Test
	void ca3_itemJaNaOS0240NaoGeraOutra_409_eOItemDaOS0230CanceladaGera() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		List<Map<String, Object>> plano = plano(edson);
		Map<String, Object> oleo = item(plano, "1005", "Troca de óleo do motor e filtros");
		assertThat(oleo.get("osAberta")).isEqualTo(Map.of("id", id(edson, "OS-0240"), "numero", "OS-0240"));
		assertThat(item(plano, "1012", "Lubrificação geral")).containsEntry("osAberta", null);
		// A aba Manutenção da ficha usa o mesmo item, para o "já está na OS-0240" da Nova OS.
		List<Map<String, Object>> doOnibus = JsonPath
			.read(ler(edson, "/api/manutencao/onibus/" + onibus(edson, "1005")), "$.plano");
		assertThat(item(doOnibus, "1005", "Troca de óleo do motor e filtros").get("osAberta")).isNotNull();

		MockHttpServletResponse r = abrir(edson, """
				{"onibus": "%s", "tipo": "preventiva", "itensDoPlano": ["%s"], "descricao": "Troca de óleo",
				 "origem": "plano", "impedeRodar": false, "oficina": "propria"}""".formatted(onibus(edson, "1005"),
				oleo.get("id")));

		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(r.getContentType()).startsWith("application/problem+json");
		assertThat(titulo(r)).isEqualTo("Este item do plano já está na OS-0240.");
		assertThat(kanban(edson)).hasSize(9);

		Map<String, Object> lubrificacao = item(plano, "1012", "Lubrificação geral");
		assertThat(abrir(edson, """
				{"onibus": "%s", "tipo": "preventiva", "itensDoPlano": ["%s"], "descricao": "Lubrificação geral",
				 "origem": "plano", "impedeRodar": false, "oficina": "propria"}""".formatted(onibus(edson, "1012"),
				lubrificacao.get("id"))).getStatus()).isEqualTo(200);
	}

	@Test
	void ca4_novaOsPelaFichaDo1001_aAbaMostraAOsNova() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		String onibus = onibus(edson, "1001");
		assertThat(JsonPath.<List<Object>>read(ler(edson, "/api/manutencao/onibus/" + onibus), "$.os")).isEmpty();

		assertThat(abrir(edson, """
				{"onibus": "%s", "tipo": "corretiva", "descricao": "Lanterna traseira queimada.", "origem": "trafego",
				 "impedeRodar": false, "oficina": "propria"}""".formatted(onibus)).getStatus()).isEqualTo(200);

		assertThat(JsonPath.<List<String>>read(ler(edson, "/api/manutencao/onibus/" + onibus), "$.os[*].numero"))
			.containsExactly("OS-0242");
	}

	@Test
	void ca5_validacoesDaApi_422PorCampo_eNadaGravado() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");

		MockHttpServletResponse vazio = abrir(edson, "{}");
		assertThat(vazio.getStatus()).isEqualTo(422);
		assertThat(titulo(vazio)).isEqualTo(CORRIJA);
		assertThat(erros(vazio)).containsEntry("onibus", "Escolha o ônibus")
			.containsEntry("tipo", "Escolha o tipo")
			.containsEntry("descricao", "Descreva o serviço")
			.containsEntry("origem", "Escolha a origem")
			.containsEntry("impedeRodar", "Diga se o ônibus pode rodar");

		String o1017 = onibus(edson, "1017");
		Map<String, String> outros = erros(abrir(edson, """
				{"onibus": "%s", "tipo": "corretiva", "descricao": "%s", "origem": "ocorrencia", "impedeRodar": true,
				 "oficina": "terceirizada", "oficinaNome": "  ", "previsao": "2026-10-05T21:00:00Z"}"""
			.formatted(o1017, "x".repeat(1001))));
		assertThat(outros).containsEntry("oficinaNome", "Informe o nome da oficina")
			.containsEntry("previsao", "A previsão não pode ser antes de agora")
			.containsEntry("ocorrencia", "Informe o número da ocorrência")
			.containsEntry("descricao", "Use até 1.000 caracteres");

		String desativado = criarOnibusDesativadoNaHml();
		MockHttpServletResponse r = abrir(edson, corretivaDo(desativado));
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(erros(r)).containsExactly(Map.entry("onibus", "Escolha um ônibus ativo da empresa"));

		String alinhamento1003 = (String) item(plano(edson), "1003", "Alinhamento e balanceamento").get("id");
		MockHttpServletResponse doOutro = abrir(edson, """
				{"onibus": "%s", "tipo": "preventiva", "itensDoPlano": ["%s"], "descricao": "Alinhamento",
				 "origem": "plano", "impedeRodar": false, "oficina": "propria"}""".formatted(onibus(edson, "1005"),
				alinhamento1003));
		assertThat(doOutro.getStatus()).isEqualTo(422);
		assertThat(erros(doOutro)).containsExactly(Map.entry("itensDoPlano", "Escolha itens do plano deste ônibus"));

		assertThat(kanban(edson)).hasSize(9);
	}

	@Test
	void ca6_duasAberturasSimultaneas_OS0242eOS0243SemErro() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String o1017 = onibus(edson, "1017");
		String o1001 = onibus(edson, "1001");
		CountDownLatch largada = new CountDownLatch(1);
		ExecutorService duas = Executors.newFixedThreadPool(2);
		try {
			Callable<MockHttpServletResponse> deEdson = () -> {
				largada.await();
				return abrir(edson, corretivaDo(o1017));
			};
			Callable<MockHttpServletResponse> doDiretor = () -> {
				largada.await();
				return abrir(diretor, corretivaDo(o1001));
			};
			Future<MockHttpServletResponse> a = duas.submit(deEdson);
			Future<MockHttpServletResponse> b = duas.submit(doDiretor);
			largada.countDown();
			List<String> numeros = new ArrayList<>();
			for (Future<MockHttpServletResponse> f : List.of(a, b)) {
				MockHttpServletResponse r = f.get();
				assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
				numeros.add(JsonPath.read(corpo(r), "$.numero"));
			}
			assertThat(numeros).containsExactlyInAnyOrder("OS-0242", "OS-0243");
		}
		finally {
			duas.shutdownNow();
		}
	}

	// --- Editar ---

	@Test
	void ca7_rn10_editar0241_previsaoEOficina_2Mudancas_semMudancaNenhumaEntrada() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		Map<String, Object> os = detalhe(edson, "OS-0241");
		assertThat(os).containsEntry("previsao", "2026-10-07T15:00:00Z").containsEntry("oficinaTipo", "propria");
		int antes = historico(edson, "OS-0241").size();

		MockHttpServletResponse r = editar(edson, "OS-0241", edicaoDa0241((int) os.get("versao"), DEPOIS_DE_AMANHA_18H,
				"terceirizada", "Auto Elétrica Sol (fictícia)", true));

		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		assertThat(JsonPath.<Integer>read(corpo(r), "$.mudancas")).isEqualTo(2);
		assertThat(JsonPath.<String>read(corpo(r), "$.os.previsao")).isEqualTo(DEPOIS_DE_AMANHA_18H);
		assertThat(JsonPath.<String>read(corpo(r), "$.os.oficina"))
			.isEqualTo("Terceirizada — Auto Elétrica Sol (fictícia)");
		assertThat(JsonPath.<String>read(ler(edson, "/api/onibus/" + onibus(edson, "1009")), "$.oficina.previsao"))
			.isEqualTo(DEPOIS_DE_AMANHA_18H);
		List<Map<String, Object>> historico = historico(edson, "OS-0241");
		assertThat(historico).hasSize(antes + 1);
		assertThat(alteracoes(historico.getFirst())).containsExactly(
				"oficina: Própria → Terceirizada — Auto Elétrica Sol (fictícia)",
				"previsao: 2026-10-07T15:00:00Z → " + DEPOIS_DE_AMANHA_18H);

		int versao = JsonPath.read(corpo(r), "$.os.versao");
		MockHttpServletResponse igual = editar(edson, "OS-0241", edicaoDa0241(versao, DEPOIS_DE_AMANHA_18H,
				"terceirizada", "Auto Elétrica Sol (fictícia)", true));
		assertThat(igual.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<Integer>read(corpo(igual), "$.mudancas")).isZero();
		assertThat(historico(edson, "OS-0241")).hasSize(antes + 1);

		// RN-10: desligar um item do plano vai para o histórico como "− item".
		Map<String, Object> os0240 = detalhe(edson, "OS-0240");
		MockHttpServletResponse semItem = editar(edson, "OS-0240", """
				{"versao": %d, "descricao": "%s", "impedeRodar": false, "oficina": "propria",
				 "responsavel": "Edson Pires", "previsao": "%s", "itensDoPlano": []}""".formatted(
				(int) os0240.get("versao"), os0240.get("descricao"), os0240.get("previsao")));
		assertThat(semItem.getStatus()).as(corpo(semItem)).isEqualTo(200);
		assertThat(alteracoes(historico(edson, "OS-0240").getFirst()))
			.containsExactly("itemDoPlano: Troca de óleo do motor e filtros → null");
		assertThat(item(plano(edson), "1005", "Troca de óleo do motor e filtros")).containsEntry("osAberta", null);
	}

	@Test
	void ca8_impedeRodarNa0239_o1017VaiParaAOficina_eVoltaParaAFrota() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		String o1017 = "/api/onibus/" + onibus(edson, "1017");
		assertThat(JsonPath.<Object>read(ler(edson, o1017), "$.oficina")).isNull();

		Map<String, Object> os = detalhe(edson, "OS-0239");
		MockHttpServletResponse sim = editar(edson, "OS-0239", edicaoDa0239((int) os.get("versao"), os, true));
		assertThat(sim.getStatus()).as(corpo(sim)).isEqualTo(200);
		assertThat(alteracoes(historico(edson, "OS-0239").getFirst())).containsExactly("impedeRodar: false → true");
		assertThat(JsonPath.<String>read(ler(edson, o1017), "$.oficina.numero")).isEqualTo("OS-0239");
		String inicio = entrar("diretor.lessa@exemplo.com.br").inicio().getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<List<Integer>>read(inicio, FROTA + ".detalhes[*].valor")).containsExactly(4);

		int versao = JsonPath.read(corpo(sim), "$.os.versao");
		assertThat(editar(edson, "OS-0239", edicaoDa0239(versao, os, false)).getStatus()).isEqualTo(200);
		assertThat(JsonPath.<Object>read(ler(edson, o1017), "$.oficina")).isNull();
	}

	@Test
	void ca9_concluidaECanceladaNaoEditam_409_eAOsMovidaPorOutraPessoaRecusaAEdicao() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		for (String numero : List.of("OS-0235", "OS-0230")) {
			Map<String, Object> os = detalhe(edson, numero);
			MockHttpServletResponse r = editar(edson, numero, """
					{"versao": %d, "descricao": "Outra", "impedeRodar": false, "oficina": "propria"}"""
				.formatted((int) os.get("versao")));
			assertThat(r.getStatus()).as(numero).isEqualTo(409);
			assertThat(titulo(r)).isEqualTo("OS concluída ou cancelada não pode ser editada.");
			assertThat(detalhe(edson, numero)).containsEntry("descricao", os.get("descricao"));
		}

		int versao = (int) detalhe(edson, "OS-0241").get("versao");
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		assertThat(postar(diretor, "/api/manutencao/os/" + id(diretor, "OS-0241") + "/mover",
				"{\"de\": \"em_diagnostico\", \"para\": \"aguardando_peca\"}").getStatus()).isEqualTo(200);
		int antes = historico(edson, "OS-0241").size();

		MockHttpServletResponse r = editar(edson, "OS-0241",
				edicaoDa0241(versao, DEPOIS_DE_AMANHA_18H, "propria", null, true));

		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("Esta OS foi alterada por outra pessoa enquanto você editava. Feche e abra de "
				+ "novo para ver a versão atual.");
		assertThat(detalhe(edson, "OS-0241")).containsEntry("previsao", "2026-10-07T15:00:00Z");
		assertThat(historico(edson, "OS-0241")).hasSize(antes);
	}

	@Test
	void ca10_diretorCorrigeAsPecasDa0235_comMotivoNoHistorico_eSemMotivo422() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		String url = "/api/manutencao/os/" + id(diretor, "OS-0235") + "/custos";

		MockHttpServletResponse semMotivo = postar(diretor, url,
				"{\"custoPecas\": 860.00, \"custoMaoObra\": 120.00, \"motivo\": \"  \"}");
		assertThat(semMotivo.getStatus()).isEqualTo(422);
		assertThat(titulo(semMotivo)).isEqualTo("Informe o motivo.");
		assertThat(detalhe(diretor, "OS-0235")).containsEntry("custoPecas", 680.0);

		MockHttpServletResponse r = postar(diretor, url,
				"{\"custoPecas\": 860.00, \"custoMaoObra\": 120.00, \"motivo\": \"Nota da peça chegou com outro valor.\"}");

		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		assertThat(JsonPath.<Integer>read(corpo(r), "$.mudancas")).isEqualTo(1);
		assertThat(detalhe(diretor, "OS-0235")).containsEntry("custoPecas", 860.0)
			.containsEntry("custoMaoObra", 120.0)
			.containsEntry("status", "concluida");
		Map<String, Object> topo = historico(diretor, "OS-0235").getFirst();
		assertThat(topo).containsEntry("autorNome", "Sr. Lessa")
			.containsEntry("motivo", "Nota da peça chegou com outro valor.");
		assertThat(alteracoes(topo)).containsExactly("custoPecas: 680.00 → 860.00");

		MockHttpServletResponse aberta = postar(diretor, "/api/manutencao/os/" + id(diretor, "OS-0241") + "/custos",
				"{\"custoPecas\": 1, \"custoMaoObra\": 1, \"motivo\": \"Teste.\"}");
		assertThat(aberta.getStatus()).isEqualTo(409);
	}

	// --- Permissões ---

	@Test
	void ca12_administrativoTrafegoClienteEMotoristaRecebem403NasAcoesDaDemanda() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		String os0241 = id(edson, "OS-0241");
		String os0235 = id(edson, "OS-0235");
		String corpo = corretivaDo(onibus(edson, "1017"));
		String motorista = criarUsuarioNaHml("motorista");

		for (String email : List.of("patricia.moura@exemplo.com.br", "julio.ramos@exemplo.com.br",
				"renata.duarte@exemplo.com.br", motorista)) {
			ClienteDaApi api = entrar(email);
			List<MockHttpServletResponse> respostas = List.of(abrir(api, corpo),
					editarPorUrl(api, "/api/manutencao/os/" + os0241, "{\"descricao\": \"Intrusa\"}"),
					postar(api, "/api/manutencao/os/" + os0235 + "/custos",
							"{\"custoPecas\": 1, \"custoMaoObra\": 1, \"motivo\": \"Teste.\"}"));
			for (MockHttpServletResponse r : respostas) {
				assertThat(r.getStatus()).as(email).isEqualTo(403);
				assertThat(r.getContentType()).as(email).startsWith("application/problem+json");
			}
		}
		assertThat(kanban(edson)).hasSize(9);
		assertThat(detalhe(edson, "OS-0235")).containsEntry("custoPecas", 680.0);
	}

	// --- apoio ---

	private static String corretivaDo(String onibus) {
		return """
				{"onibus": "%s", "tipo": "corretiva", "descricao": "Vidro lateral trincado.", "origem": "trafego",
				 "impedeRodar": false, "oficina": "propria"}""".formatted(onibus);
	}

	private static String edicaoDa0241(int versao, String previsao, String oficina, String nome, boolean impede) {
		return """
				{"versao": %d, "descricao": "Pane elétrica — veículo não liga após parada. Suspeita: alternador ou cabo de massa.",
				 "impedeRodar": %b, "oficina": "%s", "oficinaNome": %s, "responsavel": "Edson Pires",
				 "previsao": "%s"}""".formatted(versao, impede, oficina, nome == null ? "null" : "\"" + nome + "\"",
				previsao);
	}

	private static String edicaoDa0239(int versao, Map<String, Object> os, boolean impede) {
		return """
				{"versao": %d, "descricao": "%s", "impedeRodar": %b, "oficina": "terceirizada",
				 "oficinaNome": "%s", "responsavel": "Edson Pires", "previsao": "%s"}""".formatted(versao,
				os.get("descricao"), impede, os.get("oficinaNome"), os.get("previsao"));
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).as(email).isEqualTo(200);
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

	private MockHttpServletResponse abrir(ClienteDaApi api, String corpo) throws Exception {
		return postar(api, "/api/manutencao/os", corpo);
	}

	private MockHttpServletResponse editar(ClienteDaApi api, String numero, String corpo) throws Exception {
		return editarPorUrl(api, "/api/manutencao/os/" + id(api, numero), corpo);
	}

	private MockHttpServletResponse editarPorUrl(ClienteDaApi api, String url, String corpo) throws Exception {
		return mvc
			.perform(api.comSessao(put(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(corpo(r), "$.title");
	}

	private static Map<String, String> erros(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(corpo(r), "$.erros");
	}

	private List<Map<String, Object>> kanban(ClienteDaApi api) throws Exception {
		return JsonPath.read(ler(api, "/api/manutencao/os"), "$");
	}

	private List<Map<String, Object>> plano(ClienteDaApi api) throws Exception {
		return JsonPath.read(ler(api, "/api/manutencao/plano"), "$");
	}

	private String id(ClienteDaApi api, String numero) throws Exception {
		return (String) kanban(api).stream()
			.filter(o -> numero.equals(o.get("numero")))
			.findFirst()
			.orElseThrow()
			.get("id");
	}

	private Map<String, Object> detalhe(ClienteDaApi api, String numero) throws Exception {
		return JsonPath.read(ler(api, "/api/manutencao/os/" + id(api, numero)), "$");
	}

	/** Aberta · Em diagnóstico · Aguardando peça · Em execução · Concluída. */
	private List<Integer> contagens(ClienteDaApi api) throws Exception {
		List<Map<String, Object>> os = kanban(api);
		List<Integer> contagens = new ArrayList<>();
		for (String status : List.of("aberta", "em_diagnostico", "aguardando_peca", "em_execucao", "concluida")) {
			contagens.add((int) os.stream().filter(o -> status.equals(o.get("status"))).count());
		}
		return contagens;
	}

	private int abertas(ClienteDaApi api) throws Exception {
		return contagens(api).subList(0, 4).stream().mapToInt(Integer::intValue).sum();
	}

	private List<Map<String, Object>> historico(ClienteDaApi api, String numero) throws Exception {
		return JsonPath.read(ler(api, "/api/manutencao/os/" + id(api, numero) + "/historico?tamanho=50"), "$.itens");
	}

	@SuppressWarnings("unchecked")
	private static List<String> alteracoes(Map<String, Object> entrada) {
		return ((List<Map<String, Object>>) entrada.get("alteracoes")).stream()
			.map(a -> a.get("campo") + ": " + a.get("antes") + " → " + a.get("depois"))
			.toList();
	}

	private String onibus(ClienteDaApi api, String prefixo) throws Exception {
		List<Map<String, Object>> frota = JsonPath.read(ler(api, "/api/onibus"), "$");
		return (String) frota.stream().filter(o -> prefixo.equals(o.get("prefixo"))).findFirst().orElseThrow().get("id");
	}

	private static Map<String, Object> item(List<Map<String, Object>> plano, String prefixo, String item) {
		return plano.stream()
			.filter(p -> prefixo.equals(p.get("veiculo")) && item.equals(p.get("item")))
			.findFirst()
			.orElseThrow();
	}

	/** Um ônibus desativado da HML, criado no teste (CA-5). */
	private String criarOnibusDesativadoNaHml() throws SQLException {
		UUID id = UUID.randomUUID();
		String sufixo = id.toString().substring(0, 4).toUpperCase();
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (PreparedStatement st = c.prepareStatement("""
					insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, km_atual,
					    ar_condicionado, acessibilidade, ativo, desativado_em, motivo_desativacao)
					values (?, ?, ?, ?, 'onibus', 'Modelo', 2015, 44, 1000, true, false, false, now(), 'vendido')""")) {
				st.setObject(1, id);
				st.setObject(2, UUID.fromString(HML));
				st.setString(3, "D" + sufixo);
				st.setString(4, "DES" + (int) (Math.random() * 10) + "A" + (10 + (int) (Math.random() * 89)));
				st.executeUpdate();
			}
			c.commit();
		}
		return id.toString();
	}

	/** Um usuário da HML criado no teste, com o perfil dado; devolve o e-mail. */
	private String criarUsuarioNaHml(String perfil) throws SQLException {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = UUID.randomUUID();
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement st = c.prepareStatement(
					"insert into movia.usuario (id, nome, email, senha_hash, ativo) values (?, ?, ?, ?, true)")) {
				st.setObject(1, usuario);
				st.setString(2, "Usuário " + perfil);
				st.setString(3, email);
				st.setString(4, PasswordEncoderFactories.createDelegatingPasswordEncoder()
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

}
