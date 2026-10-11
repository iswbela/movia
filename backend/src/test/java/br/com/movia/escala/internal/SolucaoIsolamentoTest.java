package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * CA-16 da 016c: as empresas A e B, criadas no teste, cada uma com um ônibus com viagem hoje, um ônibus livre,
 * uma ocorrência, uma OS e um aviso. O diretor de B não vê nem mexe na solução, no aviso, na ocorrência nem na
 * OS de A, o substituto dele nunca é o ônibus livre de A, e o banco recusa ligar registros de empresas
 * diferentes. Relógio fixo às 06:40 de hoje, com a viagem às 10:00.
 */
@AutoConfigureMockMvc
@Import(SolucaoIsolamentoTest.ComRelogio.class)
class SolucaoIsolamentoTest extends TesteIntegrado {

	static final String SENHA = "senha-de-teste-123";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	static final LocalDate HOJE = LocalDate.now(FUSO);

	@TestConfiguration
	static class ComRelogio {

		@Bean
		Clock relogio() {
			return Clock.fixed(HOJE.atTime(LocalTime.of(6, 40)).atZone(FUSO).toInstant(), FUSO);
		}

	}

	record Empresa(UUID id, UUID onibus, UUID livre, String prefixo, String prefixoLivre, UUID ocorrencia, UUID os,
			String aviso, ClienteDaApi diretor) {
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca16_aEmpresaBNaoVeNemMexeNaSolucaoNoAvisoNaOcorrenciaNemNaOsDeA() throws Exception {
		Empresa a = empresa("A");
		Empresa b = empresa("B");
		String avisoDeA = corpo(chamar(a.diretor(), "/api/pendencias/" + a.aviso()));

		// A solução, o "Resolver agora", resolver e cancelar com o aviso de A: 404, e nada de A muda.
		assertThat(chamar(b.diretor(), "/api/solucao/avisos/" + a.aviso()).getStatus()).isEqualTo(404);
		assertThat(postar(b.diretor(), "/api/solucao/aplicar", """
				{"pendenciaId": "%s", "trocar": false, "abrirConserto": true}""".formatted(a.aviso())).getStatus())
			.isEqualTo(404);
		assertThat(postar(b.diretor(), "/api/pendencias/" + a.aviso() + "/resolver", "{\"texto\": \"Feito.\"}")
			.getStatus()).isEqualTo(404);
		assertThat(postar(b.diretor(), "/api/pendencias/" + a.aviso() + "/cancelar", "{\"motivo\": \"Engano.\"}")
			.getStatus()).isEqualTo(404);
		assertThat(corpo(chamar(a.diretor(), "/api/pendencias/" + a.aviso()))).isEqualTo(avisoDeA);
		assertThat(contar(a.id(), "select count(*) from movia.ordem_servico")).isEqualTo(1);

		// A solução do próprio aviso: o substituto é o ônibus livre de B, nunca o de A.
		String solucao = corpo(chamar(b.diretor(), "/api/solucao/avisos/" + b.aviso()));
		assertThat(JsonPath.<List<String>>read(solucao, "$.afetadas[*].substituto.rotulo"))
			.containsOnly(b.prefixoLivre());
		assertThat(solucao).doesNotContain(a.prefixo()).doesNotContain(a.prefixoLivre());

		// Alertas, Ocorrências, a OS e o Início de B: nada de A.
		String alertas = corpo(chamar(b.diretor(), "/api/alertas"));
		assertThat(JsonPath.<List<String>>read(alertas, "$.alertas[?(@.categoria == 'problema')].texto"))
			.containsExactly("Quebrou / não liga — ônibus " + b.prefixo());
		List<String> ocorrencias = JsonPath.read(corpo(chamar(b.diretor(), "/api/ocorrencias")), "$[*].id");
		assertThat(ocorrencias).containsExactly(b.ocorrencia().toString());
		assertThat(chamar(b.diretor(), "/api/ocorrencias/" + a.ocorrencia()).getStatus()).isEqualTo(404);
		assertThat(chamar(b.diretor(), "/api/manutencao/os/" + a.os()).getStatus()).isEqualTo(404);
		String inicio = corpo(b.diretor().inicio());
		assertThat(inicio).doesNotContain(a.prefixo()).doesNotContain(a.aviso());

		// O banco recusa ligar o aviso de B à ocorrência ou à OS de A, e a ocorrência de B à OS de A.
		assertThatThrownBy(() -> DocumentosDeTeste.executarNoContexto(b.id(),
				"update movia.pendencia set ocorrencia_id = ? where id = ?", a.ocorrencia(), UUID.fromString(b.aviso())))
			.hasStackTraceContaining("pendencia_ocorrencia_fk");
		assertThatThrownBy(() -> DocumentosDeTeste.executarNoContexto(b.id(),
				"update movia.pendencia set os_id = ? where id = ?", a.os(), UUID.fromString(b.aviso())))
			.hasStackTraceContaining("pendencia_os_fk");
		assertThatThrownBy(() -> DocumentosDeTeste.executarNoContexto(b.id(),
				"update movia.ocorrencia set os_id = ? where id = ?", a.os(), b.ocorrencia()))
			.hasStackTraceContaining("ocorrencia_os_fk");
	}

	private Empresa empresa(String nome) throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID onibus = UUID.randomUUID();
		UUID livre = UUID.randomUUID();
		UUID motorista = UUID.randomUUID();
		UUID viagem = UUID.randomUUID();
		UUID ocorrencia = UUID.randomUUID();
		String prefixo = "A".equals(nome) ? "7101" : "8101";
		String prefixoLivre = "A".equals(nome) ? "7102" : "8102";
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				cliente, empresa, "Cliente " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-2023-012', date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, '1º', time '06:00', time '15:00', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, '302', ?)", linha,
				empresa, contrato, "Linha " + nome);
		for (Object[] v : List.of(new Object[] { onibus, prefixo }, new Object[] { livre, prefixoLivre })) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
					    acessibilidade, ativo)
					values (?, ?, ?, ?, 'onibus', 'Modelo', 2023, 46, true, false, true)""", v[0], empresa, v[1],
					"ISO" + v[1]);
		}
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
				values (?, ?, ?, '00000000191', '31900001001', '00000000001', 'D')""", motorista, empresa,
				"Motorista Isolado " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, veiculo_id, motorista_id, passageiros_previstos)
				values (?, ?, ?, 31, ?, ?, ?, 'ida', 'programada',
				    (?::date + time '10:00') at time zone 'America/Sao_Paulo',
				    (?::date + time '10:40') at time zone 'America/Sao_Paulo', ?, ?, 40)""", viagem, empresa, HOJE,
				contrato, linha, turno, HOJE, HOJE, onibus, motorista);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ocorrencia (id, empresa_id, numero, data_hora, tipo, gravidade, status, descricao,
				    veiculo_id, registrada_por, responsavel)
				values (?, ?, 'OC-0001', now(), 'avaria', 'media', 'aberta', 'Retrovisor', ?, 'tráfego', 'Responsável')""",
				ocorrencia, empresa, onibus);
		String email = "diretor." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Diretor Isolado " + nome, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, "diretor", true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);

		MockHttpServletResponse os = postar(api, "/api/manutencao/os", """
				{"onibus": "%s", "tipo": "corretiva", "descricao": "Revisão", "origem": "trafego",
				 "impedeRodar": false, "oficina": "propria"}""".formatted(livre));
		assertThat(os.getStatus()).as(os.getContentAsString(StandardCharsets.UTF_8)).isIn(200, 201);
		UUID osId = UUID.fromString(JsonPath.read(os.getContentAsString(StandardCharsets.UTF_8), "$.id"));
		// A OS deixou o livre na oficina? Não: não impede rodar e não está em execução.
		MockHttpServletResponse aviso = postar(api, "/api/pendencias", """
				{"categoria": "quebrou", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao"}"""
			.formatted(onibus));
		assertThat(aviso.getStatus()).isEqualTo(201);
		String avisoId = JsonPath.read(aviso.getContentAsString(StandardCharsets.UTF_8), "$.id");
		return new Empresa(empresa, onibus, livre, prefixo, prefixoLivre, ocorrencia, osId, avisoId, api);
	}

	private MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	private MockHttpServletResponse postar(ClienteDaApi api, String url, String corpo) throws Exception {
		return mvc.perform(api.comSessao(post(url)).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(corpo))
			.andReturn()
			.getResponse();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).as(r.getContentAsString(StandardCharsets.UTF_8)).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private static long contar(UUID empresa, String sql) throws SQLException {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement(sql)) {
				contexto.setString(1, empresa.toString());
				contexto.execute();
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					long n = rs.getLong(1);
					c.commit();
					return n;
				}
			}
		}
	}

}
