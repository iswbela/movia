package br.com.movia.frota.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.time.LocalDate;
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

/**
 * Demanda 037b, CA-15: a ficha do ônibus e a rota da aba Viagens respeitam o isolamento entre empresas.
 * A tem linha, contrato e viagens; B, só um ônibus. Um usuário de B que pede o ônibus de A recebe 404, e
 * a ficha do ônibus de B não traz nada de A.
 */
@AutoConfigureMockMvc
class FichaDoOnibusIsolamentoTest extends TesteIntegrado {

	@Autowired
	MockMvc mvc;

	private final ListaDeOnibusIsolamentoTest apoio = new ListaDeOnibusIsolamentoTest();

	@Test
	void ca15_empresaBRecebe404NoOnibusDeA_eAFichaDeBNaoTrazNadaDeA() throws Exception {
		apoio.mvc = mvc;
		ListaDeOnibusIsolamentoTest.CenarioA a = apoio.cenarioA();
		// Uma viagem programada de A amanhã, para a próxima saída e a aba Viagens.
		LocalDate amanha = LocalDate.now(ListaDeOnibusIsolamentoTest.FUSO).plusDays(1);
		UUID programada = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(a.empresa(), """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, veiculo_id)
				select ?, ?, ?, 8, v.contrato_id, v.linha_id, v.turno_id, 'ida', 'programada',
				       (?::date + time '10:00') at time zone 'America/Sao_Paulo',
				       (?::date + time '11:00') at time zone 'America/Sao_Paulo', v.veiculo_id
				  from movia.viagem v where v.id = ?""", programada, a.empresa(), amanha, amanha, amanha, a.viagem());
		UUID b = BancoComoDono.criarEmpresa(true);
		UUID deB = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(b, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, '1001', 'BBB2B01', 'onibus', 'Modelo', 2015, 44, true, false, true)""", deB, b);

		// A vê o que é dela: a próxima saída, a exigência do contrato e as viagens.
		ClienteDaApi diretorDeA = apoio.entrarComo(a.empresa(), "diretor");
		String fichaDeA = ListaDeOnibusIsolamentoTest.corpo(pedir(diretorDeA, "/api/onibus/" + a.onibus()));
		assertThat(JsonPath.<String>read(fichaDeA, "$.ficha.proximaViagem.id")).isEqualTo(programada.toString());
		assertThat(JsonPath.<String>read(fichaDeA, "$.ficha.exigencias[0].cliente")).isEqualTo("Cliente Secreto de A");
		String viagensDeA = ListaDeOnibusIsolamentoTest.corpo(pedir(diretorDeA, "/api/onibus/" + a.onibus() + "/viagens"));
		assertThat(JsonPath.<List<String>>read(viagensDeA, "$.ultimas[*].id")).containsExactly(a.viagem().toString());
		assertThat(JsonPath.<List<String>>read(viagensDeA, "$.proximas[*].id")).containsExactly(programada.toString());

		for (String perfil : List.of("diretor", "administrador")) {
			ClienteDaApi deB2 = apoio.entrarComo(b, perfil);
			assertThat(pedir(deB2, "/api/onibus/" + a.onibus()).getStatus()).as(perfil).isEqualTo(404);
			assertThat(pedir(deB2, "/api/onibus/" + a.onibus() + "/viagens").getStatus()).as(perfil).isEqualTo(404);

			String ficha = ListaDeOnibusIsolamentoTest.corpo(pedir(deB2, "/api/onibus/" + deB));
			assertThat(JsonPath.<Object>read(ficha, "$.ficha.proximaViagem")).isNull();
			assertThat(JsonPath.<Integer>read(ficha, "$.ficha.viagensProgramadasDeHoje")).isZero();
			assertThat(JsonPath.<List<Object>>read(ficha, "$.ficha.exigencias")).isEmpty();
			String viagens = ListaDeOnibusIsolamentoTest.corpo(pedir(deB2, "/api/onibus/" + deB + "/viagens"));
			assertThat(JsonPath.<List<Object>>read(viagens, "$.ultimas")).isEmpty();
			assertThat(JsonPath.<List<Object>>read(viagens, "$.proximas")).isEmpty();
			for (String json : List.of(ficha, viagens)) {
				for (UUID deA : List.of(a.empresa(), a.onibus(), a.viagem(), programada, a.linha(), a.cliente(),
						a.contrato())) {
					assertThat(json).doesNotContain(deA.toString());
				}
				assertThat(json).doesNotContain("Cliente Secreto de A", "777", "Linha de A", "Motorista de A");
			}
		}
	}

	private MockHttpServletResponse pedir(ClienteDaApi api, String caminho) throws Exception {
		return mvc.perform(api.comSessao(get(caminho))).andReturn().getResponse();
	}

}
