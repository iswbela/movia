package br.com.movia.mapa.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/** Mapa (025) com Postgres real e RLS: perfis (RN-5) e isolamento entre empresas (CA-5). */
@AutoConfigureMockMvc
class MapaApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	/**
	 * Uma empresa com um contrato, a linha {@code codigo} com 2 pontos e uma viagem de hoje em
	 * andamento, que saiu há 10 minutos e tem dois trechos: o veículo {@code prefixo} é o do último.
	 */
	UUID cenario(String nome, String codigo, String prefixo) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID quebrado = UUID.randomUUID();
		UUID reserva = UUID.randomUUID();
		UUID viagem = UUID.randomUUID();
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
				values (?, ?, ?, '1º', time '00:00', time '23:59', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, ?, ?)", linha,
				empresa, contrato, codigo, "Linha " + nome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ponto_embarque (id, empresa_id, linha_id, ordem, nome, minutos_antes_chegada, latitude,
				    longitude)
				values (?, ?, ?, 1, ?, 60, -19.9, -44.0), (?, ?, ?, 2, 'Portaria', 0, -20.2, -43.8)""",
				UUID.randomUUID(), empresa, linha, "Ponto " + nome, UUID.randomUUID(), empresa, linha);
		for (Object[] v : new Object[][] { { quebrado, "9" + prefixo.substring(1), "ISO1A0" + codigo.charAt(2) },
				{ reserva, prefixo, "ISO2A0" + codigo.charAt(2) } }) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
					    acessibilidade, ativo)
					values (?, ?, ?, ?, 'onibus', 'Modelo', 2020, 44, true, false, true)""", v[0], empresa, v[1], v[2]);
		}
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, saida_real, veiculo_id)
				values (?, ?, ?, 1, ?, ?, ?, 'ida', 'em_andamento', now() - interval '10 minutes',
				    now() + interval '50 minutes', now() - interval '10 minutes', ?)""",
				viagem, empresa, hoje, contrato, linha, turno, quebrado);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem_trecho (id, empresa_id, viagem_id, ordem, veiculo_id, inicio, fim)
				values (?, ?, ?, 1, ?, now() - interval '10 minutes', now() - interval '5 minutes'),
				       (?, ?, ?, 2, ?, now() - interval '5 minutes', null)""",
				UUID.randomUUID(), empresa, viagem, quebrado, UUID.randomUUID(), empresa, viagem, reserva);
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

	MockHttpServletResponse chamar(ClienteDaApi api, String url) throws Exception {
		return mvc.perform(api.comSessao(get(url))).andReturn().getResponse();
	}

	static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	@Test
	void ca4_gestaoSemManutencaoVe_manutencaoClienteEMotoristaRecebem403() throws Exception {
		UUID empresa = cenario("Perfis", "701", "1701");
		for (String perfil : List.of("administrador", "diretor", "administrativo", "trafego")) {
			String corpo = corpo(chamar(entrarComo(empresa, perfil), "/api/mapa"));
			assertThat(JsonPath.<List<String>>read(corpo, "$.veiculos[*].veiculo")).as(perfil).containsExactly("1701");
		}
		for (String perfil : List.of("manutencao", "cliente", "motorista")) {
			assertThat(chamar(entrarComo(empresa, perfil), "/api/mapa").getStatus()).as(perfil).isEqualTo(403);
		}
	}

	@Test
	void ca5_empresaBVeSoALinhaEOVeiculoDeB_eOCartaoDeBMostra1EmViagem() throws Exception {
		UUID a = cenario("Alfa Isolada", "801", "1801");
		UUID b = cenario("Beta Isolada", "802", "1802");

		ClienteDaApi diretorB = entrarComo(b, "diretor");
		String deB = corpo(chamar(diretorB, "/api/mapa"));
		assertThat(JsonPath.<List<String>>read(deB, "$.linhas[*].codigo")).containsExactly("802");
		assertThat(JsonPath.<List<String>>read(deB, "$.linhas[*].pontos[*].nome")).containsExactly("Ponto Beta Isolada",
				"Portaria");
		assertThat(JsonPath.<List<String>>read(deB, "$.veiculos[*].veiculo")).containsExactly("1802");
		assertThat(JsonPath.<List<String>>read(deB, "$.veiculos[*].cliente")).containsExactly("Cliente Beta Isolada");
		assertThat(deB).doesNotContain("Alfa");

		String inicioDeB = corpo(diretorB.inicio());
		assertThat(JsonPath.<List<Integer>>read(inicioDeB,
				"$.cartoes[*].blocos[?(@.chave == 'em-viagem')].principal.valor")).containsExactly(1);
		assertThat(JsonPath.<List<String>>read(inicioDeB,
				"$.cartoes[*].blocos[?(@.chave == 'em-viagem')].mapa.marcadores[*].rotulo")).containsExactly("1802");
		assertThat(inicioDeB).doesNotContain("Alfa");

		String deA = corpo(chamar(entrarComo(a, "diretor"), "/api/mapa"));
		assertThat(JsonPath.<List<String>>read(deA, "$.veiculos[*].veiculo")).containsExactly("1801");
		assertThat(deA).doesNotContain("Beta");
	}

}
