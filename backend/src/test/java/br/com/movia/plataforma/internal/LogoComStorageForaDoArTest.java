package br.com.movia.plataforma.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.documentos.ArquivosDaEmpresa;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.TesteIntegrado;

/**
 * Com o storage fora do ar, o envio do logo responde 503 e nada muda no banco: nem na edição (035, CA-4) nem no
 * cadastro, em que a empresa nova não chega a existir (046).
 */
@AutoConfigureMockMvc
class LogoComStorageForaDoArTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";

	@MockitoBean
	ArquivosDaEmpresa arquivos;

	@Autowired
	MockMvc mvc;

	@Autowired
	TransactionTemplate transacao;

	@Autowired
	JdbcClient jdbc;

	@Test
	void storageForaDoAr_503ENadaMudaNoBanco() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa("Irmãos Lessa", true);
		String email = "equipe." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID equipe = BancoComoDono.criarUsuario("Fulano da Equipe", email, SENHA, true);
		BancoComoDono.marcarAdminDoSistema(equipe, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		assertThat(api.escolher(empresa).getStatus()).isEqualTo(200);
		when(arquivos.guardar(anyString(), anyString(), any()))
			.thenThrow(new ArquivosDaEmpresa.Indisponivel(new RuntimeException("fora do ar")));

		MockHttpServletResponse r = enviar(api, "/api/plataforma/clientes/" + empresa,
				"{\"nome\": \"Irmãos Lessa Transportes\", \"sigla\": \"%s\", \"telefone\": \"3133334444\", \"logo\": \"trocar\", \"versao\": 0}"
					.formatted(BancoComoDono.codigoDa(empresa)));
		assertThat(r.getStatus()).isEqualTo(503);
		assertThat(JsonPath.<String>read(r.getContentAsString(StandardCharsets.UTF_8), "$.title"))
			.isEqualTo("Não foi possível guardar a imagem agora. Tente de novo.");
		EmpresaContexto.executarComo(empresa, () -> transacao.executeWithoutResult(s -> {
			assertThat(jdbc.sql("select nome from movia.empresa").query(String.class).single()).isEqualTo("Irmãos Lessa");
			assertThat(jdbc.sql("select count(*) from movia.empresa_dados").query(Long.class).single()).isZero();
			assertThat(jdbc.sql("select count(*) from movia.empresa_logo").query(Long.class).single()).isZero();
			assertThat(jdbc.sql("select count(*) from movia.historico where entidade = 'configuracoes'")
				.query(Long.class)
				.single()).isZero();
		}));

		long empresas = jdbc.sql("select count(*) from movia.listar_empresas()").query(Long.class).single();
		r = enviar(api, "/api/plataforma/clientes",
				"{\"nome\": \"Viação Fora do Ar\", \"sigla\": \"YFA\", \"telefone\": \"\"}");
		assertThat(r.getStatus()).isEqualTo(503);
		assertThat(jdbc.sql("select count(*) from movia.listar_empresas()").query(Long.class).single()).isEqualTo(empresas);
	}

	private MockHttpServletResponse enviar(ClienteDaApi api, String rota, String dados) throws Exception {
		return mvc.perform(multipart(rota).cookie(new jakarta.servlet.http.Cookie(ClienteDaApi.COOKIE, api.cookieDaSessao()))
			.file(new MockMultipartFile("dados", "", MediaType.APPLICATION_JSON_VALUE, dados.getBytes(StandardCharsets.UTF_8)))
			.file(new MockMultipartFile("arquivo", "logo.png", "image/png", ClientesApiTest.png(2000)))
			.with(csrf())).andReturn().getResponse();
	}

}
