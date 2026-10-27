package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.manutencao.AberturaDeOs;
import br.com.movia.teste.BancoComOSeed;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.PostgresDeTeste;

/**
 * CA-9 da 016c (tudo ou nada): com a abertura da OS falhando depois das trocas, o "Resolver agora" não deixa
 * nada gravado: nenhuma viagem muda, nenhuma OS nem aviso, nenhuma alteração da escala nem envio.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(SolucaoComFalhaNaOsTest.ComRelogio.class)
class SolucaoComFalhaNaOsTest {

	static final String BANCO = "movia_solucao_falha_seed";
	static final String HML = "6f1c2a40-1e55-4a7a-9c1d-000000000001";

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(Instant.parse("2026-10-06T09:40:00Z"), ZoneId.of("America/Sao_Paulo"));
		}

	}

	@DynamicPropertySource
	static void banco(DynamicPropertyRegistry registro) {
		BancoComOSeed.registrar(registro, BANCO);
	}

	@MockitoSpyBean
	AberturaDeOs aberturaDeOs;

	@Autowired
	MockMvc mvc;

	@Test
	void ca9_aOsFalhaDepoisDasTrocas_eNadaFicaGravado() throws Exception {
		ClienteDaApi diretor = new ClienteDaApi(mvc);
		assertThat(diretor.entrar("diretor.lessa@exemplo.com.br", BancoComOSeed.SENHA_DO_SEED, false).getStatus())
			.isEqualTo(200);
		String v1004 = valor("select id from movia.veiculo where prefixo = '1004'");
		String solucao = mvc
			.perform(diretor.comSessao(get("/api/solucao?categoria=quebrou&veiculoId=" + v1004 + "&impedeRodar=true")))
			.andReturn()
			.getResponse()
			.getContentAsString(StandardCharsets.UTF_8);
		List<Map<String, Object>> afetadas = JsonPath.read(solucao, "$.afetadas");
		assertThat(afetadas).isNotEmpty();
		List<String> viagens = new ArrayList<>();
		for (Map<String, Object> v : afetadas) {
			@SuppressWarnings("unchecked")
			Map<String, Object> substituto = (Map<String, Object>) v.get("substituto");
			assertThat(substituto).as("substituto da " + v.get("numero")).isNotNull();
			viagens.add("{\"id\": \"%s\", \"veiculoAtual\": \"%s\", \"motoristaAtual\": \"%s\", \"substituto\": \"%s\"}"
				.formatted(v.get("id"), v.get("veiculoId"), v.get("motoristaId"), substituto.get("id")));
		}
		long avisos = contar("select count(*) from movia.pendencia");
		long os = contar("select count(*) from movia.ordem_servico");
		doThrow(new IllegalStateException("falha forçada na abertura da OS")).when(aberturaDeOs).abrir(any());

		// Sem tratador para o erro inesperado, o MockMvc devolve a exceção (no servidor, 500).
		assertThatThrownBy(() -> mvc.perform(diretor.comSessao(post("/api/solucao/aplicar"))
			.with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"aviso": {"categoria": "quebrou", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao"},
					 "trocar": true, "avisarMotoristas": true, "avisarCliente": true, "abrirConserto": true,
					 "viagens": [%s]}""".formatted(v1004, String.join(", ", viagens)))))
			.hasStackTraceContaining("falha forçada na abertura da OS");

		assertThat(contar("select count(*) from movia.pendencia")).isEqualTo(avisos);
		assertThat(contar("select count(*) from movia.ordem_servico")).isEqualTo(os);
		assertThat(contar("select count(*) from movia.escala_alteracao")).isZero();
		assertThat(contar("select count(*) from movia.escala_envio")).isZero();
		assertThat(contar("select count(*) from movia.viagem v join movia.veiculo ve on ve.id = v.veiculo_id"
				+ " where ve.prefixo = '1004' and v.data = date '2026-10-06' and v.status = 'programada'"))
			.isEqualTo(afetadas.size());
		assertThat(contar("select count(*) from movia.historico where entidade = 'viagem'")).isZero();
	}

	private static long contar(String sql) throws SQLException {
		return Long.parseLong(valor(sql));
	}

	private static String valor(String sql) throws SQLException {
		String url = PostgresDeTeste.container().getJdbcUrl().replace("/movia", "/" + BANCO);
		try (Connection c = DriverManager.getConnection(url, PostgresDeTeste.PAPEL_DONO, PostgresDeTeste.SENHA_DONO)) {
			c.setAutoCommit(false);
			try (Statement st = c.createStatement()) {
				st.execute("select set_config('app.empresa_id', '" + HML + "', true)");
				try (ResultSet rs = st.executeQuery(sql)) {
					rs.next();
					String v = rs.getString(1);
					c.commit();
					return v;
				}
			}
		}
	}

}
