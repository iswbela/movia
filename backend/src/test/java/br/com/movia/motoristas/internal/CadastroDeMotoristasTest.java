package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.Operacao;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;
import tools.jackson.databind.json.JsonMapper;

/** Cadastrar, editar, desativar e reativar motoristas, com histórico (demanda 013b). */
@AutoConfigureMockMvc
@ExtendWith(OutputCaptureExtension.class)
class CadastroDeMotoristasTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final JsonMapper JSON = JsonMapper.builder().build();
	// Lívia Moreira (013b, "Dados de teste"): CPF e CNH de exemplo, válidos.
	static final String CPF_LIVIA = "12345678909";
	static final String CNH_LIVIA = "12345678900";

	@Autowired
	MockMvc mvc;

	@Autowired
	Motoristas motoristas;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	HistoricoDeRegistros historico;

	record Usuario(ClienteDaApi api, UUID id, String nome) {
	}

	Usuario entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		String nome = "Usuário " + perfil;
		UUID usuario = BancoComoDono.criarUsuario(nome, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return new Usuario(api, usuario, nome);
	}

	UUID criarMotorista(UUID empresa, String nome, String cpf, String cnh, String telefone) {
		return EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> motoristas
			.saveAndFlush(new Motorista(empresa, nome, cpf, telefone, cnh, "D", LocalDate.of(2020, 11, 20)))
			.getId()));
	}

	/** Hélio Correia como no seed (013a): (31) 90000-1025, categoria D. */
	UUID criarHelio(UUID empresa) {
		return criarMotorista(empresa, "Hélio Correia", "02577191057", "00000253824", "31900001025");
	}

	static Map<String, Object> livia() {
		return Map.of("nome", "Lívia Moreira", "cpf", CPF_LIVIA, "telefone", "31 98877-6655", "cnhNumero", CNH_LIVIA,
				"cnhCategoria", "D", "admissao", "2026-10-01");
	}

	static Map<String, Object> com(Map<String, Object> base, Object... chavesEValores) {
		Map<String, Object> copia = new java.util.HashMap<>(base);
		for (int i = 0; i < chavesEValores.length; i += 2) {
			copia.put((String) chavesEValores[i], chavesEValores[i + 1]);
		}
		return copia;
	}

	MockHttpServletResponse cadastrar(ClienteDaApi api, Map<String, Object> corpo) throws Exception {
		return mvc.perform(api.comSessao(post("/api/motoristas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(JSON.writeValueAsString(corpo))).andReturn().getResponse();
	}

	MockHttpServletResponse editar(ClienteDaApi api, UUID id, Map<String, Object> corpo) throws Exception {
		return mvc.perform(api.comSessao(put("/api/motoristas/" + id)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(JSON.writeValueAsString(corpo))).andReturn().getResponse();
	}

	MockHttpServletResponse desativar(ClienteDaApi api, UUID id, String motivo) throws Exception {
		var req = api.comSessao(post("/api/motoristas/" + id + "/desativar")).with(csrf());
		if (motivo != null) {
			req.contentType(MediaType.APPLICATION_JSON).content(JSON.writeValueAsString(Map.of("motivo", motivo)));
		}
		return mvc.perform(req).andReturn().getResponse();
	}

	MockHttpServletResponse reativar(ClienteDaApi api, UUID id) throws Exception {
		return mvc.perform(api.comSessao(post("/api/motoristas/" + id + "/reativar")).with(csrf()))
			.andReturn()
			.getResponse();
	}

	MockHttpServletResponse ficha(ClienteDaApi api, UUID id) throws Exception {
		return mvc.perform(api.comSessao(get("/api/motoristas/" + id))).andReturn().getResponse();
	}

	MockHttpServletResponse historicoPelaApi(ClienteDaApi api, UUID id, int pagina) throws Exception {
		return mvc.perform(api.comSessao(get("/api/motoristas/" + id + "/historico?pagina=" + pagina)))
			.andReturn()
			.getResponse();
	}

	/** Dados da edição a partir da ficha: CPF e CNH ausentes (manter os atuais). */
	Map<String, Object> edicaoDe(ClienteDaApi api, UUID id) throws Exception {
		String json = ficha(api, id).getContentAsString();
		Map<String, Object> e = new java.util.HashMap<>();
		e.put("versao", JsonPath.read(json, "$.versao"));
		e.put("nome", JsonPath.read(json, "$.nome"));
		e.put("telefone", JsonPath.read(json, "$.telefone"));
		e.put("cnhCategoria", JsonPath.read(json, "$.cnhCategoria"));
		e.put("admissao", JsonPath.read(json, "$.admissao"));
		return e;
	}

	List<HistoricoDeRegistros.Entrada> historicoDe(UUID empresa, UUID motorista) {
		return EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("motorista", motorista, 0, 50).itens()));
	}

	static String erro(MockHttpServletResponse r, String campo) throws Exception {
		return JsonPath.read(r.getContentAsString(), "$.erros." + campo);
	}

	@Test
	void ca5_adminCadastraLivia_eOHistoricoGuardaCpfECnhSemValor() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		Usuario admin = entrarComo(empresa, "administrador");

		MockHttpServletResponse r = cadastrar(admin.api(), livia());
		assertThat(r.getStatus()).isEqualTo(201);
		String json = r.getContentAsString();
		assertThat((String) JsonPath.read(json, "$.cpfMascarado")).isEqualTo("***.456.789-**");
		assertThat((String) JsonPath.read(json, "$.cnhNumeroMascarado")).isEqualTo("*******8900");
		assertThat((String) JsonPath.read(json, "$.telefone")).isEqualTo("31988776655");
		assertThat((Boolean) JsonPath.read(json, "$.ativo")).isTrue();
		assertThat(json).doesNotContain(CPF_LIVIA, CNH_LIVIA);

		UUID id = UUID.fromString(JsonPath.read(json, "$.id"));
		HistoricoDeRegistros.Entrada criacao = historicoDe(empresa, id).getFirst();
		assertThat(criacao.operacao()).isEqualTo(Operacao.CRIACAO);
		assertThat(criacao.autorNome()).isEqualTo(admin.nome());
		assertThat(criacao.alteracoes()).contains(new HistoricoDeRegistros.Alteracao("cpf", null, null, true),
				new HistoricoDeRegistros.Alteracao("cnhNumero", null, null, true));
		assertThat(criacao.alteracoes()).extracting(HistoricoDeRegistros.Alteracao::campo).doesNotContain("versao");
		assertThat(JSON.writeValueAsString(criacao)).doesNotContain(CPF_LIVIA, CNH_LIVIA);
	}

	@Test
	void ca7_aApiRecusaFormatosComAsMensagensDaTela() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();

		Map<String, String> casos = Map.of("cpf", "12345678900", "telefone", "98877-6655", "cnhNumero", "1234");
		assertThat(erro(cadastrar(admin, com(livia(), "cpf", "123.456.789-00")), "cpf"))
			.isEqualTo("CPF inválido. Confira os números.");
		assertThat(erro(cadastrar(admin, com(livia(), "cpf", "111.111.111-11")), "cpf"))
			.isEqualTo("CPF inválido. Confira os números.");
		assertThat(erro(cadastrar(admin, com(livia(), "cpf", "1234567890")), "cpf"))
			.isEqualTo("CPF inválido. Confira os números.");
		assertThat(erro(cadastrar(admin, com(livia(), "telefone", casos.get("telefone"))), "telefone"))
			.isEqualTo("Telefone com DDD, ex.: (31) 91234-5678");
		assertThat(erro(cadastrar(admin, com(livia(), "cnhNumero", casos.get("cnhNumero"))), "cnhNumero"))
			.isEqualTo("A CNH tem 11 números");
		assertThat(erro(cadastrar(admin, com(livia(), "admissao", "2999-01-01")), "admissao"))
			.isEqualTo("A admissão não pode ser depois de hoje");
		assertThat(erro(cadastrar(admin, com(livia(), "admissao", "2026-02-31")), "admissao"))
			.isEqualTo("Informe uma data válida (dd/mm/aaaa)");
		assertThat(erro(cadastrar(admin, com(livia(), "cnhCategoria", "B")), "cnhCategoria"))
			.isEqualTo("Escolha a categoria da CNH");

		// Com pontuação e telefone fixo, passa.
		MockHttpServletResponse ok = cadastrar(admin,
				com(livia(), "cpf", "123.456.789-09", "telefone", "(31) 3333-4444"));
		assertThat(ok.getStatus()).isEqualTo(201);
		assertThat((String) JsonPath.read(ok.getContentAsString(), "$.telefone")).isEqualTo("3133334444");
	}

	@Test
	void ca6_obrigatoriosVaziosRecebem422ComCadaCampo() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();

		MockHttpServletResponse r = cadastrar(admin, Map.of());
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<Map<String, String>>read(r.getContentAsString(), "$.erros")).containsExactlyInAnyOrderEntriesOf(
				Map.of("nome", "Informe o nome", "cpf", "Informe o CPF", "telefone", "Informe o telefone", "cnhNumero",
						"Informe o número da CNH", "cnhCategoria", "Escolha a categoria da CNH"));
		assertThat(erro(cadastrar(admin, com(livia(), "nome", "x".repeat(121))), "nome"))
			.isEqualTo("Use até 120 caracteres");
	}

	@Test
	void ca8_cpfECnhRepetidosCitamQuemJaTem_inclusiveDesativado() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();
		criarMotorista(empresa, "Rogério Campos", "00933990731", "00000094535", "31900001009");
		UUID leandro = criarMotorista(empresa, "Leandro Fernandes", "01673022561", "00000161380", "31900001016");
		assertThat(desativar(admin, leandro, "saiu_da_empresa").getStatus()).isEqualTo(200);

		MockHttpServletResponse cnh = cadastrar(admin, com(livia(), "cnhNumero", "00000094535"));
		assertThat(cnh.getStatus()).isEqualTo(422);
		assertThat(erro(cnh, "cnhNumero")).isEqualTo("Esta CNH já é de Rogério Campos.");
		assertThat(erro(cadastrar(admin, com(livia(), "cpf", "016.730.225-61")), "cpf"))
			.isEqualTo("Este CPF já é de Leandro Fernandes (desativado).");

		assertThat(cadastrar(admin, livia()).getStatus()).isEqualTo(201);
		assertThat(erro(cadastrar(admin, com(livia(), "cnhNumero", "99999999999")), "cpf"))
			.isEqualTo("Este CPF já é de Lívia Moreira.");
		EmpresaContexto.executarComo(empresa,
				() -> transacao.executeWithoutResult(s -> assertThat(motoristas.count()).isEqualTo(3)));
	}

	@Test
	void ca9_respostaELogNaoRepetemCpfNemCnh_eCadastrosSimultaneosNaoDuplicam(CapturedOutput saida) throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();

		MockHttpServletResponse invalido = cadastrar(admin, com(livia(), "cpf", "12345678900", "cnhNumero", "1234567890"));
		assertThat(invalido.getStatus()).isEqualTo(422);
		assertThat(invalido.getContentType()).startsWith("application/problem+json");
		assertThat(invalido.getContentAsString()).doesNotContain("12345678900", "1234567890");

		ExecutorService duas = Executors.newFixedThreadPool(2);
		List<Callable<Integer>> tarefas = new ArrayList<>();
		for (int i = 0; i < 2; i++) {
			ClienteDaApi api = entrarComo(empresa, "administrador").api();
			tarefas.add(() -> cadastrar(api, livia()).getStatus());
		}
		List<Integer> status = new ArrayList<>();
		for (Future<Integer> f : duas.invokeAll(tarefas)) {
			status.add(f.get());
		}
		duas.shutdown();
		assertThat(status).containsExactlyInAnyOrder(201, 422);
		EmpresaContexto.executarComo(empresa,
				() -> transacao.executeWithoutResult(s -> assertThat(motoristas.count()).isEqualTo(1)));
		assertThat(saida.getAll()).doesNotContain(CPF_LIVIA, CNH_LIVIA, "12345678900");
	}

	@Test
	void ca10_mesmoCpfECnhEmOutraEmpresaSaoAceitos() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		criarMotorista(a, "Lívia de A", CPF_LIVIA, CNH_LIVIA, "31900000001");

		MockHttpServletResponse r = cadastrar(entrarComo(b, "administrador").api(), livia());
		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(r.getContentAsString()).doesNotContain("Lívia de A");
	}

	@Test
	void ca12_editarTelefoneCategoriaECpf_contaTresMudancasEOHistoricoNaoGuardaOCpf() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		Usuario admin = entrarComo(empresa, "administrador");
		UUID helio = criarHelio(empresa);

		Map<String, Object> e = edicaoDe(admin.api(), helio);
		e.put("telefone", "(31) 98765-1025");
		e.put("cnhCategoria", "E");
		e.put("cpf", "987.654.321-00");
		MockHttpServletResponse r = editar(admin.api(), helio, e);
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((Integer) JsonPath.read(r.getContentAsString(), "$.mudancas")).isEqualTo(3);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.motorista.cpfMascarado"))
			.isEqualTo("***.654.321-**");

		HistoricoDeRegistros.Entrada topo = historicoDe(empresa, helio).getFirst();
		assertThat(topo.operacao()).isEqualTo(Operacao.ALTERACAO);
		assertThat(topo.autorNome()).isEqualTo(admin.nome());
		assertThat(topo.alteracoes()).containsExactlyInAnyOrder(
				new HistoricoDeRegistros.Alteracao("telefone", "31900001025", "31987651025", false),
				new HistoricoDeRegistros.Alteracao("cnhCategoria", "D", "E", false),
				new HistoricoDeRegistros.Alteracao("cpf", null, null, true));
		assertThat(JSON.writeValueAsString(topo)).doesNotContain("02577191057", "98765432100");
	}

	@Test
	void ca13_editarSemCpfNemCnhMantemOsAtuais_eNaoGeraLeitura() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();
		UUID helio = criarHelio(empresa);

		String fichaJson = ficha(admin, helio).getContentAsString();
		assertThat(fichaJson).doesNotContain("02577191057", "00000253824");
		Map<String, Object> e = edicaoDe(admin, helio);
		e.put("nome", "Hélio Correia Filho");
		assertThat((Integer) JsonPath.read(editar(admin, helio, e).getContentAsString(), "$.mudancas")).isEqualTo(1);

		EmpresaContexto.executarComo(empresa, () -> transacao.executeWithoutResult(s -> {
			Motorista m = motoristas.findById(helio).orElseThrow();
			assertThat(m.getCpf()).isEqualTo("02577191057");
			assertThat(m.getCnhNumero()).isEqualTo("00000253824");
		}));
		assertThat(historicoDe(empresa, helio)).extracting(HistoricoDeRegistros.Entrada::operacao)
			.doesNotContain(Operacao.LEITURA);
	}

	@Test
	void ca14_salvarSemMudarNadaNaoGeraEntrada() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();
		UUID helio = criarHelio(empresa);
		int antes = historicoDe(empresa, helio).size();

		MockHttpServletResponse r = editar(admin, helio, edicaoDe(admin, helio));
		assertThat((Integer) JsonPath.read(r.getContentAsString(), "$.mudancas")).isZero();
		assertThat(historicoDe(empresa, helio)).hasSize(antes);
	}

	@Test
	void ca15_quemSalvaDepoisDeOutraPessoaRecebe409() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		Usuario admin = entrarComo(empresa, "administrador");
		Usuario outro = entrarComo(empresa, "administrador");
		UUID helio = criarHelio(empresa);
		Map<String, Object> doAdmin = edicaoDe(admin.api(), helio);
		Map<String, Object> doOutro = edicaoDe(outro.api(), helio);

		doOutro.put("telefone", "31911112222");
		assertThat(editar(outro.api(), helio, doOutro).getStatus()).isEqualTo(200);
		doAdmin.put("telefone", "31933334444");
		MockHttpServletResponse r = editar(admin.api(), helio, doAdmin);
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.title")).isEqualTo(
				"Este cadastro foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.");
		assertThat((String) JsonPath.read(ficha(admin.api(), helio).getContentAsString(), "$.telefone"))
			.isEqualTo("31911112222");
		assertThat(historicoDe(empresa, helio)).filteredOn(h -> h.operacao() == Operacao.ALTERACAO)
			.extracting(HistoricoDeRegistros.Entrada::autorNome)
			.containsExactly(outro.nome());
	}

	@Test
	void ca16_ca17_ca19_ca20_desativarComMotivo_naoEdita_eReativa() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		Usuario admin = entrarComo(empresa, "administrador");
		UUID leandro = criarMotorista(empresa, "Leandro Fernandes", "01673022561", "00000161380", "31900001016");
		Map<String, Object> edicao = edicaoDe(admin.api(), leandro);

		MockHttpServletResponse r = desativar(admin.api(), leandro, "saiu_da_empresa");
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((String) JsonPath.read(r.getContentAsString(), "$.motivo")).isEqualTo("Saiu da empresa");
		String json = ficha(admin.api(), leandro).getContentAsString();
		assertThat((Boolean) JsonPath.read(json, "$.ativo")).isFalse();
		assertThat((String) JsonPath.read(json, "$.motivoDesativacao")).isEqualTo("Saiu da empresa");
		assertThat((String) JsonPath.read(json, "$.desativadoEm")).isNotBlank();
		HistoricoDeRegistros.Entrada desativacao = historicoDe(empresa, leandro).getFirst();
		assertThat(desativacao.operacao()).isEqualTo(Operacao.DESATIVACAO);
		assertThat(desativacao.motivo()).isEqualTo("Saiu da empresa");
		assertThat(desativacao.autorNome()).isEqualTo(admin.nome());

		// CA-16: desativado não se edita.
		MockHttpServletResponse edicaoRecusada = editar(admin.api(), leandro, edicao);
		assertThat(edicaoRecusada.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(edicaoRecusada.getContentAsString(), "$.title"))
			.isEqualTo("Cadastro desativado não pode ser editado. Reative antes.");

		// CA-19: desativar de novo.
		MockHttpServletResponse deNovo = desativar(admin.api(), leandro, "saiu_da_empresa");
		assertThat(deNovo.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(deNovo.getContentAsString(), "$.title"))
			.isEqualTo("Este cadastro já está desativado.");

		// CA-20: reativar, e reativar de novo.
		assertThat(reativar(admin.api(), leandro).getStatus()).isEqualTo(204);
		assertThat(historicoDe(empresa, leandro).getFirst().operacao()).isEqualTo(Operacao.REATIVACAO);
		assertThat((Boolean) JsonPath.read(ficha(admin.api(), leandro).getContentAsString(), "$.ativo")).isTrue();
		MockHttpServletResponse reativarDeNovo = reativar(admin.api(), leandro);
		assertThat(reativarDeNovo.getStatus()).isEqualTo(409);
		assertThat((String) JsonPath.read(reativarDeNovo.getContentAsString(), "$.title"))
			.isEqualTo("Este cadastro já está ativo.");
	}

	@Test
	void ca18_motivoObrigatorioEDaLista() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();
		UUID helio = criarHelio(empresa);
		int antes = historicoDe(empresa, helio).size();

		for (String motivo : new String[] { null, "   " }) {
			MockHttpServletResponse r = desativar(admin, helio, motivo);
			assertThat(r.getStatus()).isEqualTo(422);
			assertThat((String) JsonPath.read(r.getContentAsString(), "$.title")).isEqualTo("Informe o motivo.");
		}
		MockHttpServletResponse foraDaLista = desativar(admin, helio, "Aposentou");
		assertThat(foraDaLista.getStatus()).isEqualTo(422);
		assertThat((String) JsonPath.read(foraDaLista.getContentAsString(), "$.title"))
			.isEqualTo("Escolha o motivo: saiu da empresa, mudou de função, cadastro por engano ou outros.");
		assertThat((Boolean) JsonPath.read(ficha(admin, helio).getContentAsString(), "$.ativo")).isTrue();
		assertThat(historicoDe(empresa, helio)).hasSize(antes);

		// "Outros" é o quarto motivo (resposta da Isabela à P-1).
		MockHttpServletResponse outros = desativar(admin, helio, "outros");
		assertThat(outros.getStatus()).isEqualTo(200);
		assertThat((String) JsonPath.read(outros.getContentAsString(), "$.motivo")).isEqualTo("Outros");
		assertThat(historicoDe(empresa, helio).getFirst().motivo()).isEqualTo("Outros");
	}

	@Test
	void ca21_ca22_ca25_rotaDoHistoricoSemLeiturasComPaginacaoEPermissoes() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();
		ClienteDaApi diretor = entrarComo(empresa, "diretor").api();
		ClienteDaApi trafego = entrarComo(empresa, "trafego").api();
		String id = JsonPath.read(cadastrar(admin, livia()).getContentAsString(), "$.id");
		UUID livia = UUID.fromString(id);
		for (int i = 0; i < 11; i++) {
			Map<String, Object> e = edicaoDe(admin, livia);
			e.put("telefone", "319000000" + (10 + i));
			editar(admin, livia, e);
		}
		mvc.perform(diretor.comSessao(post("/api/motoristas/" + livia + "/mostrar/cpf")).with(csrf()));

		// CA-21: a leitura fica gravada, mas a rota da ficha mostra só as 12 alterações (1 criação + 11).
		assertThat(historicoDe(empresa, livia)).extracting(HistoricoDeRegistros.Entrada::operacao)
			.contains(Operacao.LEITURA);
		String pagina0 = historicoPelaApi(trafego, livia, 0).getContentAsString();
		assertThat(JsonPath.<List<Object>>read(pagina0, "$.itens")).hasSize(10);
		assertThat((Boolean) JsonPath.read(pagina0, "$.temMais")).isTrue();
		assertThat((Integer) JsonPath.read(pagina0, "$.total")).isEqualTo(12);
		assertThat(JsonPath.<List<String>>read(pagina0, "$.itens[*].operacao")).containsOnly("alteracao");
		assertThat(pagina0).doesNotContain(CPF_LIVIA);
		String pagina1 = historicoPelaApi(diretor, livia, 1).getContentAsString();
		assertThat(JsonPath.<List<String>>read(pagina1, "$.itens[*].operacao")).containsExactly("alteracao", "criacao");
		assertThat((Boolean) JsonPath.read(pagina1, "$.temMais")).isFalse();

		for (String perfil : List.of("manutencao", "cliente")) {
			assertThat(historicoPelaApi(entrarComo(empresa, perfil).api(), livia, 0).getStatus()).as(perfil)
				.isEqualTo(403);
		}
		assertThat(historicoPelaApi(diretor, UUID.randomUUID(), 0).getStatus()).isEqualTo(404);
	}

	@Test
	void ca26_quemSoConsultaRecebe403AoAlterar_eNadaMuda() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID helio = criarHelio(empresa);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();
		Map<String, Object> edicao = edicaoDe(admin, helio);
		edicao.put("telefone", "31911112222");
		int antes = historicoDe(empresa, helio).size();

		for (String perfil : List.of("diretor", "administrativo", "trafego")) {
			ClienteDaApi api = entrarComo(empresa, perfil).api();
			for (MockHttpServletResponse r : List.of(cadastrar(api, livia()), editar(api, helio, edicao),
					desativar(api, helio, "saiu_da_empresa"), reativar(api, helio))) {
				assertThat(r.getStatus()).as(perfil).isEqualTo(403);
				assertThat(r.getContentType()).startsWith("application/problem+json");
			}
		}
		EmpresaContexto.executarComo(empresa,
				() -> transacao.executeWithoutResult(s -> assertThat(motoristas.count()).isEqualTo(1)));
		assertThat(historicoDe(empresa, helio)).hasSize(antes);
	}

	@Test
	void ca27_ca28_administradorDeOutraEmpresaRecebe404EmTudo() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID x = criarHelio(a);
		UUID deB = criarMotorista(b, "Motorista de B", CPF_LIVIA, CNH_LIVIA, "31900000002");
		ClienteDaApi adminA = entrarComo(a, "administrador").api();
		ClienteDaApi adminB = entrarComo(b, "administrador").api();
		Map<String, Object> edicao = edicaoDe(adminA, x);
		int antes = historicoDe(a, x).size();

		for (MockHttpServletResponse r : List.of(editar(adminB, x, edicao), desativar(adminB, x, "saiu_da_empresa"),
				reativar(adminB, x), historicoPelaApi(adminB, x, 0))) {
			assertThat(r.getStatus()).isEqualTo(404);
		}
		assertThat(historicoDe(a, x)).hasSize(antes);
		assertThat((Boolean) JsonPath.read(ficha(adminA, x).getContentAsString(), "$.ativo")).isTrue();

		// CA-28: o histórico de um motorista de B só traz entradas de B.
		String json = historicoPelaApi(adminB, deB, 0).getContentAsString();
		assertThat((Integer) JsonPath.read(json, "$.total")).isEqualTo(1);
		assertThat(historicoDe(b, deB)).extracting(HistoricoDeRegistros.Entrada::registroId).containsOnly(deB);
	}

	@Test
	void cpfValido() {
		assertThat(ServicoDeMotoristas.cpfValido("12345678909")).isTrue();
		assertThat(ServicoDeMotoristas.cpfValido("98765432100")).isTrue();
		assertThat(ServicoDeMotoristas.cpfValido("00933990731")).isTrue();
		assertThat(ServicoDeMotoristas.cpfValido("12345678900")).isFalse();
		assertThat(ServicoDeMotoristas.cpfValido("11111111111")).isFalse();
		assertThat(ServicoDeMotoristas.cpfValido("1234567890")).isFalse();
	}

}
