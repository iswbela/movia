package br.com.movia.manutencao.internal;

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

import br.com.movia.documentos.FonteDeAlertas;
import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * Demanda 017a com empresas criadas no teste: ônibus desativado, sem km atual e item só por dias
 * (CA-5), e o isolamento entre empresas na tela, no sino e na leitura da aplicação (CA-8).
 */
@AutoConfigureMockMvc
class PreventivasNosAlertasTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final LocalDate HOJE = LocalDate.now(ZoneId.of("America/Sao_Paulo"));

	@Autowired
	MockMvc mvc;

	@Autowired
	PreventivasNosAlertas preventivas;

	@Test
	void ca5_desativadoSaiSemKmAtualNaoTemLinhaESoPorDiasVaiParaAtencaoComAData() throws Exception {
		UUID c = BancoComoDono.criarEmpresa("Viação Gama das Preventivas", true);
		UUID vencido = onibus(c, "9831", "onibus", 20000);
		item(c, vencido, "Revisão de freios", 10000, 5000, null, null);
		UUID semKm = onibus(c, "9832", "micro", null);
		item(c, semKm, "Troca de óleo", 10000, 5000, null, null);
		UUID porDias = onibus(c, "9833", "van", 20000);
		item(c, porDias, "Lubrificação geral", null, null, 90, HOJE.minusDays(80));
		item(c, porDias, "Alinhamento", 10000, 19000, null, null);

		ClienteDaApi diretor = diretor(c, "diretor.c.017a@exemplo.com.br");
		String corpo = alertas(diretor);

		assertThat(JsonPath.<List<String>>read(corpo, "$.alertas[*].texto"))
			.containsExactly("Revisão de freios — ônibus 9831", "Lubrificação geral — van 9833");
		List<Map<String, Object>> linhas = JsonPath.read(corpo, "$.alertas");
		assertThat(linhas.get(0)).containsEntry("severidade", "vencido")
			.containsEntry("prazo", "vencida há 5.000 km")
			.containsEntry("complemento", "por km")
			.containsEntry("categoria", "preventiva");
		assertThat(linhas.get(1)).containsEntry("severidade", "atencao")
			.containsEntry("prazo", "faltam 10 dias")
			.containsEntry("validade", HOJE.plusDays(10).toString())
			.containsEntry("complemento", null);
		assertThat(corpo).doesNotContain("9832");
		assertThat(total(diretor)).isEqualTo(2);

		// Desativado (006) sai na próxima leitura.
		DocumentosDeTeste.executarNoContexto(c, """
				update movia.veiculo set ativo = false, desativado_em = now(), motivo_desativacao = 'vendido'
				where id = ?""", vencido);
		assertThat(JsonPath.<List<String>>read(alertas(diretor), "$.alertas[*].texto"))
			.containsExactly("Lubrificação geral — van 9833");
		assertThat(total(diretor)).isEqualTo(1);
	}

	@Test
	void ca8_usuarioDeBVeSoAPreventivaDeBENaLeituraDaAplicacaoSoEntramLinhasDeB() throws Exception {
		UUID a = BancoComoDono.criarEmpresa("Viação Alfa das Preventivas", true);
		UUID b = BancoComoDono.criarEmpresa("Viação Beta das Preventivas", true);
		UUID onibusA = onibus(a, "9841", "onibus", 50000);
		UUID itemA = item(a, onibusA, "Revisão de freios de A", 10000, 30000, null, null);
		UUID onibusB = onibus(b, "9842", "onibus", 20000);
		item(b, onibusB, "Revisão de freios", 10000, 9000, null, null);

		ClienteDaApi diretorB = diretor(b, "diretor.b.017a@exemplo.com.br");
		String deB = alertas(diretorB);

		assertThat(JsonPath.<List<String>>read(deB, "$.alertas[*].texto"))
			.containsExactly("Revisão de freios — ônibus 9842");
		assertThat(JsonPath.<List<String>>read(deB, "$.alertas[*].prazo")).containsExactly("vencida há 1.000 km");
		assertThat(deB).doesNotContain("9841", onibusA.toString(), itemA.toString(), "de A", "Alfa");
		assertThat(total(diretorB)).isEqualTo(1);
		String inicio = diretorB.inicio().getContentAsString(StandardCharsets.UTF_8);
		// 031, RN-9: o cartão "Vencimentos" de B conta só a preventiva vencida de B.
		assertThat(JsonPath.<List<Integer>>read(inicio, "$.cartoes[*].blocos[?(@.chave == 'vencimentos')].principal.valor"))
			.containsExactly(1);
		assertThat(JsonPath.<List<Integer>>read(inicio,
				"$.cartoes[*].blocos[?(@.chave == 'vencimentos')].detalhes[*].valor"))
			.containsExactly(0);

		// No contexto de B, a manutenção só lê as linhas de B (RLS).
		List<FonteDeAlertas.Alerta> lidos = EmpresaContexto.executarComo(b, () -> preventivas.alertas(HOJE));
		assertThat(lidos).extracting(FonteDeAlertas.Alerta::donoId).containsExactly(onibusB);
		assertThat(EmpresaContexto.executarComo(a, () -> preventivas.alertas(HOJE)))
			.extracting(FonteDeAlertas.Alerta::donoId)
			.containsExactly(onibusA);
	}

	// --- apoio ---

	private ClienteDaApi diretor(UUID empresa, String email) throws Exception {
		UUID usuario = BancoComoDono.criarUsuario("Diretor", email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, "diretor", true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return api;
	}

	private String alertas(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get("/api/alertas"))).andReturn().getResponse();
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	private int total(ClienteDaApi api) throws Exception {
		MockHttpServletResponse r = mvc.perform(api.comSessao(get("/api/alertas/total"))).andReturn().getResponse();
		assertThat(r.getStatus()).isEqualTo(200);
		return JsonPath.read(r.getContentAsString(StandardCharsets.UTF_8), "$.total");
	}

	private static UUID onibus(UUID empresa, String prefixo, String tipo, Integer km) {
		UUID id = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, carroceria, ano, lugares,
				                           km_atual, ar_condicionado, acessibilidade)
				values (?, ?, ?, ?, ?, 'Modelo', null, 2020, 44, ?, true, false)""", id, empresa, prefixo,
				"PRV" + prefixo, tipo, km);
		return id;
	}

	private static UUID item(UUID empresa, UUID onibus, String nome, Integer intervaloKm, Integer ultimoKm,
			Integer intervaloDias, LocalDate ultimaData) {
		UUID id = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.plano_preventivo (id, empresa_id, veiculo_id, item, intervalo_km, ultimo_km,
				                                    intervalo_dias, ultima_data)
				values (?, ?, ?, ?, ?, ?, ?, ?)""", id, empresa, onibus, nome, intervaloKm, ultimoKm, intervaloDias,
				ultimaData);
		return id;
	}

}
