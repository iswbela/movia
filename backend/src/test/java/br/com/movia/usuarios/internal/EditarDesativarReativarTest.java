package br.com.movia.usuarios.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.HistoricoDeRegistros.Entrada;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/**
 * Editar o perfil, o nome e as empresas de um usuário, desativar e reativar o acesso, e o histórico
 * (demanda 010). As pessoas e as empresas são criadas no teste, com os nomes dos dados de teste da
 * demanda; cada teste prepara o próprio estado.
 */
@AutoConfigureMockMvc
class EditarDesativarReativarTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final String SESSAO_TERMINOU = "Sua sessão terminou.";
	static final String ALTERADO = "Este usuário foi alterado por outra pessoa enquanto você editava. Feche e abra de "
			+ "novo para ver a versão atual.";
	static final String PROPRIA_CONTA = "Você não pode mudar o seu próprio perfil nem desativar o seu acesso.";
	static final String NOME_SO_PELO_SUPORTE = "Para mudar o nome desta pessoa, fale com o suporte Movia.";

	@Autowired
	MockMvc mvc;

	@Autowired
	HistoricoDeRegistros historico;

	@Autowired
	TransactionTemplate transacao;

	String sufixo;
	UUID lessa;
	UUID marcelaId;
	UUID julio;
	UUID edson;
	ClienteDaApi marcela;

	@BeforeEach
	void preparar() throws Exception {
		sufixo = UUID.randomUUID().toString().substring(0, 8);
		lessa = BancoComoDono.criarEmpresa("Irmãos Lessa " + sufixo, true);
		marcelaId = pessoa(lessa, "Marcela Bastos", "marcela", "administrador");
		julio = pessoa(lessa, "Júlio Ramos", "julio", "trafego");
		edson = pessoa(lessa, "Edson Pires", "edson", "manutencao");
		marcela = entrar("marcela");
	}

	// --- Apoio ---

	String email(String apelido) {
		return apelido + "." + sufixo + "@exemplo.com.br";
	}

	UUID pessoa(UUID empresa, String nome, String apelido, String perfil) {
		UUID id = BancoComoDono.criarUsuario(nome, email(apelido), SENHA, true);
		BancoComoDono.vincular(empresa, id, perfil, true);
		return id;
	}

	ClienteDaApi entrar(String apelido) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email(apelido), SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	ClienteDaApi equipeMoviaNa(UUID empresa) throws Exception {
		UUID id = BancoComoDono.criarUsuario("Equipe Movia", email("equipe"), SENHA, true);
		BancoComoDono.marcarAdminDoSistema(id, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email("equipe"), SENHA, false);
		assertThat(api.escolher(empresa).getStatus()).isEqualTo(200);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo) throws Exception {
		req = api.comSessao(req).with(csrf());
		if (corpo != null) {
			req = req.contentType(MediaType.APPLICATION_JSON).content(corpo);
		}
		return mvc.perform(req).andReturn().getResponse();
	}

	MockHttpServletResponse painel(ClienteDaApi api, UUID pessoa) throws Exception {
		return chamar(api, get("/api/usuarios/" + pessoa), null);
	}

	/** O painel como foi aberto: versões da conta e de cada vínculo, para o salvamento. */
	record Aberto(int versao, Map<String, Integer> versoes, Map<String, String> perfis, String corpo) {

		/** O corpo do PUT com o nome e os perfis dados; as outras empresas com vínculo vão iguais. */
		String salvar(String nome, Map<UUID, String> perfisNovos) {
			StringBuilder acessos = new StringBuilder();
			java.util.Map<String, String> todos = new java.util.LinkedHashMap<>(perfis);
			perfisNovos.forEach((e, p) -> todos.put(e.toString(), p));
			todos.forEach((empresa, perfil) -> {
				if (!acessos.isEmpty()) {
					acessos.append(", ");
				}
				Integer v = versoes.get(empresa);
				acessos.append("{\"empresaId\": \"%s\", \"perfil\": \"%s\", \"versao\": %s}".formatted(empresa, perfil,
						v == null ? "null" : v.toString()));
			});
			return "{\"versao\": %d, \"nome\": \"%s\", \"acessos\": [%s]}".formatted(versao, nome, acessos);
		}

	}

	Aberto abrir(ClienteDaApi api, UUID pessoa) throws Exception {
		MockHttpServletResponse r = painel(api, pessoa);
		assertThat(r.getStatus()).isEqualTo(200);
		String corpo = r.getContentAsString();
		List<Map<String, Object>> acessos = JsonPath.read(corpo, "$.acessos[?(@.situacao != 'sem_acesso')]");
		Map<String, Integer> versoes = new java.util.LinkedHashMap<>();
		Map<String, String> perfis = new java.util.LinkedHashMap<>();
		for (Map<String, Object> a : acessos) {
			versoes.put((String) a.get("empresaId"), (Integer) a.get("versao"));
			perfis.put((String) a.get("empresaId"), (String) a.get("perfil"));
		}
		return new Aberto(JsonPath.read(corpo, "$.versao"), versoes, perfis, corpo);
	}

	MockHttpServletResponse salvar(ClienteDaApi api, UUID pessoa, String corpo) throws Exception {
		return chamar(api, put("/api/usuarios/" + pessoa), corpo);
	}

	MockHttpServletResponse desativar(ClienteDaApi api, UUID pessoa, String motivo) throws Exception {
		String corpo = motivo == null ? "{}" : "{\"motivo\": \"%s\"}".formatted(motivo);
		return chamar(api, post("/api/usuarios/" + pessoa + "/desativar"), corpo);
	}

	MockHttpServletResponse reativar(ClienteDaApi api, UUID pessoa) throws Exception {
		return chamar(api, post("/api/usuarios/" + pessoa + "/reativar"), null);
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object v = JsonPath.read(r.getContentAsString(), caminho);
		return v == null ? null : v.toString();
	}

	Map<String, Object> linhaDe(ClienteDaApi api, String nome) throws Exception {
		List<Map<String, Object>> linhas = JsonPath.read(chamar(api, get("/api/usuarios"), null).getContentAsString(),
				"$[?(@.nome == '" + nome + "')]");
		assertThat(linhas).hasSize(1);
		return linhas.getFirst();
	}

	List<Entrada> historicoDe(UUID empresa, UUID usuario) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("usuario", usuario, 0, 50).itens()));
	}

	// --- Lista ---

	@Test
	void ca1_ca2_aListaTrazODesativadoComADataEOMenuDeCadaLinha() throws Exception {
		assertThat(desativar(marcela, edson, "Saiu da empresa").getStatus()).isEqualTo(200);

		List<Map<String, Object>> linhas = JsonPath.read(chamar(marcela, get("/api/usuarios"), null).getContentAsString(),
				"$");
		assertThat(linhas).hasSize(3);
		Map<String, Object> doEdson = linhaDe(marcela, "Edson Pires");
		assertThat(doEdson).containsEntry("ativo", false).containsEntry("gerarSenha", "nao");
		assertThat((String) doEdson.get("desativadoEm")).isNotBlank();
		assertThat(linhaDe(marcela, "Júlio Ramos")).containsEntry("ativo", true)
			.containsEntry("podeDesativar", true)
			.containsEntry("gerarSenha", "liberado")
			.containsEntry("desativadoEm", null);
		// CA-2: na própria linha, nada de "Desativar acesso" nem troca de perfil.
		assertThat(linhaDe(marcela, "Marcela Bastos")).containsEntry("ativo", true).containsEntry("podeDesativar", false);
	}

	// --- Editar ---

	@Test
	void ca3_trocarOPerfilEncerraASessaoDoJulioNaEmpresaERegistraOHistorico() throws Exception {
		ClienteDaApi sessaoDoJulio = entrar("julio");
		Aberto aberto = abrir(marcela, julio);
		assertThat(json(painel(marcela, julio), "$.acessos.length()")).isEqualTo("1");

		MockHttpServletResponse r = salvar(marcela, julio, aberto.salvar("Júlio Ramos", Map.of(lessa, "manutencao")));

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.mudancas")).isEqualTo("1");
		assertThat(json(r, "$.nome")).isEqualTo("Júlio Ramos");
		assertThat(linhaDe(marcela, "Júlio Ramos")).containsEntry("perfil", "manutencao");
		// RN-16: a próxima ação do Júlio leva ao login; ao entrar de novo, o perfil é Manutenção.
		MockHttpServletResponse acao = sessaoDoJulio.inicio();
		assertThat(acao.getStatus()).isEqualTo(401);
		assertThat(json(acao, "$.title")).isEqualTo(SESSAO_TERMINOU);
		MockHttpServletResponse deNovo = new ClienteDaApi(mvc).entrar(email("julio"), SENHA, false);
		assertThat(json(deNovo, "$.perfil.rotulo")).isEqualTo("Manutenção");
		// A sessão de quem salvou continua.
		assertThat(marcela.inicio().getStatus()).isEqualTo(200);

		Entrada topo = historicoDe(lessa, julio).getFirst();
		assertThat(topo.autorNome()).isEqualTo("Marcela Bastos");
		assertThat(topo.operacao()).isEqualTo(Operacao.ALTERACAO);
		assertThat(topo.alteracoes()).containsExactly(
				new HistoricoDeRegistros.Alteracao("perfil", "trafego", "manutencao", false));

		// O histórico do painel (RN-18) traz a entrada, só com o nome do autor.
		MockHttpServletResponse h = chamar(marcela, get("/api/usuarios/" + julio + "/historico"), null);
		assertThat(h.getStatus()).isEqualTo(200);
		assertThat(json(h, "$.itens[0].autorNome")).isEqualTo("Marcela Bastos");
		assertThat(json(h, "$.itens[0].alteracoes[0].antes")).isEqualTo("trafego");
		assertThat(h.getContentAsString()).doesNotContain("autorAdminDoSistema");
	}

	@Test
	void ca4_trocarONomeDeQuemSoAcessaAEmpresa() throws Exception {
		Aberto aberto = abrir(marcela, edson);
		assertThat(json(painel(marcela, edson), "$.nomeEditavel")).isEqualTo("true");

		MockHttpServletResponse r = salvar(marcela, edson, aberto.salvar("Edson Pires da Silva", Map.of()));

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.mudancas")).isEqualTo("1");
		assertThat(linhaDe(marcela, "Edson Pires da Silva")).containsEntry("perfil", "manutencao");
		Entrada topo = historicoDe(lessa, edson).getFirst();
		assertThat(topo.alteracoes()).containsExactly(
				new HistoricoDeRegistros.Alteracao("nome", "Edson Pires", "Edson Pires da Silva", false));
	}

	@Test
	void ca5_nomeDeQuemAcessaOutraEmpresaSoPeloSuporte() throws Exception {
		UUID vale = BancoComoDono.criarEmpresa("Expresso Vale Sereno " + sufixo, true);
		UUID patricia = pessoa(lessa, "Patrícia Moura", "patricia", "administrativo");
		BancoComoDono.vincular(vale, patricia, "administrativo", true);

		MockHttpServletResponse doPainel = painel(marcela, patricia);
		assertThat(json(doPainel, "$.nomeEditavel")).isEqualTo("false");
		List<String> empresas = JsonPath.read(doPainel.getContentAsString(), "$.acessos[*].empresaId");
		assertThat(empresas).containsExactly(lessa.toString());
		Aberto aberto = abrir(marcela, patricia);
		MockHttpServletResponse recusa = salvar(marcela, patricia, aberto.salvar("Patrícia M. Moura", Map.of()));
		assertThat(recusa.getStatus()).isEqualTo(403);
		assertThat(json(recusa, "$.title")).isEqualTo(NOME_SO_PELO_SUPORTE);
		for (MockHttpServletResponse r : List.of(doPainel, recusa)) {
			assertThat(r.getContentAsString()).doesNotContain("Expresso Vale Sereno").doesNotContain(vale.toString())
				.doesNotContainIgnoringCase("outra empresa");
		}
		assertThat(linhaDe(marcela, "Patrícia Moura")).isNotNull();

		// A equipe Movia vê as duas empresas, com o perfil, e troca o nome; as duas empresas registram.
		ClienteDaApi equipe = equipeMoviaNa(lessa);
		MockHttpServletResponse daEquipe = painel(equipe, patricia);
		assertThat(json(daEquipe, "$.nomeEditavel")).isEqualTo("true");
		assertThat(json(daEquipe, "$.escolhe")).isEqualTo("true");
		List<String> marcadas = JsonPath.read(daEquipe.getContentAsString(), "$.acessos[?(@.situacao == 'ativo')].empresaId");
		assertThat(marcadas).containsExactlyInAnyOrder(lessa.toString(), vale.toString());
		List<String> perfis = JsonPath.read(daEquipe.getContentAsString(), "$.acessos[?(@.situacao == 'ativo')].perfil");
		assertThat(perfis).containsOnly("administrativo");
		Aberto daEquipeAberto = abrir(equipe, patricia);
		MockHttpServletResponse ok = salvar(equipe, patricia, daEquipeAberto.salvar("Patrícia M. Moura", Map.of()));
		assertThat(ok.getStatus()).isEqualTo(200);
		for (UUID empresa : List.of(lessa, vale)) {
			Entrada topo = historicoDe(empresa, patricia).getFirst();
			assertThat(topo.alteracoes()).containsExactly(
					new HistoricoDeRegistros.Alteracao("nome", "Patrícia Moura", "Patrícia M. Moura", false));
			assertThat(topo.autorAdminDoSistema()).isTrue();
		}
	}

	@Test
	void ca6_salvarSemMudancaNaoGravaNadaNemEncerraASessao() throws Exception {
		ClienteDaApi sessaoDoJulio = entrar("julio");
		int antes = historicoDe(lessa, julio).size();
		Aberto aberto = abrir(marcela, julio);

		MockHttpServletResponse r = salvar(marcela, julio, aberto.salvar("Júlio Ramos", Map.of()));

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.mudancas")).isEqualTo("0");
		assertThat(historicoDe(lessa, julio)).hasSize(antes);
		assertThat(sessaoDoJulio.inicio().getStatus()).isEqualTo(200);
	}

	@Test
	void ca7_emailSoLeituraEAPropriaContaNaoMudaOPerfilNemSeDesativa() throws Exception {
		assertThat(json(painel(marcela, julio), "$.email")).isEqualTo(email("julio"));
		Aberto aberto = abrir(marcela, julio);
		String comOutroEmail = aberto.salvar("Júlio Ramos", Map.of()).replace("{\"versao\"",
				"{\"email\": \"outro." + sufixo + "@exemplo.com.br\", \"versao\"");

		MockHttpServletResponse email = salvar(marcela, julio, comOutroEmail);

		assertThat(email.getStatus()).isEqualTo(422);
		assertThat(json(email, "$.title")).isEqualTo("O e-mail não muda por aqui.");
		assertThat(BancoComoDono.idDoUsuario(email("julio"))).isEqualTo(julio);
		// O mesmo e-mail, com maiúsculas e espaços, não é troca.
		String mesmoEmail = aberto.salvar("Júlio Ramos", Map.of()).replace("{\"versao\"",
				"{\"email\": \" " + email("julio").toUpperCase() + " \", \"versao\"");
		assertThat(salvar(marcela, julio, mesmoEmail).getStatus()).isEqualTo(200);

		// RN-9: a Marcela não muda o próprio perfil nem desativa o próprio acesso; o nome, sim.
		Aberto meu = abrir(marcela, marcelaId);
		assertThat(json(painel(marcela, marcelaId), "$.perfilEditavel")).isEqualTo("false");
		MockHttpServletResponse perfil = salvar(marcela, marcelaId, meu.salvar("Marcela Bastos", Map.of(lessa, "diretor")));
		MockHttpServletResponse desativacao = desativar(marcela, marcelaId, "Teste");
		for (MockHttpServletResponse r : List.of(perfil, desativacao)) {
			assertThat(r.getStatus()).isEqualTo(422);
			assertThat(json(r, "$.title")).isEqualTo(PROPRIA_CONTA);
		}
		assertThat(BancoComoDono.vinculosDe(marcelaId)).containsExactly(lessa + ":administrador:true");
		assertThat(marcela.inicio().getStatus()).isEqualTo(200);
		assertThat(salvar(marcela, marcelaId, meu.salvar("Marcela Bastos Lima", Map.of())).getStatus()).isEqualTo(200);
	}

	@Test
	void ca8_aEquipeMoviaDaAcessoAOutraEmpresa() throws Exception {
		UUID translago = BancoComoDono.criarEmpresa("Translago Fretamento " + sufixo, true);
		ClienteDaApi equipe = equipeMoviaNa(lessa);
		Aberto aberto = abrir(equipe, julio);
		List<String> semAcesso = JsonPath.read(aberto.corpo(), "$.acessos[?(@.situacao == 'sem_acesso')].empresaId");
		assertThat(semAcesso).contains(translago.toString());

		MockHttpServletResponse r = salvar(equipe, julio, aberto.salvar("Júlio Ramos", Map.of(translago, "diretor")));

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.mudancas")).isEqualTo("1");
		MockHttpServletResponse entrada = new ClienteDaApi(mvc).entrar(email("julio"), SENHA, false);
		List<String> opcoes = JsonPath.read(entrada.getContentAsString(), "$.empresas[*].nome");
		assertThat(opcoes).containsExactly("Irmãos Lessa " + sufixo, "Translago Fretamento " + sufixo);
		Entrada deu = historicoDe(translago, julio).getFirst();
		assertThat(deu.autorNome()).isEqualTo("Equipe Movia");
		assertThat(deu.autorAdminDoSistema()).isTrue();
		assertThat(deu.operacao()).isEqualTo(Operacao.CRIACAO);
		assertThat(deu.detalhe()).containsEntry("evento", "deu acesso a um usuário que já tinha conta")
			.containsEntry("perfil", "diretor");
		// O histórico da Irmãos Lessa não cita a Translago.
		assertThat(historicoDe(lessa, julio).toString()).doesNotContain("Translago").doesNotContain(translago.toString());
	}

	@Test
	void ca9_aMarcelaNaoDaAcessoAOutraEmpresa() throws Exception {
		UUID translago = BancoComoDono.criarEmpresa("Translago Fretamento " + sufixo, true);
		Aberto aberto = abrir(marcela, julio);
		assertThat(aberto.perfis()).containsOnlyKeys(lessa.toString());

		MockHttpServletResponse r = salvar(marcela, julio, aberto.salvar("Júlio Ramos", Map.of(translago, "diretor")));

		assertThat(r.getStatus()).isEqualTo(403);
		assertThat(json(r, "$.title")).isEqualTo("Você não tem acesso a esta empresa.");
		assertThat(BancoComoDono.vinculosDe(julio)).containsExactly(lessa + ":trafego:true");
		assertThat(historicoDe(translago, julio)).isEmpty();
	}

	@Test
	void ca10_edicaoSimultaneaSoFicaAAlteracaoDeQuemSalvouPrimeiro() throws Exception {
		ClienteDaApi equipe = equipeMoviaNa(lessa);
		Aberto daMarcela = abrir(marcela, julio);
		Aberto daEquipe = abrir(equipe, julio);

		assertThat(salvar(equipe, julio, daEquipe.salvar("Júlio Ramos", Map.of(lessa, "manutencao"))).getStatus())
			.isEqualTo(200);
		MockHttpServletResponse r = salvar(marcela, julio, daMarcela.salvar("Júlio R. Ramos", Map.of(lessa, "diretor")));

		assertThat(r.getStatus()).isEqualTo(409);
		assertThat(json(r, "$.title")).isEqualTo(ALTERADO);
		assertThat(BancoComoDono.vinculosDe(julio)).containsExactly(lessa + ":manutencao:true");
		assertThat(linhaDe(marcela, "Júlio Ramos")).containsEntry("perfil", "manutencao");

		// Também quando a outra pessoa trocou só o nome.
		Aberto deNovo = abrir(marcela, julio);
		Aberto equipeDeNovo = abrir(equipe, julio);
		assertThat(salvar(equipe, julio, equipeDeNovo.salvar("Júlio Ramos Filho", Map.of())).getStatus()).isEqualTo(200);
		MockHttpServletResponse depois = salvar(marcela, julio, deNovo.salvar("Júlio Ramos", Map.of(lessa, "trafego")));
		assertThat(depois.getStatus()).isEqualTo(409);
		assertThat(BancoComoDono.vinculosDe(julio)).containsExactly(lessa + ":manutencao:true");
		assertThat(linhaDe(marcela, "Júlio Ramos Filho")).isNotNull();
	}

	// --- Desativar e reativar ---

	@Test
	void ca11_desativarEncerraASessaoERecusaAEntrada() throws Exception {
		ClienteDaApi sessaoDoEdson = entrar("edson");

		MockHttpServletResponse r = desativar(marcela, edson, "Saiu da empresa");

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.nome")).isEqualTo("Edson Pires");
		MockHttpServletResponse acao = sessaoDoEdson.inicio();
		assertThat(acao.getStatus()).isEqualTo(401);
		assertThat(json(acao, "$.title")).isEqualTo(SESSAO_TERMINOU);
		MockHttpServletResponse entrada = new ClienteDaApi(mvc).entrar(email("edson"), SENHA, false);
		assertThat(entrada.getStatus()).isEqualTo(403);
		assertThat(json(entrada, "$.title")).isEqualTo("Sua conta não tem acesso a nenhuma empresa.");
		assertThat(json(entrada, "$.detail")).isEqualTo("Fale com o suporte Movia.");

		Entrada topo = historicoDe(lessa, edson).getFirst();
		assertThat(topo.autorNome()).isEqualTo("Marcela Bastos");
		assertThat(topo.operacao()).isEqualTo(Operacao.DESATIVACAO);
		assertThat(topo.motivo()).isEqualTo("Saiu da empresa");
		assertThat(BancoComoDono.vinculosDe(edson)).containsExactly(lessa + ":manutencao:false");
		assertThat(marcela.inicio().getStatus()).isEqualTo(200);
	}

	@Test
	void ca12_motivoObrigatorioEAcessoJaDesativado() throws Exception {
		int antes = historicoDe(lessa, julio).size();
		String[][] casos = { { null, "Informe o motivo." }, { "   ", "Informe o motivo." },
				{ "x".repeat(201), "Use no máximo 200 caracteres." } };
		for (String[] caso : casos) {
			MockHttpServletResponse r = desativar(marcela, julio, caso[0]);
			assertThat(r.getStatus()).as(caso[1]).isEqualTo(422);
			assertThat(r.getContentType()).contains("application/problem+json");
			assertThat(json(r, "$.title")).isEqualTo(caso[1]);
		}
		assertThat(chamar(marcela, post("/api/usuarios/" + julio + "/desativar"), null).getStatus()).isEqualTo(422);
		assertThat(BancoComoDono.vinculosDe(julio)).containsExactly(lessa + ":trafego:true");
		assertThat(historicoDe(lessa, julio)).hasSize(antes);
		// 200 caracteres passam.
		assertThat(desativar(marcela, julio, "y".repeat(200)).getStatus()).isEqualTo(200);

		assertThat(desativar(marcela, edson, "Saiu da empresa").getStatus()).isEqualTo(200);
		int depois = historicoDe(lessa, edson).size();
		MockHttpServletResponse deNovo = desativar(marcela, edson, "Outra vez");
		assertThat(deNovo.getStatus()).isEqualTo(409);
		assertThat(json(deNovo, "$.title")).isEqualTo("Este acesso já está desativado.");
		assertThat(historicoDe(lessa, edson)).hasSize(depois);
	}

	@Test
	void ca13_desativarNumaEmpresaSoMantemAOutra() throws Exception {
		UUID vale = BancoComoDono.criarEmpresa("Expresso Vale Sereno " + sufixo, true);
		UUID patricia = pessoa(lessa, "Patrícia Moura", "patricia", "administrativo");
		BancoComoDono.vincular(vale, patricia, "administrativo", true);
		ClienteDaApi sessaoNoVale = entrar("patricia");
		assertThat(sessaoNoVale.escolher(vale).getStatus()).isEqualTo(200);
		ClienteDaApi sessaoNaLessa = entrar("patricia");
		assertThat(sessaoNaLessa.escolher(lessa).getStatus()).isEqualTo(200);

		MockHttpServletResponse r = desativar(marcela, patricia, "Mudou de empresa");

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(r.getContentAsString()).doesNotContain("Expresso Vale Sereno").doesNotContain(vale.toString());
		// Só a sessão na Irmãos Lessa termina.
		assertThat(sessaoNaLessa.inicio().getStatus()).isEqualTo(401);
		assertThat(sessaoNoVale.inicio().getStatus()).isEqualTo(200);
		// Ao entrar, vai direto para a Expresso Vale Sereno, sem a seleção.
		MockHttpServletResponse entrada = new ClienteDaApi(mvc).entrar(email("patricia"), SENHA, false);
		assertThat(json(entrada, "$.empresa.id")).isEqualTo(vale.toString());
		assertThat(BancoComoDono.vinculosDe(patricia)).containsExactlyInAnyOrder(lessa + ":administrativo:false",
				vale + ":administrativo:true");
		assertThat(historicoDe(vale, patricia)).isEmpty();
	}

	@Test
	void ca14_reativarVoltaComOMesmoPerfil() throws Exception {
		assertThat(desativar(marcela, edson, "Saiu da empresa").getStatus()).isEqualTo(200);

		MockHttpServletResponse r = reativar(marcela, edson);

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.nome")).isEqualTo("Edson Pires");
		assertThat(linhaDe(marcela, "Edson Pires")).containsEntry("ativo", true)
			.containsEntry("perfil", "manutencao")
			.containsEntry("desativadoEm", null);
		MockHttpServletResponse entrada = new ClienteDaApi(mvc).entrar(email("edson"), SENHA, false);
		assertThat(entrada.getStatus()).isEqualTo(200);
		assertThat(json(entrada, "$.perfil.rotulo")).isEqualTo("Manutenção");
		Entrada topo = historicoDe(lessa, edson).getFirst();
		assertThat(topo.operacao()).isEqualTo(Operacao.REATIVACAO);
		assertThat(topo.autorNome()).isEqualTo("Marcela Bastos");

		MockHttpServletResponse deNovo = reativar(marcela, edson);
		assertThat(deNovo.getStatus()).isEqualTo(409);
		assertThat(json(deNovo, "$.title")).isEqualTo("Este acesso já está ativo.");

		// Conta inteira desativada: 422, e nada muda.
		assertThat(desativar(marcela, edson, "Saiu da empresa").getStatus()).isEqualTo(200);
		desativarConta(edson);
		MockHttpServletResponse contaInativa = reativar(marcela, edson);
		assertThat(contaInativa.getStatus()).isEqualTo(422);
		assertThat(json(contaInativa, "$.title")).isEqualTo("Esta conta está desativada. Fale com o suporte Movia.");
		assertThat(BancoComoDono.vinculosDe(edson)).containsExactly(lessa + ":manutencao:false");
	}

	private static void desativarConta(UUID usuario) throws Exception {
		try (var c = BancoComoDono.conectar(); var st = c.prepareStatement("update movia.usuario set ativo = false where id = ?")) {
			st.setObject(1, usuario);
			st.executeUpdate();
		}
	}

	// --- Permissões e isolamento ---

	@Test
	void ca15_oDiretorRecebe403EmTodasAsRotasENadaMuda() throws Exception {
		pessoa(lessa, "Sr. Lessa", "diretor", "diretor");
		ClienteDaApi diretor = entrar("diretor");
		Aberto aberto = abrir(marcela, julio);
		int antes = historicoDe(lessa, julio).size();

		List<MockHttpServletResponse> respostas = List.of(painel(diretor, julio),
				salvar(diretor, julio, aberto.salvar("Júlio Ramos", Map.of(lessa, "diretor"))),
				desativar(diretor, julio, "Saiu da empresa"), reativar(diretor, edson),
				chamar(diretor, get("/api/usuarios/" + julio + "/historico"), null));

		for (MockHttpServletResponse r : respostas) {
			assertThat(r.getStatus()).isEqualTo(403);
			assertThat(r.getContentType()).contains("application/problem+json");
		}
		assertThat(BancoComoDono.vinculosDe(julio)).containsExactly(lessa + ":trafego:true");
		assertThat(historicoDe(lessa, julio)).hasSize(antes);
	}

	@Test
	void ca16_oAdminDeBRecebe404ComOIdDeUmaPessoaDeA() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID deA = pessoa(a, "Pessoa de A", "pessoa.a", "trafego");
		pessoa(b, "Admin de B", "admin.b", "administrador");
		ClienteDaApi adminDeB = entrar("admin.b");
		String corpo = "{\"versao\": 0, \"nome\": \"Outro Nome\", \"acessos\": [{\"empresaId\": \"%s\", \"perfil\": "
				+ "\"diretor\", \"versao\": 0}]}";

		List<MockHttpServletResponse> respostas = List.of(painel(adminDeB, deA),
				salvar(adminDeB, deA, corpo.formatted(b)), salvar(adminDeB, deA, "{\"versao\": 0, \"nome\": \"Outro\"}"),
				desativar(adminDeB, deA, "Saiu da empresa"), reativar(adminDeB, deA),
				chamar(adminDeB, get("/api/usuarios/" + deA + "/historico"), null));

		for (MockHttpServletResponse r : respostas) {
			assertThat(r.getStatus()).isEqualTo(404);
			assertThat(json(r, "$.title")).isEqualTo("Usuário não encontrado.");
		}
		assertThat(BancoComoDono.vinculosDe(deA)).containsExactly(a + ":trafego:true");
		assertThat(historicoDe(a, deA)).isEmpty();
		assertThat(historicoDe(b, deA)).isEmpty();
		assertThat(new ClienteDaApi(mvc).entrar(email("pessoa.a"), SENHA, false).getStatus()).isEqualTo(200);
	}

	@Test
	void ca17_ca18_oHistoricoDoPainelSoTemAsEntradasDaEmpresaDaSessao() throws Exception {
		UUID vale = BancoComoDono.criarEmpresa("Expresso Vale Sereno " + sufixo, true);
		UUID patricia = pessoa(lessa, "Patrícia Moura", "patricia", "administrativo");
		BancoComoDono.vincular(vale, patricia, "administrativo", true);

		// CA-18: sem nenhuma entrada, a lista vem vazia (a tela mostra "Nenhuma alteração registrada…").
		MockHttpServletResponse vazio = chamar(marcela, get("/api/usuarios/" + patricia + "/historico"), null);
		assertThat(vazio.getStatus()).isEqualTo(200);
		assertThat(json(vazio, "$.total")).isEqualTo("0");
		assertThat(json(vazio, "$.temMais")).isEqualTo("false");

		ClienteDaApi equipeNoVale = equipeMoviaNa(vale);
		Aberto noVale = abrir(equipeNoVale, patricia);
		assertThat(salvar(equipeNoVale, patricia, noVale.salvar("Patrícia Moura", Map.of(vale, "trafego"))).getStatus())
			.isEqualTo(200);
		assertThat(historicoDe(vale, patricia)).hasSize(1);
		assertThat(desativar(marcela, patricia, "Saiu da empresa").getStatus()).isEqualTo(200);

		MockHttpServletResponse h = chamar(marcela, get("/api/usuarios/" + patricia + "/historico"), null);

		assertThat(json(h, "$.total")).isEqualTo("1");
		assertThat(json(h, "$.itens[0].operacao")).isEqualTo("desativacao");
		assertThat(h.getContentAsString()).doesNotContain("trafego").doesNotContain(vale.toString());

		// "Ver mais antigas": 10 por vez.
		for (int i = 0; i < 11; i++) {
			assertThat(reativar(marcela, patricia).getStatus()).isEqualTo(200);
			assertThat(desativar(marcela, patricia, "Volta " + i).getStatus()).isEqualTo(200);
		}
		MockHttpServletResponse primeira = chamar(marcela, get("/api/usuarios/" + patricia + "/historico"), null);
		assertThat(json(primeira, "$.itens.length()")).isEqualTo("10");
		assertThat(json(primeira, "$.temMais")).isEqualTo("true");
		assertThat(json(primeira, "$.itens[0].motivo")).isEqualTo("Volta 10");
	}

}
