package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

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

/**
 * Demanda 037b: a ficha do ônibus ({@code GET /api/onibus/{id}}) com os campos da lista e os da ficha, e a
 * rota da aba Viagens ({@code GET /api/onibus/{id}/viagens}), com a massa da IML (seed do perfil local,
 * isolamento ligado), D = 06/10/2026 e o relógio às 06:40 em São Paulo.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(FichaDoOnibusComOSeedTest.ComRelogio.class)
class FichaDoOnibusComOSeedTest {

	static final String DIRETOR = ListaDeOnibusComOSeedTest.DIRETOR;
	static final String ADMIN = ListaDeOnibusComOSeedTest.ADMIN;
	static final String MANUTENCAO = ListaDeOnibusComOSeedTest.MANUTENCAO;
	static final String TRAFEGO = "julio.ramos@exemplo.com.br";
	static final String CLIENTE = "renata.duarte@exemplo.com.br";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(ListaDeOnibusComOSeedTest.DEMO, ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_ficha_onibus_seed");
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca1_ca3_seloDaManutencao_1009Tem1E1005Tem2() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String f1009 = ficha(diretor, "1009");
		assertThat(selo(f1009)).isEqualTo(1);
		assertThat(JsonPath.<String>read(f1009, "$.situacao")).isEqualTo("oficina");
		String f1005 = ficha(diretor, "1005");
		assertThat(selo(f1005)).isEqualTo(2);
		assertThat(JsonPath.<Integer>read(f1005, "$.manutencao.consertosAbertos")).isEqualTo(1);
		assertThat(JsonPath.<Integer>read(f1005, "$.manutencao.preventivasVencidasOuProximas")).isEqualTo(1);
	}

	@Test
	void ca3_1004ProntoComProximaSaidaHojeAs1320NaLinha104_eExigenciaDaPedraAlta() throws Exception {
		String f = ficha(entrar(DIRETOR), "1004");
		assertThat(JsonPath.<String>read(f, "$.situacao")).isEqualTo("pronto");
		assertThat(JsonPath.<Map<String, Object>>read(f, "$.ficha.proximaViagem")).containsEntry("data", "2026-10-06")
			.containsEntry("saida", "13:20")
			.containsEntry("linha", "104");
		assertThat(JsonPath.<String>read(f, "$.linhaPadrao.codigo")).isEqualTo("104");
		assertThat(JsonPath.<String>read(f, "$.linhaPadrao.cliente")).isEqualTo("Mineração Pedra Alta");
		assertThat(JsonPath.<Integer>read(f, "$.ano")).isEqualTo(2022);
		assertThat(JsonPath.<Integer>read(f, "$.kmAtual")).isEqualTo(340_578);
		assertThat(JsonPath.<List<Map<String, Object>>>read(f, "$.ficha.exigencias"))
			.containsExactly(Map.of("cliente", "Mineração Pedra Alta", "idadeMaxima", 8));
	}

	@Test
	void ca4_1001EmViagemNaVoltaDas0605ComFernandoMartins_eANomeDaLinhaPadrao() throws Exception {
		String f = ficha(entrar(DIRETOR), "1001");
		assertThat(JsonPath.<String>read(f, "$.situacao")).isEqualTo("viagem");
		assertThat(JsonPath.<Map<String, Object>>read(f, "$.viagemEmAndamento")).containsEntry("linha", "101")
			.containsEntry("sentido", "volta")
			.containsEntry("saidaPrevista", "06:05")
			.containsEntry("motorista", "Fernando Martins");
		assertThat(JsonPath.<String>read(f, "$.linhaPadrao.codigo")).isEqualTo("101");
		assertThat(JsonPath.<String>read(f, "$.linhaPadrao.nome")).isEqualTo("Contagem (Eldorado) → Mina Pedra Alta");
	}

	@Test
	void ca5_1009NaOficinaCom3ViagensDeHoje_quandoTrocadasParaO1007_zeram() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String f = ficha(diretor, "1009");
		assertThat(JsonPath.<String>read(f, "$.oficina.numero")).isEqualTo("OS-0241");
		assertThat(JsonPath.<Integer>read(f, "$.ficha.viagensProgramadasDeHoje")).isEqualTo(3);
		// A manutenção também recebe o número (sem linha nem cliente).
		assertThat(JsonPath.<Integer>read(ficha(entrar(MANUTENCAO), "1009"), "$.ficha.viagensProgramadasDeHoje"))
			.isEqualTo(3);

		// As três trocadas para o 1007 na Escala (015b).
		ClienteDaApi trafego = entrar(TRAFEGO);
		String id1009 = id(diretor, "1009");
		String escala = ler(trafego, "/api/escala");
		List<String> viagens = new ArrayList<>();
		List<String> deHoje = JsonPath.read(ler(diretor, "/api/onibus/" + id1009 + "/viagens"),
				"$.proximas[?(@.data == '2026-10-06')].id");
		assertThat(deHoje).hasSize(3);
		for (String viagem : deHoje) {
			List<Map<String, Object>> blocos = JsonPath.read(escala,
					"$.grupos[*].linhas[*].viagens[?(@.id == '" + viagem + "')]");
			Object motorista = blocos.getFirst().get("motoristaId");
			viagens.add("{\"id\":\"%s\",\"veiculoAtual\":\"%s\",\"motoristaAtual\":%s}".formatted(viagem, id1009,
					motorista == null ? "null" : "\"" + motorista + "\""));
		}
		MockHttpServletResponse troca = mvc.perform(trafego.comSessao(post("/api/escala/trocas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"viagens\":[%s],\"veiculo\":\"%s\",\"motorista\":null,\"conflito\":null,\"motivo\":null}"
				.formatted(String.join(",", viagens), id(diretor, "1007"))))
			.andReturn()
			.getResponse();
		assertThat(troca.getStatus()).as(troca.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);

		assertThat(JsonPath.<Integer>read(ficha(diretor, "1009"), "$.ficha.viagensProgramadasDeHoje")).isZero();
	}

	@Test
	void ca6_1010ReservaSemViagem_eAsCincoExigenciasNaOrdemDasLinhas() throws Exception {
		String f = ficha(entrar(DIRETOR), "1010");
		assertThat(JsonPath.<Object>read(f, "$.linhaPadrao")).isNull();
		assertThat(JsonPath.<Object>read(f, "$.ficha.proximaViagem")).isNull();
		assertThat(JsonPath.<Integer>read(f, "$.ano")).isEqualTo(2024);
		assertThat(JsonPath.<List<Map<String, Object>>>read(f, "$.ficha.exigencias")).containsExactly(
				Map.of("cliente", "Mineração Pedra Alta", "idadeMaxima", 8),
				Map.of("cliente", "Laticínios Vertente", "idadeMaxima", 10),
				Map.of("cliente", "Metalúrgica Ferrovale", "idadeMaxima", 10),
				Map.of("cliente", "Atlas Log — Centro de Distribuição", "idadeMaxima", 6),
				Map.of("cliente", "Hospital Vida Plena", "idadeMaxima", 7));
	}

	@Test
	void ca7_1002De2018NaPedraAlta_idadeMaxima8() throws Exception {
		String f = ficha(entrar(DIRETOR), "1002");
		assertThat(JsonPath.<Integer>read(f, "$.ano")).isEqualTo(2018);
		assertThat(JsonPath.<List<Map<String, Object>>>read(f, "$.ficha.exigencias"))
			.containsExactly(Map.of("cliente", "Mineração Pedra Alta", "idadeMaxima", 8));
	}

	@Test
	void ca8_1003KmVencimentoEPreventiva() throws Exception {
		String f = ficha(entrar(DIRETOR), "1003");
		assertThat(JsonPath.<Integer>read(f, "$.kmAtual")).isEqualTo(420_046);
		assertThat(JsonPath.<Map<String, Object>>read(f, "$.proximoVencimento")).containsEntry("tipo", "Seguro APP/RC")
			.containsEntry("validade", "2026-10-15")
			.containsEntry("dias", 9);
		assertThat(JsonPath.<String>read(f, "$.proximaPreventiva.item")).isEqualTo("Alinhamento e balanceamento");
		assertThat(JsonPath.<Integer>read(f, "$.proximaPreventiva.faltamKm")).isEqualTo(-1200);
	}

	@Test
	void ca10_onibusSemDocumentosESemLinha_semDataEReserva() throws Exception {
		ClienteDaApi admin = entrar(ADMIN);
		MockHttpServletResponse r = mvc.perform(admin.comSessao(post("/api/onibus")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"prefixo":"1019","placa":"TST1A19","tipo":"onibus","modelo":"Modelo de teste","carroceria":null,
					 "ano":2024,"lugares":44,"kmAtual":null,"arCondicionado":true,"acessibilidade":false}"""))
			.andReturn()
			.getResponse();
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(201);
		String f = ficha(entrar(DIRETOR), "1019");
		assertThat(JsonPath.<String>read(f, "$.situacao")).isEqualTo("pronto");
		assertThat(JsonPath.<Object>read(f, "$.linhaPadrao")).isNull();
		assertThat(JsonPath.<String>read(f, "$.proximoVencimento.situacao")).isEqualTo("SEM_DATA");
		assertThat(JsonPath.<List<String>>read(f, "$.situacaoDocumental.semData")).containsExactly("CRLV",
				"Seguro APP/RC", "Licença de fretamento", "Aferição do cronotacógrafo");
		assertThat(JsonPath.<Object>read(f, "$.ficha.proximaViagem")).isNull();
	}

	@Test
	void ca11_ca2_manutencaoSemLinhaClienteNemExigencias_eSemAViagens403() throws Exception {
		ClienteDaApi manutencao = entrar(MANUTENCAO);
		String f = ficha(manutencao, "1009");
		assertThat(JsonPath.<Object>read(f, "$.linhaPadrao")).isNull();
		assertThat(JsonPath.<Object>read(f, "$.viagemEmAndamento")).isNull();
		assertThat(JsonPath.<Object>read(f, "$.ficha.exigencias")).isNull();
		assertThat(JsonPath.<Object>read(f, "$.ficha.proximaViagem")).isNull();
		assertThat(f).doesNotContain("Metalúrgica Ferrovale", "idadeMaxima", "\"cliente\"");
		assertThat(JsonPath.<Integer>read(f, "$.ano")).isEqualTo(2017);

		assertThat(pedir(manutencao, "/api/onibus/" + id(manutencao, "1004") + "/viagens").getStatus()).isEqualTo(403);
	}

	@Test
	void ca12_1004ProximasEUltimasViagens() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String v = ler(diretor, "/api/onibus/" + id(diretor, "1004") + "/viagens");

		List<Map<String, Object>> proximas = JsonPath.read(v, "$.proximas");
		assertThat(proximas).hasSizeBetween(4, 8);
		assertThat(proximas.getFirst()).containsEntry("numero", "023")
			.containsEntry("data", "2026-10-06")
			.containsEntry("saidaPrevista", "13:20")
			.containsEntry("cliente", "Mineração Pedra Alta")
			.containsEntry("linha", "104")
			.containsEntry("linhaNome", "Itabirito (Centro) → Mina Pedra Alta")
			.containsEntry("turno", "B")
			.containsEntry("sentido", "ida")
			.containsEntry("motorista", "Rodrigo Pinto")
			.containsEntry("status", "programada")
			.containsEntry("extra", false);
		assertThat(proximas.subList(0, 4)).extracting(p -> p.get("data") + " " + p.get("saidaPrevista"))
			.containsExactly("2026-10-06 13:20", "2026-10-06 14:05", "2026-10-06 21:20", "2026-10-06 22:05");

		List<Map<String, Object>> ultimas = JsonPath.read(v, "$.ultimas");
		assertThat(ultimas).hasSizeBetween(2, 8);
		assertThat(ultimas.subList(0, 2)).extracting(p -> p.get("data") + " " + p.get("saidaPrevista") + " "
				+ p.get("sentido") + " " + p.get("status") + " " + p.get("acimaDaTolerancia"))
			.containsExactly("2026-10-06 06:05 volta concluida false", "2026-10-06 05:20 ida concluida false");
		assertThat(ultimas).allSatisfy(u -> assertThat((String) u.get("data")).isLessThanOrEqualTo("2026-10-06")
			.isGreaterThanOrEqualTo("2026-09-06"));
	}

	@Test
	void ca13_1001ComA010EmAndamento_e1010SemViagens() throws Exception {
		ClienteDaApi diretor = entrar(DIRETOR);
		String v1001 = ler(diretor, "/api/onibus/" + id(diretor, "1001") + "/viagens");
		assertThat(JsonPath.<List<String>>read(v1001, "$.ultimas[?(@.numero == '010' && @.data == '2026-10-06')].status"))
			.containsExactly("em_andamento");
		String v1010 = ler(diretor, "/api/onibus/" + id(diretor, "1010") + "/viagens");
		assertThat(JsonPath.<List<Object>>read(v1010, "$.ultimas")).isEmpty();
		assertThat(JsonPath.<List<Object>>read(v1010, "$.proximas")).isEmpty();
	}

	@Test
	void ca16_clienteRecebe403NaFichaENasViagens() throws Exception {
		String id1009 = id(entrar(DIRETOR), "1009");
		ClienteDaApi cliente = entrar(CLIENTE);
		assertThat(pedir(cliente, "/api/onibus/" + id1009).getStatus()).isEqualTo(403);
		assertThat(pedir(cliente, "/api/onibus/" + id1009 + "/viagens").getStatus()).isEqualTo(403);
	}

	private static int selo(String ficha) {
		return JsonPath.<Integer>read(ficha, "$.manutencao.consertosAbertos")
				+ JsonPath.<Integer>read(ficha, "$.manutencao.preventivasVencidasOuProximas");
	}

	private String id(ClienteDaApi api, String prefixo) throws Exception {
		List<String> ids = JsonPath.read(ler(api, "/api/onibus"), "$[?(@.prefixo == '" + prefixo + "')].id");
		assertThat(ids).as(prefixo).hasSize(1);
		return ids.getFirst();
	}

	private String ficha(ClienteDaApi api, String prefixo) throws Exception {
		return ler(api, "/api/onibus/" + id(api, prefixo));
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse pedir(ClienteDaApi api, String caminho) throws Exception {
		return mvc.perform(api.comSessao(get(caminho))).andReturn().getResponse();
	}

	private String ler(ClienteDaApi api, String caminho) throws Exception {
		MockHttpServletResponse r = pedir(api, caminho);
		assertThat(r.getStatus()).as(caminho).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

}
