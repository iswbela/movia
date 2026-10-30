package br.com.movia.plataforma.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.Funcionalidade;
import br.com.movia.empresas.Permissao;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * Demanda 050e com o seed (8 clientes, todos no Completo; isolamento ligado): Plataforma › Planos só para o admin
 * Movia, a carga inicial, o plano de cada cliente e o acesso efetivo plano ∩ perfis, na API e na sessão. Os testes
 * dividem o banco e voltam o que mudam; o cadastro de clientes novos (CA-11) roda por último, porque cliente não se
 * apaga.
 */
@SpringBootTest
@AutoConfigureMockMvc
@TestMethodOrder(MethodOrderer.MethodName.class)
class PlanosComOSeedTest {

	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";
	static final String VIP = "6f1c2a40-1e55-4a7a-9c1d-000000000002";
	static final String ESSENCIAL = "5a0e0050-0e00-4e50-8000-000000000001";
	static final String PROFISSIONAL = "5a0e0050-0e00-4e50-8000-000000000002";
	static final String COMPLETO = "5a0e0050-0e00-4e50-8000-000000000003";
	static final String GRUPO = "5a0e0050-0e00-4e50-8000-000000000004";
	static final String SENHA = BancoComOSeed.SENHA_DO_SEED;
	static final String FORA_DO_PLANO = "Esta funcionalidade não faz parte do plano do seu cliente.";

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, "movia_planos");
	}

	@Autowired
	MockMvc mvc;

	@Value("${spring.flyway.url}")
	String urlDoBanco;

	@Test
	void ca1_soOAdminMoviaUsaPlanos() throws Exception {
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		assertThat(chamar(marcela, get("/api/plataforma/planos")).getStatus()).isEqualTo(403);
		assertThat(chamar(marcela, get("/api/plataforma/planos/funcionalidades")).getStatus()).isEqualTo(403);
		assertThat(enviar(marcela, post("/api/plataforma/planos"), "{}").getStatus()).isEqualTo(403);
		assertThat(enviar(marcela, put("/api/plataforma/planos/" + COMPLETO), "{}").getStatus()).isEqualTo(403);
		assertThat(enviar(marcela, put("/api/plataforma/planos/funcionalidades/fadiga"), "{}").getStatus()).isEqualTo(403);
		assertThat(chamar(equipe(), get("/api/plataforma/planos")).getStatus()).isEqualTo(200);
	}

	@Test
	void ca2_cargaInicial_comPrecosMinimosFuncionalidadesEClientes() throws Exception {
		String lista = texto(chamar(equipe(), get("/api/plataforma/planos")));
		assertThat(nomeDo(lista, ESSENCIAL)).isEqualTo("Essencial");
		assertThat(nomeDo(lista, PROFISSIONAL)).isEqualTo("Profissional");
		assertThat(nomeDo(lista, COMPLETO)).isEqualTo("Completo");
		assertThat(nomeDo(lista, GRUPO)).isEqualTo("Grupo");
		assertThat(JsonPath.<List<String>>read(lista, "$[*].id")).startsWith(ESSENCIAL, PROFISSIONAL, COMPLETO);
		assertThat(this.<Object>campo(lista, ESSENCIAL, "precoPorOnibus")).isEqualTo(25.0);
		assertThat(this.<Object>campo(lista, PROFISSIONAL, "precoPorOnibus")).isEqualTo(45.0);
		assertThat(this.<Object>campo(lista, COMPLETO, "precoPorOnibus")).isEqualTo(65.0);
		assertThat(this.<Object>campo(lista, GRUPO, "precoPorOnibus")).isNull();
		assertThat(ServicoDePlanos.preco(new java.math.BigDecimal("45.00"))).isEqualTo("R$ 45,00 por ônibus/mês");
		assertThat(ServicoDePlanos.preco(null)).isEqualTo("Sob consulta");
		for (String plano : List.of(ESSENCIAL, PROFISSIONAL, COMPLETO)) {
			assertThat(this.<Object>campo(lista, plano, "minimoDeOnibus")).isEqualTo(10);
		}
		assertThat(this.<Object>campo(lista, GRUPO, "minimoDeOnibus")).isNull();
		assertThat(this.<Object>campo(lista, PROFISSIONAL, "principal")).isEqualTo(true);
		assertThat(this.<Object>campo(lista, ESSENCIAL, "principal")).isEqualTo(false);
		assertThat(this.<List<String>>campo(lista, ESSENCIAL, "funcionalidades")).containsExactly("inicio", "onibus",
				"operadores", "alertas_e_pendencias", "escala", "viagens", "ocorrencias", "resumo_diario",
				"importacao_de_planilha", "clientes_e_contratos");
		assertThat(this.<List<String>>campo(lista, PROFISSIONAL, "funcionalidades")).hasSize(14)
			.contains("medicao", "relatorios", "manutencao", "mapa")
			.doesNotContain("financeiro", "rentabilidade", "fadiga", "ponto");
		assertThat(this.<List<String>>campo(lista, COMPLETO, "funcionalidades")).hasSize(Funcionalidade.values().length);
		assertThat(this.<List<String>>campo(lista, GRUPO, "funcionalidades")).hasSize(Funcionalidade.values().length);
		assertThat(this.<String>campo(lista, PROFISSIONAL, "observacoes")).contains("Usuários ilimitados.",
				"Ponto e Fadiga como adicional", "Fundador: até 3 empresas, piloto grátis, preço congelado por 12 meses.",
				"Anual: 2 meses grátis. Sem cobrança automática.");
		assertThat(this.<Integer>campo(lista, COMPLETO, "clientes")).isEqualTo(8);
		assertThat(this.<Integer>campo(lista, PROFISSIONAL, "clientes")).isZero();

		// O catálogo do banco é o do código, com os nomes da RN-9.
		String catalogo = texto(chamar(equipe(), get("/api/plataforma/planos/funcionalidades")));
		assertThat(JsonPath.<List<String>>read(catalogo, "$[*].codigo"))
			.containsExactlyElementsOf(java.util.Arrays.stream(Funcionalidade.values()).map(Funcionalidade::codigo).toList());
		assertThat(JsonPath.<List<String>>read(catalogo, "$[*].nome")).contains("Operadores e documentos",
				"Clientes, contratos e linhas", "Medição com glosas", "Relatórios ao cliente");
		assertThat(JsonPath.<List<Boolean>>read(catalogo, "$[?(@.codigo == 'inicio')].fixa")).containsExactly(true);
	}

	@Test
	void ca3_aMigracaoPoeTodosNoCompleto_eNinguemPerdeNada() throws Exception {
		assertThat(contarComoDono("select count(*) from movia.empresa")).isEqualTo(8);
		assertThat(contarComoDono("select count(*) from movia.empresa where plano_id = '" + COMPLETO + "'")).isEqualTo(8);
		// Em cada cliente, o admin Movia (o mesmo do Administrador) continua com todo o catálogo; a matriz da 050a
		// (MatrizDeAcessoTest) continua igual para cada perfil.
		ClienteDaApi equipe = new ClienteDaApi(mvc);
		assertThat(equipe.entrar("equipe.movia@exemplo.com.br", SENHA, false).getStatus()).isEqualTo(200);
		List<String> clientes = JsonPath.read(texto(chamar(equipe(), get("/api/plataforma/clientes"))), "$[*].id");
		assertThat(clientes).hasSize(8);
		for (String cliente : clientes) {
			assertThat(equipe.escolher(UUID.fromString(cliente)).getStatus()).isEqualTo(200);
			String sessao = texto(equipe.sessao());
			assertThat(JsonPath.<List<String>>read(sessao, "$.permissoes")).hasSize(Permissao.values().length);
			assertThat(JsonPath.<List<String>>read(sessao, "$.funcionalidades")).hasSize(Funcionalidade.values().length);
		}
	}

	@Test
	void ca4_patriciaNoProfissional_semFinanceiroNemPonto_comMedicoes() throws Exception {
		ClienteDaApi equipe = equipe();
		ClienteDaApi patricia = entrar("patricia.moura@exemplo.com.br");
		// Com o plano Completo, o 403 de quem não tem a permissão continua o de sempre.
		MockHttpServletResponse julioNoPonto = chamar(entrar("julio.ramos@exemplo.com.br"), get("/api/ponto"));
		assertThat(julioNoPonto.getStatus()).isEqualTo(403);
		assertThat(titulo(julioNoPonto)).isEqualTo("Seu perfil não tem acesso a esta área.");
		mudarPlano(equipe, HML, PROFISSIONAL);
		try {
			String sessao = texto(patricia.sessao());
			assertThat(JsonPath.<List<String>>read(sessao, "$.permissoes")).contains("acessar_medicoes")
				.doesNotContain("acessar_financeiro", "acessar_ponto", "acessar_rentabilidade", "acessar_fadiga");
			assertThat(JsonPath.<List<String>>read(sessao, "$.funcionalidades")).contains("medicao")
				.doesNotContain("financeiro", "ponto");
			MockHttpServletResponse ponto = chamar(patricia, get("/api/ponto"));
			assertThat(ponto.getStatus()).isEqualTo(403);
			assertThat(titulo(ponto)).isEqualTo(FORA_DO_PLANO);
			assertThat(JsonPath.<String>read(texto(ponto), "$.detail")).isEqualTo("Fale com a equipe Movia para mudar de plano.");
			assertThat(titulo(chamar(patricia, get("/api/financeiro")))).isEqualTo(FORA_DO_PLANO);
			assertThat(chamar(patricia, get("/api/medicoes")).getStatus()).isEqualTo(200);
		}
		finally {
			mudarPlano(equipe, HML, COMPLETO);
		}
		assertThat(chamar(patricia, get("/api/ponto")).getStatus()).isEqualTo(200);
	}

	@Test
	void ca5_administradorAcompanhaOPlano_eOsDadosVoltam() throws Exception {
		ClienteDaApi equipe = equipe();
		ClienteDaApi marcela = entrar("marcela.bastos@exemplo.com.br");
		Map<String, Long> antes = retratoDaHml();
		assertThat(antes.get("fadiga_evento")).isPositive();
		String perfisAntes = perfisDaHml();
		mudarPlano(equipe, HML, PROFISSIONAL);
		try {
			List<String> permissoes = JsonPath.read(texto(marcela.sessao()), "$.permissoes");
			assertThat(permissoes).doesNotContain("acessar_fadiga", "acessar_ponto", "acessar_financeiro",
					"acessar_rentabilidade")
				.contains("acessar_medicoes", "acessar_manutencao", "acessar_mapa", "acessar_relatorios");
			assertThat(titulo(chamar(marcela, get("/api/fadiga/eventos")))).isEqualTo(FORA_DO_PLANO);
			assertThat(titulo(chamar(marcela, get("/api/rentabilidade")))).isEqualTo(FORA_DO_PLANO);
			// O Administrador continua com Usuários e Configurações (RN-2).
			assertThat(chamar(marcela, get("/api/usuarios")).getStatus()).isEqualTo(200);
			assertThat(chamar(marcela, get("/api/configuracoes")).getStatus()).isEqualTo(200);
		}
		finally {
			mudarPlano(equipe, HML, COMPLETO);
		}
		assertThat(JsonPath.<List<String>>read(texto(marcela.sessao()), "$.permissoes")).hasSize(Permissao.values().length);
		assertThat(chamar(marcela, get("/api/fadiga/eventos")).getStatus()).isEqualTo(200);
		assertThat(retratoDaHml()).isEqualTo(antes);
		assertThat(perfisDaHml()).isEqualTo(perfisAntes);
	}

	@Test
	void ca6_oPerfilGuardaAPermissaoForaDoPlano() throws Exception {
		ClienteDaApi equipe = equipe();
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		assertThat(JsonPath.<List<String>>read(texto(julio.sessao()), "$.permissoes")).contains("acessar_fadiga");
		mudarPlano(equipe, HML, PROFISSIONAL);
		try {
			assertThat(JsonPath.<List<String>>read(texto(julio.sessao()), "$.permissoes")).doesNotContain("acessar_fadiga");
			assertThat(titulo(chamar(julio, get("/api/fadiga/eventos")))).isEqualTo(FORA_DO_PLANO);
			// O perfil Tráfego continua guardando a permissão.
			assertThat(contarNoContexto(HML, """
					select count(*) from movia.perfil_permissao pp join movia.perfil p on p.id = pp.perfil_id
					 where p.codigo = 'trafego' and pp.permissao = 'acessar_fadiga' and p.empresa_id = '%s'""".formatted(HML)))
				.isEqualTo(1);
		}
		finally {
			mudarPlano(equipe, HML, COMPLETO);
		}
		assertThat(JsonPath.<List<String>>read(texto(julio.sessao()), "$.permissoes")).contains("acessar_fadiga");
		assertThat(chamar(julio, get("/api/fadiga/eventos")).getStatus()).isEqualTo(200);
	}

	@Test
	void ca7_ca10_mudarOPlanoDaVip_aListaMostra_eOHistoricoGuarda() throws Exception {
		ClienteDaApi equipe = equipe();
		mudarPlano(equipe, VIP, PROFISSIONAL);
		try {
			String lista = texto(chamar(equipe, get("/api/plataforma/clientes")));
			assertThat(JsonPath.<List<String>>read(lista, "$[?(@.id == '" + VIP + "')].plano.nome"))
				.containsExactly("Profissional");
			assertThat(JsonPath.<List<String>>read(lista, "$[?(@.plano.nome == 'Profissional')].id")).containsExactly(VIP);
			assertThat(JsonPath.<List<String>>read(lista, "$[?(@.plano.nome == 'Completo')].id")).hasSize(7);
			assertThat(contarNoContexto(VIP, """
					select count(*) from movia.historico
					 where entidade = 'empresa' and registro_id = '%s' and autor_nome = 'Equipe Movia'
					   and alteracoes @> '[{"campo": "plano", "antes": "Completo", "depois": "Profissional"}]'"""
				.formatted(VIP))).isEqualTo(1);
			// Mesmo plano de novo: nada muda, nada entra no histórico.
			mudarPlano(equipe, VIP, PROFISSIONAL);
			assertThat(contarNoContexto(VIP, "select count(*) from movia.historico where entidade = 'empresa'"
					+ " and alteracoes @> '[{\"campo\": \"plano\"}]'")).isEqualTo(1);
		}
		finally {
			mudarPlano(equipe, VIP, COMPLETO);
		}
	}

	@Test
	void ca8_ca14_validacoesDoPainel_principalUnico_eORegistroDaPlataforma() throws Exception {
		ClienteDaApi equipe = equipe();
		long planos = contarComoDono("select count(*) from movia.plano");
		long registros = contarComoDono("select count(*) from movia.plataforma_registro");
		assertThat(erro(enviar(equipe, post("/api/plataforma/planos"), planoNovo("", "10", "\"onibus\"", false)), "nome"))
			.isEqualTo("Informe o nome");
		assertThat(erro(enviar(equipe, post("/api/plataforma/planos"), planoNovo("essencial", "10", "\"onibus\"", false)),
				"nome")).isEqualTo("Já existe um plano com este nome.");
		assertThat(erro(enviar(equipe, post("/api/plataforma/planos"), planoNovo("Básico", "0", "\"onibus\"", false)),
				"precoPorOnibus")).isEqualTo("Informe um preço maior que zero.");
		assertThat(erro(enviar(equipe, post("/api/plataforma/planos"), planoNovo("Básico", "10", "\"inicio\"", false)),
				"funcionalidades")).isEqualTo("Escolha pelo menos uma funcionalidade além do Início.");
		assertThat(contarComoDono("select count(*) from movia.plano")).isEqualTo(planos);
		assertThat(contarComoDono("select count(*) from movia.plataforma_registro")).isEqualTo(registros);

		// Marcar "Plano principal" num plano desmarca o do Profissional; o Início entra sempre.
		MockHttpServletResponse criado = enviar(equipe, post("/api/plataforma/planos"),
				planoNovo("Frota pequena", "19.9", "\"onibus\", \"escala\"", true));
		assertThat(criado.getStatus()).as(texto(criado)).isEqualTo(201);
		String id = JsonPath.read(texto(criado), "$.id");
		assertThat(JsonPath.<List<String>>read(texto(criado), "$.funcionalidades")).containsExactly("inicio", "onibus", "escala");
		String lista = texto(chamar(equipe, get("/api/plataforma/planos")));
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.principal == true)].id")).containsExactly(id);
		// CA-14: quem e quando, com antes → depois.
		assertThat(contarComoDono("""
				select count(*) from movia.plataforma_registro
				 where entidade = 'plano' and registro = '%s' and operacao = 'criacao' and autor_nome = 'Equipe Movia'
				   and ocorrido_em > now() - interval '5 minutes'
				   and alteracoes @> '[{"campo": "nome", "depois": "Frota pequena"}, {"campo": "preco", "depois": "R$ 19,90 por ônibus/mês"}]'"""
			.formatted(id))).isEqualTo(1);
		assertThat(contarComoDono("""
				select count(*) from movia.plataforma_registro
				 where entidade = 'plano' and registro = '%s' and operacao = 'alteracao'
				   and alteracoes @> '[{"campo": "principal", "antes": "sim", "depois": "não"}]'""".formatted(PROFISSIONAL)))
			.isEqualTo(1);

		// O Profissional volta a ser o principal (e o novo deixa de ser); o novo fica inativo.
		alterarPlano(equipe, PROFISSIONAL, p -> p.put("principal", true));
		alterarPlano(equipe, id, p -> p.put("ativo", false));
		lista = texto(chamar(equipe, get("/api/plataforma/planos")));
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.principal == true)].id")).containsExactly(PROFISSIONAL);
		// O plano principal precisa estar ativo.
		MockHttpServletResponse inativoPrincipal = enviar(equipe, put("/api/plataforma/planos/" + id),
				planoExistente(equipe, id, p -> {
					p.put("principal", true);
					p.put("ativo", false);
				}));
		assertThat(erro(inativoPrincipal, "principal")).isEqualTo("O plano principal precisa estar ativo.");
	}

	@Test
	void ca9_rn7_tirarFadigaDoCompletoValeParaOsOitoClientes_eAVersaoVelhaRecebe409() throws Exception {
		ClienteDaApi equipe = equipe();
		ClienteDaApi julio = entrar("julio.ramos@exemplo.com.br");
		String completo = texto(chamar(equipe, get("/api/plataforma/planos/" + COMPLETO)));
		int versao = JsonPath.read(completo, "$.versao");
		assertThat(JsonPath.<Integer>read(completo, "$.clientes")).isEqualTo(8);
		List<String> semFadiga = JsonPath.<List<String>>read(completo, "$.funcionalidades")
			.stream()
			.filter(f -> !f.equals("fadiga"))
			.toList();
		try {
			MockHttpServletResponse salvo = alterarPlano(equipe, COMPLETO, p -> p.put("funcionalidades", semFadiga));
			assertThat(salvo.getStatus()).isEqualTo(200);
			assertThat(JsonPath.<List<String>>read(texto(julio.sessao()), "$.permissoes")).doesNotContain("acessar_fadiga");
			assertThat(titulo(chamar(julio, get("/api/fadiga/eventos")))).isEqualTo(FORA_DO_PLANO);
			ClienteDaApi naIml = new ClienteDaApi(mvc);
			naIml.entrar("equipe.movia@exemplo.com.br", SENHA, false);
			naIml.escolher(UUID.fromString("6f1c2a40-1e55-4a7a-9c1d-000000000008"));
			assertThat(JsonPath.<List<String>>read(texto(naIml.sessao()), "$.funcionalidades")).doesNotContain("fadiga");

			// RN-7: a gravação com a versão velha recebe 409, e nada dela é gravado.
			Map<String, Object> velho = new LinkedHashMap<>(JsonPath.read(completo, "$"));
			velho.put("versao", versao);
			MockHttpServletResponse conflito = enviar(equipe, put("/api/plataforma/planos/" + COMPLETO), json(velho));
			assertThat(conflito.getStatus()).isEqualTo(409);
			assertThat(titulo(conflito)).isEqualTo("Este plano mudou enquanto você editava. Abra de novo para ver a versão atual.");
		}
		finally {
			alterarPlano(equipe, COMPLETO, p -> p.put("funcionalidades",
					java.util.Arrays.stream(Funcionalidade.values()).map(Funcionalidade::codigo).toList()));
		}
		assertThat(JsonPath.<List<String>>read(texto(julio.sessao()), "$.permissoes")).contains("acessar_fadiga");
	}

	@Test
	void ultimo_ca11_clienteNovoVemNoPrincipal_ePlanoInativoNaoEOferecido() throws Exception {
		ClienteDaApi equipe = equipe();
		MockHttpServletResponse sem = cadastrar(equipe, "Viação Serra Azul", "VSA", null);
		assertThat(sem.getStatus()).as(texto(sem)).isEqualTo(201);
		assertThat(JsonPath.<String>read(texto(sem), "$.plano.nome")).isEqualTo("Profissional");

		MockHttpServletResponse inativo = enviar(equipe, post("/api/plataforma/planos"),
				planoNovo("Antigo 050e", "30", "\"onibus\"", false).replace("\"ativo\": true", "\"ativo\": false"));
		assertThat(inativo.getStatus()).isEqualTo(201);
		String antigo = JsonPath.read(texto(inativo), "$.id");
		assertThat(erro(cadastrar(equipe, "Viação Recusada", "VRC", antigo), "plano")).isEqualTo("Escolha um plano ativo.");
		assertThat(erro(salvarComPlano(equipe, VIP, antigo), "plano")).isEqualTo("Escolha um plano ativo.");

		MockHttpServletResponse essencial = cadastrar(equipe, "Viação Serra Verde", "VSV", ESSENCIAL);
		assertThat(JsonPath.<String>read(texto(essencial), "$.plano.nome")).isEqualTo("Essencial");
		String id = JsonPath.read(texto(essencial), "$.id");
		assertThat(contarNoContexto(id, """
				select count(*) from movia.historico where entidade = 'empresa' and operacao = 'criacao'
				   and alteracoes @> '[{"campo": "plano", "depois": "Essencial"}]'""")).isEqualTo(1);
	}

	@Test
	void ca12_ca14_renomearAFuncionalidadeAparecePlanosEPerfis_semMudarCodigoNemPermissoes() throws Exception {
		ClienteDaApi equipe = equipe();
		String catalogo = texto(chamar(equipe, get("/api/plataforma/planos/funcionalidades")));
		int versao = JsonPath.<List<Integer>>read(catalogo, "$[?(@.codigo == 'operadores')].versao").getFirst();
		MockHttpServletResponse salvo = enviar(equipe, put("/api/plataforma/planos/funcionalidades/operadores"),
				"{\"nome\": \"Equipe e documentos\", \"descricao\": \"Quem trabalha na empresa.\", \"versao\": %d}"
					.formatted(versao));
		assertThat(salvo.getStatus()).as(texto(salvo)).isEqualTo(200);
		try {
			String perfis = texto(chamar(equipe, get("/api/plataforma/perfis/catalogo")));
			assertThat(JsonPath.<List<String>>read(perfis, "$[?(@.codigo == 'operadores')].rotulo"))
				.containsExactly("Equipe e documentos");
			assertThat(JsonPath.<List<String>>read(perfis, "$[?(@.codigo == 'operadores')].permissoes[*].codigo"))
				.containsExactly("acessar_operadores", "editar_operadores", "registrar_ausencias", "mostrar_dados_sensiveis");
			assertThat(JsonPath.<List<String>>read(texto(chamar(equipe, get("/api/plataforma/planos/funcionalidades"))),
					"$[?(@.codigo == 'operadores')].nome")).containsExactly("Equipe e documentos");
			assertThat(contarComoDono("""
					select count(*) from movia.plataforma_registro
					 where entidade = 'funcionalidade' and registro = 'operadores' and autor_nome = 'Equipe Movia'
					   and alteracoes @> '[{"campo": "nome", "antes": "Operadores e documentos", "depois": "Equipe e documentos"}]'"""))
				.isEqualTo(1);
			// Versão velha: 409.
			MockHttpServletResponse velha = enviar(equipe, put("/api/plataforma/planos/funcionalidades/operadores"),
					"{\"nome\": \"Outro\", \"versao\": %d}".formatted(versao));
			assertThat(velha.getStatus()).isEqualTo(409);
		}
		finally {
			assertThat(enviar(equipe, put("/api/plataforma/planos/funcionalidades/operadores"),
					"{\"nome\": \"Operadores e documentos\", \"descricao\": \"Cadastro dos motoristas e demais operadores, documentos e ausências.\", \"versao\": %d}"
						.formatted(versao + 1)).getStatus()).isEqualTo(200);
		}
	}

	@Test
	void ca13_integracaoDaFadigaDeClienteSemFadigaRecebe403ENadaEGravado() throws Exception {
		ClienteDaApi equipe = equipe();
		String chave = "chave-ficticia-050e-" + UUID.randomUUID();
		executarComoDono(HML, "insert into movia.fadiga_integracao (id, empresa_id, nome, chave_hash) values ('"
				+ UUID.randomUUID() + "', '" + HML + "', 'Fornecedor de teste', '" + sha256(chave) + "')");
		long eventos = contarNoContexto(HML, "select count(*) from movia.fadiga_evento");
		mudarPlano(equipe, HML, PROFISSIONAL);
		try {
			MockHttpServletResponse r = integracaoDaFadiga(chave);
			assertThat(r.getStatus()).isEqualTo(403);
			assertThat(titulo(r)).isEqualTo("Funcionalidade fora do plano.");
			assertThat(contarNoContexto(HML, "select count(*) from movia.fadiga_evento")).isEqualTo(eventos);
		}
		finally {
			mudarPlano(equipe, HML, COMPLETO);
		}
		assertThat(integracaoDaFadiga(chave).getStatus()).isNotIn(401, 403);
	}

	@Test
	void soAsFuncoesGravamPlanos_eSoOAdminDoSistema() throws Exception {
		try (Connection app = DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_APP, PostgresDeTeste.SENHA_APP);
				Statement st = app.createStatement()) {
			assertThatThrownBy(() -> st.execute("update movia.plano set preco_por_onibus = 1"))
				.hasMessageContaining("permission denied");
			assertThatThrownBy(() -> st.execute("select * from movia.plataforma_registro"))
				.hasMessageContaining("permission denied");
			assertThatThrownBy(() -> st.execute("select movia.gravar_funcionalidade('fadiga', 'X', null, 0, "
					+ "'7b3e9d10-5a1c-4c2e-8f00-000000000007', '[]')"))
				.hasMessageContaining("Só o admin do sistema");
		}
	}

	// --- Apoio ---

	ClienteDaApi equipe() throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar("equipe.movia@exemplo.com.br", SENHA, false).getStatus()).isEqualTo(200);
		assertThat(api.escolher(UUID.fromString(HML)).getStatus()).isEqualTo(200);
		return api;
	}

	ClienteDaApi entrar(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req) throws Exception {
		return mvc.perform(api.comSessao(req)).andReturn().getResponse();
	}

	MockHttpServletResponse enviar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo) throws Exception {
		return chamar(api, req.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo));
	}

	/** Muda o plano do cliente pelo cadastro do cliente (RN-12), como a tela faz. */
	void mudarPlano(ClienteDaApi equipe, String cliente, String plano) throws Exception {
		MockHttpServletResponse r = salvarComPlano(equipe, cliente, plano);
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(200);
		assertThat(JsonPath.<String>read(texto(r), "$.plano.id")).isEqualTo(plano);
	}

	MockHttpServletResponse salvarComPlano(ClienteDaApi equipe, String cliente, String plano) throws Exception {
		String atual = texto(chamar(equipe, get("/api/plataforma/clientes/" + cliente)));
		String dados = "{\"nome\": \"%s\", \"sigla\": \"%s\", \"telefone\": \"%s\", \"versao\": %d, \"plano\": \"%s\"}"
			.formatted(JsonPath.<String>read(atual, "$.nome"), JsonPath.<String>read(atual, "$.sigla"),
					java.util.Objects.toString(JsonPath.read(atual, "$.telefone"), ""),
					JsonPath.<Integer>read(atual, "$.versao"), plano);
		return mvc.perform(multipart("/api/plataforma/clientes/" + cliente)
			.file(new MockMultipartFile("dados", "", MediaType.APPLICATION_JSON_VALUE, dados.getBytes(StandardCharsets.UTF_8)))
			.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, equipe.cookieDaSessao()))
			.with(csrf())).andReturn().getResponse();
	}

	MockHttpServletResponse cadastrar(ClienteDaApi equipe, String nome, String sigla, String plano) throws Exception {
		String dados = "{\"nome\": \"%s\", \"sigla\": \"%s\", \"telefone\": \"\"%s}".formatted(nome, sigla,
				plano == null ? "" : ", \"plano\": \"" + plano + "\"");
		return mvc.perform(multipart("/api/plataforma/clientes")
			.file(new MockMultipartFile("dados", "", MediaType.APPLICATION_JSON_VALUE, dados.getBytes(StandardCharsets.UTF_8)))
			.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, equipe.cookieDaSessao()))
			.with(csrf())).andReturn().getResponse();
	}

	static String planoNovo(String nome, String preco, String funcionalidades, boolean principal) {
		return """
				{"nome": "%s", "precoPorOnibus": %s, "minimoDeOnibus": 5, "principal": %s,
				 "funcionalidades": [%s], "observacoes": "Teste.", "ativo": true}"""
			.formatted(nome, preco, principal, funcionalidades);
	}

	/** O plano como está, com a mudança dada, para o PUT. */
	String planoExistente(ClienteDaApi equipe, String id, java.util.function.Consumer<Map<String, Object>> mudanca)
			throws Exception {
		Map<String, Object> plano = new LinkedHashMap<>(JsonPath.read(texto(chamar(equipe, get("/api/plataforma/planos/" + id))), "$"));
		mudanca.accept(plano);
		return json(plano);
	}

	MockHttpServletResponse alterarPlano(ClienteDaApi equipe, String id,
			java.util.function.Consumer<Map<String, Object>> mudanca) throws Exception {
		MockHttpServletResponse r = enviar(equipe, put("/api/plataforma/planos/" + id), planoExistente(equipe, id, mudanca));
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(200);
		return r;
	}

	static String json(Map<String, Object> mapa) throws Exception {
		return new tools.jackson.databind.json.JsonMapper().writeValueAsString(mapa);
	}

	MockHttpServletResponse integracaoDaFadiga(String chave) throws Exception {
		return mvc.perform(post("/api/integracao/fadiga/eventos").header("Authorization", "Bearer " + chave)
			.contentType(MediaType.APPLICATION_JSON)
			.content("{}")).andReturn().getResponse();
	}

	static String nomeDo(String lista, String id) {
		return JsonPath.<List<String>>read(lista, "$[?(@.id == '" + id + "')].nome").getFirst();
	}

	<T> T campo(String lista, String id, String campo) {
		List<T> valores = JsonPath.read(lista, "$[?(@.id == '" + id + "')]." + campo);
		return valores.getFirst();
	}

	static String titulo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(texto(r), "$.title");
	}

	static String erro(MockHttpServletResponse r, String campo) throws Exception {
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(422);
		return JsonPath.read(texto(r), "$.erros." + campo);
	}

	static String texto(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	static String sha256(String texto) throws Exception {
		return HexFormat.of()
			.formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(texto.getBytes(StandardCharsets.UTF_8)));
	}

	Map<String, Long> retratoDaHml() throws SQLException {
		Map<String, Long> retrato = new LinkedHashMap<>();
		for (String tabela : List.of("fadiga_evento", "ponto_importacao", "ponto_batida", "ponto_ajuste", "perfil",
				"perfil_permissao", "vinculo_perfil", "conta_receber", "rentabilidade_custo")) {
			retrato.put(tabela, contarNoContexto(HML, "select count(*) from movia." + tabela));
		}
		return retrato;
	}

	String perfisDaHml() throws SQLException {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
			try (ResultSet rs = st.executeQuery("""
					select string_agg(p.codigo || ':' || pp.permissao, ',' order by p.codigo, pp.permissao)
					  from movia.perfil p join movia.perfil_permissao pp on pp.perfil_id = p.id""")) {
				rs.next();
				String s = rs.getString(1);
				c.rollback();
				return s;
			}
		}
	}

	Connection dono() throws SQLException {
		return DriverManager.getConnection(urlDoBanco, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO);
	}

	void executarComoDono(String empresa, String sql) throws SQLException {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			if (empresa != null) {
				st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			}
			st.execute(sql);
			c.commit();
		}
	}

	long contarComoDono(String sql) throws SQLException {
		try (Connection c = dono(); Statement st = c.createStatement(); ResultSet rs = st.executeQuery(sql)) {
			rs.next();
			return rs.getLong(1);
		}
	}

	long contarNoContexto(String empresa, String sql) throws SQLException {
		try (Connection c = dono(); Statement st = c.createStatement()) {
			c.setAutoCommit(false);
			st.execute("select set_config('app.empresa_id', '" + empresa + "', true)");
			try (ResultSet rs = st.executeQuery(sql)) {
				rs.next();
				long n = rs.getLong(1);
				c.rollback();
				return n;
			}
		}
	}

}
