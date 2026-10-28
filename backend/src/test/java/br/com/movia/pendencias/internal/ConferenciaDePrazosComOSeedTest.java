package br.com.movia.pendencias.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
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
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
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

import br.com.movia.empresas.EmpresaResumo;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 017b com a massa da HML (seed do perfil local, com o isolamento ligado). A conferência roda às
 * 06/10/2026, 04:30, e as telas são vistas às 06:40 (relógio ajustável). Antes de cada teste, as pendências
 * e o registro das conferências da HML são apagados pelo dono do banco: a tabela começa sem prazos. O CA-4
 * conclui a OS-0238 de verdade, então roda por último.
 */
@SpringBootTest
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@AutoConfigureMockMvc
@Import(ConferenciaDePrazosComOSeedTest.ComRelogio.class)
class ConferenciaDePrazosComOSeedTest {

	static final String BANCO = "movia_prazos_seed";
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	static final Instant AS_0430 = brasilia(2026, 10, 6, 4, 30);
	static final Instant AS_0640 = brasilia(2026, 10, 6, 6, 40);
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String PATRICIA = "patricia.moura@exemplo.com.br";
	static final String EDSON = "edson.pires@exemplo.com.br";
	static final String RENATA = "renata.duarte@exemplo.com.br";
	static final String JA_ENCERRA = "Este prazo se encerra sozinho quando o documento é renovado ou a preventiva é feita.";

	static final class RelogioAjustavel extends Clock {

		volatile Instant agora = AS_0430;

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
		BancoComOSeed.registrar(registro, BANCO);
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	ConferenciaDePrazos conferencia;

	@Autowired
	RelogioAjustavel relogio;

	private final Map<String, ClienteDaApi> sessoes = new HashMap<>();

	@BeforeEach
	void semPrazos() throws SQLException {
		relogio.agora = AS_0430;
		executar("delete from movia.pendencia");
		executar("delete from movia.conferencia_de_prazos");
	}

	// --- A conferência ---

	@Test
	void ca1_primeiraConferencia_dezPrazosAbertosSemPessoa_comOSistemaNoHistorico_ca14UmaEntradaCada() throws Exception {
		conferencia.conferirTodas(ConferenciaDePrazos.Inicio.AGENDADA);

		List<Map<String, Object>> prazos = linhas("""
				select p.categoria, coalesce(td.nome, pp.item) as fonte, coalesce(ve.prefixo, mo.nome) as alvo,
				       p.responsavel_papel, p.responsavel_id, p.prazo, p.impede_rodar, p.status, p.origem,
				       p.avisada_por, p.avisada_em, p.id
				  from movia.pendencia p
				  left join movia.documento d on d.id = p.documento_id
				  left join movia.tipo_documento td on td.id = d.tipo_id
				  left join movia.plano_preventivo pp on pp.id = p.plano_preventivo_id
				  left join movia.veiculo ve on ve.id = p.veiculo_id
				  left join movia.motorista mo on mo.id = p.motorista_id
				 where p.tipo = 'prazo'""");
		assertThat(prazos).extracting(p -> p.get("fonte") + " | " + p.get("alvo") + " | " + p.get("categoria") + " | "
				+ p.get("responsavel_papel"))
			.containsExactlyInAnyOrder("Licença de fretamento | 1011 | documento | administrativo",
					"Exame toxicológico | Rogério Campos | documento | administrativo",
					"Seguro APP/RC | 1003 | documento | administrativo",
					"CNH | Sabrina Silva | documento | administrativo",
					"Aferição do cronotacógrafo | 1006 | documento | administrativo",
					"CRLV | 1014 | documento | administrativo",
					"Curso de transporte coletivo | Thiago Santos | documento | administrativo",
					"Alinhamento e balanceamento | 1003 | preventiva | manutencao",
					"Revisão de freios | 1015 | preventiva | manutencao",
					"Troca de óleo do motor e filtros | 1005 | preventiva | manutencao");
		assertThat(prazos).allSatisfy(p -> {
			assertThat(p).containsEntry("status", "aberta")
				.containsEntry("origem", "regra")
				.containsEntry("responsavel_id", null)
				.containsEntry("prazo", null)
				.containsEntry("impede_rodar", false)
				.containsEntry("avisada_por", null);
			assertThat(((java.sql.Timestamp) p.get("avisada_em")).toInstant()).isEqualTo(AS_0430);
		});
		// CA-14: exatamente uma entrada de abertura por pendência, com o autor "Sistema" e a tarefa.
		for (Map<String, Object> p : prazos) {
			List<Map<String, Object>> historico = linhas("select autor_nome, detalhe->>'tarefa' as tarefa, operacao"
					+ " from movia.historico where entidade = 'pendencia' and registro_id = '" + p.get("id") + "'");
			assertThat(historico).singleElement()
				.satisfies(h -> assertThat(h).containsEntry("autor_nome", "Sistema")
					.containsEntry("tarefa", "Conferência de prazos")
					.containsEntry("operacao", "criacao"));
		}
		assertThat(registros()).containsExactly("agendada concluida 10/0/0");
	}

	@Test
	void ca2_idempotente_mesmosIdsSemHistoricoNovo_noDia16OSeguroContinua_eOBancoRecusaASegundaAberta()
			throws Exception {
		conferir();
		Map<String, Object> antes = abertasPorFonte();
		long historicoAntes = contarHistorico();

		relogio.agora = brasilia(2026, 10, 6, 5, 30);
		conferencia.conferir(hml(), ConferenciaDePrazos.Inicio.REPETICAO, null);
		assertThat(abertasPorFonte()).isEqualTo(antes);
		assertThat(contarHistorico()).isEqualTo(historicoAntes);
		assertThat(registros()).containsExactly("agendada concluida 10/0/0", "repeticao concluida 0/0/10");

		String seguro = idDoPrazo("Seguro APP/RC");
		relogio.agora = brasilia(2026, 10, 16, 4, 30);
		conferir();
		assertThat(idDoPrazo("Seguro APP/RC")).isEqualTo(seguro);
		assertThat(contarHistoricoDe(seguro)).isEqualTo(1);
		relogio.agora = brasilia(2026, 10, 16, 6, 40);
		String alertas = ler(DIRETOR, "/api/alertas");
		List<Map<String, Object>> foraDoPlanejamento = JsonPath.read(alertas,
				"$.alertas[?(@.severidade != 'planejamento' && @.categoria != 'problema')]");
		assertThat(foraDoPlanejamento).isNotEmpty()
			.allSatisfy(a -> assertThat(a.get("acompanhamento")).as((String) a.get("texto")).isNotNull());
		assertThat(Long.parseLong(umValor(
				"select count(*) from movia.pendencia where tipo = 'prazo' and status in ('aberta', 'em_andamento')")))
			.isEqualTo(foraDoPlanejamento.size());
		assertThat(JsonPath.<List<String>>read(alertas, "$.alertas[?(@.texto == 'Seguro APP/RC — ônibus 1003')].severidade"))
			.containsExactly("vencido");

		// Duas conferências da HML ao mesmo tempo: continuam 10.
		executar("delete from movia.pendencia");
		relogio.agora = AS_0430;
		CompletableFuture<ConferenciaDePrazos.Resultado> uma = CompletableFuture
			.supplyAsync(() -> conferencia.conferir(hml(), ConferenciaDePrazos.Inicio.AGENDADA, null));
		CompletableFuture<ConferenciaDePrazos.Resultado> outra = CompletableFuture
			.supplyAsync(() -> conferencia.conferir(hml(), ConferenciaDePrazos.Inicio.AGENDADA, null));
		assertThat(uma.join().concluida()).isTrue();
		assertThat(outra.join().concluida()).isTrue();
		assertThat(contarPrazosAbertos()).isEqualTo(10);

		// Uma segunda pendência aberta para o mesmo documento é recusada pelo banco (RN-8).
		assertThatThrownBy(() -> executar("""
				insert into movia.pendencia (id, empresa_id, tipo, origem, categoria, veiculo_id, impede_rodar,
				    responsavel_papel, status, avisada_em, documento_id)
				select gen_random_uuid(), empresa_id, 'prazo', 'regra', 'documento', veiculo_id, false, 'administrativo',
				       'aberta', now(), documento_id
				  from movia.pendencia where id = '%s'""".formatted(idDoPrazo("Seguro APP/RC"))))
			.hasMessageContaining("pendencia_prazo_documento_uk");
	}

	@Test
	@Order(Integer.MAX_VALUE)
	void ca4_preventivaFeita_oPainelAvisaAntes_eAConferenciaResolveComAProximaEmKm() throws Exception {
		conferir();
		String freios = idDoPrazo("Revisão de freios");
		relogio.agora = AS_0640;

		MockHttpServletResponse concluida = postar(EDSON, "/api/manutencao/os/" + idDaOs("OS-0238") + "/concluir",
				"{\"de\": \"em_execucao\", \"custoPecas\": 1840.00, \"custoMaoObra\": 600.00, \"km\": 333629}");
		assertThat(concluida.getStatus()).isEqualTo(200);
		assertThat(ler(DIRETOR, "/api/alertas")).doesNotContain("Revisão de freios — micro 1015");
		String situacao = ler(DIRETOR, "/api/pendencias/" + freios + "/situacao");
		assertThat(JsonPath.<Boolean>read(situacao, "$.naJanela")).isFalse();
		assertThat(JsonPath.<String>read(situacao, "$.prazo"))
			.isEqualTo("Em dia agora. Este prazo será encerrado na próxima conferência.");
		assertThat(JsonPath.<String>read(ler(DIRETOR, "/api/pendencias/" + freios), "$.status")).isEqualTo("aberta");

		relogio.agora = brasilia(2026, 10, 6, 7, 30);
		conferencia.conferir(hml(), ConferenciaDePrazos.Inicio.REPETICAO, null);
		String painel = ler(DIRETOR, "/api/pendencias/" + freios);
		assertThat(JsonPath.<String>read(painel, "$.status")).isEqualTo("resolvida");
		assertThat(JsonPath.<String>read(painel, "$.encerramento.texto"))
			.isEqualTo("A preventiva está em dia: próxima em 363.629 km.");
		assertThat(JsonPath.<String>read(painel, "$.encerramento.por")).isEqualTo("Sistema");
		assertThat(registros()).last().isEqualTo("repeticao concluida 0/1/9");
		List<Map<String, Object>> historico = historico(DIRETOR, freios);
		assertThat(alteracoes(historico.getFirst())).containsExactly("status: aberta → resolvida",
				"encerramento: null → A preventiva está em dia: próxima em 363.629 km.");
	}

	@Test
	void ca5_semMensagem_semEfeitoDeProblema_escalaFrotaEInicioIguais() throws Exception {
		long envios = Long.parseLong(umValor("select count(*) from movia.escala_envio"));
		long alteracoesDaEscala = Long.parseLong(umValor("select count(*) from movia.escala_alteracao"));
		relogio.agora = AS_0640;
		Object frotaAntes = JsonPath.read(corpo(sessao(DIRETOR).inicio()), "$.cartoes[*].blocos[?(@.chave == 'frota')]");
		relogio.agora = AS_0430;
		conferir();
		relogio.agora = AS_0640;

		assertThat(Long.parseLong(umValor("select count(*) from movia.escala_envio"))).isEqualTo(envios);
		assertThat(Long.parseLong(umValor("select count(*) from movia.escala_alteracao"))).isEqualTo(alteracoesDaEscala);
		assertThat(JsonPath.<Integer>read(ler(DIRETOR, "/api/escala"), "$.resumo.bloqueantes")).isEqualTo(3);
		String inicio = corpo(sessao(DIRETOR).inicio());
		List<Map<String, Object>> frota = JsonPath.read(inicio, "$.cartoes[*].blocos[?(@.chave == 'frota')]");
		@SuppressWarnings("unchecked")
		Map<String, Object> principal = (Map<String, Object>) frota.getFirst().get("principal");
		assertThat(principal.get("valor") + " " + principal.get("rotulo")).isEqualTo("15 de 18 prontos");
		assertThat(frota).as("o cartão Frota não muda com a conferência").isEqualTo(frotaAntes);
		List<String> rotas = JsonPath.read(inicio, "$.cartoes[?(@.chave == 'precisa-de-voce')].itens[*].rota");
		List<String> prazos = idsDosPrazos();
		assertThat(rotas).noneMatch(r -> prazos.stream().anyMatch(id -> r.endsWith(id)));
		assertThat(JsonPath.<List<String>>read(inicio, "$.cartoes[?(@.chave == 'precisa-de-voce')].itens[*].rotulo"))
			.noneMatch(r -> r.startsWith("Problema") || r.startsWith("Sistema"));
		assertThat(JsonPath.<List<Object>>read(ler(DIRETOR, "/api/alertas"), "$.alertas[?(@.categoria == 'problema')]"))
			.isEmpty();
		MockHttpServletResponse repetido = chamar(DIRETOR,
				"/api/pendencias/repetido?categoria=ar_condicionado&veiculoId=" + veiculo("1003"));
		assertThat(repetido.getStatus()).isEqualTo(204);
	}

	// --- Alertas e painel ---

	@Test
	void ca6_chipEmAlertas_numerosIguais_patriciaAssume_eODocumentoNovoFicaSemChip() throws Exception {
		conferir();
		relogio.agora = AS_0640;
		String alertas = ler(DIRETOR, "/api/alertas");
		assertThat(resumo(alertas)).containsExactly(4L, 2L, 4L, 0L);
		assertThat(JsonPath.<Integer>read(ler(DIRETOR, "/api/alertas/total"), "$.total")).isEqualTo(10);
		assertThat(JsonPath.<List<String>>read(alertas, "$.alertas[?(@.categoria == 'documento')].acompanhamento.rotulo"))
			.hasSize(7)
			.containsOnly("aberta · Escritório");
		assertThat(JsonPath.<List<String>>read(alertas, "$.alertas[?(@.categoria == 'preventiva')].acompanhamento.rotulo"))
			.hasSize(3)
			.containsOnly("aberta · Oficina");

		String seguro = idDoPrazo("Seguro APP/RC");
		assertThat(postar(PATRICIA, "/api/pendencias/" + seguro + "/assumir", "{\"versao\": 0}").getStatus())
			.isEqualTo(200);
		String depois = ler(DIRETOR, "/api/alertas");
		assertThat(JsonPath.<List<String>>read(depois,
				"$.alertas[?(@.texto == 'Seguro APP/RC — ônibus 1003')].acompanhamento.rotulo"))
			.containsExactly("em andamento · Patrícia Moura");
		assertThat(JsonPath.<List<String>>read(depois,
				"$.alertas[?(@.texto == 'Seguro APP/RC — ônibus 1003')].acompanhamento.pendencia"))
			.containsExactly(seguro);
		assertThat(resumo(depois)).containsExactly(4L, 2L, 4L, 0L);

		// Um documento informado às 09:00, já vencido: aparece em Vencido sem chip até a próxima conferência.
		relogio.agora = brasilia(2026, 10, 6, 9, 0);
		UUID tipo = UUID.randomUUID();
		UUID documento = UUID.randomUUID();
		try {
			executar("""
					insert into movia.tipo_documento (id, empresa_id, nome, dono_tipo, obrigatorio, abertura_registrada, ordem)
					values ('%s', '%s', 'Vistoria municipal', 'veiculo', false, false, 99)""".formatted(tipo, HML));
			executar("""
					insert into movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)
					values ('%s', '%s', 'veiculo', '%s', '%s', '2026-10-01')""".formatted(documento, HML, veiculo("1007"),
					tipo));
			String comNovo = ler(DIRETOR, "/api/alertas");
			List<Map<String, Object>> linha = JsonPath.read(comNovo,
					"$.alertas[?(@.texto == 'Vistoria municipal (opcional) — ônibus 1007')]");
			assertThat(linha).singleElement().satisfies(l -> {
				assertThat(l).containsEntry("severidade", "vencido");
				assertThat(l.get("acompanhamento")).isNull();
			});
		}
		finally {
			executar("delete from movia.documento where id = '" + documento + "'");
			executar("delete from movia.tipo_documento where id = '" + tipo + "'");
		}
	}

	@Test
	void ca7_painelDoPrazo_semAcoesDeProblema_409NaApi_eATrocaNaoVoltaNaConferencia() throws Exception {
		conferir();
		relogio.agora = AS_0640;
		String seguro = idDoPrazo("Seguro APP/RC");

		String painel = ler(DIRETOR, "/api/pendencias/" + seguro);
		assertThat(JsonPath.<String>read(painel, "$.tipo")).isEqualTo("prazo");
		assertThat(JsonPath.<String>read(painel, "$.fonte.titulo")).isEqualTo("Seguro APP/RC — ônibus 1003");
		assertThat(JsonPath.<String>read(painel, "$.status")).isEqualTo("aberta");
		assertThat(JsonPath.<Object>read(painel, "$.avisadaPor")).isNull();
		assertThat(Instant.parse(JsonPath.read(painel, "$.avisadaEm"))).isEqualTo(AS_0430);
		assertThat(JsonPath.<String>read(painel, "$.responsavel.rotulo")).isEqualTo("Escritório");
		assertThat(JsonPath.<Object>read(painel, "$.prazo")).isNull();
		assertThat(JsonPath.<Boolean>read(painel, "$.impedeRodar")).isFalse();
		String situacao = ler(DIRETOR, "/api/pendencias/" + seguro + "/situacao");
		assertThat(JsonPath.<String>read(situacao, "$.severidade")).isEqualTo("critico");
		assertThat(JsonPath.<String>read(situacao, "$.prazo")).isEqualTo("vence em 9 dias");
		assertThat(JsonPath.<String>read(situacao, "$.data")).isEqualTo("2026-10-15");
		List<Map<String, Object>> historico = historico(DIRETOR, seguro);
		assertThat(historico).singleElement().satisfies(h -> {
			assertThat(h).containsEntry("autorNome", "Sistema").containsEntry("tarefa", "Conferência de prazos");
			assertThat(alteracoes(h)).contains("prazoAberto: null → seguro APP/RC vence em 15/10/2026",
					"responsavel: null → Escritório");
		});

		String status = umValor("select versao from movia.pendencia where id = '" + seguro + "'");
		for (String[] chamada : List.of(new String[] { "/resolver", "{\"texto\": \"Renovei\"}" },
				new String[] { "/cancelar", "{\"motivo\": \"Não precisa\"}" })) {
			MockHttpServletResponse r = postar(DIRETOR, "/api/pendencias/" + seguro + chamada[0], chamada[1]);
			assertThat(r.getStatus()).as(chamada[0]).isEqualTo(409);
			assertThat(JsonPath.<String>read(corpo(r), "$.title")).isEqualTo(JA_ENCERRA);
		}
		MockHttpServletResponse solucao = chamar(DIRETOR, "/api/solucao/avisos/" + seguro);
		assertThat(solucao.getStatus()).isEqualTo(409);
		assertThat(JsonPath.<String>read(corpo(solucao), "$.title")).isEqualTo(JA_ENCERRA);
		assertThat(umValor("select versao from movia.pendencia where id = '" + seguro + "'")).isEqualTo(status);

		String edson = idDoUsuario(EDSON);
		MockHttpServletResponse troca = postar(DIRETOR, "/api/pendencias/" + seguro + "/responsavel",
				"{\"versao\": 0, \"papel\": \"manutencao\", \"pessoaId\": \"" + edson + "\"}");
		assertThat(troca.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<String>read(corpo(troca), "$.responsavel.rotulo")).isEqualTo("Oficina · Edson Pires");
		assertThat(alteracoes(historico(DIRETOR, seguro).getFirst())).contains("responsavel: Escritório → Oficina · Edson Pires");

		relogio.agora = brasilia(2026, 10, 6, 8, 30);
		conferencia.conferir(hml(), ConferenciaDePrazos.Inicio.REPETICAO, null);
		assertThat(JsonPath.<String>read(ler(DIRETOR, "/api/pendencias/" + seguro), "$.responsavel.rotulo"))
			.isEqualTo("Oficina · Edson Pires");
	}

	// --- Perfis ---

	@Test
	void ca12_edsonVeOsChipsDosOnibus_assumeOAlinhamento_404NoMotorista_eClienteEMotorista403() throws Exception {
		conferir();
		relogio.agora = AS_0640;
		String alertas = ler(EDSON, "/api/alertas");
		assertThat(JsonPath.<List<Object>>read(alertas, "$.alertas[?(@.acompanhamento != null)]")).hasSize(7);
		assertThat(JsonPath.<List<String>>read(alertas, "$.alertas[?(@.acompanhamento != null)].donoTipo")).containsOnly("veiculo");

		String alinhamento = idDoPrazo("Alinhamento e balanceamento");
		MockHttpServletResponse assumiu = postar(EDSON, "/api/pendencias/" + alinhamento + "/assumir", "{\"versao\": 0}");
		assertThat(assumiu.getStatus()).isEqualTo(200);
		assertThat(JsonPath.<String>read(corpo(assumiu), "$.responsavel.rotulo")).isEqualTo("Oficina · Edson Pires");

		String exame = idDoPrazo("Exame toxicológico");
		assertThat(chamar(EDSON, "/api/pendencias/" + exame).getStatus()).isEqualTo(404);
		assertThat(chamar(EDSON, "/api/pendencias/" + exame + "/situacao").getStatus()).isEqualTo(404);

		String motorista = criarUsuarioNaHml("motorista");
		for (String email : List.of(RENATA, motorista)) {
			for (MockHttpServletResponse r : List.of(chamar(email, "/api/pendencias/" + exame),
					chamar(email, "/api/prazos/conferencia"), postar(email, "/api/prazos/conferencia", "{}"))) {
				assertThat(r.getStatus()).as(email).isEqualTo(403);
				assertThat(r.getContentType()).startsWith("application/problem+json");
			}
		}
	}

	// --- Apoio ---

	private void conferir() {
		conferencia.conferirTodas(ConferenciaDePrazos.Inicio.AGENDADA);
	}

	private static EmpresaResumo hml() {
		return new EmpresaResumo(UUID.fromString(HML), "HML", "Homologação", true);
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
		assertThat(r.getStatus()).as(url).isEqualTo(200);
		return corpo(r);
	}

	private MockHttpServletResponse postar(String email, String url, String corpo) throws Exception {
		return mvc.perform(sessao(email).comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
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

	/** Vencido · Crítico · Atenção · Planejamento, como o resumo da tela conta. */
	private static List<Long> resumo(String corpo) {
		List<String> severidades = JsonPath.read(corpo, "$.alertas[*].severidade");
		return List.of("vencido", "critico", "atencao", "planejamento")
			.stream()
			.map(s -> severidades.stream().filter(s::equals).count())
			.toList();
	}

	private String idDaOs(String numero) throws Exception {
		List<Map<String, Object>> os = JsonPath.read(ler(EDSON, "/api/manutencao/os"), "$");
		return (String) os.stream().filter(o -> numero.equals(o.get("numero"))).findFirst().orElseThrow().get("id");
	}

	/** "conferência concluída 10/0/0": início, resultado e abertas/encerradas/mantidas, da mais antiga à mais nova. */
	private static List<String> registros() throws SQLException {
		return linhas("select inicio, resultado, abertas, encerradas, mantidas from movia.conferencia_de_prazos"
				+ " order by iniciada_em, terminada_em").stream()
			.map(r -> r.get("inicio") + " " + r.get("resultado") + " " + r.get("abertas") + "/" + r.get("encerradas") + "/"
					+ r.get("mantidas"))
			.toList();
	}

	private static Map<String, Object> abertasPorFonte() throws SQLException {
		Map<String, Object> mapa = new HashMap<>();
		linhas("select coalesce(documento_id, plano_preventivo_id) as fonte, id, responsavel_papel from movia.pendencia"
				+ " where tipo = 'prazo' and status in ('aberta', 'em_andamento')")
			.forEach(l -> mapa.put(String.valueOf(l.get("fonte")), l.get("id") + " " + l.get("responsavel_papel")));
		return mapa;
	}

	private static String idDoPrazo(String fonte) throws SQLException {
		return umValor("""
				select p.id from movia.pendencia p
				  left join movia.documento d on d.id = p.documento_id
				  left join movia.tipo_documento td on td.id = d.tipo_id
				  left join movia.plano_preventivo pp on pp.id = p.plano_preventivo_id
				 where p.tipo = 'prazo' and p.status in ('aberta', 'em_andamento')
				   and coalesce(td.nome, pp.item) = '%s'""".formatted(fonte));
	}

	private static List<String> idsDosPrazos() throws SQLException {
		return linhas("select id from movia.pendencia where tipo = 'prazo'").stream()
			.map(l -> String.valueOf(l.get("id")))
			.toList();
	}

	private static long contarPrazosAbertos() throws SQLException {
		return Long.parseLong(umValor(
				"select count(*) from movia.pendencia where tipo = 'prazo' and status in ('aberta', 'em_andamento')"));
	}

	private static long contarHistorico() throws SQLException {
		return Long.parseLong(umValor("select count(*) from movia.historico where entidade = 'pendencia'"));
	}

	private static long contarHistoricoDe(String id) throws SQLException {
		return Long.parseLong(umValor(
				"select count(*) from movia.historico where entidade = 'pendencia' and registro_id = '" + id + "'"));
	}

	private static String veiculo(String prefixo) throws SQLException {
		return umValor("select id from movia.veiculo where prefixo = '" + prefixo + "'");
	}

	private static Instant brasilia(int ano, int mes, int dia, int hora, int minuto) {
		return LocalDateTime.of(ano, mes, dia, hora, minuto).atZone(FUSO).toInstant();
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

	private static String umValor(String sql) throws SQLException {
		List<Map<String, Object>> l = linhas(sql);
		assertThat(l).as(sql).isNotEmpty();
		return String.valueOf(l.getFirst().values().iterator().next());
	}

	private static List<Map<String, Object>> linhas(String sql) throws SQLException {
		try (Connection c = conectar()) {
			c.setAutoCommit(false);
			contexto(c);
			List<Map<String, Object>> linhas = new ArrayList<>();
			try (Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
				while (rs.next()) {
					Map<String, Object> linha = new LinkedHashMap<>();
					for (int i = 1; i <= rs.getMetaData().getColumnCount(); i++) {
						linha.put(rs.getMetaData().getColumnLabel(i), rs.getObject(i));
					}
					linhas.add(linha);
				}
			}
			c.commit();
			return linhas;
		}
	}

	private static String idDoUsuario(String email) throws SQLException {
		try (Connection c = conectar(); PreparedStatement st = c.prepareStatement("select id from movia.usuario where email = ?")) {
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
