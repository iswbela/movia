package br.com.movia.viagens.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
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
 * Criar, editar e corrigir a viagem (demanda 018d) com Postgres real e RLS, em empresas criadas no
 * teste: isolamento entre empresas (CA-13), perfis sem a ação, com um motorista (CA-12), a troca de data
 * com o nº ocupado (RN-7) e a chegada que passa da meia-noite (RN-1).
 */
@AutoConfigureMockMvc
class EdicaoDeViagensApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	/**
	 * Uma empresa com a linha 402 (25 min), um ônibus, um motorista, a 001 Programada amanhã e a 002
	 * Concluída ontem.
	 */
	record Empresa(UUID id, UUID contrato, UUID turno, UUID linha, UUID onibus, UUID motorista, UUID marcada,
			UUID concluida) {
	}

	Empresa empresa(String nome) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID onibus = UUID.randomUUID();
		UUID motorista = UUID.randomUUID();
		UUID marcada = UUID.randomUUID();
		UUID concluida = UUID.randomUUID();
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				cliente, empresa, "Cliente " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-2025-009', date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, 'ADM', time '07:30', time '17:30', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome, duracao_min)
				values (?, ?, ?, '402', ?, 25)""", linha, empresa, contrato, "Linha " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, '1018', 'ISO1A18', 'van', 'Modelo', 2024, 16, true, false, true)""", onibus, empresa);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
				values (?, ?, ?, '00000000191', '31900001001', '00000000001', 'D')""", motorista, empresa,
				"Motorista " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, passageiros_previstos)
				values (?, ?, ?, 1, ?, ?, ?, 'volta', 'programada', (?::date + time '18:05') at time zone 'America/Sao_Paulo',
				    (?::date + time '18:30') at time zone 'America/Sao_Paulo', 13)""",
				marcada, empresa, hoje.plusDays(1), contrato, linha, turno, hoje.plusDays(1), hoje.plusDays(1));
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, saida_real, chegada_real, passageiros_embarcados, km_inicial, km_final)
				values (?, ?, ?, 2, ?, ?, ?, 'ida', 'concluida', (?::date + time '05:10') at time zone 'America/Sao_Paulo',
				    (?::date + time '05:50') at time zone 'America/Sao_Paulo',
				    (?::date + time '05:12') at time zone 'America/Sao_Paulo',
				    (?::date + time '05:55') at time zone 'America/Sao_Paulo', 30, 1000, 1022)""",
				concluida, empresa, hoje.minusDays(1), contrato, linha, turno, hoje.minusDays(1), hoje.minusDays(1),
				hoje.minusDays(1), hoje.minusDays(1));
		return new Empresa(empresa, contrato, turno, linha, onibus, motorista, marcada, concluida);
	}

	@Test
	void ca13_diretorDeBNaoCriaComCadastroDeA_naoEditaNemCorrigeViagemDeA_eNaoVeOsLivresDeA() throws Exception {
		Empresa a = empresa("A");
		Empresa b = empresa("B");
		ClienteDaApi diretorB = entrarComo(b.id(), "diretor");
		String amanha = LocalDate.now(FUSO).plusDays(1).toString();

		// Contrato, linha, ônibus ou motorista de A: 422, sem gravar nada.
		assertThat(criar(diretorB, nova(a.contrato(), a.linha(), a.turno(), amanha, null, null)).getStatus())
			.isEqualTo(422);
		MockHttpServletResponse linhaDeA = criar(diretorB, nova(b.contrato(), a.linha(), b.turno(), amanha, null, null));
		assertThat(linhaDeA.getStatus()).isEqualTo(422);
		assertThat(campo(linhaDeA)).isEqualTo("linha");
		MockHttpServletResponse onibusDeA = criar(diretorB,
				nova(b.contrato(), b.linha(), b.turno(), amanha, a.onibus(), null));
		assertThat(onibusDeA.getStatus()).isEqualTo(422);
		assertThat(campo(onibusDeA)).isEqualTo("veiculo");
		MockHttpServletResponse motoristaDeA = criar(diretorB,
				nova(b.contrato(), b.linha(), b.turno(), amanha, null, a.motorista()));
		assertThat(motoristaDeA.getStatus()).isEqualTo(422);
		assertThat(campo(motoristaDeA)).isEqualTo("motorista");

		// Editar ou corrigir, com o id, uma viagem de A: 404.
		assertThat(enviar(diretorB, "/api/viagens/" + a.marcada() + "/editar", edicao(a, 0, amanha, null)).getStatus())
			.isEqualTo(404);
		assertThat(enviar(diretorB, "/api/viagens/" + a.concluida() + "/corrigir",
				Map.of("versao", 0, "chegadaReal", "05:52", "motivo", "Horário anotado errado")).getStatus())
			.isEqualTo(404);

		// As sugestões de B só têm os cadastros de B.
		String sugestoes = "/api/viagens/sugestoes?data=" + amanha + "&saida=17:50&chegada=18:15&passageiros=12";
		List<String> veiculos = JsonPath.read(corpo(chamar(diretorB, sugestoes + "&campo=veiculo")), "$[*].id");
		assertThat(veiculos).containsExactly(b.onibus().toString());
		List<String> motoristas = JsonPath.read(corpo(chamar(diretorB, sugestoes + "&campo=motorista")), "$[*].id");
		assertThat(motoristas).containsExactly(b.motorista().toString());

		assertThat(contar(a.id(), "select count(*) from movia.viagem")).isEqualTo(2);
		assertThat(contar(b.id(), "select count(*) from movia.viagem")).isEqualTo(2);
		assertThat(contar(a.id(), "select count(*) from movia.historico where entidade = 'viagem'")).isZero();
		assertThat(contar(b.id(), "select count(*) from movia.historico where entidade = 'viagem'")).isZero();
		assertThat(contar(a.id(), "select max(versao) from movia.viagem")).isZero();

		// Com os cadastros de B, a criação passa e só B ganha a viagem e o histórico.
		assertThat(criar(diretorB, nova(b.contrato(), b.linha(), b.turno(), amanha, b.onibus(), b.motorista()))
			.getStatus()).isEqualTo(200);
		assertThat(contar(b.id(), "select count(*) from movia.viagem")).isEqualTo(3);
		assertThat(contar(b.id(), "select count(*) from movia.historico where entidade = 'viagem'")).isEqualTo(1);
		assertThat(contar(a.id(), "select count(*) from movia.viagem")).isEqualTo(2);
		assertThat(contar(a.id(), "select count(*) from movia.historico where entidade = 'viagem'")).isZero();
	}

	@Test
	void ca12_administrativoManutencaoClienteEMotoristaRecebem403_eNadaMuda() throws Exception {
		Empresa a = empresa("Perfis");
		String amanha = LocalDate.now(FUSO).plusDays(1).toString();
		for (String perfil : List.of("administrativo", "manutencao", "cliente", "motorista")) {
			ClienteDaApi api = entrarComo(a.id(), perfil);
			assertThat(chamar(api, "/api/viagens/opcoes-da-nova").getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, "/api/viagens/sugestoes?campo=veiculo&data=" + amanha + "&saida=17:50&chegada=18:15")
				.getStatus()).as(perfil).isEqualTo(403);
			assertThat(criar(api, nova(a.contrato(), a.linha(), a.turno(), amanha, null, null)).getStatus()).as(perfil)
				.isEqualTo(403);
			assertThat(enviar(api, "/api/viagens/" + a.marcada() + "/editar", edicao(a, 0, amanha, null)).getStatus())
				.as(perfil)
				.isEqualTo(403);
			assertThat(enviar(api, "/api/viagens/" + a.concluida() + "/corrigir",
					Map.of("versao", 0, "chegadaReal", "05:52", "motivo", "Horário anotado errado")).getStatus())
				.as(perfil)
				.isEqualTo(403);
		}
		assertThat(contar(a.id(), "select count(*) from movia.viagem")).isEqualTo(2);
		assertThat(contar(a.id(), "select count(*) from movia.historico where entidade = 'viagem'")).isZero();
		assertThat(contar(a.id(), "select max(versao) from movia.viagem")).isZero();
	}

	@Test
	void rn7_aDataMudaParaUmDiaComONumeroOcupado_eAViagemRecebeOProximoLivre() throws Exception {
		Empresa a = empresa("Datas");
		LocalDate depois = LocalDate.now(FUSO).plusDays(2);
		DocumentosDeTeste.executarNoContexto(a.id(), """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, passageiros_previstos)
				values (?, ?, ?, 1, ?, ?, ?, 'ida', 'programada', (?::date + time '06:00') at time zone 'America/Sao_Paulo',
				    (?::date + time '06:25') at time zone 'America/Sao_Paulo', 10)""", UUID.randomUUID(), a.id(), depois,
				a.contrato(), a.linha(), a.turno(), depois, depois);
		ClienteDaApi diretor = entrarComo(a.id(), "diretor");

		MockHttpServletResponse r = enviar(diretor, "/api/viagens/" + a.marcada() + "/editar",
				edicao(a, 0, depois.toString(), null));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((String) JsonPath.read(corpo(r), "$.numero")).isEqualTo("002");
		String detalhe = corpo(chamar(diretor, "/api/viagens/" + a.marcada()));
		assertThat((String) JsonPath.read(detalhe, "$.resumo.data")).isEqualTo(depois.toString());
		assertThat((String) JsonPath.read(detalhe, "$.resumo.saidaPrevista")).isEqualTo("18:05");
		assertThat((String) JsonPath.read(detalhe, "$.chegadaPrevista")).isEqualTo("18:30");
		// Os horários previstos foram para o dia novo.
		assertThat(contar(a.id(), "select count(*) from movia.viagem where id = '" + a.marcada()
				+ "' and (saida_prevista at time zone 'America/Sao_Paulo')::date = '" + depois + "'")).isEqualTo(1);
		String historico = corpo(chamar(diretor, "/api/viagens/" + a.marcada() + "/historico"));
		assertThat(JsonPath.<List<String>>read(historico, "$[0].alteracoes[*].campo")).containsExactly("data", "numero");
		assertThat(JsonPath.<List<String>>read(historico, "$[0].alteracoes[*].depois")).containsExactly(depois.toString(),
				"002");
	}

	@Test
	void rn1_aChegadaPassaDaMeiaNoite_eFicaNoDiaSeguinte() throws Exception {
		Empresa a = empresa("Noite");
		ClienteDaApi trafego = entrarComo(a.id(), "trafego");
		String amanha = LocalDate.now(FUSO).plusDays(1).toString();
		Map<String, Object> pedido = nova(a.contrato(), a.linha(), a.turno(), amanha, null, null);
		pedido.put("saidaPrevista", "23:50");

		MockHttpServletResponse r = criar(trafego, pedido);
		assertThat(r.getStatus()).isEqualTo(200);
		String id = JsonPath.read(corpo(r), "$.id");
		String detalhe = corpo(chamar(trafego, "/api/viagens/" + id));
		assertThat((String) JsonPath.read(detalhe, "$.chegadaPrevista")).isEqualTo("00:15");
		assertThat(contar(a.id(), "select count(*) from movia.viagem where id = '" + id
				+ "' and chegada_prevista - saida_prevista = interval '25 minutes'")).isEqualTo(1);
		assertThat(contar(a.id(), "select count(*) from movia.viagem where id = '" + id
				+ "' and criada_por is not null and tipo = 'extra' and status = 'programada' and numero = 2"))
			.isEqualTo(1);
	}

	// --- apoio ---

	static Map<String, Object> nova(UUID contrato, UUID linha, UUID turno, String data, UUID onibus, UUID motorista) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("tipo", "extra");
		m.put("contratoId", contrato);
		m.put("linhaId", linha);
		m.put("turnoId", turno);
		m.put("data", data);
		m.put("saidaPrevista", "17:50");
		m.put("sentido", "volta");
		m.put("passageirosPrevistos", 12);
		m.put("veiculoId", onibus);
		m.put("motoristaId", motorista);
		return m;
	}

	static Map<String, Object> edicao(Empresa e, int versao, String data, UUID motorista) {
		Map<String, Object> m = new LinkedHashMap<>();
		m.put("versao", versao);
		m.put("linhaId", e.linha());
		m.put("turnoId", e.turno());
		m.put("sentido", "volta");
		m.put("data", data);
		m.put("saidaPrevista", "18:05");
		m.put("chegadaPrevista", "18:30");
		m.put("passageirosPrevistos", 13);
		m.put("motoristaId", motorista);
		return m;
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse criar(ClienteDaApi api, Map<String, Object> corpo) throws Exception {
		return enviar(api, "/api/viagens", corpo);
	}

	MockHttpServletResponse enviar(ClienteDaApi api, String url, Map<String, Object> corpo) throws Exception {
		return mvc.perform(api.comSessao(post(url)).with(csrf())
			.contentType(MediaType.APPLICATION_JSON)
			.content(Json.de(corpo))).andReturn().getResponse();
	}

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	static String campo(MockHttpServletResponse r) throws Exception {
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.campo");
	}

	/** Leitura direta com o papel dono, no contexto da empresa (o RLS continua valendo). */
	static int contar(UUID empresa, String sql) throws Exception {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement ctx = c.prepareStatement("select set_config('app.empresa_id', ?, true)")) {
				ctx.setString(1, empresa.toString());
				ctx.execute();
			}
			try (PreparedStatement st = c.prepareStatement(sql); ResultSet rs = st.executeQuery()) {
				rs.next();
				int total = rs.getInt(1);
				c.rollback();
				return total;
			}
		}
	}

}
