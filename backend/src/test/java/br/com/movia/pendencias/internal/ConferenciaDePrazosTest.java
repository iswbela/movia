package br.com.movia.pendencias.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.Operacao;
import br.com.movia.auditoria.RegistroDeHistorico;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.empresas.EmpresaResumo;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * Demanda 017b com empresas criadas no teste: a janela de cada documento (CA-3), a falha numa empresa e o
 * tudo ou nada (CA-8 e CA-14), a conferência atrasada (CA-9), "Conferir agora" (CA-10), o indicador de
 * saúde (CA-11) e o isolamento (CA-13). A falha é forçada na gravação do histórico das pendências da
 * empresa escolhida, que vem depois de gravar a primeira pendência.
 */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
@Import(ConferenciaDePrazosTest.ComRelogio.class)
class ConferenciaDePrazosTest extends TesteIntegrado {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	static final String SENHA = "senha-de-teste-123";
	static final String NAO_CONFERIU = "Não foi possível conferir agora. Tente de novo em alguns minutos.";

	static final class RelogioAjustavel extends Clock {

		volatile Instant agora = brasilia(2026, 10, 6, 4, 30);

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

	/** Uma empresa do teste, com o diretor (e o administrador) já na sessão. */
	record Empresa(UUID id, String codigo, ClienteDaApi diretor, String nomeDoDiretor, UUID onibus, String prefixo) {

		EmpresaResumo resumo() {
			return new EmpresaResumo(id, codigo, "Empresa " + codigo, true);
		}

	}

	@MockitoSpyBean
	RegistroDeHistorico registro;

	@Autowired
	MockMvc mvc;

	@Autowired
	ConferenciaDePrazos conferencia;

	@Autowired
	AgendaDaConferencia agenda;

	@Autowired
	SaudeDaConferencia saude;

	@Autowired
	RelogioAjustavel relogio;

	/** A empresa em que a gravação do histórico falha; nula: nenhuma. */
	private final AtomicReference<UUID> falharEm = new AtomicReference<>();
	/** Quanto cada gravação do histórico espera antes de gravar (para os pedidos simultâneos). */
	private volatile long espera;

	@BeforeEach
	void historicoQueFalhaNaEmpresaEscolhida() throws Throwable {
		falharEm.set(null);
		espera = 0;
		doAnswer(inv -> {
			UUID atual = EmpresaContexto.atual().orElse(null);
			if (atual != null && atual.equals(falharEm.get())) {
				throw new IllegalStateException("falha forçada no histórico");
			}
			if (espera > 0) {
				Thread.sleep(espera);
			}
			return inv.callRealMethod();
		}).when(registro).registrar(eq("pendencia"), any(UUID.class), any(Operacao.class), anyList(), anyMap(), any());
	}

	// --- Entra e sai da janela (CA-3) ---

	@Test
	void ca3_soOSeguroNaJanela_renovadoResolve_faixa31AbreOCrlv_eDesativarCancela_ca14ComOEncerramento()
			throws Exception {
		relogio.agora = brasilia(2026, 10, 6, 4, 30);
		Empresa b = empresa("7101");
		UUID seguro = documento(b, "Seguro APP/RC", LocalDate.of(2026, 11, 5));
		documento(b, "CRLV", LocalDate.of(2026, 11, 6));

		conferencia.conferir(b.resumo(), ConferenciaDePrazos.Inicio.AGENDADA, null);
		List<Map<String, Object>> abertas = linhas(b, "select id, documento_id from movia.pendencia where status = 'aberta'");
		assertThat(abertas).singleElement().satisfies(p -> assertThat(p.get("documento_id")).isEqualTo(seguro));
		String idDoSeguro = String.valueOf(abertas.getFirst().get("id"));

		ClienteDaApi admin = entrarComo(b, "administrador");
		MockHttpServletResponse renovado = mvc.perform(multipart("/api/onibus/" + b.onibus() + "/documentos")
			.param("tipoId", DocumentosDeTeste.idDoTipo(b.id(), "veiculo", "Seguro APP/RC").toString())
			.param("documentoAtual", seguro.toString())
			.param("validade", "2027-11-05")
			.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, admin.cookieDaSessao()))
			.with(csrf())).andReturn().getResponse();
		assertThat(renovado.getStatus()).as(renovado.getContentAsString()).isEqualTo(200);

		relogio.agora = brasilia(2026, 10, 6, 5, 30);
		conferencia.conferir(b.resumo(), ConferenciaDePrazos.Inicio.REPETICAO, null);
		String painel = ler(b.diretor(), "/api/pendencias/" + idDoSeguro);
		assertThat(JsonPath.<String>read(painel, "$.status")).isEqualTo("resolvida");
		assertThat(JsonPath.<String>read(painel, "$.encerramento.texto"))
			.isEqualTo("Documento renovado: nova validade 05/11/2027.");
		List<Map<String, Object>> historico = JsonPath.read(ler(b.diretor(), "/api/pendencias/" + idDoSeguro + "/historico"),
				"$.itens[*]");
		assertThat(historico).hasSize(2);
		assertThat(alteracoes(historico.getFirst())).containsExactly("status: aberta → resolvida",
				"encerramento: null → Documento renovado: nova validade 05/11/2027.");
		assertThat(historico.getFirst()).containsEntry("autorNome", "Sistema");

		DocumentosDeTeste.definirFaixas(b.id(), 15, 31);
		conferencia.conferir(b.resumo(), ConferenciaDePrazos.Inicio.REPETICAO, null);
		List<Map<String, Object>> crlv = linhas(b, """
				select p.id from movia.pendencia p join movia.documento d on d.id = p.documento_id
				  join movia.tipo_documento t on t.id = d.tipo_id
				 where p.status = 'aberta' and t.nome = 'CRLV'""");
		assertThat(crlv).hasSize(1);

		MockHttpServletResponse desativado = mvc.perform(admin.comSessao(post("/api/onibus/" + b.onibus() + "/desativar"))
			.with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"motivo\": \"vendido\"}")).andReturn().getResponse();
		assertThat(desativado.getStatus()).as(desativado.getContentAsString()).isEqualTo(200);
		conferencia.conferir(b.resumo(), ConferenciaDePrazos.Inicio.REPETICAO, null);
		List<Map<String, Object>> cancelada = linhas(b,
				"select status, encerramento from movia.pendencia where id = '" + crlv.getFirst().get("id") + "'");
		assertThat(cancelada.getFirst()).containsEntry("status", "cancelada")
			.containsEntry("encerramento", "Ônibus " + b.prefixo() + " desativado.");
	}

	/**
	 * CA-3 com as faixas e os limites configuráveis da 035: a conferência usa o mesmo cálculo de Alertas, então o
	 * que o administrador grava em Configurações vale na próxima conferência, para documento e para preventiva.
	 */
	@Test
	void ca3_asFaixasEOsLimitesDeConfiguracoes035ValemNaProximaConferencia() throws Exception {
		relogio.agora = brasilia(2026, 10, 6, 4, 30);
		Empresa c = empresa("7151");
		UUID seguro = documento(c, "Seguro APP/RC", LocalDate.of(2026, 11, 15));
		UUID freios = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(c.id(), """
				insert into movia.plano_preventivo (id, empresa_id, veiculo_id, item, intervalo_km, ultimo_km)
				values (?, ?, ?, 'Revisão de freios', 10000, 3500)""", freios, c.id(), c.onibus());

		conferencia.conferir(c.resumo(), ConferenciaDePrazos.Inicio.AGENDADA, null);
		assertThat(contar(c, "select count(*) from movia.pendencia")).as("seguro a 40 dias e faltam 1.500 km: em dia")
			.isZero();

		ClienteDaApi admin = entrarComo(c, "administrador");
		String configuracoes = ler(admin, "/api/configuracoes");
		int versaoDosPrazos = JsonPath.read(configuracoes, "$.prazos.versao");
		int versaoDaPreventiva = JsonPath.read(configuracoes, "$.preventiva.versao");
		MockHttpServletResponse prazos = mvc.perform(admin.comSessao(put("/api/configuracoes/prazos"))
			.with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"criticoDias\": 15, \"atencaoDias\": 45, \"versao\": " + versaoDosPrazos + "}"))
			.andReturn()
			.getResponse();
		assertThat(prazos.getStatus()).as(prazos.getContentAsString()).isEqualTo(200);
		MockHttpServletResponse preventiva = mvc.perform(admin.comSessao(put("/api/configuracoes/preventiva"))
			.with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"km\": 2000, \"dias\": 15, \"versao\": " + versaoDaPreventiva + "}"))
			.andReturn()
			.getResponse();
		assertThat(preventiva.getStatus()).as(preventiva.getContentAsString()).isEqualTo(200);

		relogio.agora = brasilia(2026, 10, 6, 5, 30);
		conferencia.conferir(c.resumo(), ConferenciaDePrazos.Inicio.REPETICAO, null);
		List<Map<String, Object>> abertas = linhas(c,
				"select documento_id, plano_preventivo_id from movia.pendencia where status = 'aberta'");
		assertThat(abertas).hasSize(2);
		assertThat(abertas).anySatisfy(p -> assertThat(p.get("documento_id")).isEqualTo(seguro));
		assertThat(abertas).anySatisfy(p -> assertThat(p.get("plano_preventivo_id")).isEqualTo(freios));
	}

	/**
	 * 050d, CA-9: o cliente inativado (a mesma marca que a Plataforma grava) fica fora da conferência das empresas
	 * ativas: nada é gerado para ele, mesmo com documento vencido; o ativo é conferido.
	 */
	@Test
	void ca9_050d_clienteInativoFicaForaDaConferencia() throws Exception {
		relogio.agora = brasilia(2026, 10, 6, 4, 30);
		Empresa ativa = empresaComVencidos("7301");
		Empresa inativa = empresaComVencidos("7302");
		executarNoContexto(inativa, "update movia.empresa set ativa = false where id = '" + inativa.id() + "'");

		conferencia.conferirTodas(ConferenciaDePrazos.Inicio.AGENDADA);

		assertThat(registros(inativa)).isEmpty();
		assertThat(contar(inativa, "select count(*) from movia.pendencia")).isZero();
		assertThat(registros(ativa)).containsExactly("agendada concluida 2/0/0 null");
	}

	// --- Falha (CA-8, CA-14) e atrasada (CA-9) ---

	@Test
	void ca8_ca14_falhaEmADesfazTudoERegistra_BConclui_avisoEItemSoEmA_eARepeticaoCorrige(CapturedOutput saida)
			throws Exception {
		relogio.agora = brasilia(2026, 10, 6, 4, 30);
		Empresa a = empresaComVencidos("7201");
		Empresa b = empresaComVencidos("7202");
		falharEm.set(a.id());

		conferencia.conferirTodas(ConferenciaDePrazos.Inicio.AGENDADA);

		assertThat(contar(a, "select count(*) from movia.pendencia")).isZero();
		assertThat(contar(a, "select count(*) from movia.historico where entidade = 'pendencia'")).isZero();
		assertThat(registros(a)).containsExactly("agendada falhou 0/0/0 Erro ao conferir: IllegalStateException");
		assertThat(saida.getAll()).contains("Conferência de prazos falhou na empresa " + a.id() + " (" + a.codigo() + ")");
		assertThat(registros(b)).containsExactly("agendada concluida 2/0/0 null");
		assertThat(contar(b, "select count(*) from movia.pendencia where status = 'aberta'")).isEqualTo(2);

		relogio.agora = brasilia(2026, 10, 6, 6, 40);
		String deA = ler(a.diretor(), "/api/prazos/conferencia");
		assertThat(JsonPath.<String>read(deA, "$.situacao")).isEqualTo("falhou");
		assertThat(JsonPath.<Boolean>read(deA, "$.podeConferir")).isTrue();
		assertThat(JsonPath.<Object>read(deA, "$.ultimaConcluida")).isNull();
		assertThat(itemDoSistema(a.diretor())).singleElement().satisfies(i -> assertThat(i)
			.containsEntry("severidade", "ATENCAO")
			.containsEntry("texto", "A conferência de prazos de hoje não terminou. Os responsáveis podem estar desatualizados.")
			.containsEntry("resumo", "conferência de prazos não terminou")
			.containsEntry("acao", "Ver alertas")
			.containsEntry("rota", "/alertas"));
		assertThat(JsonPath.<String>read(ler(b.diretor(), "/api/prazos/conferencia"), "$.situacao")).isEqualTo("em_dia");
		assertThat(itemDoSistema(b.diretor())).isEmpty();

		falharEm.set(null);
		relogio.agora = brasilia(2026, 10, 6, 7, 30);
		conferencia.conferirTodas(ConferenciaDePrazos.Inicio.REPETICAO);
		assertThat(registros(a)).last().isEqualTo("repeticao concluida 2/0/0 null");
		assertThat(registros(b)).hasSize(1);
		String depois = ler(a.diretor(), "/api/prazos/conferencia");
		assertThat(JsonPath.<String>read(depois, "$.situacao")).isEqualTo("em_dia");
		assertThat(Instant.parse(JsonPath.read(depois, "$.concluidaHoje"))).isEqualTo(relogio.agora);
		assertThat(itemDoSistema(a.diretor())).isEmpty();
	}

	@Test
	void ca9_semConferencia_aguardandoAs0500_logAs0600_atrasadaAs0610_eARepeticaoDas0630Resolve(CapturedOutput saida)
			throws Exception {
		Empresa c = empresaComVencidos("7301");
		relogio.agora = brasilia(2026, 10, 6, 5, 0);
		assertThat(JsonPath.<String>read(ler(c.diretor(), "/api/prazos/conferencia"), "$.situacao")).isEqualTo("aguardando");
		assertThat(itemDoSistema(c.diretor())).isEmpty();

		relogio.agora = brasilia(2026, 10, 6, 6, 0);
		assertThat(agenda.alertarAtrasadas()).contains(c.codigo());
		assertThat(saida.getAll()).containsPattern("Conferência de prazos atrasada ou com falha em \\d+ empresa\\(s\\) ativa\\(s\\): .*"
				+ c.codigo());

		relogio.agora = brasilia(2026, 10, 6, 6, 10);
		assertThat(JsonPath.<String>read(ler(c.diretor(), "/api/prazos/conferencia"), "$.situacao")).isEqualTo("atrasada");
		assertThat(itemDoSistema(c.diretor())).hasSize(1);
		// O item ordena pelas 06:00, quando a conferência passou a contar como atrasada.
		assertThat(EmpresaContexto.executarComo(c.id(), () -> conferencia.situacao()).desde())
			.isEqualTo(brasilia(2026, 10, 6, 6, 0));

		relogio.agora = brasilia(2026, 10, 6, 6, 30);
		conferencia.conferirTodas(ConferenciaDePrazos.Inicio.REPETICAO);
		assertThat(JsonPath.<String>read(ler(c.diretor(), "/api/prazos/conferencia"), "$.situacao")).isEqualTo("em_dia");
		assertThat(itemDoSistema(c.diretor())).isEmpty();
	}

	// --- Conferir agora (CA-10) ---

	@Test
	void ca10_conferirAgoraSoNaEmpresa_comQuemPediu_doisCliquesUmaConferencia_outrosPerfis403_eAFalha()
			throws Exception {
		relogio.agora = brasilia(2026, 10, 6, 4, 30);
		Empresa a = empresaComVencidos("7401");
		Empresa outra = empresaComVencidos("7402");
		falharEm.set(a.id());
		conferencia.conferir(a.resumo(), ConferenciaDePrazos.Inicio.AGENDADA, null);
		falharEm.set(null);

		relogio.agora = brasilia(2026, 10, 6, 6, 40);
		espera = 400;
		CompletableFuture<MockHttpServletResponse> um = CompletableFuture.supplyAsync(() -> conferirAgora(a.diretor()));
		CompletableFuture<MockHttpServletResponse> dois = CompletableFuture.supplyAsync(() -> conferirAgora(a.diretor()));
		for (MockHttpServletResponse r : List.of(um.join(), dois.join())) {
			assertThat(r.getStatus()).isEqualTo(200);
			assertThat(JsonPath.<String>read(corpo(r), "$.mensagem")).isEqualTo("Prazos conferidos: 2 abertos, 0 encerrados.");
		}
		espera = 0;
		List<Map<String, Object>> pedidas = linhas(a,
				"select pedida_por_nome, resultado from movia.conferencia_de_prazos where inicio = 'pedida'");
		assertThat(pedidas).singleElement()
			.satisfies(p -> assertThat(p).containsEntry("pedida_por_nome", a.nomeDoDiretor())
				.containsEntry("resultado", "concluida"));
		assertThat(registros(outra)).isEmpty();
		assertThat(linhas(a, "select distinct autor_nome, detalhe->>'tarefa' as tarefa from movia.historico"
				+ " where entidade = 'pendencia'")).singleElement()
			.satisfies(h -> assertThat(h).containsEntry("autor_nome", "Sistema")
				.containsEntry("tarefa", "Conferência de prazos"));

		for (String perfil : List.of("administrativo", "trafego", "manutencao")) {
			ClienteDaApi api = entrarComo(a, perfil);
			String situacao = ler(api, "/api/prazos/conferencia");
			assertThat(JsonPath.<Boolean>read(situacao, "$.podeConferir")).as(perfil).isFalse();
			MockHttpServletResponse r = conferirAgora(api);
			assertThat(r.getStatus()).as(perfil).isEqualTo(403);
			assertThat(r.getContentType()).startsWith("application/problem+json");
		}
		assertThat(JsonPath.<Boolean>read(ler(entrarComo(a, "administrador"), "/api/prazos/conferencia"), "$.podeConferir"))
			.isTrue();

		// A conferência pedida que falha.
		executarNoContexto(a, "delete from movia.pendencia");
		falharEm.set(a.id());
		MockHttpServletResponse falhou = conferirAgora(a.diretor());
		assertThat(falhou.getStatus()).isEqualTo(503);
		assertThat(JsonPath.<String>read(corpo(falhou), "$.title")).isEqualTo(NAO_CONFERIU);
		assertThat(registros(a)).last().asString().startsWith("pedida falhou");
	}

	// --- Equipe Movia (CA-11) ---

	@Test
	void ca11_indicadorDeSaude_umaEmpresaSemConferencia_semNome_eAAplicacaoContinuaUp() throws Exception {
		relogio.agora = brasilia(2026, 10, 7, 4, 30);
		Empresa a = empresaComVencidos("7501");
		empresaComVencidos("7502");
		falharEm.set(a.id());
		conferencia.conferirTodas(ConferenciaDePrazos.Inicio.AGENDADA);

		relogio.agora = brasilia(2026, 10, 7, 6, 40);
		saude.lerAgora();
		MockHttpServletResponse prazos = mvc.perform(get("/actuator/health/prazos")).andReturn().getResponse();
		assertThat(prazos.getStatus()).isEqualTo(200);
		String corpo = corpo(prazos);
		assertThat(JsonPath.<Integer>read(corpo,
				"$.components.conferenciaDePrazos.details.empresasAtivasSemConferenciaConcluidaHoje")).isEqualTo(1);
		assertThat(JsonPath.<String>read(corpo, "$.status")).isEqualTo("UP");
		assertThat(corpo).doesNotContain(a.codigo()).doesNotContain("Empresa de teste");
		MockHttpServletResponse geral = mvc.perform(get("/actuator/health")).andReturn().getResponse();
		assertThat(geral.getStatus()).isEqualTo(200);
		assertThat(corpo(geral)).contains("UP");
	}

	// --- Isolamento (CA-13) ---

	@Test
	void ca13_cadaEmpresaSoAsSuas_conferirAgoraSoEmB_situacaoDeB_404NoPainelDeA_eOBancoRecusaFonteDeA()
			throws Exception {
		relogio.agora = brasilia(2026, 10, 6, 4, 30);
		Empresa a = empresaComVencidos("7601");
		Empresa b = empresaComVencidos("7602");
		falharEm.set(a.id());
		conferencia.conferir(a.resumo(), ConferenciaDePrazos.Inicio.AGENDADA, null);
		falharEm.set(null);
		conferencia.conferir(a.resumo(), ConferenciaDePrazos.Inicio.REPETICAO, null);
		conferencia.conferir(b.resumo(), ConferenciaDePrazos.Inicio.AGENDADA, null);

		for (Empresa e : List.of(a, b)) {
			assertThat(contar(e, """
					select count(*) from movia.pendencia p
					  join movia.veiculo ve on ve.id = p.veiculo_id and ve.empresa_id = p.empresa_id
					  left join movia.documento d on d.id = p.documento_id and d.empresa_id = p.empresa_id
					  left join movia.plano_preventivo pp on pp.id = p.plano_preventivo_id and pp.empresa_id = p.empresa_id
					 where ve.id = '%s' and (d.id is not null or pp.id is not null)""".formatted(e.onibus())))
				.as(e.codigo())
				.isEqualTo(2);
			assertThat(contar(e, "select count(*) from movia.pendencia")).isEqualTo(2);
		}

		relogio.agora = brasilia(2026, 10, 6, 6, 40);
		assertThat(conferirAgora(b.diretor()).getStatus()).isEqualTo(200);
		assertThat(registros(b)).last().asString().startsWith("pedida concluida");
		assertThat(registros(a)).noneMatch(r -> r.startsWith("pedida"));
		String situacaoDeB = ler(b.diretor(), "/api/prazos/conferencia");
		assertThat(JsonPath.<String>read(situacaoDeB, "$.situacao")).isEqualTo("em_dia");
		assertThat(Instant.parse(JsonPath.read(situacaoDeB, "$.concluidaHoje"))).isEqualTo(relogio.agora);

		String deA = String.valueOf(linhas(a, "select id from movia.pendencia limit 1").getFirst().get("id"));
		assertThat(mvc.perform(b.diretor().comSessao(get("/api/pendencias/" + deA))).andReturn().getResponse().getStatus())
			.isEqualTo(404);
		assertThat(mvc.perform(b.diretor().comSessao(get("/api/pendencias/" + deA + "/situacao"))).andReturn().getResponse()
			.getStatus()).isEqualTo(404);
		String alertasDeB = ler(b.diretor(), "/api/alertas");
		assertThat(JsonPath.<List<String>>read(alertasDeB, "$.alertas[?(@.acompanhamento != null)].acompanhamento.pendencia"))
			.hasSize(2)
			.doesNotContain(deA);

		UUID documentoDeA = (UUID) linhas(a, "select documento_id from movia.pendencia where documento_id is not null")
			.getFirst()
			.get("documento_id");
		assertThatThrownBy(() -> executarNoContexto(b, """
				insert into movia.pendencia (id, empresa_id, tipo, origem, categoria, veiculo_id, impede_rodar,
				    responsavel_papel, status, avisada_em, documento_id)
				values (gen_random_uuid(), '%s', 'prazo', 'regra', 'documento', '%s', false, 'administrativo', 'aberta',
				        now(), '%s')""".formatted(b.id(), b.onibus(), documentoDeA)))
			.hasStackTraceContaining("pendencia_documento_fk");
	}

	// --- Apoio ---

	/** Uma empresa ativa com o catálogo padrão (faixas 15/30), um ônibus e o diretor na sessão. */
	private Empresa empresa(String prefixo) throws Exception {
		UUID id = BancoComoDono.criarEmpresa(true);
		DocumentosDeTeste.criarCatalogo(id);
		UUID onibus = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(id, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, km_atual,
				    ar_condicionado, acessibilidade, ativo)
				values (?, ?, ?, ?, 'onibus', 'Modelo', 2020, 44, 12000, true, false, true)""", onibus, id, prefixo,
				"PRZ" + prefixo);
		String nome = "Diretor " + prefixo;
		String email = "diretor." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		BancoComoDono.vincular(id, BancoComoDono.criarUsuario(nome, email, SENHA, true), "diretor", true);
		ClienteDaApi diretor = new ClienteDaApi(mvc);
		assertThat(diretor.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return new Empresa(id, BancoComoDono.codigoDa(id), diretor, nome, onibus, prefixo);
	}

	/** Como {@link #empresa(String)}, com um seguro vencido e um item do plano vencido por km no ônibus. */
	private Empresa empresaComVencidos(String prefixo) throws Exception {
		Empresa e = empresa(prefixo);
		documento(e, "Seguro APP/RC", LocalDate.of(2026, 10, 1));
		DocumentosDeTeste.executarNoContexto(e.id(), """
				insert into movia.plano_preventivo (id, empresa_id, veiculo_id, item, intervalo_km, ultimo_km)
				values (?, ?, ?, 'Revisão de freios', 10000, 1000)""", UUID.randomUUID(), e.id(), e.onibus());
		return e;
	}

	private static UUID documento(Empresa e, String tipo, LocalDate validade) {
		UUID id = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(e.id(), """
				insert into movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)
				values (?, ?, 'veiculo', ?, ?, ?)""", id, e.id(), e.onibus(), DocumentosDeTeste.idDoTipo(e.id(), "veiculo", tipo),
				validade);
		return id;
	}

	private ClienteDaApi entrarComo(Empresa e, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		BancoComoDono.vincular(e.id(), BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true), perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	private MockHttpServletResponse conferirAgora(ClienteDaApi api) {
		try {
			return mvc.perform(api.comSessao(post("/api/prazos/conferencia")).with(csrf())).andReturn().getResponse();
		}
		catch (Exception erro) {
			throw new IllegalStateException(erro);
		}
	}

	private String ler(ClienteDaApi api, String url) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
		assertThat(r.getStatus()).as(url).isEqualTo(200);
		return corpo(r);
	}

	private List<Map<String, Object>> itemDoSistema(ClienteDaApi api) throws Exception {
		String inicio = corpo(api.inicio());
		return JsonPath.read(inicio, "$.cartoes[?(@.chave == 'precisa-de-voce')].itens[?(@.rotulo == 'Sistema · prazos')]");
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	@SuppressWarnings("unchecked")
	private static List<String> alteracoes(Map<String, Object> entrada) {
		return ((List<Map<String, Object>>) entrada.get("alteracoes")).stream()
			.map(x -> x.get("campo") + ": " + x.get("antes") + " → " + x.get("depois"))
			.toList();
	}

	/** "agendada concluida 2/0/0 null": início, resultado, abertas/encerradas/mantidas e a falha, em ordem. */
	private static List<String> registros(Empresa e) throws SQLException {
		return linhas(e, "select inicio, resultado, abertas, encerradas, mantidas, falha from movia.conferencia_de_prazos"
				+ " order by iniciada_em, terminada_em").stream()
			.map(r -> r.get("inicio") + " " + r.get("resultado") + " " + r.get("abertas") + "/" + r.get("encerradas") + "/"
					+ r.get("mantidas") + " " + r.get("falha"))
			.toList();
	}

	private static long contar(Empresa e, String sql) throws SQLException {
		return ((Number) linhas(e, sql).getFirst().values().iterator().next()).longValue();
	}

	private static void executarNoContexto(Empresa e, String sql) {
		DocumentosDeTeste.executarNoContexto(e.id(), sql);
	}

	/** Lê com o dono do banco, no contexto da empresa (o RLS forçado vale também para ele). */
	private static List<Map<String, Object>> linhas(Empresa e, String sql) throws SQLException {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)")) {
				contexto.setString(1, e.id().toString());
				contexto.execute();
			}
			List<Map<String, Object>> linhas = new ArrayList<>();
			try (PreparedStatement st = c.prepareStatement(sql); ResultSet rs = st.executeQuery()) {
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

	static Instant brasilia(int ano, int mes, int dia, int hora, int minuto) {
		return LocalDateTime.of(ano, mes, dia, hora, minuto).atZone(FUSO).toInstant();
	}

}
