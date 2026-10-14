package br.com.movia.motoristas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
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
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.PlanilhaDeTeste;
import br.com.movia.teste.TesteIntegrado;
import tools.jackson.databind.json.JsonMapper;

/**
 * Demanda 012b, CA-11: com empresas criadas no teste, B importa o CPF e a CNH de um motorista de A como
 * novo, sem nenhuma mensagem sobre o cadastro de A, e não vê as importações de motoristas de A.
 */
@AutoConfigureMockMvc
class ImportacaoDeMotoristasApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final JsonMapper JSON = JsonMapper.builder().build();

	@Autowired
	MockMvc mvc;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	UUID empresaComCatalogo() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		DocumentosDeTeste.criarCatalogo(empresa);
		return empresa;
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse enviar(ClienteDaApi api, String url, String nome, byte[] arquivo, Object ligacao)
			throws Exception {
		MockMultipartHttpServletRequestBuilder req = multipart(url);
		req.file(new MockMultipartFile("arquivo", nome, "application/octet-stream", arquivo));
		req.file(new MockMultipartFile("ligacao", "", MediaType.APPLICATION_JSON_VALUE, JSON.writeValueAsBytes(ligacao)));
		req.cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()));
		return mvc.perform(req.with(csrf())).andReturn().getResponse();
	}

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	@SuppressWarnings("unchecked")
	static Map<String, Object> corpo(MockHttpServletResponse r) throws Exception {
		return JSON.readValue(r.getContentAsString(StandardCharsets.UTF_8), Map.class);
	}

	static byte[] planilha(String nome, String cpf, String telefone, String cnh) {
		return PlanilhaDeTeste.nova()
			.linha("Motoristas", 1, "Nome", "CPF", "Celular", "CNH", "Cat.", "Validade CNH")
			.linha("Motoristas", 2, nome, cpf, telefone, cnh, "D", LocalDate.now().plusYears(1))
			.xlsx();
	}

	Map<String, Object> ligacao() {
		Map<String, Object> ligacao = new HashMap<>();
		ligacao.put("colunas", new ArrayList<>(List.of("nome", "cpf", "telefone", "cnhNumero", "cnhCategoria")));
		return ligacao;
	}

	Map<String, Object> conferir(ClienteDaApi api, String nome, byte[] planilha) throws Exception {
		MockHttpServletResponse r = enviar(api, "/api/importacoes/motoristas/conferencia", nome, planilha, ligacao());
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(200);
		return corpo(r);
	}

	String importar(ClienteDaApi api, String nome, byte[] planilha) throws Exception {
		Map<String, Object> ligacao = ligacao();
		ligacao.put("assinatura", conferir(api, nome, planilha).get("assinatura"));
		MockHttpServletResponse r = enviar(api, "/api/importacoes/motoristas", nome, planilha, ligacao);
		assertThat(r.getStatus()).as(r.getContentAsString()).isEqualTo(201);
		return (String) corpo(r).get("id");
	}

	@Test
	@SuppressWarnings("unchecked")
	void ca11_bImportaOCpfEACnhDeUmMotoristaDeA_comoNovo_eNaoVeAsImportacoesDeA() throws Exception {
		UUID a = empresaComCatalogo();
		UUID b = empresaComCatalogo();
		ClienteDaApi adminA = entrarComo(a, "administrador");
		ClienteDaApi adminB = entrarComo(b, "administrador");
		MockHttpServletResponse doA = mvc.perform(adminA.comSessao(post("/api/motoristas")).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"nome":"Rogério Campos","cpf":"009.339.907-31","telefone":"(31) 90000-1009",
					 "cnhNumero":"00000094535","cnhCategoria":"D"}""")).andReturn().getResponse();
		assertThat(doA.getStatus()).as(doA.getContentAsString()).isEqualTo(201);
		String importacaoDeA = importar(adminA, "de-a.xlsx",
				planilha("Hélio Correia", "025.771.910-57", "31900001025", "00000253824"));
		byte[] deB = planilha("Rogério Campos", "009.339.907-31", "31900001009", "00000094535");

		Map<String, Object> conferenciaDeB = conferir(adminB, "de-b.xlsx", deB);
		Map<String, Object> linha = ((List<Map<String, Object>>) conferenciaDeB.get("linhas")).getFirst();
		assertThat(linha).containsEntry("situacao", "NOVO");
		assertThat(JSON.writeValueAsString(conferenciaDeB)).doesNotContain("já é de", "Já cadastrado");
		String importacaoDeB = importar(adminB, "de-b.xlsx", deB);

		assertThat(chamar(adminB, "/api/motoristas").getContentAsString(StandardCharsets.UTF_8))
			.contains("Rogério Campos").doesNotContain("Hélio Correia");
		List<Map<String, Object>> ultimasDeB = JSON.readValue(
				chamar(adminB, "/api/importacoes/motoristas").getContentAsString(StandardCharsets.UTF_8), List.class);
		assertThat(ultimasDeB).extracting(u -> u.get("id")).containsExactly(importacaoDeB);
		assertThat(chamar(adminB, "/api/importacoes/motoristas/" + importacaoDeA).getStatus()).isEqualTo(404);
		assertThat(chamar(adminA, "/api/importacoes/motoristas/" + importacaoDeA).getStatus()).isEqualTo(200);

		EmpresaContexto.executarComo(b, () -> transacao.executeWithoutResult(s -> assertThat(jdbc
			.sql("select empresa_id from movia.importacao")
			.query(UUID.class)
			.list()).containsOnly(b)));
		EmpresaContexto.executarComo(b, () -> transacao.executeWithoutResult(s -> assertThat(jdbc
			.sql("select count(*) from movia.motorista where cpf = '00933990731'")
			.query(Long.class)
			.single()).isEqualTo(1L)));
	}

}
