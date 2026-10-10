package br.com.movia.pendencias.internal;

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
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * CA-16 da 016b: as empresas A e B, criadas no teste, cada uma com um ônibus, um motorista, uma viagem de
 * hoje do ônibus e um diretor, e uma pendência "não roda" no ônibus de A. O diretor de B não avisa com os
 * ids de A, não lê nem muda a pendência de A e não vê nada dela na Escala, no Início, na ficha nem em
 * "Outra pessoa". O banco recusa a pendência com a empresa A no contexto de B.
 */
@AutoConfigureMockMvc
class PendenciasIsolamentoTest extends TesteIntegrado {

	static final String SENHA = "senha-de-teste-123";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	record Empresa(UUID id, UUID onibus, UUID motorista, UUID viagem, String prefixo, String nomeDoMotorista,
			String nomeDoDiretor, ClienteDaApi diretor) {
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca16_aEmpresaBNaoVeNemMexeNaPendenciaDeA() throws Exception {
		Empresa a = empresa("A");
		Empresa b = empresa("B");
		MockHttpServletResponse aviso = postar(a.diretor(), "/api/pendencias", """
				{"categoria": "quebrou", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao"}"""
			.formatted(a.onibus()));
		assertThat(aviso.getStatus()).isEqualTo(201);
		String id = JsonPath.read(aviso.getContentAsString(StandardCharsets.UTF_8), "$.id");
		String escalaDeA = corpo(chamar(a.diretor(), "/api/escala"));
		assertThat(JsonPath.<Integer>read(escalaDeA, "$.resumo.bloqueantes")).isEqualTo(1);

		// Avisar com o ônibus ou o motorista de A: 404, nada gravado.
		assertThat(postar(b.diretor(), "/api/pendencias", """
				{"categoria": "pneu_furado", "veiculoId": "%s", "impedeRodar": true, "papel": "manutencao"}"""
			.formatted(a.onibus())).getStatus()).isEqualTo(404);
		assertThat(postar(b.diretor(), "/api/pendencias", """
				{"categoria": "motorista_faltou", "motoristaId": "%s", "papel": "trafego"}""".formatted(a.motorista()))
			.getStatus()).isEqualTo(404);
		assertThat(contar(a.id())).isEqualTo(1);
		assertThat(contar(b.id())).isZero();

		// Ler, trocar, assumir e o histórico da pendência de A: 404, e ela não muda.
		assertThat(chamar(b.diretor(), "/api/pendencias/" + id).getStatus()).isEqualTo(404);
		assertThat(chamar(b.diretor(), "/api/pendencias/" + id + "/historico").getStatus()).isEqualTo(404);
		assertThat(postar(b.diretor(), "/api/pendencias/" + id + "/assumir", "{\"versao\": 0}").getStatus())
			.isEqualTo(404);
		assertThat(postar(b.diretor(), "/api/pendencias/" + id + "/responsavel", "{\"versao\": 0, \"papel\": \"trafego\"}")
			.getStatus()).isEqualTo(404);
		String deA = corpo(chamar(a.diretor(), "/api/pendencias/" + id));
		assertThat(JsonPath.<Integer>read(deA, "$.versao")).isZero();
		assertThat(JsonPath.<String>read(deA, "$.responsavel.rotulo")).isEqualTo("Oficina");

		// Escala, Início, ficha e "Outra pessoa" de B: nada de A.
		String escalaDeB = corpo(chamar(b.diretor(), "/api/escala"));
		assertThat(JsonPath.<Integer>read(escalaDeB, "$.resumo.bloqueantes")).isZero();
		assertThat(escalaDeB).doesNotContain(a.prefixo()).doesNotContain(a.nomeDoMotorista());
		String inicioDeB = corpo(b.diretor().inicio());
		assertThat(JsonPath.<List<String>>read(inicioDeB, "$.cartoes[?(@.chave == 'precisa-de-voce')].itens[*].rotulo"))
			.noneMatch(r -> r.startsWith("Problema"));
		assertThat(inicioDeB).doesNotContain(a.prefixo());
		String fichaDeB = corpo(chamar(b.diretor(), "/api/onibus/" + b.onibus()));
		assertThat(JsonPath.<Object>read(fichaDeB, "$.problema")).isNull();
		List<String> equipe = JsonPath.read(corpo(chamar(b.diretor(), "/api/pendencias/equipe")), "$[*].nome");
		assertThat(equipe).containsExactly(b.nomeDoDiretor());
		assertThat(chamar(b.diretor(), "/api/pendencias/repetido?categoria=quebrou&veiculoId=" + a.onibus()).getStatus())
			.isEqualTo(204);

		// O banco recusa a pendência com a empresa A no contexto de B.
		assertThatThrownBy(() -> DocumentosDeTeste.executarNoContexto(b.id(), """
				insert into movia.pendencia (id, empresa_id, tipo, origem, categoria, veiculo_id, impede_rodar,
				    responsavel_papel, status, avisada_por, avisada_por_nome, avisada_em)
				values (?, ?, 'problema', 'manual', 'quebrou', ?, true, 'manutencao', 'aberta', ?, 'Teste', now())""",
				UUID.randomUUID(), a.id(), a.onibus(), UUID.randomUUID()))
			.hasStackTraceContaining("row-level security");
		assertThat(contar(a.id())).isEqualTo(1);
	}

	private Empresa empresa(String nome) throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID onibus = UUID.randomUUID();
		UUID motorista = UUID.randomUUID();
		UUID viagem = UUID.randomUUID();
		String prefixo = "A".equals(nome) ? "7001" : "8001";
		String nomeDoMotorista = "Motorista Isolado " + nome;
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				cliente, empresa, "Cliente " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-2023-011', date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, '1º', time '06:00', time '15:00', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, '302', ?)", linha,
				empresa, contrato, "Linha " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, ?, ?, 'onibus', 'Modelo', 2023, 46, true, false, true)""", onibus, empresa, prefixo,
				"ISO" + prefixo);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
				values (?, ?, ?, '00000000191', '31900001001', '00000000001', 'D')""", motorista, empresa,
				nomeDoMotorista);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, veiculo_id, motorista_id, passageiros_previstos)
				values (?, ?, ?, 31, ?, ?, ?, 'ida', 'programada',
				    (?::date + time '23:00') at time zone 'America/Sao_Paulo',
				    (?::date + time '23:40') at time zone 'America/Sao_Paulo', ?, ?, 40)""", viagem, empresa, hoje,
				contrato, linha, turno, hoje, hoje, onibus, motorista);
		String email = "diretor." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		String nomeDoDiretor = "Diretor Isolado " + nome;
		UUID usuario = BancoComoDono.criarUsuario(nomeDoDiretor, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, "diretor", true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return new Empresa(empresa, onibus, motorista, viagem, prefixo, nomeDoMotorista, nomeDoDiretor, api);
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

	/** As pendências da empresa, como o dono vê no contexto dela. */
	static long contar(UUID empresa) throws SQLException {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement("select count(*) from movia.pendencia")) {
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
