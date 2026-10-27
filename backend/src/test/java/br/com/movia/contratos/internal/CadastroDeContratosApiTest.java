package br.com.movia.contratos.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.contratos.ContratosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.PostgresDeTeste;
import br.com.movia.teste.RelogioDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * Demanda 014c com Postgres real e RLS: cadastrar, editar, desativar e reativar o cliente; cadastrar, editar,
 * encerrar e cancelar o encerramento do contrato; histórico, permissões, isolamento e edição simultânea. Cada
 * teste cria as próprias empresas. Relógio: 14/10/2026, 10:00 em São Paulo, salvo quando o teste muda.
 */
@AutoConfigureMockMvc
@Import(CadastroDeContratosApiTest.Relogio.class)
class CadastroDeContratosApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final Instant QUATORZE_DE_OUTUBRO = RelogioDeTeste.brasilia(2026, 10, 14, 10, 0, 0);

	@TestConfiguration
	static class Relogio {

		@Bean
		RelogioDeTeste relogioDeTeste() {
			return new RelogioDeTeste(QUATORZE_DE_OUTUBRO);
		}

	}

	@Autowired
	MockMvc mvc;

	@Autowired
	RelogioDeTeste relogio;

	@Autowired
	ContratosDaEmpresa contratos;

	@BeforeEach
	void relogioNoDia14() {
		relogio.ajustar(QUATORZE_DE_OUTUBRO);
	}

	/** Uma empresa com a Mineração Pedra Alta (CT-2024-007, fixo, 3 turnos, o A na escala padrão) e a Vertente. */
	record Cenario(UUID empresa, UUID pedraAlta, UUID ct7, UUID turnoA, UUID vertente, UUID ct2) {
	}

	Cenario cenario() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID pedraAlta = UUID.randomUUID();
		UUID vertente = UUID.randomUUID();
		UUID ct7 = UUID.randomUUID();
		UUID ct2 = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.cliente (id, empresa_id, nome, cnpj, cidade, contato_nome, contato_cargo,
				    contato_telefone, contato_email)
				values (?, ?, 'Mineração Pedra Alta', '23.456.789/0001-01', 'Itabirito/MG', 'Renata Duarte',
				    'Analista de Facilities', '(31) 90000-0101', 'renata.duarte@exemplo.com.br'),
				       (?, ?, 'Laticínios Vertente', '34.567.890/0001-12', 'Sete Lagoas/MG', 'Marcelo Antunes',
				    'Coordenador de RH', '(31) 90000-0202', 'marcelo.antunes@exemplo.com.br')""", pedraAlta, empresa,
				vertente, empresa);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, objeto, vigencia_inicio, vigencia_fim,
				    dias_operacao, tolerancia_atraso_min, cobranca_modelo, valor_mensal_por_veiculo, valor_viagem_extra,
				    glosa_viagem_nao_realizada, glosa_atraso, reajuste_indice, reajuste_data_base, reajuste_proximo,
				    idade_maxima_veiculo_anos, tipo_veiculo_exigido, ar_condicionado_exigido)
				values (?, ?, ?, 'CT-2024-007', 'Transporte de funcionários', date '2024-03-01', date '2027-02-28',
				    'todos os dias', 10, 'fixo_mensal_por_veiculo', 58500.00, 890.00, 650.00, 150.00, 'IPCA', '01/03',
				    date '2027-03-01', 8, 'onibus', true),
				       (?, ?, ?, 'CT-2025-002', 'Transporte de funcionários', date '2025-01-15', date '2026-12-31',
				    'segunda a sábado', 15, 'por_viagem', null, 215.00, null, null, 'INPC', '01/01',
				    date '2027-01-01', 10, 'micro', false)""", ct7, empresa, pedraAlta, ct2, empresa, vertente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_veiculo (id, empresa_id, contrato_id, tipo, quantidade, valor_mensal, ordem)
				values (?, ?, ?, 'onibus', 4, 58500.00, 1)""", UUID.randomUUID(), empresa, ct7);
		UUID turnoA = null;
		int ordem = 1;
		for (String[] t : List.of(new String[] { "A", "06:00", "14:00" }, new String[] { "B", "14:00", "22:00" },
				new String[] { "C", "22:00", "06:00" })) {
			UUID id = UUID.randomUUID();
			if (turnoA == null) {
				turnoA = id;
			}
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
					values (?, ?, ?, ?, cast(? as time), cast(? as time), ?)""", id, empresa, ct7, t[0], t[1], t[2],
					ordem++);
		}
		for (String[] t : List.of(new String[] { "1º", "05:00", "13:20" }, new String[] { "2º", "13:20", "21:40" })) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
					values (?, ?, ?, ?, cast(? as time), cast(? as time), ?)""", UUID.randomUUID(), empresa, ct2, t[0],
					t[1], t[2], ordem++);
		}
		UUID linha = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, 'L01', 'Centro')""",
				linha, empresa, ct7);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.escala_padrao (id, empresa_id, linha_id, turno_id) values (?, ?, ?, ?)""",
				UUID.randomUUID(), empresa, linha, turnoA);
		return new Cenario(empresa, pedraAlta, ct7, turnoA, vertente, ct2);
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuária " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder pedido, String corpo)
			throws Exception {
		MockHttpServletRequestBuilder p = api.comSessao(pedido).with(csrf());
		if (corpo != null) {
			p = p.contentType(MediaType.APPLICATION_JSON).content(corpo);
		}
		return mvc.perform(p).andReturn().getResponse();
	}

	static String json(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	static <T> T ler(MockHttpServletResponse r, String caminho) throws Exception {
		return JsonPath.read(json(r), caminho);
	}

	static final String CERAMICA = """
			{"nome": "Cerâmica Horizonte", "cnpj": "11.222.333/0001-81", "cidade": "Pará de Minas/MG",
			 "contatoNome": "Joana Prado", "contatoCargo": "RH", "contatoTelefone": "(37) 90000-1111"}""";

	/** O CT-2026-014 do CA-8, para o cliente dado. */
	static String ct14(UUID cliente) {
		return """
				{"cliente": "%s", "numero": "CT-2026-014", "vigenciaInicio": "2026-11-01", "vigenciaFim": "2027-10-31",
				 "diasDaSemana": [1, 2, 3, 4, 5],
				 "turnos": [{"codigo": "1º", "inicio": "06:00", "fim": "15:00"}, {"codigo": "2º", "inicio": "15:00", "fim": "00:00"}],
				 "cobrancaModelo": "fixo_mensal_por_veiculo",
				 "veiculos": [{"tipo": "onibus", "quantidade": 2, "valorMensal": 41000.00}],
				 "valorViagemExtra": 600.00, "glosaViagemNaoRealizada": 500.00, "toleranciaAtrasoMin": 10,
				 "idadeMaximaVeiculoAnos": 10, "tiposAceitos": ["onibus"], "arCondicionado": true,
				 "reajusteIndice": "IPCA", "reajusteDataBase": "01/11"}""".formatted(cliente);
	}

	UUID cadastrarCeramica(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = chamar(api, post("/api/contratos/clientes"), CERAMICA);
		assertThat(r.getStatus()).as(json(r)).isEqualTo(200);
		return UUID.fromString(ler(r, "$.id"));
	}

	/** A mesma edição que a tela manda: o contrato como está, com as trocas dadas por cima. */
	String edicaoDoContrato(ClienteDaApi api, UUID contrato, Map<String, Object> trocas) throws Exception {
		Map<String, Object> c = JsonPath.read(json(chamar(api, get("/api/contratos/" + contrato), null)), "$");
		@SuppressWarnings("unchecked")
		Map<String, Object> cobranca = (Map<String, Object>) c.get("cobranca");
		@SuppressWarnings("unchecked")
		Map<String, Object> exigencias = (Map<String, Object>) c.get("exigencias");
		@SuppressWarnings("unchecked")
		Map<String, Object> reajuste = (Map<String, Object>) c.get("reajuste");
		@SuppressWarnings("unchecked")
		Map<String, Object> cliente = (Map<String, Object>) c.get("cliente");
		Map<String, Object> pedido = new java.util.LinkedHashMap<>();
		pedido.put("versao", c.get("versao"));
		pedido.put("cliente", cliente.get("id"));
		pedido.put("numero", c.get("numero"));
		pedido.put("objeto", c.get("objeto"));
		pedido.put("vigenciaInicio", c.get("vigenciaInicio"));
		pedido.put("vigenciaFim", c.get("vigenciaFim"));
		pedido.put("diasDaSemana", c.get("diasDaSemana"));
		pedido.put("turnos", c.get("turnos"));
		pedido.put("cobrancaModelo", cobranca.get("modelo"));
		pedido.put("veiculos", cobranca.get("veiculos"));
		pedido.put("valorPorViagem", cobranca.get("valorPorViagem"));
		pedido.put("valorPorKm", cobranca.get("valorPorKm"));
		pedido.put("minimoMensal", cobranca.get("minimoMensal"));
		pedido.put("valorViagemExtra", cobranca.get("valorViagemExtra"));
		pedido.put("glosaViagemNaoRealizada", cobranca.get("glosaViagemNaoRealizada"));
		pedido.put("glosaAtraso", cobranca.get("glosaAtraso"));
		pedido.put("toleranciaAtrasoMin", c.get("toleranciaAtrasoMin"));
		pedido.put("idadeMaximaVeiculoAnos", exigencias.get("idadeMaximaVeiculoAnos"));
		pedido.put("tiposAceitos", exigencias.get("tiposAceitos"));
		pedido.put("arCondicionado", exigencias.get("arCondicionado"));
		pedido.put("outrasExigencias", exigencias.get("outras"));
		pedido.put("reajusteIndice", reajuste.get("indice"));
		pedido.put("reajusteDataBase", reajuste.get("dataBase"));
		pedido.putAll(trocas);
		return new tools.jackson.databind.json.JsonMapper().writeValueAsString(pedido);
	}

	List<Map<String, Object>> historico(ClienteDaApi api, UUID contrato) throws Exception {
		MockHttpServletResponse r = chamar(api, get("/api/contratos/" + contrato + "/historico"), null);
		assertThat(r.getStatus()).as(json(r)).isEqualTo(200);
		return ler(r, "$.itens");
	}

	/** Linhas "Campo: antes → depois" de uma entrada, para conferir como a tela escreve. */
	@SuppressWarnings("unchecked")
	static List<String> linhas(Map<String, Object> entrada) {
		List<String> linhas = new ArrayList<>();
		for (Map<String, Object> a : (List<Map<String, Object>>) entrada.get("alteracoes")) {
			linhas.add(a.get("campo") + ": " + (a.get("antes") == null ? "vazio" : a.get("antes")) + " → "
					+ (a.get("depois") == null ? "vazio" : a.get("depois")));
		}
		return linhas;
	}

	/** As entradas do histórico de um registro, lidas como dono na empresa. */
	static int entradas(UUID empresa, String entidade, UUID registro) throws SQLException {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement ctx = c.prepareStatement("select set_config('app.empresa_id', ?, true)")) {
				ctx.setString(1, empresa.toString());
				ctx.execute();
			}
			try (PreparedStatement st = c
				.prepareStatement("select count(*) from movia.historico where entidade = ? and registro_id = ?")) {
				st.setString(1, entidade);
				st.setObject(2, registro);
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					int n = rs.getInt(1);
					c.commit();
					return n;
				}
			}
		}
	}

	static String umValor(UUID empresa, String sql, Object... valores) throws SQLException {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement ctx = c.prepareStatement("select set_config('app.empresa_id', ?, true)")) {
				ctx.setString(1, empresa.toString());
				ctx.execute();
			}
			try (PreparedStatement st = c.prepareStatement(sql)) {
				for (int i = 0; i < valores.length; i++) {
					st.setObject(i + 1, valores[i]);
				}
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					String v = rs.getString(1);
					c.commit();
					return v;
				}
			}
		}
	}

	// --- Cliente ---

	@Test
	void ca3_cadastrarClienteComContatoERegistrarACriacao() throws Exception {
		Cenario c = cenario();
		ClienteDaApi patricia = entrarComo(c.empresa(), "administrativo");
		MockHttpServletResponse r = chamar(patricia, post("/api/contratos/clientes"), CERAMICA);
		assertThat(r.getStatus()).as(json(r)).isEqualTo(200);
		assertThat((String) ler(r, "$.nome")).isEqualTo("Cerâmica Horizonte");
		assertThat((String) ler(r, "$.cnpj")).isEqualTo("11.222.333/0001-81");
		assertThat((String) ler(r, "$.contatoTelefone")).isEqualTo("(37) 90000-1111");
		assertThat((Boolean) ler(r, "$.ativo")).isTrue();
		UUID id = UUID.fromString(ler(r, "$.id"));
		assertThat(umValor(c.empresa(), """
				select autor_nome || ' | ' || operacao || ' | ' || alteracoes::text from movia.historico
				 where entidade = 'cliente' and registro_id = ?""", id))
			.startsWith("Usuária administrativo | criacao")
			.contains("\"campo\": \"Nome\"", "Cerâmica Horizonte", "\"campo\": \"Telefone do contato\"", "RH");
		// RN-1: a lista dos clientes mostra o cliente novo, sem contrato.
		assertThat(JsonPath.<List<String>>read(json(chamar(patricia, get("/api/contratos/clientes"), null)),
				"$[*].nome")).contains("Cerâmica Horizonte");
	}

	@Test
	void ca4_validacoesDoClienteNaApi_422ComAMensagemENadaGravado() throws Exception {
		Cenario c = cenario();
		ClienteDaApi patricia = entrarComo(c.empresa(), "administrativo");
		Map<String, String[]> casos = new java.util.LinkedHashMap<>();
		casos.put("{\"nome\": \"  \"}", new String[] { "nome", "Informe o nome do cliente." });
		casos.put("{\"nome\": \"mineração pedra alta \"}", new String[] { "nome", "Já existe um cliente com este nome." });
		casos.put("{\"nome\": \"Cerâmica\", \"cnpj\": \"11.222.333/0001-82\"}",
				new String[] { "cnpj", "CNPJ inválido. Confira os números." });
		casos.put("{\"nome\": \"Cerâmica\", \"cnpj\": \"23.456.789/0001-01\"}",
				new String[] { "cnpj", "Este CNPJ já está no cliente Mineração Pedra Alta." });
		casos.put("{\"nome\": \"Cerâmica\", \"contatoNome\": \"Joana Prado\"}",
				new String[] { "contatoTelefone", "Informe o telefone ou o e-mail do contato." });
		for (Map.Entry<String, String[]> caso : casos.entrySet()) {
			MockHttpServletResponse r = chamar(patricia, post("/api/contratos/clientes"), caso.getKey());
			assertThat(r.getStatus()).as(caso.getKey()).isEqualTo(422);
			assertThat((String) ler(r, "$.erros." + caso.getValue()[0])).as(caso.getKey()).isEqualTo(caso.getValue()[1]);
		}
		assertThat(umValor(c.empresa(), "select count(*) from movia.cliente")).isEqualTo("2");
	}

	@Test
	void ca5_editarOTelefoneDoContato_historicoDoContratoComOSeloCliente() throws Exception {
		Cenario c = cenario();
		ClienteDaApi patricia = entrarComo(c.empresa(), "administrativo");
		MockHttpServletResponse r = chamar(patricia, put("/api/contratos/clientes/" + c.vertente()), """
				{"versao": 0, "nome": "Laticínios Vertente", "cnpj": "34.567.890/0001-12", "cidade": "Sete Lagoas/MG",
				 "contatoNome": "Marcelo Antunes", "contatoCargo": "Coordenador de RH",
				 "contatoTelefone": "(31) 90000-0222", "contatoEmail": "marcelo.antunes@exemplo.com.br"}""");
		assertThat(r.getStatus()).as(json(r)).isEqualTo(200);
		assertThat((Integer) ler(r, "$.mudancas")).isEqualTo(1);
		assertThat((String) ler(r, "$.cliente.contatoTelefone")).isEqualTo("(31) 90000-0222");
		assertThat((String) ler(chamar(patricia, get("/api/contratos/" + c.ct2()), null), "$.cliente.contatoTelefone"))
			.isEqualTo("(31) 90000-0222");
		List<Map<String, Object>> h = historico(patricia, c.ct2());
		assertThat(h).hasSize(1);
		assertThat(h.getFirst().get("entidade")).isEqualTo("cliente");
		assertThat(h.getFirst().get("autorNome")).isEqualTo("Usuária administrativo");
		assertThat(linhas(h.getFirst())).containsExactly("Telefone do contato: (31) 90000-0202 → (31) 90000-0222");
	}

	@Test
	void ca6_clienteComContratoVigenteNaoSeDesativa_409ENadaMuda() throws Exception {
		Cenario c = cenario();
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");
		MockHttpServletResponse r = chamar(diretor, post("/api/contratos/clientes/" + c.pedraAlta() + "/desativar"),
				"{\"motivo\": \"Teste\"}");
		assertThat(r.getStatus()).isEqualTo(409);
		assertThat((String) ler(r, "$.title")).isEqualTo(
				"O cliente tem o contrato CT-2024-007 vigente ou a iniciar. Encerre o contrato antes de desativar o cliente.");
		assertThat(umValor(c.empresa(), "select ativo::text from movia.cliente where id = ?", c.pedraAlta()))
			.isEqualTo("true");
		assertThat(entradas(c.empresa(), "cliente", c.pedraAlta())).isZero();
	}

	@Test
	void ca7_desativarComMotivo_naoEditaNemRecebeContrato_reativar() throws Exception {
		Cenario c = cenario();
		ClienteDaApi patricia = entrarComo(c.empresa(), "administrativo");
		UUID ceramica = cadastrarCeramica(patricia);

		MockHttpServletResponse semMotivo = chamar(patricia,
				post("/api/contratos/clientes/" + ceramica + "/desativar"), "{\"versao\": 0, \"motivo\": \" \"}");
		assertThat(semMotivo.getStatus()).isEqualTo(422);
		assertThat((String) ler(semMotivo, "$.erros.motivo")).isEqualTo("Informe o motivo.");

		MockHttpServletResponse desativado = chamar(patricia,
				post("/api/contratos/clientes/" + ceramica + "/desativar"),
				"{\"versao\": 0, \"motivo\": \"Proposta não fechada\"}");
		assertThat(desativado.getStatus()).as(json(desativado)).isEqualTo(200);
		assertThat((Boolean) ler(desativado, "$.ativo")).isFalse();

		MockHttpServletResponse editar = chamar(patricia, put("/api/contratos/clientes/" + ceramica), CERAMICA);
		assertThat(editar.getStatus()).isEqualTo(409);
		assertThat((String) ler(editar, "$.title")).isEqualTo("Cliente desativado não pode ser editado. Reative antes.");

		MockHttpServletResponse contrato = chamar(patricia, post("/api/contratos"), ct14(ceramica));
		assertThat(contrato.getStatus()).isEqualTo(422);
		assertThat((String) ler(contrato, "$.erros.cliente")).isEqualTo("Este cliente está desativado.");

		MockHttpServletResponse reativado = chamar(patricia, post("/api/contratos/clientes/" + ceramica + "/reativar"),
				null);
		assertThat(reativado.getStatus()).isEqualTo(200);
		assertThat((Boolean) ler(reativado, "$.ativo")).isTrue();
		MockHttpServletResponse deNovo = chamar(patricia, post("/api/contratos/clientes/" + ceramica + "/reativar"),
				null);
		assertThat(deNovo.getStatus()).isEqualTo(409);
		assertThat((String) ler(deNovo, "$.title")).isEqualTo("Este cliente já está ativo.");

		assertThat(umValor(c.empresa(), """
				select string_agg(operacao || coalesce(' · ' || motivo, ''), ' | ' order by sequencia)
				  from movia.historico where entidade = 'cliente' and registro_id = ?""", ceramica))
			.isEqualTo("criacao | desativacao · Proposta não fechada | reativacao");
	}

	// --- Contrato ---

	@Test
	void ca8_cadastrarContratoFixoPorVeiculo_aIniciar_proximoReajusteUmAnoDepois() throws Exception {
		Cenario c = cenario();
		ClienteDaApi patricia = entrarComo(c.empresa(), "administrativo");
		UUID ceramica = cadastrarCeramica(patricia);
		MockHttpServletResponse r = chamar(patricia, post("/api/contratos"), ct14(ceramica));
		assertThat(r.getStatus()).as(json(r)).isEqualTo(200);
		assertThat((String) ler(r, "$.situacao")).isEqualTo("A_INICIAR");
		assertThat((String) ler(r, "$.diasDeOperacao")).isEqualTo("segunda a sexta");
		assertThat(JsonPath.<List<Integer>>read(json(r), "$.diasDaSemana")).containsExactly(1, 2, 3, 4, 5);
		assertThat(JsonPath.<List<String>>read(json(r), "$.turnos[*].fim")).containsExactly("15:00", "00:00");
		assertThat((String) ler(r, "$.cobranca.veiculos[0].tipo")).isEqualTo("onibus");
		assertThat((Integer) ler(r, "$.cobranca.veiculos[0].quantidade")).isEqualTo(2);
		assertThat((Double) ler(r, "$.cobranca.veiculos[0].valorMensal")).isEqualTo(41000.0);
		assertThat((Double) ler(r, "$.cobranca.valorMensalPorVeiculo")).isEqualTo(41000.0);
		assertThat((Object) ler(r, "$.cobranca.glosaAtraso")).isNull();
		assertThat((String) ler(r, "$.reajuste.proximo")).isEqualTo("2027-11-01");
		assertThat((String) ler(r, "$.exigencias.tipoVeiculo")).isEqualTo("onibus");
		UUID id = UUID.fromString(ler(r, "$.id"));

		List<Map<String, Object>> h = historico(patricia, id);
		assertThat(h).extracting(e -> e.get("operacao")).containsExactly("criacao", "criacao");
		Map<String, Object> criacao = h.stream().filter(e -> "contrato".equals(e.get("entidade"))).findFirst().orElseThrow();
		assertThat(linhas(criacao)).contains("Número: vazio → CT-2026-014", "Dias de operação: vazio → segunda a sexta",
				"Quantidade de ônibus: vazio → 2", "Valor mensal por ônibus: vazio → R$ 41.000,00",
				"Glosa por viagem não realizada: vazio → R$ 500,00", "Turno 2º: vazio → 15:00–00:00",
				"Início da vigência: vazio → 01/11/2026");
		assertThat(contratosDaEmpresa(c.empresa())).contains("CT-2026-014");
	}

	List<String> contratosDaEmpresa(UUID empresa) {
		return EmpresaContexto.executarComo(empresa, () -> contratos.listar().stream().map(ContratosDaEmpresa.Resumo::numero).toList());
	}

	@Test
	void ca9_porViagemEPorKmSalvamSoOsValoresDaForma() throws Exception {
		Cenario c = cenario();
		ClienteDaApi patricia = entrarComo(c.empresa(), "administrativo");
		UUID ceramica = cadastrarCeramica(patricia);
		String porViagem = ct14(ceramica).replace("\"fixo_mensal_por_veiculo\"", "\"por_viagem\", \"valorPorViagem\": 250")
			.replace("CT-2026-014", "CT-2026-015");
		MockHttpServletResponse v = chamar(patricia, post("/api/contratos"), porViagem);
		assertThat(v.getStatus()).as(json(v)).isEqualTo(200);
		assertThat((Double) ler(v, "$.cobranca.valorPorViagem")).isEqualTo(250.0);
		assertThat(JsonPath.<List<Object>>read(json(v), "$.cobranca.veiculos")).isEmpty();
		assertThat((Object) ler(v, "$.cobranca.valorMensalPorVeiculo")).isNull();

		String porKm = ct14(ceramica)
			.replace("\"fixo_mensal_por_veiculo\"", "\"por_km\", \"valorPorKm\": 13.6, \"minimoMensal\": 80000")
			.replace("CT-2026-014", "CT-2026-016");
		MockHttpServletResponse k = chamar(patricia, post("/api/contratos"), porKm);
		assertThat(k.getStatus()).as(json(k)).isEqualTo(200);
		assertThat((Double) ler(k, "$.cobranca.valorPorKm")).isEqualTo(13.6);
		assertThat((Double) ler(k, "$.cobranca.minimoMensal")).isEqualTo(80000.0);
		assertThat((Object) ler(k, "$.cobranca.valorPorViagem")).isNull();
	}

	@Test
	void ca10_validacoesDoContratoNaApi_422ENadaGravado_eDoisCadastrosSimultaneos() throws Exception {
		Cenario c = cenario();
		ClienteDaApi patricia = entrarComo(c.empresa(), "administrativo");
		UUID ceramica = cadastrarCeramica(patricia);
		String base = ct14(ceramica);
		Map<String, String[]> casos = new java.util.LinkedHashMap<>();
		casos.put(base.replace("CT-2026-014", "CT-2024-007"),
				new String[] { "numero", "Já existe o contrato CT-2024-007 nesta empresa." });
		casos.put(base.replace("\"2027-10-31\"", "\"2026-10-31\""),
				new String[] { "vigenciaFim", "O fim da vigência não pode ser antes do início." });
		casos.put(base.replace("[1, 2, 3, 4, 5]", "[]"),
				new String[] { "diasDaSemana", "Marque pelo menos um dia de operação." });
		casos.put(base.replaceAll("\"turnos\": \\[.*?\\],\n", "\"turnos\": [],\n"),
				new String[] { "turnos", "Cadastre pelo menos um turno." });
		casos.put(base.replace("\"2º\"", "\"1º\""), new String[] { "turnos.1.codigo", "Já existe o turno 1º neste contrato." });
		casos.put(base.replace("[{\"tipo\": \"onibus\", \"quantidade\": 2, \"valorMensal\": 41000.00}]",
				"[{\"tipo\": \"onibus\", \"quantidade\": 2, \"valorMensal\": 41000.00}, {\"tipo\": \"onibus\", \"quantidade\": 1, \"valorMensal\": 1}]"),
				new String[] { "veiculos.1.tipo", "O tipo ônibus já está na lista." });
		casos.put(base.replace("\"quantidade\": 2", "\"quantidade\": 0"),
				new String[] { "veiculos.0.quantidade", "A quantidade vai de 1 a 99." });
		casos.put(base.replace("41000.00", "0.00"), new String[] { "veiculos.0.valorMensal", "Informe um valor maior que zero." });
		casos.put(base.replace("\"toleranciaAtrasoMin\": 10", "\"toleranciaAtrasoMin\": 150"),
				new String[] { "toleranciaAtrasoMin", "A tolerância vai de 0 a 120 minutos." });
		casos.put(base.replace("\"reajusteDataBase\": \"01/11\"", "\"reajusteDataBase\": null"),
				new String[] { "reajusteDataBase", "Informe a data-base do reajuste." });
		casos.put(base.replace("\"01/11\"", "\"29/02\""),
				new String[] { "reajusteDataBase", "Escolha um dia que exista em todos os anos." });
		for (Map.Entry<String, String[]> caso : casos.entrySet()) {
			MockHttpServletResponse r = chamar(patricia, post("/api/contratos"), caso.getKey());
			assertThat(r.getStatus()).as(caso.getValue()[1]).isEqualTo(422);
			assertThat((String) ler(r, "$.title")).isEqualTo("Corrija os campos marcados para continuar.");
			assertThat((String) ler(r, "$.erros['" + caso.getValue()[0] + "']")).as(json(r)).isEqualTo(caso.getValue()[1]);
		}
		assertThat(umValor(c.empresa(), "select count(*) from movia.contrato")).isEqualTo("2");

		// Dois cadastros ao mesmo tempo com o número CT-2026-020: só um é gravado.
		String vinte = base.replace("CT-2026-014", "CT-2026-020");
		ExecutorService duas = Executors.newFixedThreadPool(2);
		try {
			List<Callable<Integer>> pedidos = List.of(() -> chamar(patricia, post("/api/contratos"), vinte).getStatus(),
					() -> chamar(patricia, post("/api/contratos"), vinte).getStatus());
			List<Integer> status = new ArrayList<>();
			for (Future<Integer> f : duas.invokeAll(pedidos)) {
				status.add(f.get());
			}
			assertThat(status).containsExactlyInAnyOrder(200, 422);
		}
		finally {
			duas.shutdown();
		}
		assertThat(umValor(c.empresa(), "select count(*) from movia.contrato where numero = 'CT-2026-020'"))
			.isEqualTo("1");
	}

	@Test
	void ca11_editarVigenteExigeMotivo_reajusteNoHistorico() throws Exception {
		Cenario c = cenario();
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");
		String semMotivo = edicaoDoContrato(diretor, c.ct7(),
				Map.of("veiculos", List.of(Map.of("tipo", "onibus", "quantidade", 4, "valorMensal", 60900))));
		MockHttpServletResponse r = chamar(diretor, put("/api/contratos/" + c.ct7()), semMotivo);
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat((String) ler(r, "$.erros.motivo")).isEqualTo("Informe o motivo.");
		assertThat(umValor(c.empresa(), "select valor_mensal::text from movia.contrato_veiculo where contrato_id = ?",
				c.ct7())).isEqualTo("58500.00");

		String comMotivo = edicaoDoContrato(diretor, c.ct7(), Map.of("veiculos",
				List.of(Map.of("tipo", "onibus", "quantidade", 4, "valorMensal", 60900)), "motivo", "Reajuste IPCA 2027"));
		MockHttpServletResponse ok = chamar(diretor, put("/api/contratos/" + c.ct7()), comMotivo);
		assertThat(ok.getStatus()).as(json(ok)).isEqualTo(200);
		assertThat((Integer) ler(ok, "$.mudancas")).isEqualTo(1);
		assertThat((Double) ler(ok, "$.contrato.cobranca.veiculos[0].valorMensal")).isEqualTo(60900.0);
		assertThat((Double) ler(ok, "$.contrato.cobranca.valorMensalPorVeiculo")).isEqualTo(60900.0);
		List<Map<String, Object>> h = historico(diretor, c.ct7());
		assertThat(h).hasSize(1);
		assertThat(linhas(h.getFirst())).containsExactly("Valor mensal por ônibus: R$ 58.500,00 → R$ 60.900,00");
		assertThat(h.getFirst().get("motivo")).isEqualTo("Reajuste IPCA 2027");
		assertThat(h.getFirst().get("autorNome")).isEqualTo("Usuária diretor");
	}

	@Test
	void ca12_aIniciarSemMotivo_semMudancaNaoGrava_clienteNaoMuda() throws Exception {
		Cenario c = cenario();
		ClienteDaApi patricia = entrarComo(c.empresa(), "administrativo");
		UUID ceramica = cadastrarCeramica(patricia);
		UUID ct14 = UUID.fromString(ler(chamar(patricia, post("/api/contratos"), ct14(ceramica)), "$.id"));

		MockHttpServletResponse tolerancia = chamar(patricia, put("/api/contratos/" + ct14),
				edicaoDoContrato(patricia, ct14, Map.of("toleranciaAtrasoMin", 15)));
		assertThat(tolerancia.getStatus()).as(json(tolerancia)).isEqualTo(200);
		assertThat((Integer) ler(tolerancia, "$.contrato.toleranciaAtrasoMin")).isEqualTo(15);
		int antes = entradas(c.empresa(), "contrato", ct14);

		MockHttpServletResponse nada = chamar(patricia, put("/api/contratos/" + ct14),
				edicaoDoContrato(patricia, ct14, Map.of()));
		assertThat(nada.getStatus()).isEqualTo(200);
		assertThat((Integer) ler(nada, "$.mudancas")).isZero();
		assertThat(entradas(c.empresa(), "contrato", ct14)).isEqualTo(antes);

		MockHttpServletResponse outroCliente = chamar(patricia, put("/api/contratos/" + ct14),
				edicaoDoContrato(patricia, ct14, Map.of("cliente", c.vertente().toString())));
		assertThat(outroCliente.getStatus()).isEqualTo(422);
		assertThat((String) ler(outroCliente, "$.erros.cliente"))
			.isEqualTo("O cliente do contrato não muda depois de cadastrado.");
	}

	@Test
	void ca13_turnoEmUsoNaoSai_horarioMudaComHistorico_turnoSemNadaEntraESai() throws Exception {
		Cenario c = cenario();
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");
		MockHttpServletResponse emUso = chamar(diretor, get("/api/contratos/" + c.ct7() + "/turnos-em-uso"), null);
		assertThat(JsonPath.<List<String>>read(json(emUso), "$")).containsExactly(c.turnoA().toString());

		List<Map<String, Object>> turnos = JsonPath.read(json(chamar(diretor, get("/api/contratos/" + c.ct7()), null)),
				"$.turnos");
		MockHttpServletResponse semA = chamar(diretor, put("/api/contratos/" + c.ct7()), edicaoDoContrato(diretor,
				c.ct7(), Map.of("turnos", turnos.subList(1, 3), "motivo", "Tirar o A")));
		assertThat(semA.getStatus()).isEqualTo(409);
		assertThat((String) ler(semA, "$.title")).isEqualTo("Este turno tem linhas, viagens ou passageiros ligados.");
		assertThat(umValor(c.empresa(), "select count(*) from movia.contrato_turno where contrato_id = ?", c.ct7()))
			.isEqualTo("3");

		List<Map<String, Object>> novos = new ArrayList<>();
		for (Map<String, Object> t : turnos) {
			Map<String, Object> n = new java.util.LinkedHashMap<>(t);
			if ("A".equals(t.get("codigo"))) {
				n.put("inicio", "05:30");
			}
			novos.add(n);
		}
		MockHttpServletResponse horario = chamar(diretor, put("/api/contratos/" + c.ct7()),
				edicaoDoContrato(diretor, c.ct7(), Map.of("turnos", novos, "motivo", "Pedido do cliente")));
		assertThat(horario.getStatus()).as(json(horario)).isEqualTo(200);
		assertThat((String) ler(horario, "$.contrato.turnos[0].inicio")).isEqualTo("05:30");
		assertThat((String) ler(horario, "$.contrato.turnos[0].id")).isEqualTo(c.turnoA().toString());
		assertThat(linhas(historico(diretor, c.ct7()).getFirst())).containsExactly("Turno A: 06:00–14:00 → 05:30–14:00");

		ClienteDaApi patricia = entrarComo(c.empresa(), "administrativo");
		UUID ceramica = cadastrarCeramica(patricia);
		UUID ct14 = UUID.fromString(ler(chamar(patricia, post("/api/contratos"), ct14(ceramica)), "$.id"));
		List<Map<String, Object>> doCt14 = new ArrayList<>(
				JsonPath.read(json(chamar(patricia, get("/api/contratos/" + ct14), null)), "$.turnos"));
		List<Object> comO3 = new ArrayList<>(doCt14);
		comO3.add(Map.of("codigo", "3º", "inicio", "00:00", "fim", "06:00"));
		assertThat(chamar(patricia, put("/api/contratos/" + ct14),
				edicaoDoContrato(patricia, ct14, Map.of("turnos", comO3))).getStatus()).isEqualTo(200);
		assertThat(chamar(patricia, put("/api/contratos/" + ct14),
				edicaoDoContrato(patricia, ct14, Map.of("turnos", doCt14))).getStatus()).isEqualTo(200);
		List<Map<String, Object>> h = historico(patricia, ct14);
		assertThat(linhas(h.get(0))).containsExactly("Turno 3º: 00:00–06:00 → vazio");
		assertThat(linhas(h.get(1))).containsExactly("Turno 3º: vazio → 00:00–06:00");
	}

	@Test
	void ca14_trocarDeFixoParaPorViagem_valoresAntigosVaoParaVazio() throws Exception {
		Cenario c = cenario();
		ClienteDaApi patricia = entrarComo(c.empresa(), "administrativo");
		UUID ceramica = cadastrarCeramica(patricia);
		UUID ct14 = UUID.fromString(ler(chamar(patricia, post("/api/contratos"), ct14(ceramica)), "$.id"));
		Map<String, Object> trocas = new java.util.HashMap<>();
		trocas.put("cobrancaModelo", "por_viagem");
		trocas.put("valorPorViagem", 250);
		MockHttpServletResponse r = chamar(patricia, put("/api/contratos/" + ct14),
				edicaoDoContrato(patricia, ct14, trocas));
		assertThat(r.getStatus()).as(json(r)).isEqualTo(200);
		assertThat(JsonPath.<List<Object>>read(json(r), "$.contrato.cobranca.veiculos")).isEmpty();
		assertThat((Object) ler(r, "$.contrato.cobranca.valorMensalPorVeiculo")).isNull();
		assertThat((Double) ler(r, "$.contrato.cobranca.valorPorViagem")).isEqualTo(250.0);
		assertThat(linhas(historico(patricia, ct14).getFirst())).containsExactlyInAnyOrder(
				"Forma de cobrança: Fixo mensal por veículo → Por viagem", "Quantidade de ônibus: 2 → vazio",
				"Valor mensal por ônibus: R$ 41.000,00 → vazio", "Valor por viagem realizada: vazio → R$ 250,00");
	}

	// --- Encerrar ---

	@Test
	void ca15_encerrarComDataEMotivo_fimEfetivoEHistorico() throws Exception {
		Cenario c = cenario();
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");
		String url = "/api/contratos/" + c.ct2() + "/encerrar";
		MockHttpServletResponse ontem = chamar(diretor, post(url),
				"{\"versao\": 0, \"data\": \"2026-10-13\", \"motivo\": \"Cliente trocou de fornecedor\"}");
		assertThat(ontem.getStatus()).isEqualTo(422);
		assertThat((String) ler(ontem, "$.erros.data")).isEqualTo("A data de encerramento não pode ser antes de hoje.");
		MockHttpServletResponse depois = chamar(diretor, post(url),
				"{\"versao\": 0, \"data\": \"2027-01-05\", \"motivo\": \"Cliente trocou de fornecedor\"}");
		assertThat((String) ler(depois, "$.erros.data"))
			.isEqualTo("A data de encerramento não pode passar do fim da vigência (31/12/2026).");
		MockHttpServletResponse semMotivo = chamar(diretor, post(url), "{\"versao\": 0, \"data\": \"2026-11-30\"}");
		assertThat((String) ler(semMotivo, "$.erros.motivo")).isEqualTo("Informe o motivo.");
		String linhasAntes = umValor(c.empresa(), "select count(*) || '/' || (select count(*) from movia.contrato_turno) "
				+ "from movia.linha");

		MockHttpServletResponse ok = chamar(diretor, post(url),
				"{\"versao\": 0, \"data\": \"2026-11-30\", \"motivo\": \"Cliente trocou de fornecedor\"}");
		assertThat(ok.getStatus()).as(json(ok)).isEqualTo(200);
		assertThat((String) ler(ok, "$.situacao")).isEqualTo("VIGENTE");
		assertThat((String) ler(ok, "$.encerramento")).isEqualTo("2026-11-30");
		assertThat((String) ler(ok, "$.fimEfetivo")).isEqualTo("2026-11-30");
		assertThat((String) ler(ok, "$.vigenciaFim")).isEqualTo("2026-12-31");
		ContratosDaEmpresa.Contrato buscado = EmpresaContexto.executarComo(c.empresa(),
				() -> contratos.buscar(c.ct2()).orElseThrow());
		assertThat(buscado.fimEfetivo()).hasToString("2026-11-30");
		assertThat(buscado.vigenciaFim()).hasToString("2026-12-31");
		List<Map<String, Object>> h = historico(diretor, c.ct2());
		assertThat(h.getFirst().get("motivo")).isEqualTo("Cliente trocou de fornecedor");
		assertThat(h.getFirst()).extractingByKey("detalhe").asString().contains("acao=encerramento");
		assertThat(linhas(h.getFirst())).containsExactly("Encerramento: vazio → 30/11/2026");
		assertThat(umValor(c.empresa(), "select count(*) || '/' || (select count(*) from movia.contrato_turno) "
				+ "from movia.linha")).isEqualTo(linhasAntes);
	}

	@Test
	void ca16_aSituacaoMudaNoDiaSeguinteSemGravarNada_eOCancelamentoNaoValeMais() throws Exception {
		Cenario c = cenario();
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");
		assertThat(chamar(diretor, post("/api/contratos/" + c.ct2() + "/encerrar"),
				"{\"data\": \"2026-11-30\", \"motivo\": \"Cliente trocou de fornecedor\"}").getStatus()).isEqualTo(200);
		int entradas = entradas(c.empresa(), "contrato", c.ct2());

		relogio.ajustar(RelogioDeTeste.brasilia(2026, 11, 30, 23, 59, 0));
		ClienteDaApi aNoite = entrarComo(c.empresa(), "diretor");
		assertThat((String) ler(chamar(aNoite, get("/api/contratos/" + c.ct2()), null), "$.situacao")).isEqualTo("VIGENTE");

		relogio.ajustar(RelogioDeTeste.brasilia(2026, 12, 1, 0, 0, 0));
		ClienteDaApi noDiaSeguinte = entrarComo(c.empresa(), "diretor");
		assertThat((String) ler(chamar(noDiaSeguinte, get("/api/contratos/" + c.ct2()), null), "$.situacao"))
			.isEqualTo("ENCERRADO");
		assertThat(JsonPath.<List<String>>read(json(chamar(noDiaSeguinte, get("/api/contratos"), null)),
				"$[?(@.numero == 'CT-2025-002')].situacao")).containsExactly("ENCERRADO");
		assertThat(entradas(c.empresa(), "contrato", c.ct2())).isEqualTo(entradas);
		MockHttpServletResponse cancelar = chamar(noDiaSeguinte,
				post("/api/contratos/" + c.ct2() + "/cancelar-encerramento"), "{\"motivo\": \"Cliente renovou\"}");
		assertThat(cancelar.getStatus()).isEqualTo(409);
		assertThat((String) ler(cancelar, "$.title")).isEqualTo("O contrato foi encerrado em 30/11/2026 e não reabre.");
	}

	@Test
	void ca17_segundoEncerramento409_cancelarComMotivoVoltaOFimEfetivo() throws Exception {
		Cenario c = cenario();
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");
		chamar(diretor, post("/api/contratos/" + c.ct2() + "/encerrar"),
				"{\"data\": \"2026-11-30\", \"motivo\": \"Cliente trocou de fornecedor\"}");
		MockHttpServletResponse duasVezes = chamar(diretor, post("/api/contratos/" + c.ct2() + "/encerrar"),
				"{\"data\": \"2026-11-15\", \"motivo\": \"De novo\"}");
		assertThat(duasVezes.getStatus()).isEqualTo(409);
		assertThat((String) ler(duasVezes, "$.title")).isEqualTo("Este contrato já tem encerramento marcado para 30/11/2026.");

		String url = "/api/contratos/" + c.ct2() + "/cancelar-encerramento";
		MockHttpServletResponse semMotivo = chamar(diretor, post(url), "{\"motivo\": \"\"}");
		assertThat(semMotivo.getStatus()).isEqualTo(422);
		assertThat((String) ler(semMotivo, "$.erros.motivo")).isEqualTo("Informe o motivo.");
		MockHttpServletResponse ok = chamar(diretor, post(url), "{\"motivo\": \"Cliente renovou\"}");
		assertThat(ok.getStatus()).as(json(ok)).isEqualTo(200);
		assertThat((String) ler(ok, "$.situacao")).isEqualTo("VIGENTE");
		assertThat((String) ler(ok, "$.fimEfetivo")).isEqualTo("2026-12-31");
		assertThat((Object) ler(ok, "$.encerramento")).isNull();
		Map<String, Object> ultima = historico(diretor, c.ct2()).getFirst();
		assertThat(ultima.get("motivo")).isEqualTo("Cliente renovou");
		assertThat(ultima).extractingByKey("detalhe").asString().contains("acao=cancelamento_do_encerramento");
	}

	// --- Permissões, isolamento e concorrência ---

	@Test
	void ca18_traficoManutencaoClienteEMotoristaRecebem403EmTudoQueAltera() throws Exception {
		Cenario c = cenario();
		for (String perfil : List.of("trafego", "manutencao", "cliente", "motorista")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			List<MockHttpServletResponse> respostas = List.of(
					chamar(api, post("/api/contratos/clientes"), CERAMICA),
					chamar(api, put("/api/contratos/clientes/" + c.vertente()), CERAMICA),
					chamar(api, post("/api/contratos/clientes/" + c.vertente() + "/desativar"), "{\"motivo\": \"x\"}"),
					chamar(api, post("/api/contratos/clientes/" + c.vertente() + "/reativar"), null),
					chamar(api, post("/api/contratos"), ct14(c.vertente())),
					chamar(api, put("/api/contratos/" + c.ct2()), ct14(c.vertente())),
					chamar(api, post("/api/contratos/" + c.ct2() + "/encerrar"), "{\"data\": \"2026-11-30\", \"motivo\": \"x\"}"),
					chamar(api, post("/api/contratos/" + c.ct2() + "/cancelar-encerramento"), "{\"motivo\": \"x\"}"),
					chamar(api, get("/api/contratos/" + c.ct2() + "/historico"), null),
					chamar(api, get("/api/contratos/" + c.ct7() + "/turnos-em-uso"), null));
			assertThat(respostas).as(perfil).allSatisfy(r -> assertThat(r.getStatus()).isEqualTo(403));
		}
		assertThat(umValor(c.empresa(), "select count(*) from movia.cliente")).isEqualTo("2");
		// O tráfego continua vendo a lista dos clientes e a ficha sem financeiro (014a), com os ids dos turnos.
		ClienteDaApi julio = entrarComo(c.empresa(), "trafego");
		assertThat(chamar(julio, get("/api/contratos/clientes"), null).getStatus()).isEqualTo(200);
		MockHttpServletResponse ficha = chamar(julio, get("/api/contratos/" + c.ct7()), null);
		assertThat((Object) ler(ficha, "$.cobranca")).isNull();
		assertThat((String) ler(ficha, "$.turnos[0].id")).isEqualTo(c.turnoA().toString());
		assertThat(JsonPath.<List<String>>read(json(ficha), "$.exigencias.tiposAceitos")).containsExactly("onibus");
		// A admin faz tudo.
		ClienteDaApi admin = entrarComo(c.empresa(), "administrador");
		assertThat(chamar(admin, post("/api/contratos/clientes"), CERAMICA).getStatus()).isEqualTo(200);
		assertThat(chamar(admin, get("/api/contratos/" + c.ct2() + "/historico"), null).getStatus()).isEqualTo(200);
	}

	@Test
	void ca19_bNaoMexeNoQueEDeA_eCadastraOsMesmosNomesNaPropria() throws Exception {
		Cenario a = cenario();
		Cenario b = cenario();
		ClienteDaApi deB = entrarComo(b.empresa(), "administrador");
		String aAntes = umValor(a.empresa(), "select string_agg(nome || ativo || versao, ',' order by nome) from movia.cliente")
				+ umValor(a.empresa(), "select string_agg(numero || versao || coalesce(encerramento_data::text, '-'), ',') "
						+ "from movia.contrato");
		List<MockHttpServletResponse> respostas = List.of(
				chamar(deB, put("/api/contratos/" + a.ct2()), edicaoDoContrato(deB, b.ct2(), Map.of("motivo", "x"))),
				chamar(deB, post("/api/contratos/" + a.ct2() + "/encerrar"), "{\"data\": \"2026-11-30\", \"motivo\": \"x\"}"),
				chamar(deB, post("/api/contratos/" + a.ct2() + "/cancelar-encerramento"), "{\"motivo\": \"x\"}"),
				chamar(deB, put("/api/contratos/clientes/" + a.vertente()), CERAMICA),
				chamar(deB, post("/api/contratos/clientes/" + a.vertente() + "/desativar"), "{\"motivo\": \"x\"}"),
				chamar(deB, post("/api/contratos/clientes/" + a.vertente() + "/reativar"), null),
				chamar(deB, get("/api/contratos/" + a.ct2() + "/historico"), null),
				chamar(deB, get("/api/contratos/" + a.ct7() + "/turnos-em-uso"), null));
		assertThat(respostas).allSatisfy(r -> assertThat(r.getStatus()).isEqualTo(404));

		MockHttpServletResponse comClienteDeA = chamar(deB, post("/api/contratos"), ct14(a.vertente()));
		assertThat(comClienteDeA.getStatus()).isEqualTo(422);
		assertThat((String) ler(comClienteDeA, "$.erros.cliente")).isEqualTo("Escolha um cliente.");

		String aDepois = umValor(a.empresa(), "select string_agg(nome || ativo || versao, ',' order by nome) from movia.cliente")
				+ umValor(a.empresa(), "select string_agg(numero || versao || coalesce(encerramento_data::text, '-'), ',') "
						+ "from movia.contrato");
		assertThat(aDepois).isEqualTo(aAntes);
		assertThat(umValor(a.empresa(), "select count(*) from movia.historico where entidade in ('cliente', 'contrato')"))
			.isEqualTo("0");

		ClienteDaApi deA = entrarComo(a.empresa(), "administrador");
		UUID ceramicaDeA = cadastrarCeramica(deA);
		assertThat(chamar(deA, post("/api/contratos"), ct14(ceramicaDeA)).getStatus()).isEqualTo(200);
		UUID ceramicaDeB = cadastrarCeramica(deB);
		MockHttpServletResponse mesmoNumero = chamar(deB, post("/api/contratos"), ct14(ceramicaDeB));
		assertThat(mesmoNumero.getStatus()).as(json(mesmoNumero)).isEqualTo(200);
		UUID ct14DeB = UUID.fromString(ler(mesmoNumero, "$.id"));
		assertThat(historico(deB, ct14DeB)).allSatisfy(e -> assertThat(e.get("autorNome")).isEqualTo("Usuária administrador"))
			.hasSize(2);
		assertThat(umValor(b.empresa(), "select count(*) from movia.historico where registro_id = ?", ceramicaDeA))
			.isEqualTo("0");
	}

	/** RN-18: a tabela nova dos veículos contratados é isolada no banco, também por query nativa do papel da aplicação. */
	@Test
	void ca19_contratoVeiculoIsoladoPorQueryNativa() throws Exception {
		Cenario a = cenario();
		Cenario b = cenario();
		String url = PostgresDeTeste.container().getJdbcUrl();
		try (Connection app = java.sql.DriverManager.getConnection(url, PostgresDeTeste.PAPEL_APP,
				PostgresDeTeste.SENHA_APP)) {
			app.setAutoCommit(false);
			try (PreparedStatement ctx = app.prepareStatement("select set_config('app.empresa_id', ?, true)")) {
				ctx.setString(1, b.empresa().toString());
				ctx.execute();
			}
			try (PreparedStatement st = app.prepareStatement(
					"select count(*) from movia.contrato_veiculo where contrato_id = ?")) {
				st.setObject(1, a.ct7());
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					assertThat(rs.getInt(1)).isZero();
				}
			}
			try (PreparedStatement st = app.prepareStatement("""
					update movia.contrato_veiculo set quantidade = 99 where contrato_id = ?""")) {
				st.setObject(1, a.ct7());
				assertThat(st.executeUpdate()).isZero();
			}
			try (PreparedStatement st = app.prepareStatement("""
					insert into movia.contrato_veiculo (id, empresa_id, contrato_id, tipo, quantidade, valor_mensal, ordem)
					values (gen_random_uuid(), ?, ?, 'van', 1, 1, 9)""")) {
				st.setObject(1, a.empresa());
				st.setObject(2, a.ct7());
				org.assertj.core.api.Assertions.assertThatThrownBy(st::executeUpdate).isInstanceOf(SQLException.class);
			}
			app.rollback();
		}
		assertThat(umValor(a.empresa(), "select quantidade::text from movia.contrato_veiculo where contrato_id = ?",
				a.ct7())).isEqualTo("4");
	}

	@Test
	void ca20_edicaoSimultanea_oSegundoRecebe409ENadaGrava() throws Exception {
		Cenario c = cenario();
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");
		ClienteDaApi patricia = entrarComo(c.empresa(), "administrativo");
		String daPatricia = edicaoDoContrato(patricia, c.ct7(),
				Map.of("toleranciaAtrasoMin", 12, "motivo", "Aditivo nº 3"));
		String doDiretor = edicaoDoContrato(diretor, c.ct7(), Map.of("toleranciaAtrasoMin", 20, "motivo", "Aditivo nº 4"));
		assertThat(chamar(patricia, put("/api/contratos/" + c.ct7()), daPatricia).getStatus()).isEqualTo(200);
		MockHttpServletResponse segundo = chamar(diretor, put("/api/contratos/" + c.ct7()), doDiretor);
		assertThat(segundo.getStatus()).isEqualTo(409);
		assertThat((String) ler(segundo, "$.title")).isEqualTo(
				"Este contrato foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.");
		assertThat(umValor(c.empresa(), "select tolerancia_atraso_min::text from movia.contrato where id = ?", c.ct7()))
			.isEqualTo("12");
		assertThat(historico(diretor, c.ct7())).hasSize(1);

		// O modal de encerrar aberto antes da edição.
		MockHttpServletResponse encerrar = chamar(diretor, post("/api/contratos/" + c.ct7() + "/encerrar"),
				"{\"versao\": 0, \"data\": \"2026-11-30\", \"motivo\": \"x\"}");
		assertThat(encerrar.getStatus()).isEqualTo(409);

		// O mesmo no cliente.
		String cliente = """
				{"versao": 0, "nome": "Laticínios Vertente", "cnpj": "34.567.890/0001-12", "cidade": "Sete Lagoas/MG",
				 "contatoNome": "Marcelo Antunes", "contatoTelefone": "%s"}""";
		assertThat(chamar(patricia, put("/api/contratos/clientes/" + c.vertente()), cliente.formatted("(31) 90000-0222"))
			.getStatus()).isEqualTo(200);
		MockHttpServletResponse doCliente = chamar(diretor, put("/api/contratos/clientes/" + c.vertente()),
				cliente.formatted("(31) 90000-0333"));
		assertThat(doCliente.getStatus()).isEqualTo(409);
		assertThat((String) ler(doCliente, "$.title")).startsWith("Este cliente foi alterado por outra pessoa");
	}

}
