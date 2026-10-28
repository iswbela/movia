package br.com.movia.manutencao.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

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
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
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
 * Demanda 024b com a massa da HML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo. Cada teste parte do seed limpo: antes de cada um, o seed da
 * manutenção é reaplicado e o km dos ônibus volta ao do início (o histórico, imutável, só cresce; os
 * testes conferem as entradas novas).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(AcoesNaOsComOSeedTest.ComRelogio.class)
class AcoesNaOsComOSeedTest {

	static final String BANCO = "movia_acoes_os_seed";
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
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

	/** Km dos ônibus da HML no seed, para devolver antes de cada teste. */
	private static Map<UUID, Integer> kmDoSeed;

	@BeforeEach
	void seedLimpo() throws Exception {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			if (kmDoSeed == null) {
				kmDoSeed = new HashMap<>();
				contexto(c);
				try (Statement st = c.createStatement();
						ResultSet rs = st.executeQuery("select id, km_atual from movia.veiculo")) {
					while (rs.next()) {
						kmDoSeed.put(rs.getObject(1, UUID.class), (Integer) rs.getObject(2));
					}
				}
			}
			try (Statement st = c.createStatement()) {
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

	// --- Transições ---

	@Test
	void ca1_levar0240DeAbertaParaConcluidaResponde409ComAMensagemDaMassa_eNadaMuda() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		int antes = historico(edson, "OS-0240").size();

		MockHttpServletResponse r = mover(edson, "OS-0240", "aberta", "concluida");

		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(r.getContentType()).startsWith("application/problem+json");
		assertThat(titulo(r)).isEqualTo("Antes de concluir, a OS precisa passar por Em execução.");
		assertThat(daOs(edson, "OS-0240")).containsEntry("status", "aberta");
		assertThat(contagens(edson)).containsExactly(2, 1, 1, 1, 3);
		assertThat(historico(edson, "OS-0240")).hasSize(antes);
	}

	@ParameterizedTest(name = "CA-2: {0} de {1} para {2} → \"{3}\"")
	@CsvSource(delimiter = '|', textBlock = """
			OS-0236 | aguardando_peca | em_diagnostico  | De Aguardando peça, a OS só pode ir para Em execução ou Cancelada.
			OS-0241 | em_diagnostico  | aberta          | Uma OS não volta para Aberta.
			OS-0233 | concluida       | em_execucao     | Para reabrir, mova a OS para Em diagnóstico.
			OS-0230 | cancelada       | aberta          | OS cancelada não muda de status.
			OS-0240 | aberta          | concluida       | Antes de concluir, a OS precisa passar por Em execução.
			OS-0238 | em_execucao     | cancelada       | OS em execução não pode ser cancelada. Mova para Aguardando peça ou conclua.
			""")
	void ca2_umTesteDeApiPorMensagemDaRn3(String numero, String de, String para, String mensagem) throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");

		MockHttpServletResponse r = mover(edson, numero, de, para);

		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo(mensagem);
		assertThat(daOs(edson, numero)).containsEntry("status", de);
	}

	@ParameterizedTest(name = "CA-2: {0} de {1} para {2} é aceita")
	@CsvSource(delimiter = '|', textBlock = """
			OS-0240 | aberta          | em_diagnostico
			OS-0240 | aberta          | em_execucao
			OS-0239 | aberta          | cancelada
			OS-0241 | em_diagnostico  | aguardando_peca
			OS-0241 | em_diagnostico  | em_execucao
			OS-0241 | em_diagnostico  | cancelada
			OS-0236 | aguardando_peca | em_execucao
			OS-0236 | aguardando_peca | cancelada
			OS-0238 | em_execucao     | aguardando_peca
			OS-0238 | em_execucao     | concluida
			OS-0235 | concluida       | em_diagnostico
			""")
	void ca2_cadaTransicaoPermitidaMudaOStatus_comOSeedLimpo(String numero, String de, String para) throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		MockHttpServletResponse r;
		if ("cancelada".equals(para)) {
			r = postar(edson, "/api/manutencao/os/" + id(edson, numero) + "/cancelar",
					"{\"de\": \"" + de + "\", \"motivo\": \"Duplicada no teste.\"}");
		}
		else if ("concluida".equals(para)) {
			r = concluir(edson, numero, "1840.00", "600.00", 333629);
		}
		else if ("concluida".equals(de)) {
			r = postar(edson, "/api/manutencao/os/" + id(edson, numero) + "/reabrir",
					"{\"de\": \"concluida\", \"motivo\": \"Voltou com defeito.\"}");
		}
		else {
			r = mover(edson, numero, de, para);
		}

		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		assertThat(daOs(edson, numero)).containsEntry("status", para);
	}

	@Test
	void ca2_concluirCancelarEReabrirPelaRotaDeMoverPedemOsDados() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");

		MockHttpServletResponse concluir = mover(edson, "OS-0238", "em_execucao", "concluida");
		assertThat(concluir.getStatus()).isEqualTo(422);
		assertThat(titulo(concluir)).isEqualTo(RegrasDaOs.CAMPOS_FALTANDO);
		MockHttpServletResponse cancelar = mover(edson, "OS-0239", "aberta", "cancelada");
		assertThat(cancelar.getStatus()).isEqualTo(422);
		assertThat(titulo(cancelar)).isEqualTo("Informe o motivo.");
		MockHttpServletResponse reabrir = mover(edson, "OS-0235", "concluida", "em_diagnostico");
		assertThat(reabrir.getStatus()).isEqualTo(422);
		assertThat(daOs(edson, "OS-0238")).containsEntry("status", "em_execucao");
		assertThat(daOs(edson, "OS-0239")).containsEntry("status", "aberta");
		assertThat(daOs(edson, "OS-0235")).containsEntry("status", "concluida");
	}

	@Test
	void ca3_0240EmExecucaoPoe1005NaOficina_parado0h_home14de18E3NaOficina() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");

		MockHttpServletResponse r = mover(edson, "OS-0240", "aberta", "em_execucao");

		assertThat(r.getStatus()).isEqualTo(200);
		String os = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<String>read(os, "$.status")).isEqualTo("em_execucao");
		assertThat(JsonPath.<Boolean>read(os, "$.deixaNaOficina")).isTrue();
		assertThat(JsonPath.<Integer>read(os, "$.paradoHoras")).isZero();
		assertThat(contagens(edson)).containsExactly(1, 1, 1, 2, 3);
		assertThat(abertas(edson)).isEqualTo(5);
		assertThat(JsonPath.<String>read(ler(edson, "/api/onibus/" + onibus(edson, "1005")), "$.oficina.numero"))
			.isEqualTo("OS-0240");

		String inicio = entrar("diretor.lessa@exemplo.com.br").inicio().getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<List<Integer>>read(inicio, FROTA + ".principal.valor")).containsExactly(14);
		assertThat(JsonPath.<List<Integer>>read(inicio, FROTA + ".detalhes[*].valor")).containsExactly(4);
	}

	@Test
	void ca4_0241ParaAguardandoPeca_1009ContinuaNaOficina() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");

		assertThat(mover(edson, "OS-0241", "em_diagnostico", "aguardando_peca").getStatus()).isEqualTo(200);

		assertThat(daOs(edson, "OS-0241")).containsEntry("status", "aguardando_peca");
		String ficha = ler(edson, "/api/onibus/" + onibus(edson, "1009"));
		assertThat(JsonPath.<String>read(ficha, "$.oficina.numero")).isEqualTo("OS-0241");
		assertThat(JsonPath.<String>read(ficha, "$.oficina.status")).isEqualTo("aguardando_peca");
	}

	@Test
	void ca5_statusMudadoPorOutraPessoa_409ComOStatusGravado_eSoAMudancaDoDiretorNoHistorico() throws Exception {
		ClienteDaApi diretor = entrar("diretor.lessa@exemplo.com.br");
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		int antes = historico(edson, "OS-0241").size();

		assertThat(mover(diretor, "OS-0241", "em_diagnostico", "em_execucao").getStatus()).isEqualTo(200);
		MockHttpServletResponse r = mover(edson, "OS-0241", "em_diagnostico", "aguardando_peca");

		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo(
				"Esta OS mudou de status enquanto você olhava (agora: Em execução). O quadro foi atualizado.");
		assertThat(JsonPath.<String>read(r.getContentAsString(StandardCharsets.UTF_8), "$.statusAtual"))
			.isEqualTo("em_execucao");
		assertThat(daOs(edson, "OS-0241")).containsEntry("status", "em_execucao");
		List<Map<String, Object>> historico = historico(edson, "OS-0241");
		assertThat(historico).hasSize(antes + 1);
		assertThat(historico.getFirst()).containsEntry("autorNome", "Sr. Lessa");
	}

	// --- Concluir ---

	@Test
	void ca6_detalheDa0238ComPecas_kmAtualEItens_eConcluirSemMaoDeObraResponde422() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		String detalhe = ler(edson, "/api/manutencao/os/" + id(edson, "OS-0238"));
		assertThat(JsonPath.<Double>read(detalhe, "$.custoPecas")).isEqualTo(1840.0);
		assertThat(JsonPath.<Object>read(detalhe, "$.custoMaoObra")).isNull();
		assertThat(JsonPath.<Integer>read(detalhe, "$.kmAtual")).isEqualTo(333629);
		assertThat(JsonPath.<List<String>>read(detalhe, "$.itensDoPlano[*].item"))
			.containsExactlyInAnyOrder("Revisão de freios", "Lubrificação geral");
		int antes = historico(edson, "OS-0238").size();

		MockHttpServletResponse r = postar(edson, "/api/manutencao/os/" + id(edson, "OS-0238") + "/concluir",
				"{\"de\": \"em_execucao\", \"custoPecas\": 1840.00, \"km\": 333629}");

		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(titulo(r)).isEqualTo("Para concluir, informe custo de peças, mão de obra e o km do veículo.");
		assertThat(JsonPath.<Map<String, String>>read(r.getContentAsString(StandardCharsets.UTF_8), "$.erros"))
			.containsOnlyKeys("custoMaoObra");
		assertThat(daOs(edson, "OS-0238")).containsEntry("status", "em_execucao");
		assertThat(historico(edson, "OS-0238")).hasSize(antes);
	}

	@Test
	void ca7_ca15_ca16_concluir0238_onibusVoltaParaAFrota_home16de18_planoEHistoricos() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		List<String> itens = itensDoPlano(edson, "OS-0238");
		Map<String, Integer> historicoDosItens = contarHistoricoDoPlano(itens);

		MockHttpServletResponse r = concluir(edson, "OS-0238", "1840.00", "600.00", 333629);

		assertThat(r.getStatus()).isEqualTo(200);
		String resultado = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<Boolean>read(resultado, "$.voltouParaAFrota")).isTrue();
		assertThat(JsonPath.<List<String>>read(resultado, "$.itensAtualizados[*].item"))
			.containsExactlyInAnyOrder("Revisão de freios", "Lubrificação geral");
		assertThat(JsonPath.<String>read(resultado, "$.os.status")).isEqualTo("concluida");
		assertThat(JsonPath.<String>read(resultado, "$.os.conclusao")).isEqualTo("2026-10-06T09:40:00Z");
		assertThat(JsonPath.<Double>read(resultado, "$.os.custoPecas")).isEqualTo(1840.0);
		assertThat(JsonPath.<Double>read(resultado, "$.os.custoMaoObra")).isEqualTo(600.0);
		assertThat(JsonPath.<Integer>read(resultado, "$.os.kmConclusao")).isEqualTo(333629);
		assertThat(contagens(edson)).containsExactly(2, 1, 1, 0, 4);
		assertThat(abertas(edson)).isEqualTo(4);
		assertThat(JsonPath.<Object>read(ler(edson, "/api/onibus/" + onibus(edson, "1015")), "$.oficina")).isNull();

		String inicio = entrar("diretor.lessa@exemplo.com.br").inicio().getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<List<Integer>>read(inicio, FROTA + ".principal.valor")).containsExactly(16);
		assertThat(JsonPath.<List<Integer>>read(inicio, FROTA + ".detalhes[*].valor")).containsExactly(2);

		// CA-15: no topo, a conclusão do Edson, sem a linha de Peças (que não mudou).
		Map<String, Object> topo = historico(entrar("diretor.lessa@exemplo.com.br"), "OS-0238").getFirst();
		assertThat(topo).containsEntry("autorNome", "Edson Pires").containsEntry("motivo", null);
		assertThat(alteracoes(topo)).containsExactly("status: em_execucao → concluida",
				"custoMaoObra: null → 600.00", "kmConclusao: null → 333629");

		// CA-16: cada item do plano ganhou uma entrada com o último km e o motivo.
		Map<String, List<String>> doPlano = ultimaEntradaDoPlano(itens);
		assertThat(contarHistoricoDoPlano(itens)).allSatisfy((item, n) -> assertThat(n)
			.isEqualTo(historicoDosItens.get(item) + 1));
		assertThat(doPlano.get("Revisão de freios")).containsExactly("ultimoKm: 303479 → 333629",
				"motivo: Conclusão da OS-0238");
		assertThat(doPlano.get("Lubrificação geral")).first().asString().startsWith("ultimoKm: ").endsWith(" → 333629");
		assertThat(doPlano.get("Lubrificação geral")).contains("motivo: Conclusão da OS-0238");
	}

	@Test
	void ca8_planoRecalculado_1Vencida1Proxima86EmDia() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		assertThat(concluir(edson, "OS-0238", "1840.00", "600.00", 333629).getStatus()).isEqualTo(200);

		List<Map<String, Object>> plano = JsonPath.read(ler(edson, "/api/manutencao/plano"), "$");
		Map<String, Object> freios = item(plano, "1015", "Revisão de freios");
		assertThat(freios).containsEntry("ultimoKm", 333629)
			.containsEntry("proximoKm", 363629)
			.containsEntry("faltamKm", 30000)
			.containsEntry("situacao", "em_dia");
		assertThat(item(plano, "1015", "Lubrificação geral")).containsEntry("proximoKm", 343629)
			.containsEntry("faltamKm", 10000);
		assertThat(plano.stream().filter(p -> "vencida".equals(p.get("situacao"))))
			.extracting(p -> p.get("veiculo") + " " + p.get("item"))
			.containsExactly("1003 Alinhamento e balanceamento");
		assertThat(plano.stream().filter(p -> "proxima".equals(p.get("situacao"))))
			.extracting(p -> p.get("veiculo") + " " + p.get("item"))
			.containsExactly("1005 Troca de óleo do motor e filtros");
		assertThat(plano.stream().filter(p -> "em_dia".equals(p.get("situacao")))).hasSize(86);
	}

	@Test
	void ca9_ca16_kmMaiorAtualizaOOnibus_comHistoricoEMotivo_eOPlanoContaDoKmInformado() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		String onibus = onibus(edson, "1015");

		assertThat(concluir(edson, "OS-0238", "1840.00", "600.00", 333700).getStatus()).isEqualTo(200);

		assertThat(JsonPath.<Integer>read(ler(edson, "/api/onibus/" + onibus), "$.kmAtual")).isEqualTo(333700);
		String historico = ler(edson, "/api/onibus/" + onibus + "/historico");
		assertThat(JsonPath.<String>read(historico, "$.itens[0].motivo")).isEqualTo("Conclusão da OS-0238");
		assertThat(JsonPath.<List<Map<String, Object>>>read(historico, "$.itens[0].alteracoes"))
			.extracting(a -> a.get("campo") + ": " + a.get("antes") + " → " + a.get("depois"))
			.containsExactly("kmAtual: 333629 → 333700");
		Map<String, Object> freios = item(JsonPath.read(ler(edson, "/api/manutencao/plano"), "$"), "1015",
				"Revisão de freios");
		assertThat(freios).containsEntry("proximoKm", 363700).containsEntry("faltamKm", 30000);
	}

	@Test
	void ca10_kmMenorQueOAtual_valorNegativo422PorCampo_eZeroDeMaoDeObraConclui() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");

		MockHttpServletResponse kmMenor = concluir(edson, "OS-0238", "1840.00", "600.00", 333000);
		assertThat(kmMenor.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(kmMenor.getContentAsString(StandardCharsets.UTF_8), "$.erros.km"))
			.isEqualTo("O km não pode ser menor que o km atual do ônibus (333.629 km).");
		MockHttpServletResponse negativo = concluir(edson, "OS-0238", "-1.00", "600.00", 333629);
		assertThat(negativo.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(negativo.getContentAsString(StandardCharsets.UTF_8), "$.erros.custoPecas"))
			.isEqualTo("Informe um valor entre R$ 0,00 e R$ 999.999,99");
		MockHttpServletResponse acima = concluir(edson, "OS-0238", "1840.00", "600.00", 10_000_000);
		assertThat(JsonPath.<String>read(acima.getContentAsString(StandardCharsets.UTF_8), "$.erros.km"))
			.isEqualTo("Km entre 0 e 9.999.999");
		assertThat(daOs(edson, "OS-0238")).containsEntry("status", "em_execucao");
		assertThat(JsonPath.<Integer>read(ler(edson, "/api/onibus/" + onibus(edson, "1015")), "$.kmAtual"))
			.isEqualTo(333629);

		assertThat(concluir(edson, "OS-0238", "1840.00", "0.00", 333629).getStatus()).isEqualTo(200);
		assertThat(daOs(edson, "OS-0238")).containsEntry("status", "concluida");
	}

	@Test
	void ca12_corretivaNaoMexeNoPlano_eO1009VoltaParaAFrota() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		List<Map<String, Object>> planoAntes = planoDo(edson, "1009");
		int km = JsonPath.read(ler(edson, "/api/onibus/" + onibus(edson, "1009")), "$.kmAtual");
		assertThat(mover(edson, "OS-0241", "em_diagnostico", "em_execucao").getStatus()).isEqualTo(200);
		assertThat(itensDoPlano(edson, "OS-0241")).isEmpty();

		MockHttpServletResponse r = concluir(edson, "OS-0241", "350.00", "200.00", km);

		assertThat(r.getStatus()).isEqualTo(200);
		String resultado = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<Boolean>read(resultado, "$.voltouParaAFrota")).isTrue();
		assertThat(JsonPath.<List<Object>>read(resultado, "$.itensAtualizados")).isEmpty();
		assertThat(planoDo(edson, "1009")).isEqualTo(planoAntes);
	}

	// --- Cancelar e reabrir ---

	@Test
	void ca13_cancelar0239ComMotivo_semMotivo422_e0238EmExecucao409() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		String url = "/api/manutencao/os/" + id(edson, "OS-0239") + "/cancelar";

		for (String vazio : List.of("null", "\"\"", "\"   \"")) {
			MockHttpServletResponse r = postar(edson, url, "{\"de\": \"aberta\", \"motivo\": " + vazio + "}");
			assertThat(r.getStatus()).as(vazio).isEqualTo(422);
			assertThat(titulo(r)).as(vazio).isEqualTo("Informe o motivo.");
		}
		assertThat(daOs(edson, "OS-0239")).containsEntry("status", "aberta");

		String motivo = "Cliente trocou o ônibus da linha, o ar será revisto na preventiva.";
		MockHttpServletResponse r = postar(edson, url, "{\"de\": \"aberta\", \"motivo\": \"" + motivo + "\"}");
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(daOs(edson, "OS-0239")).containsEntry("status", "cancelada")
			.containsEntry("motivoCancelamento", motivo);
		assertThat(contagens(edson)).containsExactly(1, 1, 1, 1, 3);
		assertThat(abertas(edson)).isEqualTo(4);
		// CA-15: a entrada guarda o motivo no campo próprio da 003.
		Map<String, Object> topo = historico(edson, "OS-0239").getFirst();
		assertThat(topo).containsEntry("operacao", "cancelamento").containsEntry("motivo", motivo);
		assertThat(alteracoes(topo)).containsExactly("status: aberta → cancelada");

		MockHttpServletResponse emExecucao = postar(edson, "/api/manutencao/os/" + id(edson, "OS-0238") + "/cancelar",
				"{\"de\": \"em_execucao\", \"motivo\": \"Teste.\"}");
		assertThat(emExecucao.getStatus()).isEqualTo(409);
		assertThat(titulo(emExecucao))
			.isEqualTo("OS em execução não pode ser cancelada. Mova para Aguardando peça ou conclua.");
	}

	@Test
	void ca14_ca15_reabrir0235ComoRetrabalho_paradoContaDaReabertura_eConcluirDeNovoMantemORetrabalho()
			throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		String url = "/api/manutencao/os/" + id(edson, "OS-0235") + "/reabrir";
		assertThat(postar(edson, url, "{\"de\": \"concluida\", \"motivo\": \"  \"}").getStatus()).isEqualTo(422);

		MockHttpServletResponse r = postar(edson, url,
				"{\"de\": \"concluida\", \"motivo\": \"Retrovisor novo soltou no primeiro dia.\"}");

		assertThat(r.getStatus()).isEqualTo(200);
		String os = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<String>read(os, "$.status")).isEqualTo("em_diagnostico");
		assertThat(JsonPath.<Boolean>read(os, "$.retrabalho")).isTrue();
		assertThat(JsonPath.<Object>read(os, "$.conclusao")).isNull();
		assertThat(JsonPath.<String>read(os, "$.reabertaEm")).isEqualTo("2026-10-06T09:40:00Z");
		assertThat(JsonPath.<Double>read(os, "$.custoPecas")).isEqualTo(680.0);
		assertThat(JsonPath.<Double>read(os, "$.custoMaoObra")).isEqualTo(120.0);
		assertThat(JsonPath.<Boolean>read(os, "$.deixaNaOficina")).isFalse();
		assertThat(contagens(edson)).containsExactly(2, 2, 1, 1, 2);
		assertThat(abertas(edson)).isEqualTo(6);
		Map<String, Object> topo = historico(edson, "OS-0235").getFirst();
		assertThat(topo).containsEntry("motivo", "Retrovisor novo soltou no primeiro dia.");
		assertThat(alteracoes(topo)).containsExactly("status: concluida → em_diagnostico", "retrabalho: false → true");

		String emExecucao = mover(edson, "OS-0235", "em_diagnostico", "em_execucao")
			.getContentAsString(StandardCharsets.UTF_8);
		assertThat(JsonPath.<Integer>read(emExecucao, "$.paradoHoras")).isZero();
		int km = JsonPath.read(ler(edson, "/api/onibus/" + onibus(edson, "1006")), "$.kmAtual");
		assertThat(concluir(edson, "OS-0235", "680.00", "120.00", km).getStatus()).isEqualTo(200);
		assertThat(daOs(edson, "OS-0235")).containsEntry("status", "concluida").containsEntry("retrabalho", true);
	}

	// --- Permissões ---

	@Test
	void ca19_administrativoETrafegoSoConsultam_clienteEMotoristaSemAcesso() throws Exception {
		ClienteDaApi edson = entrar("edson.pires@exemplo.com.br");
		String os0241 = id(edson, "OS-0241");
		String motorista = criarUsuarioNaHml("motorista");
		List<String> acoes = List.of("mover", "concluir", "cancelar", "reabrir");
		String corpo = "{\"de\": \"em_diagnostico\", \"para\": \"aguardando_peca\", \"motivo\": \"Teste.\", "
				+ "\"custoPecas\": 1, \"custoMaoObra\": 1, \"km\": 999999}";

		for (String email : List.of("patricia.moura@exemplo.com.br", "julio.ramos@exemplo.com.br")) {
			ClienteDaApi api = entrar(email);
			for (String acao : acoes) {
				MockHttpServletResponse r = postar(api, "/api/manutencao/os/" + os0241 + "/" + acao, corpo);
				assertThat(r.getStatus()).as(email + " " + acao).isEqualTo(403);
				assertThat(r.getContentType()).as(email + " " + acao).startsWith("application/problem+json");
			}
			assertThat(chamar(api, "/api/manutencao/os/" + os0241 + "/historico").getStatus()).as(email).isEqualTo(200);
		}
		for (String email : List.of("renata.duarte@exemplo.com.br", motorista)) {
			ClienteDaApi api = entrar(email);
			for (String acao : acoes) {
				MockHttpServletResponse r = postar(api, "/api/manutencao/os/" + os0241 + "/" + acao, corpo);
				assertThat(r.getStatus()).as(email + " " + acao).isEqualTo(403);
				assertThat(r.getContentType()).as(email + " " + acao).startsWith("application/problem+json");
			}
			MockHttpServletResponse historico = chamar(api, "/api/manutencao/os/" + os0241 + "/historico");
			assertThat(historico.getStatus()).as(email).isEqualTo(403);
			assertThat(historico.getContentType()).as(email).startsWith("application/problem+json");
		}
		assertThat(daOs(edson, "OS-0241")).containsEntry("status", "em_diagnostico");
	}

	@ParameterizedTest(name = "CA-20: {0} move a OS-0240")
	@CsvSource({ "diretor", "administrador" })
	void ca20_diretorEAdministradorMovem_comOAutorNoHistorico(String perfil) throws Exception {
		String email = "diretor".equals(perfil) ? "diretor.lessa@exemplo.com.br" : criarUsuarioNaHml("administrador");
		String nome = "diretor".equals(perfil) ? "Sr. Lessa" : "Usuário administrador";
		ClienteDaApi api = entrar(email);

		assertThat(mover(api, "OS-0240", "aberta", "em_diagnostico").getStatus()).isEqualTo(200);

		assertThat(daOs(api, "OS-0240")).containsEntry("status", "em_diagnostico");
		Map<String, Object> topo = historico(api, "OS-0240").getFirst();
		assertThat(topo).containsEntry("autorNome", nome);
		assertThat(alteracoes(topo)).containsExactly("status: aberta → em_diagnostico");
	}

	// --- apoio ---

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).as(email).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private String ler(ClienteDaApi api, String url) throws Exception {
		MockHttpServletResponse r = chamar(api, url);
		assertThat(r.getStatus()).as(url).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private MockHttpServletResponse postar(ClienteDaApi api, String url, String corpo) throws Exception {
		return mvc
			.perform(api.comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	private MockHttpServletResponse mover(ClienteDaApi api, String numero, String de, String para) throws Exception {
		return postar(api, "/api/manutencao/os/" + id(api, numero) + "/mover",
				"{\"de\": \"" + de + "\", \"para\": \"" + para + "\"}");
	}

	private MockHttpServletResponse concluir(ClienteDaApi api, String numero, String pecas, String maoDeObra, int km)
			throws Exception {
		return postar(api, "/api/manutencao/os/" + id(api, numero) + "/concluir",
				"{\"de\": \"em_execucao\", \"custoPecas\": %s, \"custoMaoObra\": %s, \"km\": %d}".formatted(pecas,
						maoDeObra, km));
	}

	private static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.title");
	}

	private List<Map<String, Object>> kanban(ClienteDaApi api) throws Exception {
		return JsonPath.read(ler(api, "/api/manutencao/os"), "$");
	}

	private String id(ClienteDaApi api, String numero) throws Exception {
		return (String) daOs(api, numero).get("id");
	}

	private Map<String, Object> daOs(ClienteDaApi api, String numero) throws Exception {
		return kanban(api).stream().filter(o -> numero.equals(o.get("numero"))).findFirst().orElseThrow();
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

	private List<String> itensDoPlano(ClienteDaApi api, String numero) throws Exception {
		return JsonPath.read(ler(api, "/api/manutencao/os/" + id(api, numero)), "$.itensDoPlano[*].id");
	}

	private String onibus(ClienteDaApi api, String prefixo) throws Exception {
		List<Map<String, Object>> frota = JsonPath.read(ler(api, "/api/onibus"), "$");
		return (String) frota.stream().filter(o -> prefixo.equals(o.get("prefixo"))).findFirst().orElseThrow().get("id");
	}

	private List<Map<String, Object>> planoDo(ClienteDaApi api, String prefixo) throws Exception {
		List<Map<String, Object>> plano = JsonPath.read(ler(api, "/api/manutencao/plano"), "$");
		return plano.stream().filter(p -> prefixo.equals(p.get("veiculo"))).toList();
	}

	private static Map<String, Object> item(List<Map<String, Object>> plano, String prefixo, String item) {
		return plano.stream()
			.filter(p -> prefixo.equals(p.get("veiculo")) && item.equals(p.get("item")))
			.findFirst()
			.orElseThrow();
	}

	/** Entradas do histórico (consulta da 003, direto na tabela) de cada item do plano, pelo nome. */
	private Map<String, Integer> contarHistoricoDoPlano(List<String> itens) throws SQLException {
		Map<String, Integer> contagem = new LinkedHashMap<>();
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			for (String item : itens) {
				try (PreparedStatement st = c.prepareStatement("""
						select p.item, (select count(*) from movia.historico h
						                 where h.entidade = 'plano_preventivo' and h.registro_id = p.id)
						  from movia.plano_preventivo p where p.id = ?""")) {
					st.setObject(1, UUID.fromString(item));
					try (ResultSet rs = st.executeQuery()) {
						rs.next();
						contagem.put(rs.getString(1), rs.getInt(2));
					}
				}
			}
			c.commit();
		}
		return contagem;
	}

	/** A última entrada de cada item: "campo: antes → depois" e "motivo: …". */
	private Map<String, List<String>> ultimaEntradaDoPlano(List<String> itens) throws SQLException {
		Map<String, List<String>> entradas = new LinkedHashMap<>();
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			for (String item : itens) {
				try (PreparedStatement st = c.prepareStatement("""
						select p.item, h.motivo,
						       (select string_agg((a->>'campo') || ': ' || coalesce(a->>'antes', 'null') || ' → '
						                          || coalesce(a->>'depois', 'null'), '|')
						          from jsonb_array_elements(h.alteracoes) a) as linhas
						  from movia.plano_preventivo p
						  join movia.historico h on h.entidade = 'plano_preventivo' and h.registro_id = p.id
						 where p.id = ?
						 order by h.sequencia desc limit 1""")) {
					st.setObject(1, UUID.fromString(item));
					try (ResultSet rs = st.executeQuery()) {
						rs.next();
						List<String> linhas = new ArrayList<>(List.of(rs.getString("linhas").split("\\|")));
						linhas.add("motivo: " + rs.getString("motivo"));
						entradas.put(rs.getString("item"), linhas);
					}
				}
			}
			c.commit();
		}
		return entradas;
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
