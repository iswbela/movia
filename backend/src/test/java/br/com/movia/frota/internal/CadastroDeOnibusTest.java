package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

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
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/** Cadastro, edição, desativação, reativação e histórico de ônibus (demanda 006). */
@AutoConfigureMockMvc
class CadastroDeOnibusTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	static final String NOVO_1019 = """
			{"prefixo": "1019", "placa": "rta4c21", "tipo": "micro", "modelo": "Volare W9 Fly", "carroceria": "",
			 "ano": 2025, "lugares": 30, "kmAtual": null, "arCondicionado": true, "acessibilidade": false}""";

	@Autowired
	MockMvc mvc;

	@Autowired
	Veiculos veiculos;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	HistoricoDeRegistros historico;

	@Autowired
	ServicoDeOnibus servico;

	record Cenario(UUID empresa, ClienteDaApi admin, UUID onibus1009) {
	}

	ClienteDaApi entrar(UUID empresa, String perfil, String nome) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario(nome, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	UUID criarNoBanco(UUID empresa, String prefixo, String placa) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> veiculos
					.save(new Veiculo(empresa, prefixo, placa, "onibus", "Mercedes-Benz OF-1721", "Caio Apache Vip", 2017,
							46, 778_310, true, false))
					.getId()));
	}

	Cenario cenario() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID onibus = criarNoBanco(empresa, "1009", "HDP0R23");
		return new Cenario(empresa, entrar(empresa, "administrador", "Admin da Empresa"), onibus);
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo) throws Exception {
		req = api.comSessao(req).with(csrf());
		if (corpo != null) {
			req = req.contentType(MediaType.APPLICATION_JSON).content(corpo);
		}
		return mvc.perform(req).andReturn().getResponse();
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object v = JsonPath.read(r.getContentAsString(), caminho);
		return v == null ? null : v.toString();
	}

	List<HistoricoDeRegistros.Entrada> historicoDe(UUID empresa, UUID onibus) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("onibus", onibus, 0, 50).itens()));
	}

	String edicao(int versao, String placa, Integer km, boolean acessibilidade) {
		return """
				{"versao": %d, "placa": "%s", "tipo": "onibus", "modelo": "Mercedes-Benz OF-1721",
				 "carroceria": "Caio Apache Vip", "ano": 2017, "lugares": 46, "kmAtual": %s,
				 "arCondicionado": true, "acessibilidade": %s}""".formatted(versao, placa, km, acessibilidade);
	}

	// --- Novo ---

	@Test
	void ca9_cadastraNormalizaERegistraACriacaoComOAutor() throws Exception {
		Cenario c = cenario();

		MockHttpServletResponse r = chamar(c.admin(), post("/api/onibus"), NOVO_1019);

		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(json(r, "$.placa")).isEqualTo("RTA4C21");
		assertThat(json(r, "$.carroceria")).isNull();
		assertThat(json(r, "$.kmAtual")).isNull();
		UUID id = UUID.fromString(json(r, "$.id"));
		HistoricoDeRegistros.Entrada criacao = historicoDe(c.empresa(), id).getFirst();
		assertThat(criacao.operacao().codigo()).isEqualTo("criacao");
		assertThat(criacao.autorNome()).isEqualTo("Admin da Empresa");
		assertThat(criacao.alteracoes()).extracting(HistoricoDeRegistros.Alteracao::campo).doesNotContain("versao");
	}

	@Test
	void ca13_aApiValidaCadaCampoComAsMensagensDaTela() throws Exception {
		Cenario c = cenario();

		MockHttpServletResponse r = chamar(c.admin(), post("/api/onibus"), """
				{"prefixo": "10 19", "placa": "AB12", "tipo": "micro", "modelo": " ", "ano": 1990, "lugares": 61,
				 "kmAtual": -1, "arCondicionado": true, "acessibilidade": false}""");

		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(r.getContentType()).startsWith("application/problem+json");
		assertThat(json(r, "$.erros.prefixo")).isEqualTo("Use letras, números ou hífen (até 10)");
		assertThat(json(r, "$.erros.placa")).isEqualTo("Placa no formato ABC1D23");
		assertThat(json(r, "$.erros.modelo")).isEqualTo("Informe o modelo");
		assertThat(json(r, "$.erros.ano")).startsWith("Ano entre 1995 e ");
		assertThat(json(r, "$.erros.lugares")).isEqualTo("Entre 8 e 60 lugares");
		assertThat(json(r, "$.erros.kmAtual")).isEqualTo("Km entre 0 e 9.999.999");
		assertThat(chamar(c.admin(), post("/api/onibus"), NOVO_1019.replace("rta4c21", "RTA4321")).getStatus())
			.as("placa no padrão antigo é aceita")
			.isEqualTo(201);
	}

	@Test
	void ca12_ca13_prefixoEPlacaRepetidosNaEmpresa_inclusiveDesativado() throws Exception {
		Cenario c = cenario();
		UUID u1008 = criarNoBanco(c.empresa(), "1008", "GKK7F82");
		chamar(c.admin(), post("/api/onibus/" + u1008 + "/desativar"), "{\"motivo\": \"vendido\"}");

		MockHttpServletResponse repetidos = chamar(c.admin(), post("/api/onibus"),
				NOVO_1019.replace("1019", "1009").replace("rta4c21", "hdp-0r23"));
		assertThat(repetidos.getStatus()).isEqualTo(422);
		assertThat(json(repetidos, "$.erros.prefixo")).isEqualTo("Já existe o ônibus 1009. Use outro prefixo.");
		assertThat(json(repetidos, "$.erros.placa")).isEqualTo("Essa placa já é do ônibus 1009.");

		MockHttpServletResponse desativado = chamar(c.admin(), post("/api/onibus"), NOVO_1019.replace("1019", "1008"));
		assertThat(json(desativado, "$.erros.prefixo"))
			.isEqualTo("Já existe o ônibus 1008 (desativado). Use outro prefixo.");
	}

	@Test
	void ca13_cadastrosSimultaneosComOMesmoPrefixo_soUmEhGravado() throws Exception {
		Cenario c = cenario();
		int tentativas = 6;
		ExecutorService executor = Executors.newFixedThreadPool(tentativas);
		CountDownLatch largada = new CountDownLatch(1);
		List<Future<Integer>> resultados = new ArrayList<>();
		for (int i = 0; i < tentativas; i++) {
			String placa = "SIM" + i + "A" + (10 + i);
			resultados.add(executor.submit(() -> {
				largada.await();
				try {
					EmpresaContexto.executarComo(c.empresa(), () -> servico.cadastrar(new ServicoDeOnibus.Dados("2001",
							placa, "van", "Renault Master", null, 2024, 16, null, true, false)));
					return 201;
				}
				catch (ProblemaDaFrota problema) {
					assertThat(problema.erros()).containsEntry("prefixo", "Já existe o ônibus 2001. Use outro prefixo.");
					return 422;
				}
			}));
		}
		largada.countDown();
		List<Integer> status = new ArrayList<>();
		for (Future<Integer> f : resultados) {
			status.add(f.get());
		}
		executor.shutdown();

		assertThat(status).containsOnlyOnce(201);
		assertThat(status).filteredOn(s -> s == 422).hasSize(tentativas - 1);
	}

	@Test
	void ca14_mesmoPrefixoEPlacaSaoAceitosEmOutraEmpresa() throws Exception {
		Cenario a = cenario();
		UUID b = BancoComoDono.criarEmpresa(true);
		ClienteDaApi adminB = entrar(b, "administrador", "Admin B");

		MockHttpServletResponse r = chamar(adminB, post("/api/onibus"),
				NOVO_1019.replace("1019", "1009").replace("rta4c21", "HDP0R23"));

		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(r.getContentAsString()).doesNotContain(a.onibus1009().toString());
	}

	// --- Editar ---

	@Test
	void ca16_editarRegistraSoOsCamposQueMudaram() throws Exception {
		Cenario c = cenario();

		MockHttpServletResponse r = chamar(c.admin(), put("/api/onibus/" + c.onibus1009()),
				edicao(0, "HDP0R23", 781_200, true));

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.mudancas")).isEqualTo("2");
		assertThat(json(r, "$.onibus.kmAtual")).isEqualTo("781200");
		HistoricoDeRegistros.Entrada ultima = historicoDe(c.empresa(), c.onibus1009()).getFirst();
		assertThat(ultima.operacao().codigo()).isEqualTo("alteracao");
		assertThat(ultima.autorNome()).isEqualTo("Admin da Empresa");
		assertThat(ultima.alteracoes()).containsExactlyInAnyOrder(
				new HistoricoDeRegistros.Alteracao("kmAtual", "778310", "781200", false),
				new HistoricoDeRegistros.Alteracao("acessibilidade", "false", "true", false));
	}

	@Test
	void ca17_oPrefixoNaoMuda() throws Exception {
		Cenario c = cenario();

		MockHttpServletResponse r = chamar(c.admin(), put("/api/onibus/" + c.onibus1009()),
				edicao(0, "HDP0R23", 778_310, false).replace("{", "{\"prefixo\": \"9999\", "));

		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(json(r, "$.erros.prefixo")).isEqualTo("O prefixo não muda depois de cadastrado.");
		assertThat(json(chamar(c.admin(), get("/api/onibus/" + c.onibus1009()), null), "$.prefixo")).isEqualTo("1009");
	}

	@Test
	void ca18_salvarSemMudarNadaNaoGeraHistorico() throws Exception {
		Cenario c = cenario();
		int antes = historicoDe(c.empresa(), c.onibus1009()).size();

		MockHttpServletResponse r = chamar(c.admin(), put("/api/onibus/" + c.onibus1009()),
				edicao(0, "HDP0R23", 778_310, false));

		assertThat(json(r, "$.mudancas")).isEqualTo("0");
		assertThat(historicoDe(c.empresa(), c.onibus1009())).hasSize(antes);
	}

	@Test
	void ca19_quemSalvaDepoisComVersaoAntigaRecebe409() throws Exception {
		Cenario c = cenario();
		ClienteDaApi outroAdmin = entrar(c.empresa(), "administrador", "Patrícia Moura");

		assertThat(chamar(outroAdmin, put("/api/onibus/" + c.onibus1009()), edicao(0, "HDP0R23", 790_000, false))
			.getStatus()).isEqualTo(200);
		MockHttpServletResponse depois = chamar(c.admin(), put("/api/onibus/" + c.onibus1009()),
				edicao(0, "HDP0R23", 781_200, true));

		assertThat(depois.getStatus()).isEqualTo(409);
		assertThat(json(depois, "$.title")).startsWith("Este ônibus foi alterado por outra pessoa");
		List<HistoricoDeRegistros.Entrada> entradas = historicoDe(c.empresa(), c.onibus1009());
		assertThat(entradas.getFirst().autorNome()).isEqualTo("Patrícia Moura");
		assertThat(entradas.getFirst().alteracoes()).extracting(HistoricoDeRegistros.Alteracao::depois)
			.containsExactly("790000");
	}

	// --- Desativar e reativar ---

	@Test
	void ca20_ca21_desativarComMotivoRegistraEBloqueiaAEdicao() throws Exception {
		Cenario c = cenario();

		MockHttpServletResponse r = chamar(c.admin(), post("/api/onibus/" + c.onibus1009() + "/desativar"),
				"{\"motivo\": \"vendido\"}");

		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.motivo")).isEqualTo("Vendido");
		MockHttpServletResponse ficha = chamar(c.admin(), get("/api/onibus/" + c.onibus1009()), null);
		assertThat(json(ficha, "$.ativo")).isEqualTo("false");
		assertThat(json(ficha, "$.motivoDesativacao")).isEqualTo("vendido");
		assertThat(json(ficha, "$.desativadoEm")).isNotNull();
		HistoricoDeRegistros.Entrada ultima = historicoDe(c.empresa(), c.onibus1009()).getFirst();
		assertThat(ultima.operacao().codigo()).isEqualTo("desativacao");
		assertThat(ultima.motivo()).isEqualTo("Vendido");

		MockHttpServletResponse edicao = chamar(c.admin(), put("/api/onibus/" + c.onibus1009()),
				edicao(1, "HDP0R23", 1, false));
		assertThat(edicao.getStatus()).isEqualTo(409);
		assertThat(json(edicao, "$.title")).isEqualTo("Ônibus desativado não pode ser editado. Reative antes.");
	}

	@Test
	void ca22_ca23_motivoObrigatorioDaListaEDesativarDuasVezes() throws Exception {
		Cenario c = cenario();
		String rota = "/api/onibus/" + c.onibus1009() + "/desativar";
		int antes = historicoDe(c.empresa(), c.onibus1009()).size();

		for (String corpo : List.of("{}", "{\"motivo\": \"   \"}")) {
			MockHttpServletResponse r = chamar(c.admin(), post(rota), corpo);
			assertThat(r.getStatus()).isEqualTo(422);
			assertThat(json(r, "$.title")).isEqualTo("Informe o motivo.");
		}
		MockHttpServletResponse roubado = chamar(c.admin(), post(rota), "{\"motivo\": \"Roubado\"}");
		assertThat(roubado.getStatus()).isEqualTo(422);
		assertThat(json(roubado, "$.title")).isEqualTo("Escolha o motivo: vendido, sucata ou devolvido.");
		assertThat(historicoDe(c.empresa(), c.onibus1009())).hasSize(antes);

		chamar(c.admin(), post(rota), "{\"motivo\": \"sucata\"}");
		MockHttpServletResponse deNovo = chamar(c.admin(), post(rota), "{\"motivo\": \"sucata\"}");
		assertThat(deNovo.getStatus()).isEqualTo(409);
		assertThat(json(deNovo, "$.title")).isEqualTo("Este ônibus já está desativado.");
	}

	@Test
	void ca24_reativarVoltaParaAFrotaERegistra() throws Exception {
		Cenario c = cenario();
		chamar(c.admin(), post("/api/onibus/" + c.onibus1009() + "/desativar"), "{\"motivo\": \"devolvido\"}");

		MockHttpServletResponse r = chamar(c.admin(), post("/api/onibus/" + c.onibus1009() + "/reativar"), null);

		assertThat(r.getStatus()).isEqualTo(204);
		assertThat(json(chamar(c.admin(), get("/api/onibus/" + c.onibus1009()), null), "$.ativo")).isEqualTo("true");
		assertThat(historicoDe(c.empresa(), c.onibus1009()).getFirst().operacao().codigo()).isEqualTo("reativacao");
		MockHttpServletResponse deNovo = chamar(c.admin(), post("/api/onibus/" + c.onibus1009() + "/reativar"), null);
		assertThat(deNovo.getStatus()).isEqualTo(409);
		assertThat(json(deNovo, "$.title")).isEqualTo("Este ônibus já está na frota.");
	}

	// --- Histórico, permissões e isolamento ---

	@Test
	void ca25_ca28_rotaDoHistoricoPaginadaDoMaisRecente() throws Exception {
		Cenario c = cenario();
		for (int i = 1; i <= 11; i++) {
			chamar(c.admin(), put("/api/onibus/" + c.onibus1009()), edicao(i - 1, "HDP0R23", 778_310 + i, false));
		}

		MockHttpServletResponse primeira = chamar(c.admin(), get("/api/onibus/" + c.onibus1009() + "/historico"), null);
		assertThat(JsonPath.<List<?>>read(primeira.getContentAsString(), "$.itens")).hasSize(10);
		assertThat(json(primeira, "$.temMais")).isEqualTo("true");
		assertThat(json(primeira, "$.itens[0].alteracoes[0].depois")).isEqualTo("778321");
		MockHttpServletResponse segunda = chamar(c.admin(),
				get("/api/onibus/" + c.onibus1009() + "/historico").param("pagina", "1"), null);
		// Criação + 11 alterações = 12 entradas: 10 na primeira página e 2 na segunda, a última é a criação.
		assertThat(JsonPath.<List<?>>read(segunda.getContentAsString(), "$.itens")).hasSize(2);
		assertThat(json(segunda, "$.itens[1].operacao")).isEqualTo("criacao");
		assertThat(json(segunda, "$.temMais")).isEqualTo("false");

		ClienteDaApi cliente = entrar(c.empresa(), "cliente", "Cliente");
		assertThat(chamar(cliente, get("/api/onibus/" + c.onibus1009() + "/historico"), null).getStatus()).isEqualTo(403);
	}

	@Test
	void ca29_ca30_soOsAdministradoresAlteram_osDemaisSoConsultam() throws Exception {
		Cenario c = cenario();

		for (String perfil : List.of("diretor", "administrativo", "trafego", "manutencao")) {
			ClienteDaApi api = entrar(c.empresa(), perfil, "Usuário " + perfil);
			assertThat(chamar(api, get("/api/onibus/" + c.onibus1009()), null).getStatus()).as(perfil).isEqualTo(200);
			assertThat(chamar(api, get("/api/onibus/" + c.onibus1009() + "/historico"), null).getStatus()).as(perfil)
				.isEqualTo(200);
			for (MockHttpServletResponse r : List.of(chamar(api, post("/api/onibus"), NOVO_1019),
					chamar(api, put("/api/onibus/" + c.onibus1009()), edicao(0, "HDP0R23", 1, false)),
					chamar(api, post("/api/onibus/" + c.onibus1009() + "/desativar"), "{\"motivo\": \"vendido\"}"),
					chamar(api, post("/api/onibus/" + c.onibus1009() + "/reativar"), null))) {
				assertThat(r.getStatus()).as(perfil).isEqualTo(403);
				assertThat(json(r, "$.title")).isEqualTo("Seu perfil não tem acesso a esta área.");
			}
		}
		assertThat(json(chamar(c.admin(), get("/api/onibus/" + c.onibus1009()), null), "$.kmAtual")).isEqualTo("778310");
	}

	@Test
	void ca32_ca33_idDeOutraEmpresaResponde404EmTodasAsRotas() throws Exception {
		Cenario a = cenario();
		UUID b = BancoComoDono.criarEmpresa(true);
		ClienteDaApi adminB = entrar(b, "administrador", "Admin B");
		String rota = "/api/onibus/" + a.onibus1009();
		int antes = historicoDe(a.empresa(), a.onibus1009()).size();

		for (MockHttpServletResponse r : List.of(chamar(adminB, get(rota), null),
				chamar(adminB, put(rota), edicao(0, "HDP0R23", 1, false)),
				chamar(adminB, post(rota + "/desativar"), "{\"motivo\": \"vendido\"}"),
				chamar(adminB, post(rota + "/reativar"), null), chamar(adminB, get(rota + "/historico"), null))) {
			assertThat(r.getStatus()).isEqualTo(404);
			assertThat(json(r, "$.title")).isEqualTo("Ônibus não encontrado.");
		}
		assertThat(historicoDe(a.empresa(), a.onibus1009())).hasSize(antes);
		assertThat(historicoDe(b, a.onibus1009())).isEmpty();
	}

	@Test
	void listaTrazOsDesativadosComDataEMotivo() throws Exception {
		Cenario c = cenario();
		chamar(c.admin(), post("/api/onibus/" + c.onibus1009() + "/desativar"), "{\"motivo\": \"vendido\"}");

		MockHttpServletResponse lista = chamar(c.admin(), get("/api/onibus"), null);

		assertThat(json(lista, "$[0].ativo")).isEqualTo("false");
		assertThat(json(lista, "$[0].motivoDesativacao")).isEqualTo("vendido");
		assertThat(JsonPath.<Map<String, Object>>read(lista.getContentAsString(), "$[0]")).containsKey("desativadoEm");
	}

}
