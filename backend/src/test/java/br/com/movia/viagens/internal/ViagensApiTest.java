package br.com.movia.viagens.internal;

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

/** Viagens só para ver (demanda 018a), com Postgres real e RLS: perfis, isolamento e detalhe. */
@AutoConfigureMockMvc
class ViagensApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	record Cenario(UUID empresa, UUID viagem) {
	}

	/** As do 032a: a 015 de hoje programada e a 003 de ontem, concluída e excluída. */
	record Extras(UUID programadaDeHoje, UUID excluidaDeOntem) {
	}

	Extras extras(Cenario c) {
		UUID programada = UUID.randomUUID();
		UUID excluida = UUID.randomUUID();
		LocalDate hoje = LocalDate.now(FUSO);
		for (Object[] v : new Object[][] { { programada, hoje, 15, "programada", null },
				{ excluida, hoje.minusDays(1), 3, "concluida", "Lançada em duplicidade" } }) {
			DocumentosDeTeste.executarNoContexto(c.empresa(), """
					insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
					    saida_prevista, passageiros_previstos, excluida_em, excluida_por, motivo_exclusao)
					select ?, v.empresa_id, ?, ?, v.contrato_id, v.linha_id, v.turno_id, 'ida', ?,
					    (?::date + time '07:00') at time zone 'America/Sao_Paulo', 36,
					    case when ?::text is null then null else now() end, case when ?::text is null then null else 'Sr. Teste' end, ?
					  from movia.viagem v where v.id = ?""", v[0], v[1], v[2], v[3], v[1], v[4], v[4], v[4], c.viagem());
		}
		return new Extras(programada, excluida);
	}

	/**
	 * Uma empresa com um contrato (tolerância 10), a linha 302 com 2 pontos, os ônibus 1009 e 1007, um
	 * motorista e a viagem 007 de hoje, concluída com 41 min de atraso e os 2 trechos da quebra.
	 */
	Cenario cenario(String cliente, String motoristaNome) {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID clienteId = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID v1009 = UUID.randomUUID();
		UUID v1007 = UUID.randomUUID();
		UUID motorista = UUID.randomUUID();
		UUID viagem = UUID.randomUUID();
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, ?)",
				clienteId, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-2023-011', date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, clienteId);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, '1º', time '06:00', time '15:00', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, '302', 'Contagem → Ferrovale')""",
				linha, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ponto_embarque (id, empresa_id, linha_id, ordem, nome, minutos_antes_chegada)
				values (?, ?, ?, 2, 'Portaria', 0), (?, ?, ?, 1, 'Praça da CEMIG', 40)""",
				UUID.randomUUID(), empresa, linha, UUID.randomUUID(), empresa, linha);
		for (Object[] v : new Object[][] { { v1009, "1009", "ISO1A09" }, { v1007, "1007", "ISO1A07" } }) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
					    acessibilidade, ativo)
					values (?, ?, ?, ?, 'onibus', 'Modelo', 2020, 44, true, false, true)""", v[0], empresa, v[1], v[2]);
		}
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
				values (?, ?, ?, '00000000191', '31900001001', '00000000001', 'D')""", motorista, empresa, motoristaNome);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, saida_real, veiculo_id, motorista_id, passageiros_previstos, passageiros_embarcados,
				    km_previsto, atraso_min, observacao)
				values (?, ?, ?, 7, ?, ?, ?, 'ida', 'concluida', (?::date + time '05:10') at time zone 'America/Sao_Paulo',
				    (?::date + time '05:10') at time zone 'America/Sao_Paulo', ?, ?, 36, 32, 22, 41, 'O 1009 quebrou')""",
				viagem, empresa, hoje, contrato, linha, turno, hoje, hoje, v1007, motorista);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem_trecho (id, empresa_id, viagem_id, ordem, veiculo_id, inicio, fim, km_inicial,
				    km_final, observacao)
				values (?, ?, ?, 1, ?, (?::date + time '05:10') at time zone 'America/Sao_Paulo',
				        (?::date + time '05:28') at time zone 'America/Sao_Paulo', 778303, 778310, 'Quebrou no ponto 2'),
				       (?, ?, ?, 2, ?, (?::date + time '06:05') at time zone 'America/Sao_Paulo',
				        (?::date + time '06:31') at time zone 'America/Sao_Paulo', 270361, 270377, null)""",
				UUID.randomUUID(), empresa, viagem, v1009, hoje, hoje, UUID.randomUUID(), empresa, viagem, v1007, hoje,
				hoje);
		return new Cenario(empresa, viagem);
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
	void ca4_detalheComTrechosPassageirosPontosEmOrdemEKmRodadoPelosTrechos() throws Exception {
		Cenario c = cenario("Metalúrgica Ferrovale", "Vinícius Lima");
		String json = corpo(chamar(entrarComo(c.empresa(), "diretor"), "/api/viagens/" + c.viagem()));

		assertThat((String) JsonPath.read(json, "$.resumo.numero")).isEqualTo("007");
		assertThat((String) JsonPath.read(json, "$.resumo.status")).isEqualTo("concluida");
		assertThat((Integer) JsonPath.read(json, "$.resumo.atrasoMin")).isEqualTo(41);
		assertThat((Boolean) JsonPath.read(json, "$.resumo.acimaDaTolerancia")).isTrue();
		assertThat((String) JsonPath.read(json, "$.resumo.veiculo")).isEqualTo("1007");
		assertThat((Integer) JsonPath.read(json, "$.resumo.passageirosEmbarcados")).isEqualTo(32);
		assertThat(JsonPath.<List<String>>read(json, "$.trechos[*].veiculo")).containsExactly("1009", "1007");
		assertThat(JsonPath.<List<String>>read(json, "$.trechos[*].inicio")).containsExactly("05:10", "06:05");
		assertThat((String) JsonPath.read(json, "$.trechos[0].observacao")).isEqualTo("Quebrou no ponto 2");
		assertThat((Integer) JsonPath.read(json, "$.kmRodado")).isEqualTo(23);
		assertThat(JsonPath.<List<String>>read(json, "$.pontos[*].nome")).containsExactly("Praça da CEMIG", "Portaria");
		assertThat((Integer) JsonPath.read(json, "$.toleranciaAtrasoMin")).isEqualTo(10);
	}

	@Test
	void ca5_trafegoEAdministrativoVeem_manutencaoClienteEMotoristaRecebem403() throws Exception {
		Cenario c = cenario("Metalúrgica Ferrovale", "Vinícius Lima");
		for (String perfil : List.of("trafego", "administrativo")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(JsonPath.<List<String>>read(corpo(chamar(api, "/api/viagens?aba=hoje")), "$[*].numero"))
				.as(perfil)
				.containsExactly("007");
			assertThat(chamar(api, "/api/viagens/" + c.viagem()).getStatus()).as(perfil).isEqualTo(200);
		}
		for (String perfil : List.of("manutencao", "cliente", "motorista")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(chamar(api, "/api/viagens?aba=hoje").getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, "/api/viagens/" + c.viagem()).getStatus()).as(perfil).isEqualTo(403);
		}
	}

	@Test
	void ca6_empresaBNaoVeAViagemDeA_naListaNoDetalheNemNoInicio() throws Exception {
		Cenario a = cenario("Cliente Alfa Isolado", "Motorista Exclusivo da Alfa");
		Cenario b = cenario("Cliente Beta Isolado", "Motorista da Beta");
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");

		assertThat(chamar(diretorB, "/api/viagens/" + a.viagem()).getStatus()).isEqualTo(404);
		String hojeDeB = corpo(chamar(diretorB, "/api/viagens?aba=hoje"));
		assertThat(JsonPath.<List<String>>read(hojeDeB, "$[*].id")).containsExactly(b.viagem().toString());
		assertThat(hojeDeB).doesNotContain("Alfa");

		String inicioDeB = corpo(diretorB.inicio());
		String bloco = "$.cartoes[*].blocos[?(@.chave == 'viagens')]";
		assertThat(JsonPath.<List<Integer>>read(inicioDeB, bloco + ".principal.valor")).containsExactly(1);
		assertThat(JsonPath.<List<String>>read(inicioDeB, bloco + ".principal.rotulo")).containsExactly("de 1 feita");
		assertThat(inicioDeB).doesNotContain("Alfa", a.viagem().toString());
	}

	@Test
	void abasSeparamPelaData_eAbaDesconhecidaE400() throws Exception {
		Cenario c = cenario("Metalúrgica Ferrovale", "Vinícius Lima");
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");
		assertThat(JsonPath.<List<Object>>read(corpo(chamar(diretor, "/api/viagens?aba=marcadas")), "$")).isEmpty();
		assertThat(chamar(diretor, "/api/viagens?aba=outra").getStatus()).isEqualTo(400);
	}

	// --- 032a: a lista fiel ao design ---

	@Test
	void c032a_ca5_jaAconteceramTrazAsDeHojeTerminadas_semAProgramadaDeHoje_eHojeContinuaComTodas() throws Exception {
		Cenario c = cenario("Metalúrgica Ferrovale", "Vinícius Lima");
		Extras e = extras(c);
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");

		// A 007 de hoje (concluída) vem nas duas abas; a 015 de hoje (programada), só em Hoje; a excluída, em nenhuma.
		assertThat(JsonPath.<List<String>>read(corpo(chamar(diretor, "/api/viagens")), "$[*].id"))
			.containsExactly(c.viagem().toString());
		assertThat(JsonPath.<List<String>>read(corpo(chamar(diretor, "/api/viagens?aba=aconteceram")), "$[*].id"))
			.containsExactly(c.viagem().toString());
		assertThat(JsonPath.<List<String>>read(corpo(chamar(diretor, "/api/viagens?aba=hoje")), "$[*].id"))
			.containsExactlyInAnyOrder(c.viagem().toString(), e.programadaDeHoje().toString());
	}

	@Test
	void c032a_rn23_cadaViagemTrazONomeDaLinhaEOsOnibusDosTrechosEmOrdem_semMudarOsCamposDeAntes() throws Exception {
		Cenario c = cenario("Metalúrgica Ferrovale", "Vinícius Lima");
		extras(c);
		String json = corpo(chamar(entrarComo(c.empresa(), "diretor"), "/api/viagens?aba=hoje"));

		assertThat(JsonPath.<List<String>>read(json, "$[*].numero")).containsExactly("007", "015");
		assertThat((String) JsonPath.read(json, "$[0].linha")).isEqualTo("302");
		assertThat((String) JsonPath.read(json, "$[0].linhaNome")).isEqualTo("Contagem → Ferrovale");
		assertThat(JsonPath.<List<String>>read(json, "$[0].veiculosDosTrechos")).containsExactly("1009", "1007");
		assertThat((String) JsonPath.read(json, "$[0].veiculo")).isEqualTo("1007");
		assertThat((Boolean) JsonPath.read(json, "$[0].excluida")).isFalse();
		assertThat((Boolean) JsonPath.read(json, "$[0].acimaDaTolerancia")).isTrue();
		assertThat(JsonPath.<List<String>>read(json, "$[1].veiculosDosTrechos")).isEmpty();
	}

	@Test
	void c032a_ca14_rn9_comOPedidoAsExcluidasVemComAMarca_semEleNada() throws Exception {
		Cenario c = cenario("Metalúrgica Ferrovale", "Vinícius Lima");
		Extras e = extras(c);
		ClienteDaApi diretor = entrarComo(c.empresa(), "diretor");

		String sem = corpo(chamar(diretor, "/api/viagens?aba=aconteceram&excluidas=false"));
		assertThat(JsonPath.<List<String>>read(sem, "$[*].id")).containsExactly(c.viagem().toString());
		String com = corpo(chamar(diretor, "/api/viagens?aba=aconteceram&excluidas=true"));
		assertThat(JsonPath.<List<String>>read(com, "$[*].id")).containsExactly(c.viagem().toString(),
				e.excluidaDeOntem().toString());
		assertThat(JsonPath.<List<Boolean>>read(com, "$[*].excluida")).containsExactly(false, true);
		assertThat(JsonPath.<List<String>>read(com, "$[*].numero")).containsExactly("007", "003");
	}

	@Test
	void c032a_ca16_manutencaoClienteEMotoristaRecebem403ComESemAsExcluidas() throws Exception {
		Cenario c = cenario("Metalúrgica Ferrovale", "Vinícius Lima");
		for (String perfil : List.of("manutencao", "cliente", "motorista")) {
			ClienteDaApi api = entrarComo(c.empresa(), perfil);
			assertThat(chamar(api, "/api/viagens?aba=aconteceram").getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, "/api/viagens?aba=aconteceram&excluidas=true").getStatus()).as(perfil)
				.isEqualTo(403);
		}
		for (String perfil : List.of("trafego", "administrativo")) {
			assertThat(chamar(entrarComo(c.empresa(), perfil), "/api/viagens?aba=aconteceram&excluidas=true")
				.getStatus()).as(perfil).isEqualTo(200);
		}
	}

	@Test
	void c032a_ca17_empresaBSoVeAsSuasComTrechosENomesDeLinha_comESemAsExcluidas() throws Exception {
		Cenario a = cenario("Cliente Alfa Isolado", "Motorista Exclusivo da Alfa");
		Extras ea = extras(a);
		Cenario b = cenario("Cliente Beta Isolado", "Motorista da Beta");
		Extras eb = extras(b);
		DocumentosDeTeste.executarNoContexto(a.empresa(),
				"update movia.linha set nome = 'Linha só da Alfa' where id = (select linha_id from movia.viagem where id = ?)",
				a.viagem());
		ClienteDaApi diretorB = entrarComo(b.empresa(), "diretor");

		for (String url : List.of("/api/viagens?aba=aconteceram", "/api/viagens?aba=aconteceram&excluidas=true")) {
			String json = corpo(chamar(diretorB, url));
			List<String> ids = JsonPath.read(json, "$[*].id");
			assertThat(ids).as(url).contains(b.viagem().toString())
				.doesNotContain(a.viagem().toString(), ea.excluidaDeOntem().toString(), ea.programadaDeHoje().toString());
			assertThat(JsonPath.<List<String>>read(json, "$[*].linhaNome")).as(url).containsOnly("Contagem → Ferrovale");
			assertThat(JsonPath.<List<String>>read(json, "$[0].veiculosDosTrechos")).as(url).containsExactly("1009", "1007");
			assertThat(json).as(url).doesNotContain("Alfa");
		}
		assertThat(JsonPath.<List<String>>read(corpo(chamar(diretorB, "/api/viagens?aba=aconteceram&excluidas=true")),
				"$[*].id")).containsExactly(b.viagem().toString(), eb.excluidaDeOntem().toString());
	}

}
