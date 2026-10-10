package br.com.movia.medicoes.internal;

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

/** Medições só para ver (demanda 026), com Postgres real e RLS: perfis e isolamento. */
@AutoConfigureMockMvc
class MedicoesApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	record Cenario(UUID empresa, UUID medicao, UUID viagem) {
	}

	/**
	 * Uma empresa com um contrato, uma linha, uma viagem não realizada no mês anterior e a medição desse mês,
	 * com um item, a falha da viagem e um evento.
	 */
	Cenario cenario(String cliente, String numeroDoContrato, String valor) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID clienteId = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID viagem = UUID.randomUUID();
		UUID medicao = UUID.randomUUID();
		LocalDate competencia = LocalDate.now(FUSO).minusMonths(1).withDayOfMonth(1);
		LocalDate dia = competencia.plusDays(7);
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				clienteId, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, ?, date '2023-01-01', date '2099-12-31', 'todos os dias', 10, 'fixo_mensal_por_veiculo')""",
				contrato, empresa, clienteId, numeroDoContrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, 'A', time '06:00', time '15:00', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, '101', 'Linha de teste')""",
				linha, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    atraso_min, motivo)
				values (?, ?, ?, 10, ?, ?, ?, 'volta', 'nao_realizada', 0, 'Quebra do veículo')""", viagem, empresa, dia,
				contrato, linha, turno);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.medicao (id, empresa_id, contrato_id, competencia, status, dias_operacao, km_em_linha,
				    viagens_previstas, viagens_realizadas, viagens_nao_realizadas, viagens_extras, atrasos_acima_tolerancia,
				    valor_total)
				values (?, ?, ?, ?, 'em_conferencia', 30, 1000, 100, 99, 1, 0, 1, ?::numeric)""", medicao, empresa, contrato,
				competencia, valor);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.medicao_item (id, empresa_id, medicao_id, ordem, descricao, valor)
				values (?, ?, ?, 1, 'Valor mensal', ?::numeric)""", UUID.randomUUID(), empresa, medicao, valor);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.medicao_falha (id, empresa_id, medicao_id, viagem_id, tipo, motivo, glosa)
				values (?, ?, ?, ?, 'nao_realizada', 'Quebra do veículo', 0)""", UUID.randomUUID(), empresa, medicao,
				viagem);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.medicao_evento (id, empresa_id, medicao_id, quando, quem, o_que)
				values (?, ?, ?, now(), 'sistema', 'Medição gerada a partir das viagens do mês')""", UUID.randomUUID(),
				empresa, medicao);
		return new Cenario(empresa, medicao, viagem);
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
	void ca4_motoristaTrafegoManutencaoEClienteRecebem403NaListaENoDetalhe_administrativoVe() throws Exception {
		Cenario c = cenario("Cliente Perfis", "CT-9001", "1000.00");
		for (String perfil : List.of("motorista", "trafego", "manutencao", "cliente")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(chamar(api, "/api/medicoes").getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, "/api/medicoes/" + c.medicao()).getStatus()).as(perfil).isEqualTo(403);
		}
		for (String perfil : List.of("administrador", "diretor", "administrativo")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(JsonPath.<List<String>>read(corpo(chamar(api, "/api/medicoes")), "$.medicoes[*].contrato"))
				.as(perfil)
				.containsExactly("CT-9001");
			assertThat(chamar(api, "/api/medicoes/" + c.medicao()).getStatus()).as(perfil).isEqualTo(200);
		}
	}

	@Test
	void ca5_empresaBNaoVeAMedicaoDeA_naListaNoDetalheNemNoCartaoDoInicio() throws Exception {
		Cenario a = cenario("Cliente Exclusivo da Alfa", "CT-9101", "777777.00");
		Cenario b = cenario("Cliente da Beta", "CT-9202", "1234.50");
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");

		assertThat(chamar(diretorB, "/api/medicoes/" + a.medicao()).getStatus()).isEqualTo(404);
		String listaDeB = corpo(chamar(diretorB, "/api/medicoes"));
		assertThat(JsonPath.<List<String>>read(listaDeB, "$.medicoes[*].id")).containsExactly(b.medicao().toString());
		assertThat(listaDeB).doesNotContain("CT-9101", "Alfa", a.medicao().toString());
		String detalheDeB = corpo(chamar(diretorB, "/api/medicoes/" + b.medicao()));
		assertThat(JsonPath.<List<String>>read(detalheDeB, "$.falhas[*].viagemId"))
			.containsExactly(b.viagem().toString());
		assertThat(detalheDeB).doesNotContain("Alfa", a.viagem().toString());

		String inicioDeB = corpo(diretorB.inicio());
		String bloco = "$.cartoes[*].blocos[?(@.chave == 'medicoes')]";
		assertThat(JsonPath.<List<String>>read(inicioDeB, bloco + ".principal.valorFormatado"))
			.containsExactly("R$ 1.234,50");
		assertThat(JsonPath.<List<String>>read(inicioDeB, bloco + ".detalhes[*].valorFormatado"))
			.containsExactly("99,0%");
		assertThat(JsonPath.<List<String>>read(inicioDeB, bloco + ".faixa.legenda.valorFormatado"))
			.containsExactly("Nenhuma de 1");
		assertThat(inicioDeB).doesNotContain("777.777");
	}

}
