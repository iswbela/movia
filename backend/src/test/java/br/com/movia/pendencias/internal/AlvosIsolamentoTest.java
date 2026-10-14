package br.com.movia.pendencias.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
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

/**
 * CA-10 da 041: as empresas A e B, criadas no teste, cada uma com um ônibus com viagem hoje, um ônibus reserva,
 * um motorista escalado, um folguista e um diretor. O passo 2 do diretor de B (a lista, as próximas saídas, as
 * linhas, os clientes e as situações) só traz o que é de B; o prefixo de A não está nela.
 */
@AutoConfigureMockMvc
class AlvosIsolamentoTest extends TesteIntegrado {

	static final String SENHA = "senha-de-teste-123";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	record Empresa(UUID id, String prefixo, String reserva, String motorista, String folguista, String cliente,
			String linha, ClienteDaApi diretor) {
	}

	@Autowired
	MockMvc mvc;

	@Test
	void ca10_oPasso2DoDiretorDeBSoTrazOQueEDeB() throws Exception {
		Empresa a = empresa("A", "7101", "7102", "721");
		Empresa b = empresa("B", "8101", "8102", "821");

		List<Map<String, Object>> deB = JsonPath.read(ler(b.diretor()), "$[*]");
		assertThat(deB).extracting(o -> o.get("rotulo"))
			.containsExactlyInAnyOrder("ônibus " + b.prefixo(), "ônibus " + b.reserva(), b.motorista(), b.folguista());
		assertThat(deB).extracting(o -> o.get("prefixo")).doesNotContain(a.prefixo(), a.reserva());
		assertThat(deB).extracting(o -> o.get("linha")).containsOnly(b.linha(), null);
		assertThat(deB).extracting(o -> o.get("cliente")).containsOnly(b.cliente(), null);
		assertThat(deB).filteredOn(o -> ("ônibus " + b.prefixo()).equals(o.get("rotulo")))
			.singleElement()
			.satisfies(o -> assertThat(o).containsEntry("linha", b.linha())
				.containsEntry("cliente", b.cliente())
				.containsEntry("situacao", null));
		assertThat(deB).filteredOn(o -> ("ônibus " + b.reserva()).equals(o.get("rotulo")))
			.singleElement()
			.satisfies(o -> assertThat(o).containsEntry("situacao", AlvosDoAviso.RESERVA).containsEntry("linha", null));
		assertThat(deB).filteredOn(o -> b.folguista().equals(o.get("rotulo")))
			.singleElement()
			.satisfies(o -> assertThat(o).containsEntry("situacao", "sem viagem hoje · CNH D"));

		// Buscar o prefixo de A no passo 2 de B não acha nada: a lista não tem nenhum texto de A.
		List<String> textosDeB = deB.stream()
			.flatMap(o -> o.entrySet().stream().filter(e -> !"id".equals(e.getKey())).map(e -> String.valueOf(e.getValue())))
			.toList();
		assertThat(textosDeB).noneMatch(t -> t.contains(a.prefixo()) || t.contains(a.reserva())
				|| t.contains(a.motorista()) || t.contains(a.folguista()) || t.contains(a.cliente()) || t.equals(a.linha()));

		// E A continua vendo o que é dele.
		assertThat(JsonPath.<List<String>>read(ler(a.diretor()), "$[*].rotulo")).contains("ônibus " + a.prefixo());
	}

	private Empresa empresa(String nome, String prefixo, String reserva, String codigoDaLinha) throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID onibus = UUID.randomUUID();
		String nomeDoCliente = "Cliente Isolado " + nome;
		String motorista = "Motorista Escalado " + nome;
		String folguista = "Folguista Isolado " + nome;
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				cliente, empresa, nomeDoCliente);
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
				empresa, contrato, codigoDaLinha, "Linha " + nome);
		for (String p : List.of(prefixo, reserva)) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
					    acessibilidade, ativo)
					values (?, ?, ?, ?, 'onibus', 'Modelo', 2023, 46, true, false, true)""",
					p.equals(prefixo) ? onibus : UUID.randomUUID(), empresa, p, "ISO" + p);
		}
		UUID escalado = UUID.randomUUID();
		int cpf = 0;
		for (String m : List.of(motorista, folguista)) {
			cpf++;
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
					values (?, ?, ?, ?, '31900001001', ?, 'D')""", m.equals(motorista) ? escalado : UUID.randomUUID(),
					empresa, m, "0000000019" + cpf, "0000000000" + cpf);
		}
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, veiculo_id, motorista_id, passageiros_previstos)
				values (?, ?, ?, 31, ?, ?, ?, 'ida', 'programada',
				    (?::date + time '23:58') at time zone 'America/Sao_Paulo',
				    (?::date + time '23:59') at time zone 'America/Sao_Paulo', ?, ?, 40)""", UUID.randomUUID(), empresa,
				hoje, contrato, linha, turno, hoje, hoje, onibus, escalado);
		String email = "diretor." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Diretor Isolado " + nome, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, "diretor", true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return new Empresa(empresa, prefixo, reserva, motorista, folguista, nomeDoCliente, codigoDaLinha, api);
	}

	private String ler(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get("/api/pendencias/alvos"))).andReturn().getResponse();
		String corpo = r.getContentAsString(StandardCharsets.UTF_8);
		assertThat(r.getStatus()).as(corpo).isEqualTo(200);
		return corpo;
	}

}
