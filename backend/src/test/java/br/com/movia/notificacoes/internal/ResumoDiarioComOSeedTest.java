package br.com.movia.notificacoes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.text.NumberFormat;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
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

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.inicio.ContribuicaoDoInicio;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.CorreioDeTeste;
import br.com.movia.teste.CorreioDeTeste.Recebido;
import br.com.movia.teste.PostgresDeTeste;
import br.com.movia.teste.RelogioDeTeste;

/**
 * Demanda 020 (resumo diário por e-mail e link para o WhatsApp) com a massa da HML (seed do perfil local, com o
 * isolamento ligado), o relógio dos testes em 06/10/2026, 05:00 em São Paulo, e um servidor SMTP em memória que
 * guarda as mensagens ({@link CorreioDeTeste}: nada sai da máquina). Antes de cada teste, as escolhas, as
 * fotografias, os envios, o histórico do resumo e os vínculos criados nos testes são apagados com o papel dono, no
 * contexto de cada empresa.
 */
@SpringBootTest
@AutoConfigureMockMvc
@SuppressWarnings("unchecked")
@Import(ResumoDiarioComOSeedTest.ComRelogio.class)
@ExtendWith(OutputCaptureExtension.class)
class ResumoDiarioComOSeedTest {

	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String EVS = "6f1c2a40-1e55-4a7a-9c1d-000000000003";
	static final String DIRETOR = "diretor.lessa@exemplo.com.br";
	static final String ADMINISTRADORA = "marcela.bastos@exemplo.com.br";
	static final String TRAFEGO = "julio.ramos@exemplo.com.br";
	static final String MANUTENCAO = "edson.pires@exemplo.com.br";
	static final String CLIENTE = "renata.duarte@exemplo.com.br";
	static final String EQUIPE = "equipe.movia@exemplo.com.br";
	static final String SENHA = "Senha-de-teste-020";

	/** Os 7 usuários do seed: os vínculos de outras contas são apagados antes de cada teste. */
	static final String USUARIOS_DO_SEED = """
			('7b3e9d10-5a1c-4c2e-8f00-000000000001', '7b3e9d10-5a1c-4c2e-8f00-000000000002',
			 '7b3e9d10-5a1c-4c2e-8f00-000000000003', '7b3e9d10-5a1c-4c2e-8f00-000000000004',
			 '7b3e9d10-5a1c-4c2e-8f00-000000000005', '7b3e9d10-5a1c-4c2e-8f00-000000000006',
			 '7b3e9d10-5a1c-4c2e-8f00-000000000007')""";

	static final Instant CINCO = RelogioDeTeste.brasilia(2026, 10, 6, 5, 0, 0);
	static final Relogio RELOGIO = new Relogio();
	static final CorreioDeTeste CORREIO = new CorreioDeTeste();
	static final Pattern LINK_PUBLICO = Pattern.compile("http://movia\\.teste/resumo/([A-Za-z0-9_-]{96})");
	static final Pattern WHATSAPP = Pattern.compile("https://wa\\.me/\\?text=([^\\s\"]+)");
	static final AtomicInteger EMPRESAS = new AtomicInteger();

	/** Liga a falha forçada na HML (CA-6): a contribuição de teste lança exceção só na HML. */
	static volatile boolean falharNaHml;

	/** Relógio que o teste ajusta; os módulos pedem a hora no fuso deles ({@code withZone}). */
	static final class Relogio extends Clock {

		volatile Instant agora = CINCO;

		void ajustar(Instant instante) {
			agora = instante;
		}

		@Override
		public ZoneId getZone() {
			return ResumoDiario.FUSO;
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
		Clock relogio() {
			return RELOGIO;
		}

		@Bean
		ContribuicaoDoInicio falhaForcadaNaHml() {
			return pedido -> {
				if (falharNaHml && EmpresaContexto.atual().map(e -> e.toString().equals(HML)).orElse(false)) {
					throw new IllegalStateException("falha forçada na HML (teste do CA-6)");
				}
				return ContribuicaoDoInicio.Contribuicao.VAZIA;
			};
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_resumo_seed");
		CORREIO.registrar(registro);
	}

	@Autowired
	MockMvc mvc;

	@Autowired
	ResumoDiario resumo;

	@Autowired
	CodigoDoLink codigos;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@BeforeEach
	void limpar() throws Exception {
		RELOGIO.ajustar(CINCO);
		falharNaHml = false;
		CORREIO.limpar();
		try (Connection c = dono()) {
			c.setAutoCommit(false);
			List<String> empresas = new ArrayList<>();
			try (ResultSet rs = c.createStatement().executeQuery("select id from movia.listar_empresas()")) {
				while (rs.next()) {
					empresas.add(rs.getString(1));
				}
			}
			for (String empresa : empresas) {
				try (var st = c.createStatement()) {
					st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
					st.execute("delete from movia.resumo_envio");
					st.execute("delete from movia.resumo_fotografia");
					st.execute("delete from movia.resumo_escolha");
					st.execute("delete from movia.historico where entidade = 'resumo_diario'");
					st.execute("delete from movia.vinculo where usuario_id not in " + USUARIOS_DO_SEED);
				}
			}
			c.commit();
		}
	}

	// --- CA-1 ---

	@Test
	void ca1_as0500_saemDoisEmailsDaHml_paraODiretorEAAdministradora_comAssuntoSaudacaoAcoesERodape() {
		resumo.executar(CINCO);

		List<Recebido> recebidos = CORREIO.recebidos();
		assertThat(recebidos).extracting(Recebido::para).containsExactlyInAnyOrder(DIRETOR, ADMINISTRADORA);
		assertThat(recebidos).extracting(Recebido::assunto).containsOnly("Resumo de terça, 06/10 — Homologação");
		Recebido diretor = para(DIRETOR);
		assertThat(diretor.texto()).startsWith("Bom dia, Sr. Lessa!\n\nResumo de terça, 06/10/2026, às 05:00.");
		assertThat(para(ADMINISTRADORA).texto()).startsWith("Bom dia, Marcela Bastos!");
		for (Recebido r : recebidos) {
			assertThat(r.texto()).contains("Abrir o Início: http://movia.teste/inicio", "Ver no navegador: http://movia.teste/resumo/",
					"Compartilhar no WhatsApp: https://wa.me/?text=", "Este link vale até 23:59 de hoje.",
					"Não quer mais receber? No Movia, abra o menu com o seu nome e desligue 'Resumo diário por e-mail'.");
			assertThat(r.html()).contains(">Abrir o Início</a>", ">Ver no navegador</a>", ">Compartilhar no WhatsApp</a>",
					"Este link vale até 23:59 de hoje.", "Bom dia, ");
		}
	}

	// --- CA-2 ---

	@Test
	void ca2_oEmailDoDiretorTemOsMesmosItensENumerosDoInicio_semCartoesDeAgoraNemDiario() throws Exception {
		String inicio = corpo(entrar(DIRETOR).inicio());
		resumo.executar(CINCO);
		String texto = para(DIRETOR).texto();

		assertThat(secao(texto, "Precisa de você agora", "Hoje")).containsExactlyElementsOf(itensDoInicio(inicio));
		assertThat(secao(texto, "Hoje", "Abrir o Início")).containsExactlyElementsOf(hojeDoInicio(inicio));
		assertThat(secao(texto, "Hoje", "Abrir o Início")).extracting(l -> l.substring(2, l.indexOf(':')))
			.containsExactly("Viagens de hoje", "Frota", "Vencimentos");
		assertThat(texto).doesNotContain("Agora na operação", "em viagem", "Diário de hoje", "R$");
	}

	@Test
	void ca2_aManutencaoRecebeOInicioDela_semItemDeMotorista() throws Exception {
		ClienteDaApi edson = entrar(MANUTENCAO);
		assertThat(escolha(edson, "{\"ligado\": true}").getStatus()).isEqualTo(200);
		String inicio = corpo(edson.inicio());

		resumo.executar(CINCO);
		String texto = para(MANUTENCAO).texto();

		assertThat(secao(texto, "Precisa de você agora", "Hoje")).containsExactlyElementsOf(itensDoInicio(inicio));
		assertThat(secao(texto, "Hoje", "Abrir o Início")).containsExactlyElementsOf(hojeDoInicio(inicio));
		assertThat(texto).contains("Ônibus 1011 está parado").doesNotContain("não pode dirigir", "Rogério", "Motoristas:");
	}

	// --- CA-3 ---

	@Test
	void ca3_oExameToxicologicoViraDocumentoObrigatorio_noEmailNoWhatsappENaPagina() throws Exception {
		resumo.executar(CINCO);
		Recebido diretor = para(DIRETOR);
		String whatsapp = textoDoWhatsapp(diretor);
		String pagina = corpo(publico(codigo(diretor)));
		String rogerio = "Rogério Campos não pode dirigir: documento obrigatório venceu em 05/10/2026.";

		assertThat(diretor.texto()).contains(rogerio, "licença de fretamento");
		assertThat(diretor.html()).contains(rogerio);
		assertThat(pagina).contains(rogerio, "licença de fretamento");
		for (String fora : List.of(diretor.texto(), diretor.html(), whatsapp, pagina)) {
			assertThat(fora.toLowerCase(Locale.ROOT)).doesNotContain("toxicológico", "toxicol");
		}
		// Na tela do Início, o tipo continua com o nome.
		assertThat(corpo(entrar(DIRETOR).inicio())).contains("exame toxicológico venceu em 05/10/2026");
	}

	// --- CA-4 ---

	@Test
	void ca4_trafegoLigaParaSi_comAvisoNoHistorico_eODiretorDesliga() throws Exception {
		ClienteDaApi julio = entrar(TRAFEGO);
		assertThat(corpo(mvc.perform(julio.comSessao(get("/api/resumo-diario/escolha"))).andReturn().getResponse()))
			.isEqualTo("{\"ligado\":false,\"disponivel\":true}");
		String idDoDiretor = umValor(HML, "select v.usuario_id from movia.vinculo v join movia.vinculo_perfil vp on vp.vinculo_id = v.id "
				+ "join movia.perfil p on p.id = vp.perfil_id where p.codigo = 'diretor'");

		// Um id de outra pessoa no corpo é ignorado: só a escolha da sessão muda.
		MockHttpServletResponse ligou = escolha(julio, "{\"ligado\": true, \"usuarioId\": \"" + idDoDiretor + "\"}");
		assertThat(corpo(ligou)).isEqualTo("{\"ligado\":true,\"disponivel\":true}");
		String idDoJulio = umValor(HML, "select usuario_id from movia.resumo_escolha");
		assertThat(idDoJulio).isNotEqualTo(idDoDiretor);
		assertThat(valores(HML, "select autor_nome || '|' || operacao || '|' || (alteracoes -> 0 ->> 'campo') || '|'"
				+ " || (alteracoes -> 0 ->> 'antes') || '|' || (alteracoes -> 0 ->> 'depois') || '|' || ocorrido_em"
				+ " from movia.historico where entidade = 'resumo_diario' and registro_id = '" + idDoJulio + "'"))
			.singleElement()
			.asString()
			.startsWith("Júlio Ramos|alteracao|Resumo diário por e-mail|desligado|ligado|");

		ClienteDaApi diretor = entrar(DIRETOR);
		assertThat(corpo(escolha(diretor, "{\"ligado\": false}"))).isEqualTo("{\"ligado\":false,\"disponivel\":true}");

		resumo.executar(CINCO);
		assertThat(CORREIO.recebidos()).extracting(Recebido::para)
			.containsExactlyInAnyOrder(ADMINISTRADORA, TRAFEGO);
	}

	@Test
	void ca4_quemTemDuasEmpresasEDesligaNaHml_continuaRecebendoODaEvs() throws Exception {
		String email = "duas.empresas.020@exemplo.com.br";
		UUID pessoa = criarUsuario("Pessoa de Duas Empresas", email);
		vincular(HML, pessoa, "diretor", true);
		vincular(EVS, pessoa, "diretor", true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		assertThat(api.escolher(UUID.fromString(HML)).getStatus()).isEqualTo(200);
		assertThat(escolha(api, "{\"ligado\": false}").getStatus()).isEqualTo(200);

		resumo.executar(CINCO);

		assertThat(CORREIO.recebidos()).filteredOn(r -> r.para().equals(email))
			.extracting(Recebido::assunto)
			.containsExactly("Resumo de terça, 06/10 — Expresso Vale Sereno");
	}

	// --- CA-5 ---

	@Test
	void ca5_clienteMotoristaAdminDoSistemaVinculoInativoEEmpresaInativa_naoRecebem() throws Exception {
		UUID motorista = criarUsuario("Motorista com Conta 020", "motorista.020@exemplo.com.br");
		vincular(HML, motorista, "motorista", true);
		UUID inativo = criarUsuario("Diretor Inativo 020", "inativo.020@exemplo.com.br");
		vincular(HML, inativo, "diretor", false);
		UUID empresaInativa = criarEmpresa("Viação Inativa 020", false);
		UUID daInativa = criarUsuario("Diretor da Inativa 020", "diretor.inativa.020@exemplo.com.br");
		vincular(empresaInativa.toString(), daInativa, "diretor", true);

		resumo.executar(CINCO);

		assertThat(CORREIO.recebidos()).extracting(Recebido::para).containsExactlyInAnyOrder(DIRETOR, ADMINISTRADORA);

		// Cliente e motorista não entram na gestão: nem veem o interruptor.
		assertThat(mvc.perform(entrar(CLIENTE).comSessao(get("/api/resumo-diario/escolha"))).andReturn().getResponse()
			.getStatus()).isEqualTo(403);
		ClienteDaApi doMotorista = new ClienteDaApi(mvc);
		assertThat(doMotorista.entrar("motorista.020@exemplo.com.br", SENHA, false).getStatus()).isEqualTo(200);
		assertThat(mvc.perform(doMotorista.comSessao(get("/api/resumo-diario/escolha"))).andReturn().getResponse()
			.getStatus()).isEqualTo(403);
		// O admin do sistema entra pela marca, sem vínculo: o interruptor não aparece para ele.
		ClienteDaApi equipe = entrar(EQUIPE);
		assertThat(equipe.escolher(UUID.fromString(HML)).getStatus()).isEqualTo(200);
		assertThat(corpo(mvc.perform(equipe.comSessao(get("/api/resumo-diario/escolha"))).andReturn().getResponse()))
			.isEqualTo("{\"ligado\":false,\"disponivel\":false}");
		assertThat(escolha(equipe, "{\"ligado\": true}").getStatus()).isEqualTo(403);
	}

	// --- CA-6 ---

	@Test
	void ca6_rodarDeNovoNaoMandaOutroEmail() {
		resumo.executar(CINCO);
		resumo.executar(CINCO.plus(Duration.ofMinutes(15)));
		resumo.executar(CINCO.plus(Duration.ofHours(1)));

		assertThat(CORREIO.recebidos()).hasSize(2);
		assertThat(valores(HML, "select situacao || '|' || tentativas from movia.resumo_envio"))
			.containsOnly("enviado|1");
	}

	@Test
	void ca6_smtpForaAs0500EDeVoltaAs0530_umEmailSoComAFotografiaDas0500() {
		CORREIO.desligar();
		resumo.executar(CINCO);
		resumo.executar(CINCO.plus(Duration.ofMinutes(15)));
		CORREIO.ligar();
		// Entre as tentativas, o Início mudou de hora; a fotografia continua a das 05:00.
		Instant cincoEMeia = CINCO.plus(Duration.ofMinutes(30));
		RELOGIO.ajustar(cincoEMeia);
		resumo.executar(cincoEMeia);

		List<Recebido> recebidos = CORREIO.recebidos();
		assertThat(recebidos).extracting(Recebido::para).containsExactlyInAnyOrder(DIRETOR, ADMINISTRADORA);
		assertThat(para(DIRETOR).texto()).contains("Resumo de terça, 06/10/2026, às 05:00.");
		assertThat(valores(HML, "select situacao || '|' || tentativas || '|' || to_char(enviado_em at time zone"
				+ " 'America/Sao_Paulo', 'HH24:MI') from movia.resumo_envio")).containsOnly("enviado|3|05:30");
		assertThat(valores(HML, "select to_char(gerado_em at time zone 'America/Sao_Paulo', 'HH24:MI')"
				+ " from movia.resumo_fotografia")).containsOnly("05:00");
	}

	@Test
	void ca6_smtpForaAteDepoisDas0700_ficaFalhou_comOEmailMascaradoNoLogESemConteudo(CapturedOutput saida) {
		CORREIO.desligar();
		for (Instant t = CINCO; !t.isAfter(CINCO.plus(Duration.ofHours(2))); t = t.plus(Duration.ofMinutes(15))) {
			resumo.executar(t);
		}
		CORREIO.ligar();
		resumo.executar(CINCO.plus(Duration.ofHours(2)).plus(Duration.ofMinutes(15)));

		assertThat(CORREIO.recebidos()).isEmpty();
		assertThat(valores(HML, "select situacao || '|' || tentativas from movia.resumo_envio"))
			.containsOnly("falhou|8");
		String log = saida.getAll();
		assertThat(log).contains("di***@exemplo.com.br", "ma***@exemplo.com.br", "falhou na empresa " + HML);
		assertThat(log).doesNotContain(DIRETOR, ADMINISTRADORA, "Rogério Campos não pode", "Ônibus 1011 está parado");
	}

	@Test
	void ca6_falhaForcadaNaHml_naoImpedeAEvs() {
		String email = "diretor.evs.020@exemplo.com.br";
		vincular(EVS, criarUsuario("Diretor da EVS 020", email), "diretor", true);
		falharNaHml = true;

		resumo.executar(CINCO);
		assertThat(CORREIO.recebidos()).extracting(Recebido::para).containsExactly(email);

		// Na volta da HML, o próximo passe dentro da janela manda os dela.
		falharNaHml = false;
		resumo.executar(CINCO.plus(Duration.ofMinutes(15)));
		assertThat(CORREIO.recebidos()).extracting(Recebido::para)
			.containsExactlyInAnyOrder(email, DIRETOR, ADMINISTRADORA);
	}

	// --- CA-7 ---

	@Test
	void ca7_linkPublicoSemSessao_mostraOResumo_semONome_eComOsCabecalhos() throws Exception {
		resumo.executar(CINCO);
		Recebido diretor = para(DIRETOR);
		MockHttpServletResponse r = publico(codigo(diretor));

		String pagina = corpo(r);
		assertThat(JsonPath.<String>read(pagina, "$.empresa")).isEqualTo("Homologação");
		assertThat(JsonPath.<String>read(pagina, "$.diaPorExtenso")).isEqualTo("terça, 06/10/2026");
		assertThat(JsonPath.<String>read(pagina, "$.geradoAs")).isEqualTo("05:00");
		List<String> itens = JsonPath.read(pagina, "$.precisaDeVoce[*].texto");
		assertThat(itens).isNotEmpty();
		assertThat(secao(diretor.texto(), "Precisa de você agora", "Hoje"))
			.containsExactlyElementsOf(JsonPath.<List<Map<String, Object>>>read(pagina, "$.precisaDeVoce[*]")
				.stream()
				.map(i -> "• " + i.get("texto") + " (" + i.get("rotulo") + ")")
				.toList());
		assertThat(pagina).doesNotContain("Sr. Lessa", DIRETOR);
		cabecalhos(r);

		// Até 23:59 de 06/10 abre; às 00:00 de 07/10 expirou (410).
		RELOGIO.ajustar(RelogioDeTeste.brasilia(2026, 10, 6, 23, 59, 59));
		assertThat(publico(codigo(diretor)).getStatus()).isEqualTo(200);
		RELOGIO.ajustar(RelogioDeTeste.brasilia(2026, 10, 7, 0, 0, 0));
		MockHttpServletResponse expirado = publico(codigo(diretor));
		assertThat(expirado.getStatus()).isEqualTo(410);
		assertThat(expirado.getContentAsString(StandardCharsets.UTF_8))
			.contains("Este link expirou. Os resumos valem só até o fim do dia.");
		cabecalhos(expirado);
	}

	@Test
	void ca7_codigoAdulteradoInexistenteOuDeOutroSegredo_404Igual() throws Exception {
		resumo.executar(CINCO);
		String codigo = codigo(para(DIRETOR));
		String inexistente = codigos.gerar(UUID.fromString(HML), UUID.randomUUID(),
				LocalDate.of(2026, 10, 7).atStartOfDay(ResumoDiario.FUSO).toInstant());
		CodigoDoLink outroSegredo = new CodigoDoLink(new ConfiguracaoDoResumo("05:00", Duration.ofHours(2),
				Duration.ofMinutes(15), "outro-segredo-ficticio-com-32-caracteres-ou-mais", "http://movia.teste", false));
		String deOutroSegredo = outroSegredo.gerar(UUID.fromString(HML), UUID.fromString(umValor(HML,
				"select id from movia.resumo_fotografia where chave like '%excluir_viagens_realizadas%' "
						+ "and chave not like '%importar_planilhas%'")),
				LocalDate.of(2026, 10, 7).atStartOfDay(ResumoDiario.FUSO).toInstant());

		List<String> invalidos = new ArrayList<>(List.of(inexistente, deOutroSegredo, "nao-e-um-codigo", codigo + "A"));
		for (int i = 0; i < codigo.length(); i++) {
			char trocado = codigo.charAt(i) == 'A' ? 'B' : 'A';
			invalidos.add(codigo.substring(0, i) + trocado + codigo.substring(i + 1));
		}
		String primeira = null;
		for (String invalido : invalidos) {
			MockHttpServletResponse r = publico(invalido);
			assertThat(r.getStatus()).as(invalido).isEqualTo(404);
			String corpo = r.getContentAsString(StandardCharsets.UTF_8);
			assertThat(corpo).contains("Link inválido.").doesNotContain(invalido);
			cabecalhos(r);
			if (primeira == null) {
				primeira = corpo;
			}
			assertThat(corpo).isEqualTo(primeira);
		}
	}

	// --- CA-8 ---

	@Test
	void ca8_compartilharNoWhatsapp_semNumero_comAte3ItensViagensFrotaEOMesmoLink() throws Exception {
		String inicio = corpo(entrar(DIRETOR).inicio());
		List<String> itens = JsonPath.read(inicio, "$.cartoes[?(@.chave == 'precisa-de-voce')].itens[*].texto");
		resumo.executar(CINCO);
		Recebido diretor = para(DIRETOR);
		Matcher link = WHATSAPP.matcher(diretor.texto());
		assertThat(link.find()).isTrue();
		assertThat(link.group(0)).startsWith("https://wa.me/?text=");
		String texto = URLDecoder.decode(link.group(1), StandardCharsets.UTF_8);
		Matcher publico = LINK_PUBLICO.matcher(diretor.texto());
		assertThat(publico.find()).isTrue();

		List<String> linhas = List.of(texto.split("\n"));
		assertThat(linhas.getFirst()).isEqualTo("*Homologação — resumo de terça, 06/10 (05:00)*");
		List<String> trocados = itens.stream().map(i -> i.replace("exame toxicológico", "documento obrigatório")).toList();
		assertThat(itens).hasSizeGreaterThan(3);
		assertThat(linhas.subList(1, 4)).containsExactlyElementsOf(trocados.subList(0, 3).stream().map(i -> "• " + i).toList());
		assertThat(linhas.get(4)).isEqualTo("• e mais " + (itens.size() - 3)
				+ (itens.size() - 3 == 1 ? " ponto de atenção" : " pontos de atenção"));
		assertThat(linhas.get(5)).startsWith("• Viagens de hoje: ");
		assertThat(linhas.get(6)).startsWith("• Frota: ");
		assertThat(linhas.getLast()).isEqualTo("Ver o resumo completo (vale até 23:59 de hoje): " + publico.group(0));
		assertThat(linhas).hasSize(8);
	}

	// --- CA-9 ---

	@Test
	void ca9_empresasAEB_cadaUmaComODela_eOCodigoDeAComAEmpresaDeBEInvalido() throws Exception {
		UUID a = criarEmpresa("Viação Alfa do Resumo", true);
		UUID b = criarEmpresa("Viação Beta do Resumo", true);
		onibusParado(a, "9711");
		onibusParado(b, "9822");
		String diretorA = "diretor.a.020@exemplo.com.br";
		String diretorB = "diretor.b.020@exemplo.com.br";
		vincular(a.toString(), criarUsuario("Diretor Alfa 020", diretorA), "diretor", true);
		vincular(b.toString(), criarUsuario("Diretor Beta 020", diretorB), "diretor", true);

		// O diretor de B desliga; o de A continua recebendo.
		ClienteDaApi deB = new ClienteDaApi(mvc);
		assertThat(deB.entrar(diretorB, SENHA, false).getStatus()).isEqualTo(200);
		assertThat(escolha(deB, "{\"ligado\": false}").getStatus()).isEqualTo(200);
		resumo.executar(CINCO);
		assertThat(CORREIO.recebidos()).extracting(Recebido::para).contains(diretorA).doesNotContain(diretorB);

		// B liga de novo e recebe no dia seguinte: nada de A no e-mail nem na página de B.
		assertThat(escolha(deB, "{\"ligado\": true}").getStatus()).isEqualTo(200);
		CORREIO.limpar();
		Instant amanha = CINCO.plus(Duration.ofDays(1));
		RELOGIO.ajustar(amanha);
		resumo.executar(amanha);
		Recebido deA = para(diretorA);
		Recebido emailDeB = para(diretorB);
		assertThat(deA.assunto()).isEqualTo("Resumo de quarta, 07/10 — Viação Alfa do Resumo");
		assertThat(deA.texto()).contains("Ônibus 9711 está parado");
		assertThat(emailDeB.assunto()).isEqualTo("Resumo de quarta, 07/10 — Viação Beta do Resumo");
		String paginaDeB = corpo(publico(codigo(emailDeB)));
		assertThat(JsonPath.<String>read(paginaDeB, "$.empresa")).isEqualTo("Viação Beta do Resumo");
		assertThat(emailDeB.texto()).contains("Ônibus 9822 está parado");
		assertThat(paginaDeB).contains("Ônibus 9822 está parado");
		for (String deB2 : List.of(emailDeB.assunto(), emailDeB.texto(), emailDeB.html(), paginaDeB)) {
			assertThat(deB2).doesNotContain("9711", "Alfa", a.toString());
		}

		// O código de A com a empresa trocada para B, sem refazer a assinatura: inválido.
		String codigoDeA = codigo(deA);
		byte[] bytes = java.util.Base64.getUrlDecoder().decode(codigoDeA);
		java.nio.ByteBuffer.wrap(bytes).putLong(0, b.getMostSignificantBits()).putLong(8, b.getLeastSignificantBits());
		String trocado = java.util.Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
		MockHttpServletResponse r = publico(trocado);
		assertThat(r.getStatus()).isEqualTo(404);
		assertThat(r.getContentAsString(StandardCharsets.UTF_8)).contains("Link inválido.");
	}

	// --- apoio ---

	private Recebido para(String email) {
		List<Recebido> deste = CORREIO.recebidos().stream().filter(r -> r.para().equals(email)).toList();
		assertThat(deste).as("e-mails para " + email).hasSize(1);
		return deste.getFirst();
	}

	/** As linhas "• …" de uma seção do texto puro do e-mail. */
	private static List<String> secao(String texto, String titulo, String proxima) {
		int inicio = texto.indexOf("\n" + titulo + "\n") + titulo.length() + 2;
		int fim = texto.indexOf("\n" + proxima, inicio);
		return List.of(texto.substring(inicio, fim).strip().split("\n")).stream().filter(l -> !l.isBlank()).toList();
	}

	/** Os itens de "Precisa de você agora" do Início, como o e-mail os escreve, com a troca da RN-6. */
	private static List<String> itensDoInicio(String inicio) {
		List<Map<String, Object>> itens = JsonPath.read(inicio, "$.cartoes[?(@.chave == 'precisa-de-voce')].itens[*]");
		if (itens.isEmpty()) {
			return List.of("Nada precisa de você agora.");
		}
		return itens.stream()
			.map(i -> "• " + ((String) i.get("texto")).replace("exame toxicológico", "documento obrigatório") + " ("
					+ i.get("rotulo") + ")")
			.toList();
	}

	/** As linhas de Viagens de hoje, Frota e Vencimentos do Início, escritas como a tela ({@code textoDoNumero}). */
	private static List<String> hojeDoInicio(String inicio) {
		List<String> linhas = new ArrayList<>();
		for (String chave : List.of("viagens-de-hoje", "frota", "vencimentos")) {
			List<Map<String, Object>> cartoes = JsonPath.read(inicio, "$.cartoes[?(@.chave == '" + chave + "')]");
			if (cartoes.isEmpty()) {
				continue;
			}
			Map<String, Object> cartao = cartoes.getFirst();
			Map<String, Object> bloco = ((List<Map<String, Object>>) cartao.get("blocos")).getFirst();
			List<String> partes = new ArrayList<>();
			partes.add(numero((Map<String, Object>) bloco.get("principal")));
			for (Map<String, Object> d : (List<Map<String, Object>>) bloco.get("detalhes")) {
				String t = numero(d);
				if (!t.isEmpty()) {
					partes.add(t);
				}
			}
			linhas.add("• " + cartao.get("titulo") + ": " + String.join(" · ", partes));
		}
		return linhas;
	}

	private static String numero(Map<String, Object> n) {
		String valor = n.get("valorFormatado") != null ? (String) n.get("valorFormatado")
				: NumberFormat.getIntegerInstance(Locale.forLanguageTag("pt-BR")).format(((Number) n.get("valor")).longValue());
		return valor.isEmpty() ? (String) n.get("rotulo") : valor + " " + n.get("rotulo");
	}

	private static String codigo(Recebido r) {
		Matcher m = LINK_PUBLICO.matcher(r.texto());
		assertThat(m.find()).as("link público no e-mail").isTrue();
		return m.group(1);
	}

	private static String textoDoWhatsapp(Recebido r) {
		Matcher m = WHATSAPP.matcher(r.texto());
		assertThat(m.find()).isTrue();
		return URLDecoder.decode(m.group(1), StandardCharsets.UTF_8);
	}

	private MockHttpServletResponse publico(String codigo) throws Exception {
		return mvc.perform(get("/api/publico/resumos/" + codigo)).andReturn().getResponse();
	}

	private static void cabecalhos(MockHttpServletResponse r) {
		assertThat(r.getHeader("Cache-Control")).contains("no-store");
		assertThat(r.getHeader("X-Robots-Tag")).isEqualTo("noindex");
		assertThat(r.getHeader("Referrer-Policy")).isEqualTo("no-referrer");
	}

	private MockHttpServletResponse escolha(ClienteDaApi api, String corpo) throws Exception {
		return mvc.perform(api.comSessao(put("/api/resumo-diario/escolha"))
			.with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(corpo)).andReturn().getResponse();
	}

	private ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, BancoComOSeed.SENHA_DO_SEED, false).getStatus()).isEqualTo(200);
		return api;
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private Connection dono() throws SQLException {
		return DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

	private void executar(String empresa, String sql, Object... valores) {
		try (Connection c = dono()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement(sql)) {
				contexto.setString(1, empresa);
				contexto.execute();
				for (int i = 0; i < valores.length; i++) {
					st.setObject(i + 1, valores[i]);
				}
				st.execute();
			}
			c.commit();
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	private List<String> valores(String empresa, String sql) {
		try (Connection c = dono()) {
			c.setAutoCommit(false);
			try (var st = c.createStatement()) {
				st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
				List<String> lidos = new ArrayList<>();
				try (ResultSet rs = st.executeQuery(sql)) {
					while (rs.next()) {
						lidos.add(rs.getString(1));
					}
				}
				c.commit();
				return lidos;
			}
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	private String umValor(String empresa, String sql) {
		List<String> lidos = valores(empresa, sql);
		assertThat(lidos).as(sql).hasSize(1);
		return lidos.getFirst();
	}

	private UUID criarUsuario(String nome, String email) {
		UUID id = UUID.randomUUID();
		String unico = email.replace("@", "." + id.toString().substring(0, 8) + "@");
		try (Connection c = dono(); PreparedStatement st = c.prepareStatement(
				"insert into movia.usuario (id, nome, email, senha_hash, ativo) values (?, ?, ?, ?, true)")) {
			// O e-mail do teste fica livre para a próxima vez: a conta antiga ganha um sufixo.
			try (PreparedStatement antigo = c.prepareStatement("update movia.usuario set email = ? where email = ?")) {
				antigo.setString(1, unico);
				antigo.setString(2, email);
				antigo.executeUpdate();
			}
			st.setObject(1, id);
			st.setString(2, nome);
			st.setString(3, email);
			st.setString(4, PasswordEncoderFactories.createDelegatingPasswordEncoder().encode(SENHA));
			st.executeUpdate();
			return id;
		}
		catch (SQLException e) {
			throw new IllegalStateException(e);
		}
	}

	private void vincular(String empresa, UUID usuario, String perfil, boolean ativo) {
		executar(empresa, "with d (id, empresa_id, usuario_id, perfil, ativo) as (values (?::uuid, ?::uuid, ?::uuid, ?::text, ?::boolean)), v as (insert into movia.vinculo (id, empresa_id, usuario_id, ativo) select id, empresa_id, usuario_id, ativo from d returning id, empresa_id) insert into movia.vinculo_perfil (empresa_id, vinculo_id, perfil_id) select v.empresa_id, v.id, p.id from v join d on true join movia.perfil p on p.empresa_id = v.empresa_id and p.codigo = d.perfil",
				UUID.randomUUID(), UUID.fromString(empresa), usuario, perfil, ativo);
	}

	private UUID criarEmpresa(String nome, boolean ativa) {
		UUID id = UUID.randomUUID();
		int n = EMPRESAS.getAndIncrement();
		String codigo = "R" + (char) ('A' + n / 26 % 26) + (char) ('A' + n % 26);
		executar(id.toString(), "insert into movia.empresa (id, codigo, nome, ativa, plano_id) values (?, ?, ?, ?, ?)", id,
				codigo, nome, ativa, br.com.movia.teste.BancoComoDono.PLANO_COMPLETO);
		return id;
	}

	/** Um ônibus ativo com a licença de fretamento vencida há 10 dias: "parado por documento". */
	private void onibusParado(UUID empresa, String prefixo) {
		executar(empresa.toString(), "select movia.criar_catalogo_de_documentos(?)", empresa);
		UUID onibus = UUID.randomUUID();
		executar(empresa.toString(), """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, carroceria, ano, lugares,
				                           km_atual, ar_condicionado, acessibilidade)
				values (?, ?, ?, ?, 'onibus', 'Modelo do Resumo', null, 2020, 44, 1000, true, false)""", onibus, empresa,
				prefixo, "RSM" + prefixo.substring(0, 1) + prefixo.substring(1, 4));
		String tipo = valores(empresa.toString(),
				"select id from movia.tipo_documento where dono_tipo = 'veiculo' and nome = 'Licença de fretamento'")
			.getFirst();
		executar(empresa.toString(), """
				insert into movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)
				values (?, ?, 'veiculo', ?, ?, ?)""", UUID.randomUUID(), empresa, onibus, UUID.fromString(tipo),
				LocalDate.of(2026, 9, 27));
	}

}
