package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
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

/** Operadores com cargos (demanda 051a): os cargos do cliente, o cargo no cadastro e a CNH só do Motorista. */
@AutoConfigureMockMvc
class OperadoresComCargosTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final JsonMapper JSON = JsonMapper.builder().build();
	/** Rui Teixeira (051a, "Dados de teste"): CPF fictício válido. */
	static final String CPF_RUI = "52998224725";

	@Autowired
	MockMvc mvc;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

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

	MockHttpServletResponse ler(ClienteDaApi api, String rota) throws Exception {
		return mvc.perform(api.comSessao(get(rota))).andReturn().getResponse();
	}

	MockHttpServletResponse enviar(ClienteDaApi api,
			org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder req, Object corpo)
			throws Exception {
		return mvc.perform(api.comSessao(req).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(JSON.writeValueAsString(corpo))).andReturn().getResponse();
	}

	MockHttpServletResponse criarCargo(ClienteDaApi api, String nome) throws Exception {
		return enviar(api, post("/api/motoristas/cargos"), Map.of("nome", nome));
	}

	MockHttpServletResponse renomear(ClienteDaApi api, String id, String nome) throws Exception {
		return enviar(api, put("/api/motoristas/cargos/" + id), Map.of("nome", nome));
	}

	MockHttpServletResponse excluir(ClienteDaApi api, String id) throws Exception {
		return mvc.perform(api.comSessao(delete("/api/motoristas/cargos/" + id)).with(csrf()))
			.andReturn()
			.getResponse();
	}

	/** O id do cargo com o nome dado na lista do modal. */
	String cargo(ClienteDaApi api, String nome) throws Exception {
		List<String> ids = JsonPath.read(ler(api, "/api/motoristas/cargos").getContentAsString(),
				"$[?(@.nome == '" + nome + "')].id");
		return ids.isEmpty() ? null : ids.getFirst();
	}

	static Map<String, Object> rui(String cargoId) {
		Map<String, Object> corpo = new HashMap<>(Map.of("nome", "Rui Teixeira", "cpf", CPF_RUI, "telefone",
				"(31) 98765-4321"));
		corpo.put("cargoId", cargoId);
		return corpo;
	}

	MockHttpServletResponse cadastrar(ClienteDaApi api, Map<String, Object> corpo) throws Exception {
		return enviar(api, post("/api/motoristas"), corpo);
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object valor = JsonPath.read(r.getContentAsString(), caminho);
		return valor == null ? null : valor.toString();
	}

	@Test
	void ca3_osPadraoVemEmTodoCliente_comOSelo_eAApiNaoRenomeiaNemExclui() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();

		String lista = ler(admin, "/api/motoristas/cargos").getContentAsString();
		assertThat(JsonPath.<List<String>>read(lista, "$[*].nome")).containsExactly("Motorista", "Mecânico");
		assertThat(JsonPath.<List<Boolean>>read(lista, "$[*].padrao")).containsExactly(true, true);
		assertThat(JsonPath.<List<String>>read(lista, "$[*].codigoPadrao")).containsExactly("motorista", "mecanico");

		for (String padrao : List.of("Motorista", "Mecânico")) {
			String id = cargo(admin, padrao);
			MockHttpServletResponse r = renomear(admin, id, "Condutor");
			assertThat(r.getStatus()).isEqualTo(422);
			assertThat(json(r, "$.title")).isEqualTo("Os cargos padrão não podem ser renomeados nem excluídos.");
			assertThat(excluir(admin, id).getStatus()).isEqualTo(422);
		}
		assertThat(JsonPath.<List<String>>read(ler(admin, "/api/motoristas/cargos").getContentAsString(), "$[*].nome"))
			.containsExactly("Motorista", "Mecânico");
	}

	@Test
	void ca4_novoCargoEntraNaLista_eONomeRepetidoSemMaiusculasNemAcentosERecusado() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();

		assertThat(criarCargo(admin, "  Manobrista ").getStatus()).isEqualTo(201);
		assertThat(criarCargo(admin, "Auxiliar").getStatus()).isEqualTo(201);
		// Os padrão primeiro, depois os do cliente em ordem alfabética, cada um com os ativos.
		String lista = ler(admin, "/api/motoristas/cargos").getContentAsString();
		assertThat(JsonPath.<List<String>>read(lista, "$[*].nome"))
			.containsExactly("Motorista", "Mecânico", "Auxiliar", "Manobrista");
		assertThat(JsonPath.<List<Integer>>read(lista, "$[*].ativos")).containsExactly(0, 0, 0, 0);

		for (String repetido : List.of("manobrista", "MECÂNICO", "mecanico")) {
			MockHttpServletResponse r = criarCargo(admin, repetido);
			assertThat(r.getStatus()).as(repetido).isEqualTo(422);
			assertThat(json(r, "$.erros.nome")).isEqualTo("Já existe um cargo com este nome.");
		}
		assertThat(json(criarCargo(admin, " "), "$.erros.nome")).isEqualTo("Informe o nome do cargo");
		assertThat(json(criarCargo(admin, "X"), "$.erros.nome")).isEqualTo("Use de 2 a 40 caracteres");
		assertThat(json(criarCargo(admin, "X".repeat(41)), "$.erros.nome")).isEqualTo("Use de 2 a 40 caracteres");
		// Renomear para o nome de outro também é recusado; para o mesmo nome com outra caixa, vale.
		String auxiliar = cargo(admin, "Auxiliar");
		assertThat(json(renomear(admin, auxiliar, "MANOBRISTA"), "$.erros.nome"))
			.isEqualTo("Já existe um cargo com este nome.");
		assertThat(renomear(admin, auxiliar, "Auxiliar de pátio").getStatus()).isEqualTo(204);
		assertThat(cargo(admin, "Auxiliar de pátio")).isEqualTo(auxiliar);
	}

	@Test
	void ca5_mecanicoSemCnhEGravado_eMotoristaSemCnhRecebeAMensagem() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();
		String mecanico = cargo(admin, "Mecânico");
		String motorista = cargo(admin, "Motorista");

		MockHttpServletResponse semCnh = cadastrar(admin, rui(motorista));
		assertThat(semCnh.getStatus()).isEqualTo(422);
		assertThat(json(semCnh, "$.erros.cnhNumero")).isEqualTo("Informe o número da CNH");
		assertThat(json(semCnh, "$.erros.cnhCategoria")).isEqualTo("Escolha a categoria da CNH");

		MockHttpServletResponse r = cadastrar(admin, rui(mecanico));
		assertThat(r.getStatus()).isEqualTo(201);
		assertThat(json(r, "$.cargo.nome")).isEqualTo("Mecânico");
		assertThat(json(r, "$.cnhNumeroMascarado")).isNull();
		assertThat(json(r, "$.cnhCategoria")).isNull();
		String lista = ler(admin, "/api/motoristas").getContentAsString();
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.nome == 'Rui Teixeira')].cargo.nome"))
			.containsExactly("Mecânico");
		// O cargo conta o ativo.
		assertThat(JsonPath.<List<Integer>>read(ler(admin, "/api/motoristas/cargos").getContentAsString(),
				"$[?(@.nome == 'Mecânico')].ativos")).containsExactly(1);

		// Fora do Motorista, a CNH preenchida segue as mesmas regras (RN-6).
		Map<String, Object> comCnhCurta = rui(mecanico);
		comCnhCurta.put("cpf", "11144477735");
		comCnhCurta.put("cnhNumero", "1234");
		comCnhCurta.put("cnhCategoria", "B");
		MockHttpServletResponse invalida = cadastrar(admin, comCnhCurta);
		assertThat(json(invalida, "$.erros.cnhNumero")).isEqualTo("A CNH tem 11 números");
		assertThat(json(invalida, "$.erros.cnhCategoria")).isEqualTo("Escolha a categoria da CNH");

		// Passar a Motorista sem CNH também é recusado (RN-6), e com a CNH, aceito.
		UUID id = UUID.fromString(json(r, "$.id"));
		Map<String, Object> edicao = new HashMap<>(Map.of("versao", 0, "nome", "Rui Teixeira", "telefone",
				"31987654321", "cargoId", motorista));
		MockHttpServletResponse paraMotorista = enviar(admin, put("/api/motoristas/" + id), edicao);
		assertThat(paraMotorista.getStatus()).isEqualTo(422);
		assertThat(json(paraMotorista, "$.erros.cnhNumero")).isEqualTo("Informe o número da CNH");
		edicao.put("cnhNumero", "12345678900");
		edicao.put("cnhCategoria", "D");
		MockHttpServletResponse comCnh = enviar(admin, put("/api/motoristas/" + id), edicao);
		assertThat(comCnh.getStatus()).isEqualTo(200);
		assertThat(json(comCnh, "$.motorista.cargo.padrao")).isEqualTo("motorista");
		assertThat(json(comCnh, "$.motorista.cnhNumeroMascarado")).isEqualTo("*******8900");
	}

	@Test
	void ca6_excluirCargoComOperadorERecusado_eSemOperadorSaiDaListaEDaEscolha() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();
		criarCargo(admin, "Manobrista");
		String manobrista = cargo(admin, "Manobrista");
		MockHttpServletResponse rui = cadastrar(admin, rui(manobrista));
		UUID id = UUID.fromString(json(rui, "$.id"));

		MockHttpServletResponse recusado = excluir(admin, manobrista);
		assertThat(recusado.getStatus()).isEqualTo(422);
		assertThat(json(recusado, "$.title"))
			.isEqualTo("1 operador tem este cargo. Troque o cargo deles antes de excluir.");

		// Desativado também conta (RN-4).
		mvc.perform(admin.comSessao(post("/api/motoristas/" + id + "/desativar")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("{\"motivo\":\"outros\"}"));
		assertThat(excluir(admin, manobrista).getStatus()).isEqualTo(422);

		// Com o Rui de volta ao Mecânico, o cargo fica sem ninguém e sai da lista.
		mvc.perform(admin.comSessao(post("/api/motoristas/" + id + "/reativar")).with(csrf()));
		int versao = Integer.parseInt(json(ler(admin, "/api/motoristas/" + id), "$.versao"));
		assertThat(enviar(admin, put("/api/motoristas/" + id), Map.of("versao", versao, "nome", "Rui Teixeira",
				"telefone", "31987654321", "cargoId", cargo(admin, "Mecânico"))).getStatus()).isEqualTo(200);
		assertThat(excluir(admin, manobrista).getStatus()).isEqualTo(204);
		assertThat(cargo(admin, "Manobrista")).isNull();
		assertThat(excluir(admin, manobrista).getStatus()).isEqualTo(404);

		// Excluído, não serve mais para cadastrar, e o nome fica livre para um cargo novo.
		Map<String, Object> outro = rui(manobrista);
		outro.put("cpf", "11144477735");
		assertThat(json(cadastrar(admin, outro), "$.erros.cargoId")).isEqualTo("Escolha o cargo");
		assertThat(criarCargo(admin, "Manobrista").getStatus()).isEqualTo(201);
	}

	@Test
	void ca8_trafegoVeOsCargosMasNaoCria_eAManutencaoNaoVe() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		ClienteDaApi trafego = entrarComo(empresa, "trafego").api();
		ClienteDaApi manutencao = entrarComo(empresa, "manutencao").api();
		ClienteDaApi admin = entrarComo(empresa, "administrador").api();
		String mecanico = cargo(admin, "Mecânico");

		assertThat(ler(trafego, "/api/motoristas/cargos").getStatus()).isEqualTo(200);
		assertThat(criarCargo(trafego, "Manobrista").getStatus()).isEqualTo(403);
		assertThat(renomear(trafego, mecanico, "Outro").getStatus()).isEqualTo(403);
		assertThat(excluir(trafego, mecanico).getStatus()).isEqualTo(403);

		assertThat(ler(manutencao, "/api/motoristas/cargos").getStatus()).isEqualTo(403);
		assertThat(ler(manutencao, "/api/motoristas").getStatus()).isEqualTo(403);
		assertThat(criarCargo(manutencao, "Manobrista").getStatus()).isEqualTo(403);
	}

	@Test
	void ca9_cadaClienteSoVeOsProprios_eOperadorDeBComCargoDeARecebe422SemGravar() throws Exception {
		UUID a = BancoComoDono.criarEmpresa(true);
		UUID b = BancoComoDono.criarEmpresa(true);
		ClienteDaApi adminA = entrarComo(a, "administrador").api();
		ClienteDaApi adminB = entrarComo(b, "administrador").api();
		criarCargo(adminA, "Manobrista de A");
		String deA = cargo(adminA, "Manobrista de A");

		// Pela consulta nativa, no contexto de B, só os cargos de B.
		List<UUID> empresasVistas = EmpresaContexto.executarComo(b, () -> transacao
			.execute(s -> jdbc.sql("select empresa_id from movia.cargo").query(UUID.class).list()));
		assertThat(empresasVistas).hasSize(2).containsOnly(b);
		assertThat(JsonPath.<List<String>>read(ler(adminB, "/api/motoristas/cargos").getContentAsString(), "$[*].nome"))
			.containsExactly("Motorista", "Mecânico");

		// Operador de B com o cargo de A: "Escolha o cargo", e nada é gravado.
		MockHttpServletResponse r = cadastrar(adminB, rui(deA));
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(json(r, "$.erros.cargoId")).isEqualTo("Escolha o cargo");
		assertThat(JsonPath.<List<String>>read(ler(adminB, "/api/motoristas").getContentAsString(), "$[*].nome"))
			.isEmpty();
		// O cargo de A também não é encontrado para renomear nem excluir pelo administrador de B.
		assertThat(renomear(adminB, deA, "Outro").getStatus()).isEqualTo(404);
		assertThat(excluir(adminB, deA).getStatus()).isEqualTo(404);
		assertThat(cargo(adminA, "Manobrista de A")).isEqualTo(deA);

		// O banco também recusa: a chave do cargo inclui a empresa.
		UUID motoristaDeB = UUID.fromString(json(cadastrar(adminB, rui(cargo(adminB, "Mecânico"))), "$.id"));
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement ctx = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement("update movia.motorista set cargo_id = ? where id = ?")) {
				ctx.setString(1, b.toString());
				ctx.execute();
				st.setObject(1, UUID.fromString(deA));
				st.setObject(2, motoristaDeB);
				org.assertj.core.api.Assertions.assertThatThrownBy(st::executeUpdate)
					.hasMessageContaining("motorista_cargo_fk");
			}
			c.rollback();
		}
	}

	@Test
	void ca10_clienteNovoPelaPlataformaNasceComMotoristaEMecanico_eMotoristaSemCargoViraMotorista() throws Exception {
		UUID admin = BancoComoDono.criarUsuario("Equipe Movia", "equipe." + UUID.randomUUID().toString().substring(0, 8)
				+ "@exemplo.com.br", SENHA, true);
		BancoComoDono.marcarAdminDoSistema(admin, true);
		UUID nova = UUID.randomUUID();
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement st = c.prepareStatement("select movia.criar_empresa(?, ?, ?, ?)")) {
				st.setObject(1, nova);
				st.setString(2, "Z" + (char) ('A' + (int) (Math.random() * 26)) + (char) ('A' + (int) (Math.random() * 26)));
				st.setString(3, "Cliente novo");
				st.setObject(4, admin);
				st.execute();
			}
			// No mesmo contexto da criação, um motorista gravado sem cargo fica Motorista (RN-9).
			try (PreparedStatement st = c.prepareStatement("""
					insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
					values (gen_random_uuid(), ?, 'Sem Cargo', '52998224725', '31987654321', '12345678900', 'D')""")) {
				st.setObject(1, nova);
				st.execute();
			}
			c.commit();
		}
		List<String> cargos = EmpresaContexto.executarComo(nova, () -> transacao.execute(s -> jdbc
			.sql("select nome || ':' || coalesce(padrao, '') from movia.cargo order by padrao desc")
			.query(String.class)
			.list()));
		assertThat(cargos).containsExactly("Motorista:motorista", "Mecânico:mecanico");
		String doMotorista = EmpresaContexto.executarComo(nova, () -> transacao.execute(s -> jdbc.sql("""
				select c.padrao from movia.motorista m join movia.cargo c on c.id = m.cargo_id""")
			.query(String.class)
			.single()));
		assertThat(doMotorista).isEqualTo("motorista");
	}

	@Test
	void ca11_trocaDeCargoNoHistoricoDoOperador_eCriacaoDoCargoNoHistoricoDoCliente() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		Usuario marcela = entrarComo(empresa, "administrador");
		ClienteDaApi admin = marcela.api();
		criarCargo(admin, "Manobrista");
		String manobrista = cargo(admin, "Manobrista");
		UUID id = UUID.fromString(json(cadastrar(admin, rui(cargo(admin, "Mecânico"))), "$.id"));

		MockHttpServletResponse r = enviar(admin, put("/api/motoristas/" + id), Map.of("versao", 0, "nome",
				"Rui Teixeira", "telefone", "31987654321", "cargoId", manobrista));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat(json(r, "$.mudancas")).isEqualTo("1");

		String pagina = ler(admin, "/api/motoristas/" + id + "/historico").getContentAsString();
		assertThat(JsonPath.<String>read(pagina, "$.itens[0].autorNome")).isEqualTo(marcela.nome());
		assertThat(JsonPath.<List<Map<String, Object>>>read(pagina, "$.itens[0].alteracoes")).containsExactly(
				Map.of("campo", "cargo", "antes", "Mecânico", "depois", "Manobrista", "sensivel", false));

		// Criar, renomear e excluir o cargo entram no histórico do cliente (entidade "cargo").
		UUID idDoCargo = UUID.fromString(manobrista);
		criarCargo(admin, "Temporário");
		String temporario = cargo(admin, "Temporário");
		renomear(admin, temporario, "Temporário de pátio");
		excluir(admin, temporario);
		List<HistoricoDeRegistros.Entrada> doCargo = EmpresaContexto.executarComo(empresa,
				() -> transacao.execute(s -> historico.consultar("cargo", idDoCargo, 0, 10).itens()));
		assertThat(doCargo).hasSize(1);
		assertThat(doCargo.getFirst().operacao()).isEqualTo(Operacao.CRIACAO);
		assertThat(doCargo.getFirst().autorNome()).isEqualTo(marcela.nome());
		assertThat(doCargo.getFirst().alteracoes()).contains(new HistoricoDeRegistros.Alteracao("nome", null,
				"Manobrista", false));
		List<HistoricoDeRegistros.Entrada> doTemporario = EmpresaContexto.executarComo(empresa, () -> transacao
			.execute(s -> historico.consultar("cargo", UUID.fromString(temporario), 0, 10).itens()));
		assertThat(doTemporario).extracting(HistoricoDeRegistros.Entrada::operacao)
			.containsExactly(Operacao.EXCLUSAO, Operacao.ALTERACAO, Operacao.CRIACAO);
		assertThat(doTemporario.get(1).alteracoes()).containsExactly(new HistoricoDeRegistros.Alteracao("nome",
				"Temporário", "Temporário de pátio", false));
		// O cargo excluído continua com o nome no banco, para o histórico (RN-4).
		String nome = EmpresaContexto.executarComo(empresa, () -> transacao.execute(s -> jdbc
			.sql("select nome from movia.cargo where id = ? and excluido_em is not null")
			.param(UUID.fromString(temporario))
			.query(String.class)
			.single()));
		assertThat(nome).isEqualTo("Temporário de pátio");
	}

}
