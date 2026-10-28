package br.com.movia.escala.internal;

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
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;
import br.com.movia.teste.RelogioDeTeste;

/**
 * Demanda 016c com a massa da HML (seed do perfil local, com o isolamento ligado), D = 06/10/2026 e o
 * relógio às 06:40 em São Paulo. Antes de cada teste, com o papel dono no contexto da HML: as alterações e os
 * envios da escala são apagados, o seed das viagens é reaplicado (como na virada do dia), os avisos criados
 * pelos testes e as OS acima da OS-0241 saem, e o seed do aviso do 1009 é reaplicado (RN-12).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(SolucaoSugeridaComOSeedTest.ComRelogio.class)
class SolucaoSugeridaComOSeedTest {

	static final String BANCO = "movia_solucao_seed";
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	/** 06/10/2026, 06:40 em São Paulo. */
	static final Instant DEMO = Instant.parse("2026-10-06T09:40:00Z");
	/** O aviso do 1009 do seed (RN-12). */
	static final String AVISO_DO_1009 = "3bc341af-d265-5fcb-b141-cbcc0ff6ce11";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String JULIO = "julio.ramos@exemplo.com.br";
	static final String EDSON = "edson.pires@exemplo.com.br";
	static final String PATRICIA = "patricia.moura@exemplo.com.br";
	static final String RENATA = "renata.duarte@exemplo.com.br";
	static final String FROTA = "$.cartoes[*].blocos[?(@.chave == 'frota')]";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		RelogioAjustavel relogio() {
			return new RelogioAjustavel();
		}

	}

	/** O relógio de São Paulo que o teste ajusta (CA-5: 06:40 e 10:40). */
	static class RelogioAjustavel extends Clock {

		volatile Instant agora = DEMO;

		void ajustar(Instant instante) {
			agora = instante;
		}

		@Override
		public ZoneId getZone() {
			return ZoneId.of("America/Sao_Paulo");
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

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, BANCO);
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	RelogioAjustavel relogio;

	private final Map<String, ClienteDaApi> sessoes = new HashMap<>();

	@BeforeEach
	void seedSemAlteracoes() throws Exception {
		relogio.ajustar(DEMO);
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			try (Statement st = c.createStatement()) {
				st.execute("delete from movia.escala_alteracao");
				st.execute("delete from movia.escala_envio");
				st.execute("delete from movia.historico where entidade = 'escala_envio'");
				st.execute("delete from movia.pendencia where id <> '" + AVISO_DO_1009 + "'");
				st.execute(seed("R__viagens_ficticias_pendencias.sql"));
				contexto(c);
				st.execute("delete from movia.ordem_servico where numero > 241");
				st.execute(seed("R__viagens_ficticias.sql"));
			}
			c.commit();
		}
	}

	@AfterEach
	void voltarOsOnibus() throws SQLException {
		executar("update movia.veiculo set ativo = true, desativado_em = null, motivo_desativacao = null"
				+ " where desativado_em = timestamptz '2000-01-01 00:00:00+00'");
	}

	// --- A quebra do 1009 (roteiro da demo) ---

	@Test
	void ca1_inicioComUmItemDaQuebraEVerOrdemDeServico_eOConflitoDaEscalaAParte() throws Exception {
		List<Map<String, Object>> itens = itensDoInicio(DIRETOR);
		List<Map<String, Object>> quebras = itens.stream().filter(i -> "Quebra · em tratamento".equals(i.get("rotulo"))).toList();
		assertThat(quebras).hasSize(1);
		assertThat(quebras.getFirst())
			.containsEntry("texto", "Ônibus 1009 quebrou na linha 302 às 05:28. Conserto: OS-0241, em diagnóstico.")
			.containsEntry("severidade", "CRITICO")
			.containsEntry("acao", "Ver ordem de serviço")
			.containsEntry("rota", "/manutencao/os/" + os(241));
		assertThat(itens).anySatisfy(i -> assertThat(i).containsEntry("rotulo", "Bloqueante · escala")
			.extractingByKey("texto")
			.asString()
			.startsWith("Ônibus 1009 está na oficina"));
		assertThat(itens).noneMatch(i -> "Ver ocorrência".equals(i.get("acao")));

		List<Map<String, Object>> doEdson = itensDoInicio(EDSON);
		assertThat(doEdson).filteredOn(i -> "Quebra · em tratamento".equals(i.get("rotulo")))
			.singleElement()
			.satisfies(i -> assertThat(i).containsEntry("acao", "Ver ordem de serviço"));
		assertThat(doEdson).noneMatch(i -> "Bloqueante · escala".equals(i.get("rotulo")));
	}

	@Test
	void ca2_solucaoDo1009_1007NasTresViagensComAsPreviasEOConsertoJaAberto() throws Exception {
		String s = ler(DIRETOR, "/api/solucao/avisos/" + AVISO_DO_1009);

		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].numero")).containsExactly("031", "034", "051");
		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].saida")).containsExactly("14:10", "15:05", "23:53");
		assertThat(JsonPath.<String>read(s, "$.substituto")).isEqualTo("Usar o ônibus 1007 nas 3 viagens");
		assertThat(JsonPath.<String>read(s, "$.motivo"))
			.isEqualTo("46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.");
		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].substituto.rotulo")).containsOnly("1007");
		assertThat(opcao(s, "trocar")).containsEntry("mostrar", true).containsEntry("marcada", true);
		assertThat(opcao(s, "avisarMotoristas")).containsEntry("mostrar", true).containsEntry("marcada", true);
		assertThat(opcao(s, "avisarCliente")).containsEntry("mostrar", true).containsEntry("marcada", true);
		assertThat(JsonPath.<List<String>>read(s, "$.mensagensAosMotoristas[*].para"))
			.containsExactly("Bruno Carvalho", "Vinícius Lima");
		assertThat(JsonPath.<String>read(s, "$.mensagensAosMotoristas[0].texto")).contains("veículo agora é o *1007*");
		assertThat(JsonPath.<String>read(s, "$.mensagensAosMotoristas[0].whatsapp")).startsWith("https://wa.me/55");
		assertThat(JsonPath.<List<String>>read(s, "$.mensagensAoCliente[*].para"))
			.containsExactly("Sílvia Rangel, Metalúrgica Ferrovale");
		assertThat(JsonPath.<String>read(s, "$.mensagensAoCliente[0].texto"))
			.isEqualTo("Olá, Sílvia. As viagens de hoje da linha 302 (14:10, 15:05 e 23:53) vão com o ônibus 1007.");
		assertThat(JsonPath.<String>read(s, "$.consertoAberto.texto"))
			.isEqualTo("Conserto já aberto: OS-0241 (em diagnóstico).");
		assertThat(opcao(s, "abrirConserto")).containsEntry("mostrar", false);
		assertThat(JsonPath.<String>read(ler(DIRETOR, "/api/pendencias/" + AVISO_DO_1009), "$.responsavel.rotulo"))
			.isEqualTo("Tráfego · Júlio Ramos");
	}

	@Test
	void ca3_resolverAgora_trocaAsTresViagensAvisaENaoFechaOAviso_eDoisCliquesTrocamUmaVez() throws Exception {
		String s = ler(DIRETOR, "/api/solucao/avisos/" + AVISO_DO_1009);
		String pedido = pedidoDoAviso(s, AVISO_DO_1009, true, true, true, false);

		MockHttpServletResponse r = postar(DIRETOR, "/api/solucao/aplicar", pedido);
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		assertThat(JsonPath.<String>read(corpo(r), "$.mensagem"))
			.isEqualTo("Feito: 3 viagens passaram para o 1007, motoristas e cliente avisados.");
		assertThat(JsonPath.<List<String>>read(corpo(r), "$.motoristas[*].para"))
			.containsExactly("Bruno Carvalho", "Vinícius Lima");
		assertThat(JsonPath.<List<String>>read(corpo(r), "$.clientes[*].para"))
			.containsExactly("Sílvia Rangel, Metalúrgica Ferrovale");

		String escala = ler(DIRETOR, "/api/escala");
		for (String numero : List.of("031", "034", "051")) {
			assertThat(bloco(escala, numero)).as(numero).containsEntry("veiculo", "1007");
			List<Map<String, Object>> historico = JsonPath.read(
					ler(DIRETOR, "/api/viagens/" + bloco(escala, numero).get("id") + "/historico"), "$");
			assertThat(historico).as(numero).hasSize(1);
			assertThat(historico.getFirst()).containsEntry("autorNome", "Sr. Lessa")
				.containsEntry("motivo", "Aviso: quebrou / não liga");
		}
		// O CF-1 sai da Escala ("2 bloqueantes") e as alterações já saem marcadas como enviadas (015c).
		assertThat(JsonPath.<List<String>>read(escala, "$.conflitos[*].tipo")).doesNotContain("VEICULO_INDISPONIVEL");
		assertThat(JsonPath.<Integer>read(escala, "$.resumo.bloqueantes")).isEqualTo(2);
		assertThat(JsonPath.<Integer>read(escala, "$.naoEnviadas")).isZero();
		assertThat(contar("select count(*) from movia.escala_envio")).isEqualTo(1);
		// O Início perde o "Bloqueante · escala" do 1009 e mantém a quebra.
		List<Map<String, Object>> itens = itensDoInicio(DIRETOR);
		assertThat(itens).noneMatch(i -> String.valueOf(i.get("texto")).startsWith("Ônibus 1009 está na oficina"));
		assertThat(itens).anyMatch(i -> "Quebra · em tratamento".equals(i.get("rotulo")));
		// O aviso continua Em andamento, com a solução no histórico.
		String aviso = ler(DIRETOR, "/api/pendencias/" + AVISO_DO_1009);
		assertThat(JsonPath.<String>read(aviso, "$.status")).isEqualTo("em_andamento");
		assertThat(JsonPath.<Boolean>read(aviso, "$.solucaoAplicada")).isTrue();
		assertThat(alteracoesDoHistorico(DIRETOR, AVISO_DO_1009)).contains(
				"solucao: null → Solução aplicada: viagens 031, 034 e 051 passaram para o ônibus 1007 · motoristas avisados · cliente avisado");
		// O 1009 continua na oficina pela OS-0241.
		assertThat(numerosDaFrota()).anySatisfy(t -> assertThat(t).contains("1009 (oficina)"));

		// Dois cliques: o segundo pedido acha a escala mudada e nada muda.
		MockHttpServletResponse segundo = postar(DIRETOR, "/api/solucao/aplicar", pedido);
		assertThat(segundo.getStatus()).isEqualTo(409);
		assertThat(titulo(segundo)).isEqualTo("A escala mudou. A solução foi atualizada.");
		assertThat(contar("select count(*) from movia.escala_alteracao")).isEqualTo(3);
	}

	// --- Cenários do design ---

	@Test
	void ca4_motoristaFaltou_substitutoDa015bNasDuasViagens_eOAvisoFicaEmAndamentoComOJulio() throws Exception {
		String thiago = motorista("Thiago Santos");
		String s = ler(JULIO, "/api/solucao?categoria=motorista_faltou&motoristaId=" + thiago + "&impedeRodar=true");

		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].numero")).containsExactly("015", "036");
		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].saida")).containsExactly("07:05", "18:05");
		assertThat(JsonPath.<String>read(s, "$.campo")).isEqualTo("motorista");
		String substituto = JsonPath.read(s, "$.afetadas[0].substituto.rotulo");
		assertThat(substituto).isIn("Adriano Gomes", "Anderson Rodrigues");
		assertThat(JsonPath.<String>read(s, "$.substituto")).isEqualTo("Usar o motorista " + substituto + " nas 2 viagens");
		assertThat(JsonPath.<String>read(s, "$.motivo")).isNotBlank();
		assertThat(opcao(s, "trocar")).containsEntry("marcada", true);
		assertThat(JsonPath.<List<String>>read(s, "$.mensagensAosMotoristas[*].para")).contains(substituto);
		assertThat(JsonPath.<String>read(s, "$.mensagensAoCliente[0].texto")).startsWith("Olá, Diego.")
			.contains("07:05")
			.contains("linha 401")
			.endsWith("no horário, com o motorista " + substituto + ".");

		String pedido = """
				{"aviso": {"categoria": "motorista_faltou", "motoristaId": "%s", "eu": true},
				 "trocar": true, "avisarMotoristas": true, "avisarCliente": true, "abrirConserto": false,
				 "viagens": %s}""".formatted(thiago, viagensDoPedido(s));
		MockHttpServletResponse r = postar(JULIO, "/api/solucao/aplicar", pedido);
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);

		String escala = ler(JULIO, "/api/escala");
		assertThat(bloco(escala, "015")).containsEntry("motorista", substituto);
		assertThat(bloco(escala, "036")).containsEntry("motorista", substituto);
		assertThat(escala).doesNotContain("Thiago Santos não vai dirigir");
		String aviso = ler(JULIO, "/api/pendencias/" + JsonPath.read(corpo(r), "$.pendencia"));
		assertThat(JsonPath.<String>read(aviso, "$.status")).isEqualTo("em_andamento");
		assertThat(JsonPath.<String>read(aviso, "$.responsavel.rotulo")).isEqualTo("Tráfego · Júlio Ramos");
	}

	@Test
	void ca5_pneuFuradoNo1014_consertoRapidoAte1205_soRegistrarNaoMudaAsViagens_eAs1040TrocarVemMarcada()
			throws Exception {
		String v1014 = veiculo("1014");
		String url = "/api/solucao?categoria=pneu_furado&veiculoId=" + v1014 + "&impedeRodar=true";
		String s = ler(DIRETOR, url);

		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].numero")).containsExactly("019", "025", "045");
		assertThat(JsonPath.<String>read(s, "$.consertoRapido")).isEqualTo("Nenhuma viagem afetada se resolvido até 12:05");
		assertThat(JsonPath.<String>read(s, "$.prazoSugerido")).isEqualTo("2026-10-06T12:05");
		assertThat(opcao(s, "trocar")).containsEntry("mostrar", true).containsEntry("marcada", false);
		assertThat(opcao(s, "abrirConserto")).containsEntry("mostrar", true).containsEntry("marcada", false);

		String escalaAntes = ler(DIRETOR, "/api/escala");
		MockHttpServletResponse r = postar(DIRETOR, "/api/pendencias", """
				{"categoria": "pneu_furado", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao",
				 "prazo": "2026-10-06T12:05"}""".formatted(v1014));
		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(JsonPath.<String>read(corpo(r), "$.status")).isEqualTo("aberta");
		assertThat(JsonPath.<String>read(corpo(r), "$.responsavel.rotulo")).isEqualTo("Oficina");
		assertThat(JsonPath.<String>read(corpo(r), "$.prazo")).isEqualTo("2026-10-06T15:05:00Z");
		String escalaDepois = ler(DIRETOR, "/api/escala");
		for (String numero : List.of("019", "025", "045")) {
			assertThat(bloco(escalaDepois, numero).get("veiculo")).isEqualTo(bloco(escalaAntes, numero).get("veiculo"));
		}

		relogio.ajustar(RelogioDeTeste.brasilia(2026, 10, 6, 10, 40, 0));
		String asDezEQuarenta = ler(DIRETOR, url);
		assertThat(opcao(asDezEQuarenta, "trocar")).containsEntry("marcada", true);
		assertThat(JsonPath.<Object>read(asDezEQuarenta, "$.consertoRapido")).isNull();
	}

	@Test
	void ca6_arCondicionadoQueRoda_soAsViagensDoContratoQueExigeAr_eNo1014Nenhuma() throws Exception {
		String s = ler(DIRETOR, "/api/solucao?categoria=ar_condicionado&veiculoId=" + veiculo("1003") + "&impedeRodar=false");

		assertThat(JsonPath.<List<String>>read(s, "$.avisos"))
			.containsExactly("O contrato CT-2024-007 (Mineração Pedra Alta) exige ar-condicionado.");
		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].numero")).containsExactly("022", "028", "042", "048");
		assertThat(JsonPath.<List<String>>read(s, "$.emAndamento"))
			.containsExactly("Em andamento: 012 (chega às 06:50). Não dá para trocar no meio do trajeto.");
		assertThat(JsonPath.<Object>read(s, "$.semSubstituto")).isNull();
		assertThat(opcao(s, "trocar")).containsEntry("marcada", true);

		String noMicro = ler(DIRETOR, "/api/solucao?categoria=ar_condicionado&veiculoId=" + veiculo("1014") + "&impedeRodar=false");
		assertThat(JsonPath.<String>read(noMicro, "$.nenhuma")).isEqualTo("Nenhuma viagem de hoje é afetada.");
		assertThat(JsonPath.<List<Object>>read(noMicro, "$.afetadas")).isEmpty();
		for (String opcao : List.of("trocar", "avisarMotoristas", "avisarCliente", "abrirConserto")) {
			assertThat(opcao(noMicro, opcao)).as(opcao).containsEntry("mostrar", false);
		}
	}

	@Test
	void ca7_semOnibusLivre_trocarIndisponivelComOLinkParaAEscala() throws Exception {
		// Os outros ônibus ficam desativados só neste teste (a data marca quais voltam no fim).
		executar("update movia.veiculo set ativo = false, desativado_em = timestamptz '2000-01-01 00:00:00+00',"
				+ " motivo_desativacao = 'sucata' where prefixo <> '1014' and ativo");

		String s = ler(DIRETOR, "/api/solucao?categoria=quebrou&veiculoId=" + veiculo("1014") + "&impedeRodar=true");

		assertThat(JsonPath.<String>read(s, "$.semSubstituto"))
			.isEqualTo("Nenhum ônibus livre atende estas viagens. Troque pela Escala.");
		assertThat(opcao(s, "trocar")).containsEntry("mostrar", true)
			.containsEntry("disponivel", false)
			.containsEntry("marcada", false);
		assertThat(JsonPath.<List<Object>>read(s, "$.afetadas[*].substituto")).containsOnlyNulls();
	}

	// --- Conserto ---

	@Test
	void ca8_abrirOConsertoPeloAviso_aOsNasceLigadaAoAviso_eO1004ContaUmaVezNaOficina() throws Exception {
		String v1004 = veiculo("1004");
		String pedido = """
				{"aviso": {"categoria": "quebrou", "veiculoId": "%s", "impedeRodar": true,
				           "observacao": "Não pega na garagem.", "papel": "manutencao"},
				 "trocar": false, "avisarMotoristas": false, "avisarCliente": false, "abrirConserto": true}"""
			.formatted(v1004);
		MockHttpServletResponse r = postar(DIRETOR, "/api/solucao/aplicar", pedido);
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		assertThat(JsonPath.<String>read(corpo(r), "$.os.numero")).isEqualTo("OS-0242");
		assertThat(JsonPath.<String>read(corpo(r), "$.mensagem")).isEqualTo("Feito: conserto aberto (OS-0242).");
		String pendencia = JsonPath.read(corpo(r), "$.pendencia");
		String osId = JsonPath.read(corpo(r), "$.os.id");

		String os = ler(DIRETOR, "/api/manutencao/os/" + osId);
		assertThat(JsonPath.<String>read(os, "$.tipo")).isEqualTo("corretiva");
		assertThat(JsonPath.<String>read(os, "$.veiculo")).isEqualTo("1004");
		assertThat(JsonPath.<Boolean>read(os, "$.impedeRodar")).isTrue();
		assertThat(JsonPath.<String>read(os, "$.oficina")).isEqualTo("Própria");
		assertThat(JsonPath.<String>read(os, "$.status")).isEqualTo("aberta");
		assertThat(JsonPath.<String>read(os, "$.descricao")).isEqualTo("Quebrou / não liga: Não pega na garagem.");
		assertThat(JsonPath.<String>read(os, "$.origemLigada.tipo")).isEqualTo("aviso");
		assertThat(JsonPath.<String>read(os, "$.origemLigada.id")).isEqualTo(pendencia);
		assertThat(JsonPath.<String>read(os, "$.origemLigada.texto")).isEqualTo("Aviso: quebrou / não liga");

		String aviso = ler(DIRETOR, "/api/pendencias/" + pendencia);
		assertThat(JsonPath.<String>read(aviso, "$.os.numero")).isEqualTo("OS-0242");
		assertThat(JsonPath.<String>read(aviso, "$.os.status")).isEqualTo("aberta");
		assertThat(alteracoesDoHistorico(DIRETOR, pendencia))
			.contains("solucao: null → Solução aplicada: conserto aberto: OS-0242");
		// O 1004 entra uma vez nos parados, pela OS (oficina) e não pelo aviso (031, RN-8).
		assertThat(numerosDaFrota()).containsExactly("14 de 18 prontos",
				"4 parados: 1004 (oficina), 1009 (oficina), 1015 (revisão), 1011 (documento vencido)");
	}

	// --- Resolver e cancelar ---

	@Test
	void ca10_edsonDaComoResolvidoOAvisoDo1009_aOcorrenciaFicaResolvidaEOOnibusContinuaNaOficina() throws Exception {
		MockHttpServletResponse semTexto = postar(EDSON, "/api/pendencias/" + AVISO_DO_1009 + "/resolver",
				"{\"texto\": \"  \"}");
		assertThat(semTexto.getStatus()).isEqualTo(422);
		assertThat(titulo(semTexto)).isEqualTo("Conte o que foi feito.");
		assertThat(JsonPath.<String>read(ler(EDSON, "/api/pendencias/" + AVISO_DO_1009), "$.status"))
			.isEqualTo("em_andamento");

		MockHttpServletResponse r = postar(EDSON, "/api/pendencias/" + AVISO_DO_1009 + "/resolver",
				"{\"texto\": \"Ônibus rebocado; o conserto segue na OS-0241.\"}");
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		assertThat(JsonPath.<String>read(corpo(r), "$.mensagem"))
			.isEqualTo("Aviso resolvido. O ônibus 1009 continua na oficina até a OS-0241 ser concluída.");
		assertThat(JsonPath.<String>read(corpo(r), "$.pendencia.status")).isEqualTo("resolvida");
		assertThat(JsonPath.<String>read(corpo(r), "$.pendencia.encerramento.por")).isEqualTo("Edson Pires");
		assertThat(JsonPath.<String>read(corpo(r), "$.pendencia.encerramento.em")).isEqualTo("2026-10-06T09:40:00Z");
		assertThat(JsonPath.<String>read(corpo(r), "$.pendencia.encerramento.texto"))
			.isEqualTo("Ônibus rebocado; o conserto segue na OS-0241.");
		assertThat(alteracoesDoHistorico(EDSON, AVISO_DO_1009)).containsSubsequence("status: em_andamento → resolvida",
				"resolucao: null → Ônibus rebocado; o conserto segue na OS-0241.");

		// Ocorrências: a OC-0405 passa a Resolvida (6 ocorrências · 2 abertas); o item da quebra sai do Início.
		List<Map<String, Object>> ocorrencias = JsonPath.read(ler(DIRETOR, "/api/ocorrencias"), "$");
		assertThat(ocorrencias).hasSize(6);
		assertThat(ocorrencias.stream().filter(o -> "OC-0405".equals(o.get("numero"))).findFirst().orElseThrow())
			.containsEntry("status", "resolvida");
		assertThat(ocorrencias).filteredOn(o -> !"resolvida".equals(o.get("status"))).hasSize(2);
		assertThat(itensDoInicio(DIRETOR)).noneMatch(i -> String.valueOf(i.get("rotulo")).startsWith("Quebra"));
		// Alertas volta ao de antes (017a: 4 · 2 · 4 · 0, sino 10).
		assertThat(JsonPath.<Integer>read(ler(DIRETOR, "/api/alertas/total"), "$.total")).isEqualTo(10);
		assertThat(ler(DIRETOR, "/api/alertas")).doesNotContain("\"problema\"");
		// O 1009 continua na oficina pela OS-0241, e o CF-1 continua.
		assertThat(numerosDaFrota()).anySatisfy(t -> assertThat(t).contains("1009 (oficina)"));
		assertThat(JsonPath.<List<String>>read(ler(DIRETOR, "/api/escala"), "$.conflitos[*].tipo"))
			.contains("VEICULO_INDISPONIVEL");

		MockHttpServletResponse deNovo = postar(EDSON, "/api/pendencias/" + AVISO_DO_1009 + "/resolver",
				"{\"texto\": \"De novo.\"}");
		assertThat(deNovo.getStatus()).isEqualTo(409);
		assertThat(titulo(deNovo)).isEqualTo("Este aviso já foi resolvido.");
		MockHttpServletResponse cancelar = postar(DIRETOR, "/api/pendencias/" + AVISO_DO_1009 + "/cancelar",
				"{\"motivo\": \"Engano.\"}");
		assertThat(cancelar.getStatus()).isEqualTo(409);
		assertThat(titulo(cancelar)).isEqualTo("Este aviso já foi resolvido.");
		MockHttpServletResponse assumir = postar(DIRETOR, "/api/pendencias/" + AVISO_DO_1009 + "/assumir",
				"{\"versao\": 1}");
		assertThat(assumir.getStatus()).isEqualTo(409);
	}

	@Test
	void ca11_resolverOAvisoDo1014_liberaOOnibus() throws Exception {
		String id = avisarPneuFuradoNo1014();
		assertThat(numerosDaFrota()).containsExactly("14 de 18 prontos",
				"4 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido), 1014 (não roda)");

		MockHttpServletResponse r = postar(DIRETOR, "/api/pendencias/" + id + "/resolver",
				"{\"texto\": \"Pneu trocado na garagem às 09:40.\"}");
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<String>read(corpo(r), "$.mensagem")).isEqualTo("Aviso resolvido.");
		assertThat(ler(DIRETOR, "/api/escala")).doesNotContain("Micro 1014 não roda");
		assertThat(JsonPath.<Object>read(ler(DIRETOR, "/api/onibus/" + veiculo("1014")), "$.problema")).isNull();
		assertThat(numerosDaFrota()).containsExactly("15 de 18 prontos",
				"3 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido)");
	}

	@Test
	void ca12_cancelarComMotivo_naoDesfazAsTrocas_eSemMotivo422() throws Exception {
		String id = avisarPneuFuradoNo1014();
		for (String corpo : List.of("{}", "{\"motivo\": \"   \"}")) {
			MockHttpServletResponse semMotivo = postar(DIRETOR, "/api/pendencias/" + id + "/cancelar", corpo);
			assertThat(semMotivo.getStatus()).as(corpo).isEqualTo(422);
			assertThat(titulo(semMotivo)).isEqualTo("Informe o motivo.");
		}
		MockHttpServletResponse r = postar(DIRETOR, "/api/pendencias/" + id + "/cancelar",
				"{\"motivo\": \"Avisei no ônibus errado.\"}");
		assertThat(r.getStatus()).as(corpo(r)).isEqualTo(200);
		assertThat(JsonPath.<String>read(corpo(r), "$.status")).isEqualTo("cancelada");
		assertThat(numerosDaFrota()).containsExactly("15 de 18 prontos",
				"3 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido)");
		List<Map<String, Object>> historico = historico(DIRETOR, id);
		assertThat(historico.getFirst()).containsEntry("operacao", "cancelamento")
			.containsEntry("motivo", "Avisei no ônibus errado.");
		assertThat(alteracoes(historico.getFirst())).containsExactly("status: aberta → cancelada");

		// O aviso do CA-4, com as trocas feitas: cancelar não as desfaz.
		String thiago = motorista("Thiago Santos");
		String s = ler(JULIO, "/api/solucao?categoria=motorista_faltou&motoristaId=" + thiago + "&impedeRodar=true");
		MockHttpServletResponse aplicada = postar(JULIO, "/api/solucao/aplicar", """
				{"aviso": {"categoria": "motorista_faltou", "motoristaId": "%s", "eu": true},
				 "trocar": true, "avisarMotoristas": false, "avisarCliente": false, "abrirConserto": false,
				 "viagens": %s}""".formatted(thiago, viagensDoPedido(s)));
		String comTrocas = JsonPath.read(corpo(aplicada), "$.pendencia");
		assertThat(JsonPath.<Boolean>read(ler(JULIO, "/api/pendencias/" + comTrocas), "$.solucaoAplicada")).isTrue();
		String substituto = JsonPath.read(s, "$.afetadas[0].substituto.rotulo");
		assertThat(postar(JULIO, "/api/pendencias/" + comTrocas + "/cancelar", "{\"motivo\": \"Ele chegou.\"}")
			.getStatus()).isEqualTo(200);
		assertThat(bloco(ler(JULIO, "/api/escala"), "015")).containsEntry("motorista", substituto);
	}

	// --- Ligações ---

	@Test
	void ca13_aOcorrenciaLeOAviso_trocarOResponsavelMudaALista_eAOs0241ApontaParaAOcorrencia() throws Exception {
		List<Map<String, Object>> antes = JsonPath.read(ler(DIRETOR, "/api/ocorrencias"), "$");
		assertThat(ocorrencia(antes, "OC-0405")).containsEntry("status", "em_tratamento")
			.containsEntry("responsavel", "Júlio Ramos (tráfego)");
		Map<String, Object> oc0406 = ocorrencia(antes, "OC-0406");

		String edson = idDoUsuario(EDSON);
		MockHttpServletResponse troca = postar(DIRETOR, "/api/pendencias/" + AVISO_DO_1009 + "/responsavel", """
				{"versao": 0, "papel": "manutencao", "pessoaId": "%s"}""".formatted(edson));
		assertThat(troca.getStatus()).as(corpo(troca)).isEqualTo(200);

		List<Map<String, Object>> depois = JsonPath.read(ler(DIRETOR, "/api/ocorrencias"), "$");
		assertThat(ocorrencia(depois, "OC-0405")).containsEntry("responsavel", "Edson Pires (manutenção)")
			.containsEntry("status", "em_tratamento");
		assertThat(ocorrencia(depois, "OC-0406")).isEqualTo(oc0406);

		String os = ler(DIRETOR, "/api/manutencao/os/" + os(241));
		assertThat(JsonPath.<String>read(os, "$.origemLigada.tipo")).isEqualTo("ocorrencia");
		assertThat(JsonPath.<String>read(os, "$.origemLigada.texto")).isEqualTo("Ocorrência OC-0405 (quebra em viagem)");
		assertThat(JsonPath.<String>read(os, "$.origemLigada.id")).isEqualTo(ocorrencia(depois, "OC-0405").get("id"));
		// Migração e seed: a OC-0405 aponta para a OS-0241. Pela massa, a OC-0402 aponta para a OS-0235; as
		// outras 4 não apontam para nenhuma.
		assertThat(umValor("select os.numero from movia.ocorrencia o join movia.ordem_servico os on os.id = o.os_id"
				+ " where o.numero = 'OC-0405'")).isEqualTo("241");
		assertThat(umValor("select os.numero from movia.ocorrencia o join movia.ordem_servico os on os.id = o.os_id"
				+ " where o.numero = 'OC-0402'")).isEqualTo("235");
		assertThat(contar("select count(*) from movia.ocorrencia where os_id is null")).isEqualTo(4);
	}

	@Test
	void ca14_avisoQueRodaEmAtencao_eAManutencaoNaoVeOAvisoDeMotorista() throws Exception {
		assertThat(postar(DIRETOR, "/api/pendencias", """
				{"categoria": "ar_condicionado", "veiculoId": "%s", "impedeRodar": false, "papel": "manutencao"}"""
			.formatted(veiculo("1003"))).getStatus()).isEqualTo(201);
		assertThat(postar(DIRETOR, "/api/pendencias", """
				{"categoria": "motorista_faltou", "motoristaId": "%s", "papel": "trafego"}"""
			.formatted(motorista("Thiago Santos"))).getStatus()).isEqualTo(201);

		String alertas = ler(DIRETOR, "/api/alertas");
		List<Map<String, Object>> problemas = JsonPath.read(alertas, "$.alertas[?(@.categoria == 'problema')]");
		assertThat(problemas).extracting(p -> p.get("texto") + " | " + p.get("severidade") + " | " + p.get("prazo"))
			.containsExactly("Quebrou / não liga — ônibus 1009 | vencido | Em andamento · Júlio Ramos (tráfego)",
					"Motorista faltou — Thiago Santos | vencido | Aberta · Tráfego",
					"Ar-condicionado — ônibus 1003 | atencao | Aberta · Oficina");
		assertThat(JsonPath.<Integer>read(ler(DIRETOR, "/api/alertas/total"), "$.total")).isEqualTo(13);

		String doEdson = ler(EDSON, "/api/alertas");
		assertThat(JsonPath.<List<String>>read(doEdson, "$.alertas[?(@.categoria == 'problema')].texto"))
			.containsExactly("Quebrou / não liga — ônibus 1009", "Ar-condicionado — ônibus 1003");
		assertThat(doEdson).doesNotContain("Thiago");
	}

	@Test
	void d036_ca7_motoristaQueFaltouTemORotuloDeAlertaLaranja_eOTextoDa016b() throws Exception {
		assertThat(postar(DIRETOR, "/api/pendencias", """
				{"categoria": "motorista_faltou", "motoristaId": "%s", "impedeRodar": true, "papel": "trafego"}"""
			.formatted(motorista("Thiago Santos"))).getStatus()).isEqualTo(201);

		List<Map<String, Object>> doThiago = JsonPath.read(ler(JULIO, "/api/escala"),
				"$.conflitos[?(@.tipo == 'MOTORISTA_NAO_PODE_DIRIGIR' && @.texto =~ /Thiago Santos.*/)]");
		assertThat(doThiago).hasSize(1);
		assertThat(doThiago.getFirst()).containsEntry("rotulo", "Alerta · motorista indisponível")
			.containsEntry("nivel", "alerta")
			.containsEntry("destaques", List.of("Thiago Santos", "2 viagens"));
		assertThat((String) doThiago.getFirst().get("texto")).matches(
				"Thiago Santos não vai dirigir \\(faltou, avisado às \\d\\d:\\d\\d\\) e está escalado em 2 viagens: "
						+ "015 \\(07:05\\) e 036 \\(18:05\\)\\.");
	}

	// --- Perfis ---

	@Test
	void ca15_administrativoVeASolucaoSemTrocarNemAvisar_manutencaoSemTrocar_eClienteEMotorista403() throws Exception {
		String s = ler(PATRICIA, "/api/solucao/avisos/" + AVISO_DO_1009);
		assertThat(JsonPath.<List<String>>read(s, "$.afetadas[*].numero")).containsExactly("031", "034", "051");
		assertThat(JsonPath.<String>read(s, "$.substituto")).isEqualTo("Usar o ônibus 1007 nas 3 viagens");
		for (String opcao : List.of("trocar", "avisarMotoristas", "avisarCliente", "abrirConserto")) {
			assertThat(opcao(s, opcao)).as(opcao).containsEntry("mostrar", false);
		}
		String v1014 = veiculo("1014");
		String doRascunho = ler(PATRICIA, "/api/solucao?categoria=quebrou&veiculoId=" + v1014 + "&impedeRodar=true");
		assertThat(opcao(doRascunho, "abrirConserto")).containsEntry("mostrar", false);

		String doEdson = ler(EDSON, "/api/solucao?categoria=quebrou&veiculoId=" + v1014 + "&impedeRodar=true");
		assertThat(opcao(doEdson, "trocar")).containsEntry("mostrar", false);
		assertThat(opcao(doEdson, "avisarMotoristas")).containsEntry("mostrar", false);
		assertThat(opcao(doEdson, "abrirConserto")).containsEntry("mostrar", true).containsEntry("marcada", true);
		assertThat(chamar(EDSON, "/api/solucao?categoria=motorista_faltou&motoristaId=" + motorista("Thiago Santos")
				+ "&impedeRodar=true").getStatus()).isEqualTo(404);

		// Pela API, o administrativo pedir "Trocar" responde 403, e nada é gravado (nem o aviso nem o conserto).
		long avisos = contar("select count(*) from movia.pendencia");
		MockHttpServletResponse r = postar(PATRICIA, "/api/solucao/aplicar", """
				{"aviso": {"categoria": "quebrou", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao"},
				 "trocar": true, "avisarMotoristas": false, "avisarCliente": false, "abrirConserto": false,
				 "viagens": %s}""".formatted(v1014, viagensDoPedido(ler(DIRETOR,
				"/api/solucao?categoria=quebrou&veiculoId=" + v1014 + "&impedeRodar=true"))));
		assertThat(r.getStatus()).isEqualTo(403);
		assertThat(r.getContentType()).startsWith("application/problem+json");
		assertThat(contar("select count(*) from movia.pendencia")).isEqualTo(avisos);
		assertThat(contar("select count(*) from movia.escala_alteracao")).isZero();

		// O administrativo dá como resolvido e cancela.
		String id = avisarPneuFuradoNo1014();
		assertThat(postar(PATRICIA, "/api/pendencias/" + id + "/cancelar", "{\"motivo\": \"Engano.\"}").getStatus())
			.isEqualTo(200);
		assertThat(postar(PATRICIA, "/api/pendencias/" + AVISO_DO_1009 + "/resolver", "{\"texto\": \"Resolvido.\"}")
			.getStatus()).isEqualTo(200);

		// Cliente e motorista: 403 em tudo.
		String motoristaDoTeste = criarUsuarioNaHml("motorista");
		for (String email : List.of(RENATA, motoristaDoTeste)) {
			assertThat(chamar(email, "/api/solucao/avisos/" + AVISO_DO_1009).getStatus()).as(email).isEqualTo(403);
			assertThat(chamar(email, "/api/solucao?categoria=quebrou&veiculoId=" + v1014 + "&impedeRodar=true")
				.getStatus()).as(email).isEqualTo(403);
			assertThat(postar(email, "/api/solucao/aplicar", "{\"pendenciaId\": \"" + AVISO_DO_1009 + "\"}").getStatus())
				.as(email)
				.isEqualTo(403);
			assertThat(postar(email, "/api/pendencias/" + id + "/resolver", "{\"texto\": \"abc\"}").getStatus()).as(email)
				.isEqualTo(403);
			assertThat(postar(email, "/api/pendencias/" + id + "/cancelar", "{\"motivo\": \"abc\"}").getStatus()).as(email)
				.isEqualTo(403);
		}
	}

	// --- Estados e seed ---

	@Test
	void ca17_rn7_escalaMudadaPorOutraPessoa_409ENadaGravado() throws Exception {
		String v1014 = veiculo("1014");
		String s = ler(DIRETOR, "/api/solucao?categoria=quebrou&veiculoId=" + v1014 + "&impedeRodar=true");
		String viagens = viagensDoPedido(s);
		// Outra pessoa troca a 019 pela Escala enquanto a tela está aberta.
		String escala = ler(JULIO, "/api/escala");
		String outro = JsonPath.read(s, "$.afetadas[0].substituto.id");
		MockHttpServletResponse troca = postar(JULIO, "/api/escala/trocas", """
				{"viagens": [{"id": "%s", "veiculoAtual": "%s", "motoristaAtual": "%s"}], "veiculo": "%s"}"""
			.formatted(bloco(escala, "019").get("id"), v1014, bloco(escala, "019").get("motoristaId"), outro));
		assertThat(troca.getStatus()).as(corpo(troca)).isEqualTo(200);
		long avisos = contar("select count(*) from movia.pendencia");

		MockHttpServletResponse r = postar(DIRETOR, "/api/solucao/aplicar", """
				{"aviso": {"categoria": "quebrou", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao"},
				 "trocar": true, "avisarMotoristas": true, "avisarCliente": true, "abrirConserto": true,
				 "viagens": %s}""".formatted(v1014, viagens));

		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(titulo(r)).isEqualTo("A escala mudou. A solução foi atualizada.");
		assertThat(contar("select count(*) from movia.pendencia")).isEqualTo(avisos);
		assertThat(contar("select count(*) from movia.escala_alteracao")).isEqualTo(1);
		assertThat(contar("select count(*) from movia.ordem_servico where numero > 241")).isZero();
		assertThat(contar("select count(*) from movia.escala_envio")).isZero();
	}

	@Test
	void ca18_seedComOAvisoDo1009LigadoAOC0405EAOS0241_semHistorico_eAsContasDaMassa() throws Exception {
		assertThat(contar("select count(*) from movia.pendencia")).isEqualTo(1);
		String aviso = ler(DIRETOR, "/api/pendencias/" + AVISO_DO_1009);
		assertThat(JsonPath.<String>read(aviso, "$.categoria")).isEqualTo("quebrou");
		assertThat(JsonPath.<Boolean>read(aviso, "$.impedeRodar")).isTrue();
		assertThat(JsonPath.<String>read(aviso, "$.status")).isEqualTo("em_andamento");
		assertThat(JsonPath.<String>read(aviso, "$.avisadaPor")).isEqualTo("Júlio Ramos");
		assertThat(JsonPath.<String>read(aviso, "$.avisadaEm")).isEqualTo("2026-10-06T08:29:00Z");
		assertThat(JsonPath.<String>read(aviso, "$.observacao"))
			.isEqualTo("Pane elétrica: não ligou após a parada no ponto 2 (Av. Babita Camargos, 800).");
		assertThat(JsonPath.<String>read(aviso, "$.ocorrencia.numero")).isEqualTo("OC-0405");
		assertThat(JsonPath.<String>read(aviso, "$.os.numero")).isEqualTo("OS-0241");
		assertThat(JsonPath.<String>read(aviso, "$.os.status")).isEqualTo("em_diagnostico");
		assertThat(historico(DIRETOR, AVISO_DO_1009)).isEmpty();
		assertThat(JsonPath.<Integer>read(ler(DIRETOR, "/api/escala"), "$.resumo.bloqueantes")).isEqualTo(3);
		assertThat(numerosDaFrota()).containsExactly("15 de 18 prontos",
				"3 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido)");
	}

	// --- apoio ---

	private String avisarPneuFuradoNo1014() throws Exception {
		MockHttpServletResponse r = postar(DIRETOR, "/api/pendencias", """
				{"categoria": "pneu_furado", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao"}"""
			.formatted(veiculo("1014")));
		assertThat(r.getStatus()).isEqualTo(201);
		return JsonPath.read(corpo(r), "$.id");
	}

	/** O pedido do "Resolver agora" com as viagens e os substitutos que a solução mostrou. */
	private static String pedidoDoAviso(String solucao, String aviso, boolean trocar, boolean motoristas,
			boolean cliente, boolean conserto) {
		return """
				{"pendenciaId": "%s", "trocar": %s, "avisarMotoristas": %s, "avisarCliente": %s, "abrirConserto": %s,
				 "viagens": %s}""".formatted(aviso, trocar, motoristas, cliente, conserto, viagensDoPedido(solucao));
	}

	private static String viagensDoPedido(String solucao) {
		List<Map<String, Object>> afetadas = JsonPath.read(solucao, "$.afetadas");
		List<String> viagens = new ArrayList<>();
		for (Map<String, Object> v : afetadas) {
			@SuppressWarnings("unchecked")
			Map<String, Object> substituto = (Map<String, Object>) v.get("substituto");
			viagens.add("{\"id\": \"%s\", \"veiculoAtual\": %s, \"motoristaAtual\": %s, \"substituto\": %s}".formatted(
					v.get("id"), json(v.get("veiculoId")), json(v.get("motoristaId")),
					json(substituto == null ? null : substituto.get("id"))));
		}
		return "[" + String.join(", ", viagens) + "]";
	}

	private static String json(Object valor) {
		return valor == null ? "null" : "\"" + valor + "\"";
	}

	@SuppressWarnings("unchecked")
	private static Map<String, Object> opcao(String solucao, String nome) {
		return (Map<String, Object>) JsonPath.read(solucao, "$." + nome);
	}

	private static Map<String, Object> bloco(String corpo, String numero) {
		List<Map<String, Object>> blocos = JsonPath.read(corpo,
				"$.grupos[*].linhas[*].viagens[?(@.numero == '" + numero + "')]");
		assertThat(blocos).as(numero).hasSize(1);
		return blocos.getFirst();
	}

	private static Map<String, Object> ocorrencia(List<Map<String, Object>> lista, String numero) {
		return lista.stream().filter(o -> numero.equals(o.get("numero"))).findFirst().orElseThrow();
	}

	private List<Map<String, Object>> itensDoInicio(String email) throws Exception {
		return JsonPath.read(corpo(sessao(email).inicio()), "$.cartoes[0].itens");
	}

	private List<Map<String, Object>> historico(String email, String id) throws Exception {
		return JsonPath.read(ler(email, "/api/pendencias/" + id + "/historico"), "$.itens[*]");
	}

	private List<String> alteracoesDoHistorico(String email, String id) throws Exception {
		return historico(email, id).stream().flatMap(e -> alteracoes(e).stream()).toList();
	}

	@SuppressWarnings("unchecked")
	private static List<String> alteracoes(Map<String, Object> entrada) {
		return ((List<Map<String, Object>>) entrada.get("alteracoes")).stream()
			.map(a -> a.get("campo") + ": " + a.get("antes") + " → " + a.get("depois"))
			.toList();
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
		List<String> numeros = new ArrayList<>();
		numeros.add(principal.get("valor") + " " + principal.get("rotulo"));
		detalhes.forEach(d -> numeros.add("".equals(d.get("valorFormatado")) ? (String) d.get("rotulo")
				: d.get("valor") + " " + d.get("rotulo")));
		return numeros;
	}

	private ClienteDaApi sessao(String email) throws Exception {
		ClienteDaApi api = sessoes.get(email);
		if (api == null) {
			api = new ClienteDaApi(mvc);
			assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).as(email).isEqualTo(200);
			sessoes.put(email, api);
		}
		return api;
	}

	private MockHttpServletResponse chamar(String email, String url) throws Exception {
		return mvc.perform(sessao(email).comSessao(get(url))).andReturn().getResponse();
	}

	private String ler(String email, String url) throws Exception {
		MockHttpServletResponse r = chamar(email, url);
		assertThat(r.getStatus()).as(url + ": " + corpo(r)).isEqualTo(200);
		return corpo(r);
	}

	private MockHttpServletResponse postar(String email, String url, String corpo) throws Exception {
		return mvc
			.perform(sessao(email).comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(corpo(r), "$.title");
	}

	private static String seed(String arquivo) throws Exception {
		return Files.readString(Path.of("src", "main", "resources", "db", "seed-local", arquivo))
			.replace("${diaDaMassa}", BancoComOSeed.DIA_DA_MASSA.toString());
	}

	private static String os(int numero) throws SQLException {
		return umValor("select id from movia.ordem_servico where numero = " + numero);
	}

	private static String veiculo(String prefixo) throws SQLException {
		return umValor("select id from movia.veiculo where prefixo = '" + prefixo + "'");
	}

	private static String motorista(String nome) throws SQLException {
		return umValor("select id from movia.motorista where nome = '" + nome + "'");
	}

	private static String idDoUsuario(String email) throws SQLException {
		try (Connection c = conectar();
				PreparedStatement st = c.prepareStatement("select id from movia.usuario where email = ?")) {
			st.setString(1, email);
			try (ResultSet rs = st.executeQuery()) {
				rs.next();
				return rs.getString(1);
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

	private static long contar(String sql) throws SQLException {
		return Long.parseLong(umValor(sql));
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
