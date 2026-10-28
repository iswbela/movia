package br.com.movia.linhas.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;

import java.nio.charset.StandardCharsets;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.jayway.jsonpath.JsonPath;

import br.com.movia.empresas.EmpresaContexto;
import br.com.movia.linhas.LinhasDaEmpresa;
import br.com.movia.teste.BancoComoDono;
import br.com.movia.teste.ClienteDaApi;
import br.com.movia.teste.DocumentosDeTeste;
import br.com.movia.teste.TesteIntegrado;

/**
 * Criar e editar linhas, pontos, turnos, horários e escala padrão, e desativar e reativar (demanda 014d), com
 * Postgres real e RLS, em empresas criadas no teste. Os números da massa (CA-9 e CA-15) ficam em
 * {@link LinhasComOSeedTest} e no {@code SeedLocalTest}.
 */
@AutoConfigureMockMvc
class EdicaoDeLinhasApiTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	@Autowired
	MockMvc mvc;

	@Autowired
	LinhasDaEmpresa linhas;

	/**
	 * Uma empresa com o CT-2024-007 (todos os dias, turnos A e B), um contrato encerrado, a linha 101 (62 km,
	 * 75 min) com 5 pontos, os turnos A e B com o 1001 e o Ademir e os horários do seed, 2 passageiros no
	 * Trevo do Riacho (turno A), os ônibus 1009 (ativo) e 1099 (desativado), o motorista Cícero e 3 viagens
	 * Programadas da 101 de amanhã a D+3.
	 */
	record Empresa(UUID id, UUID cliente, UUID contrato, UUID encerrado, UUID turnoA, UUID turnoB, UUID linha,
			UUID onibus1001, UUID onibus1009, UUID onibus1099, UUID ademir, UUID cicero, List<UUID> pontos) {
	}

	Empresa empresa() {
		UUID empresa = BancoComoDono.criarEmpresa(true);
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID encerrado = UUID.randomUUID();
		UUID turnoA = UUID.randomUUID();
		UUID turnoB = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		UUID o1001 = UUID.randomUUID();
		UUID o1009 = UUID.randomUUID();
		UUID o1099 = UUID.randomUUID();
		UUID ademir = UUID.randomUUID();
		UUID cicero = UUID.randomUUID();
		List<UUID> pontos = List.of(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(),
				UUID.randomUUID());
		sql(empresa, "insert into movia.cliente (id, empresa_id, nome) values (?, ?, 'Mineração Pedra Alta')", cliente,
				empresa);
		sql(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-2024-007', date '2024-03-01', date '2099-02-28', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo'),
				       (?, ?, ?, 'CT-2020-001', date '2020-01-01', date '2021-12-31', 'segunda a sexta', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, cliente, encerrado, empresa, cliente);
		sql(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, 'A', time '06:00', time '14:00', 1), (?, ?, ?, 'B', time '14:00', time '22:00', 2)""",
				turnoA, empresa, contrato, turnoB, empresa, contrato);
		sql(empresa, """
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome, km_por_viagem, duracao_min, vale_de)
				values (?, ?, ?, '101', 'Contagem (Eldorado) → Mina Pedra Alta', 62, 75, date '2024-03-01')""", linha,
				empresa, contrato);
		String[] nomes = { "Praça do Eldorado", "Av. João César de Oliveira, 2500", "Trevo do Riacho",
				"Posto da BR-040 (km 530)", "Portaria — Mineração Pedra Alta" };
		int[] minutos = { 75, 65, 55, 45, 0 };
		for (int i = 0; i < 5; i++) {
			sql(empresa, """
					insert into movia.ponto_embarque (id, empresa_id, linha_id, ordem, nome, minutos_antes_chegada)
					values (?, ?, ?, ?, ?, ?)""", pontos.get(i), empresa, linha, i + 1, nomes[i], minutos[i]);
		}
		sql(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo)
				values (?, ?, '1001', 'GWK4R35', 'onibus', 'Modelo', 2019, 44, true, false, true),
				       (?, ?, '1009', 'GWK4R39', 'onibus', 'Modelo', 2019, 44, true, false, true)""", o1001, empresa,
				o1009, empresa);
		sql(empresa, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, ano, lugares, ar_condicionado,
				    acessibilidade, ativo, desativado_em, motivo_desativacao)
				values (?, ?, '1099', 'GWK4R99', 'onibus', 'Modelo', 2010, 44, true, false, false, now(), 'vendido')""",
				o1099, empresa);
		sql(empresa, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria)
				values (?, ?, 'Ademir Pereira', '00000000191', '31900001001', '00000000001', 'D'),
				       (?, ?, 'Cícero Valadares', '00000000272', '31900001002', '00000000002', 'D')""", ademir, empresa,
				cicero, empresa);
		sql(empresa, """
				insert into movia.escala_padrao (id, empresa_id, linha_id, turno_id, veiculo_id, motorista_id)
				values (?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?)""", UUID.randomUUID(), empresa, linha, turnoA, o1001,
				ademir, UUID.randomUUID(), empresa, linha, turnoB, o1001, ademir);
		sql(empresa, """
				insert into movia.linha_horario (id, empresa_id, linha_id, turno_id, sentido, saida, dias)
				values (?, ?, ?, ?, 'ida', time '04:35', 127), (?, ?, ?, ?, 'volta', time '14:05', 127),
				       (?, ?, ?, ?, 'ida', time '12:35', 127), (?, ?, ?, ?, 'volta', time '22:05', 127)""",
				UUID.randomUUID(), empresa, linha, turnoA, UUID.randomUUID(), empresa, linha, turnoA, UUID.randomUUID(),
				empresa, linha, turnoB, UUID.randomUUID(), empresa, linha, turnoB);
		for (String matricula : List.of("M-001", "M-002")) {
			sql(empresa, """
					insert into movia.passageiro (id, empresa_id, cliente_id, linha_id, turno_id, ponto_id, nome, matricula)
					values (?, ?, ?, ?, ?, ?, ?, ?)""", UUID.randomUUID(), empresa, cliente, linha, turnoA, pontos.get(2),
					"Passageiro " + matricula, matricula);
		}
		LocalDate hoje = hoje();
		for (int d = 1; d <= 3; d++) {
			LocalDate dia = hoje.plusDays(d);
			sql(empresa, """
					insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
					    saida_prevista, chegada_prevista, veiculo_id, motorista_id, passageiros_previstos)
					values (?, ?, ?, 1, ?, ?, ?, 'ida', 'programada', (?::date + time '04:35') at time zone 'America/Sao_Paulo',
					    (?::date + time '05:50') at time zone 'America/Sao_Paulo', ?, ?, 30)""", UUID.randomUUID(), empresa,
					dia, contrato, linha, turnoA, dia, dia, o1001, ademir);
		}
		return new Empresa(empresa, cliente, contrato, encerrado, turnoA, turnoB, linha, o1001, o1009, o1099, ademir,
				cicero, pontos);
	}

	// --- CA-1 e CA-2: criar e validar a linha ---

	@Test
	void ca1_trafegoCriaALinhaQueAbreComOsDados_semHorarios_eComACriacaoNoHistorico() throws Exception {
		Empresa e = empresa();
		ClienteDaApi trafego = entrarComo(e.id(), "trafego");
		MockHttpServletResponse criada = enviar(trafego, post("/api/linhas"), novaLinha(e.contrato(), "403", "2026-10-15"));
		assertThat(criada.getStatus()).isEqualTo(201);
		String id = json(criada, "$.id");

		String ficha = ler(trafego, "/api/linhas/" + id);
		assertThat((String) JsonPath.read(ficha, "$.codigo")).isEqualTo("403");
		assertThat((String) JsonPath.read(ficha, "$.nome")).isEqualTo("Betim (Centro) → CD Atlas");
		assertThat((Double) JsonPath.read(ficha, "$.kmPorViagem")).isEqualTo(38.5);
		assertThat((Integer) JsonPath.read(ficha, "$.duracaoMin")).isEqualTo(50);
		assertThat((String) JsonPath.read(ficha, "$.valeDe")).isEqualTo("2026-10-15");
		assertThat((Object) JsonPath.read(ficha, "$.valeAte")).isNull();
		assertThat((Boolean) JsonPath.read(ficha, "$.ativa")).isTrue();

		String lista = ler(trafego, "/api/linhas");
		assertThat(JsonPath.<List<String>>read(lista, "$[*].codigo")).containsExactly("101", "403");
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.codigo == '403')].situacao")).containsExactly("sem_horarios");
		assertThat(JsonPath.<List<String>>read(lista, "$[?(@.codigo == '101')].situacao")).containsExactly("ativa");

		String historico = ler(trafego, "/api/linhas/" + id + "/historico");
		assertThat(JsonPath.<List<String>>read(historico, "$.itens[*].operacao")).containsExactly("criacao");
		assertThat((String) JsonPath.read(historico, "$.itens[0].autorNome")).isEqualTo("Usuário trafego");
		assertThat(JsonPath.<List<String>>read(historico, "$.itens[0].alteracoes[*].depois")).contains("403",
				"Betim (Centro) → CD Atlas", "38,5", "50 min", "15/10/2026", "até o fim do contrato", "CT-2024-007");
	}

	@Test
	void ca2_codigoRepetido_vigenciaForaDoContrato_camposVazios_eContratoEncerrado_saoRecusados() throws Exception {
		Empresa e = empresa();
		ClienteDaApi diretor = entrarComo(e.id(), "diretor");
		assertRecusa(enviar(diretor, post("/api/linhas"), novaLinha(e.contrato(), "101", "2026-10-15")), 422, "codigo",
				"Já existe a linha 101 nesta empresa.");
		assertRecusa(enviar(diretor, post("/api/linhas"), novaLinha(e.contrato(), "403", "2024-01-01")), 422, "valeDe",
				"A linha precisa valer dentro da vigência do contrato (01/03/2024 a 28/02/2099).");
		assertRecusa(enviar(diretor, post("/api/linhas"), """
				{"contratoId": "%s", "codigo": "403", "nome": "Nome", "duracaoMin": 50, "valeDe": "2026-10-15"}"""
			.formatted(e.contrato())), 422, "kmPorViagem", "Informe o km por viagem, de 0,1 a 9.999,9.");
		assertRecusa(enviar(diretor, post("/api/linhas"), """
				{"contratoId": "%s", "codigo": "403", "nome": "Nome", "kmPorViagem": 38.5, "valeDe": "2026-10-15"}"""
			.formatted(e.contrato())), 422, "duracaoMin", "Informe a duração, de 1 a 600 minutos.");
		assertRecusa(enviar(diretor, post("/api/linhas"), """
				{"contratoId": "%s", "codigo": "403", "nome": " ", "kmPorViagem": 38.5, "duracaoMin": 50,
				 "valeDe": "2026-10-15"}""".formatted(e.contrato())), 422, "nome", "Informe o nome da linha.");
		assertRecusa(enviar(diretor, post("/api/linhas"), """
				{"codigo": "403", "nome": "Nome", "kmPorViagem": 38.5, "duracaoMin": 50, "valeDe": "2026-10-15"}"""), 422,
				"contrato", "Escolha o contrato.");
		assertRecusa(enviar(diretor, post("/api/linhas"), novaLinha(e.encerrado(), "403", "2021-01-01")), 422,
				"contrato", "Escolha um contrato vigente ou a iniciar.");
		assertThat(contar(e.id(), "select count(*) from movia.linha")).isEqualTo(1);

		String opcoes = ler(diretor, "/api/linhas/opcoes");
		assertThat(JsonPath.<List<String>>read(opcoes, "$.contratos[*].numero")).containsExactly("CT-2024-007");
	}

	// --- CA-3 e CA-4: pontos ---

	@Test
	void ca3_incluiReordenaERemoveOPonto_comOHistorico_eORemovidoContinuaNoBanco() throws Exception {
		Empresa e = empresa();
		ClienteDaApi diretor = entrarComo(e.id(), "diretor");
		List<UUID> p = e.pontos();
		// Inclui "Rodoviária de Contagem" depois da Praça do Eldorado e sobe o Posto da BR-040.
		String lista = pontos(ponto(p.get(0), "Praça do Eldorado", 75), ponto(null, "Rodoviária de Contagem", 70),
				ponto(p.get(1), "Av. João César de Oliveira, 2500", 65), ponto(p.get(3), "Posto da BR-040 (km 530)", 55),
				ponto(p.get(2), "Trevo do Riacho", 50), ponto(p.get(4), "Portaria — Mineração Pedra Alta", 0));
		MockHttpServletResponse r = enviar(diretor, put("/api/linhas/" + e.linha() + "/pontos"), versao(0, lista));
		assertThat(r.getStatus()).isEqualTo(200);
		assertThat((Boolean) JsonPath.read(texto(r), "$.mudou")).isTrue();

		String ficha = ler(diretor, "/api/linhas/" + e.linha());
		assertThat(JsonPath.<List<String>>read(ficha, "$.pontos[*].nome")).containsExactly("Praça do Eldorado",
				"Rodoviária de Contagem", "Av. João César de Oliveira, 2500", "Posto da BR-040 (km 530)",
				"Trevo do Riacho", "Portaria — Mineração Pedra Alta");
		assertThat(JsonPath.<List<Integer>>read(ficha, "$.pontos[*].ordem")).containsExactly(1, 2, 3, 4, 5, 6);
		assertThat((Integer) JsonPath.read(ficha, "$.pontos[5].minutosAntesDaChegada")).isZero();
		String historico = ler(diretor, "/api/linhas/" + e.linha() + "/historico");
		assertThat(JsonPath.<List<String>>read(historico, "$.itens[0].alteracoes[*].campo")).contains("Ponto incluído",
				"Ordem dos pontos");
		assertThat(JsonPath.<List<String>>read(historico, "$.itens[0].alteracoes[?(@.campo == 'Ponto incluído')].depois"))
			.containsExactly("Rodoviária de Contagem (posição 2)");
		assertThat(JsonPath.<List<String>>read(historico, "$.itens[0].alteracoes[?(@.campo == 'Ordem dos pontos')].depois"))
			.containsExactly("Praça do Eldorado, Rodoviária de Contagem, Av. João César de Oliveira, 2500, "
					+ "Posto da BR-040 (km 530), Trevo do Riacho, Portaria — Mineração Pedra Alta");

		// Remove o ponto novo: some da lista, os outros ficam de 1 a 5 e ele continua gravado como removido.
		UUID novo = UUID.fromString(JsonPath.read(ficha, "$.pontos[1].id"));
		String semONovo = pontos(ponto(p.get(0), "Praça do Eldorado", 75),
				ponto(p.get(1), "Av. João César de Oliveira, 2500", 65), ponto(p.get(3), "Posto da BR-040 (km 530)", 55),
				ponto(p.get(2), "Trevo do Riacho", 50), ponto(p.get(4), "Portaria — Mineração Pedra Alta", 0));
		assertThat(enviar(diretor, put("/api/linhas/" + e.linha() + "/pontos"), versao(1, semONovo)).getStatus())
			.isEqualTo(200);
		ficha = ler(diretor, "/api/linhas/" + e.linha());
		assertThat(JsonPath.<List<Integer>>read(ficha, "$.pontos[*].ordem")).containsExactly(1, 2, 3, 4, 5);
		assertThat(JsonPath.<List<String>>read(ficha, "$.pontos[*].nome")).doesNotContain("Rodoviária de Contagem");
		historico = ler(diretor, "/api/linhas/" + e.linha() + "/historico");
		assertThat(JsonPath.<List<String>>read(historico, "$.itens[0].alteracoes[?(@.campo == 'Ponto removido')].antes"))
			.containsExactly("Rodoviária de Contagem");
		assertThat(contar(e.id(), "select count(*) from movia.ponto_embarque where id = '" + novo
				+ "' and removido_em is not null and removido_por = 'Usuário diretor'")).isEqualTo(1);

		// Salvar sem mudança não grava nada nem registra entrada.
		MockHttpServletResponse igual = enviar(diretor, put("/api/linhas/" + e.linha() + "/pontos"), versao(2, semONovo));
		assertThat((Boolean) JsonPath.read(texto(igual), "$.mudou")).isFalse();
		assertThat((Integer) JsonPath.read(ler(diretor, "/api/linhas/" + e.linha() + "/historico"), "$.total"))
			.isEqualTo(2);
	}

	@Test
	void ca4_pontoComPassageiros_minutosIncoerentes_coordenadasEUmPontoSo_saoRecusadosSemGravar() throws Exception {
		Empresa e = empresa();
		ClienteDaApi diretor = entrarComo(e.id(), "diretor");
		List<UUID> p = e.pontos();
		String url = "/api/linhas/" + e.linha() + "/pontos";
		assertRecusa(enviar(diretor, put(url), versao(0, pontos(ponto(p.get(0), "Praça do Eldorado", 75),
				ponto(p.get(1), "Av. João César de Oliveira, 2500", 65), ponto(p.get(3), "Posto da BR-040 (km 530)", 45),
				ponto(p.get(4), "Portaria — Mineração Pedra Alta", 0)))), 422, "pontos",
				"O ponto Trevo do Riacho tem 2 passageiros. Ele só sai da linha quando não houver passageiros nele.");
		assertRecusa(enviar(diretor, put(url), versao(0, pontos(ponto(p.get(0), "Praça do Eldorado", 80),
				ponto(p.get(1), "Av. João César de Oliveira, 2500", 65), ponto(p.get(2), "Trevo do Riacho", 55),
				ponto(p.get(3), "Posto da BR-040 (km 530)", 45), ponto(p.get(4), "Portaria — Mineração Pedra Alta", 0)))),
				422, "pontos[0].minutosAntesDaChegada", "O ponto 1 tem 80 min, mais que a duração da linha (75 min).");
		assertRecusa(enviar(diretor, put(url), versao(0, pontos(ponto(p.get(0), "Praça do Eldorado", 75),
				ponto(p.get(1), "Av. João César de Oliveira, 2500", 55), ponto(p.get(2), "Trevo do Riacho", 60),
				ponto(p.get(3), "Posto da BR-040 (km 530)", 45), ponto(p.get(4), "Portaria — Mineração Pedra Alta", 0)))),
				422, "pontos[2].minutosAntesDaChegada", "O ponto 3 não pode ter mais minutos que o ponto 2.");
		assertRecusa(enviar(diretor, put(url), versao(0, pontos(
				"{\"id\": \"" + p.get(0) + "\", \"nome\": \"Praça do Eldorado\", \"minutosAntesDaChegada\": 75, \"latitude\": -19.9}",
				ponto(p.get(1), "Av. João César de Oliveira, 2500", 65), ponto(p.get(2), "Trevo do Riacho", 55),
				ponto(p.get(3), "Posto da BR-040 (km 530)", 45), ponto(p.get(4), "Portaria — Mineração Pedra Alta", 0)))),
				422, "pontos[0].longitude", "Preencha a latitude e a longitude do ponto 1, ou deixe as duas vazias.");
		assertRecusa(enviar(diretor, put(url), versao(0, pontos(
				"{\"id\": \"" + p.get(0)
						+ "\", \"nome\": \"Praça do Eldorado\", \"minutosAntesDaChegada\": 75, \"latitude\": 95, \"longitude\": -44}",
				ponto(p.get(1), "Av. João César de Oliveira, 2500", 65), ponto(p.get(2), "Trevo do Riacho", 55),
				ponto(p.get(3), "Posto da BR-040 (km 530)", 45), ponto(p.get(4), "Portaria — Mineração Pedra Alta", 0)))),
				422, "pontos[0].latitude", "A latitude vai de -90 a 90.");
		assertRecusa(enviar(diretor, put(url), versao(0, pontos(ponto(p.get(4), "Portaria — Mineração Pedra Alta", 0)))),
				422, "pontos", "A linha precisa de pelo menos 2 pontos: o primeiro embarque e o destino.");
		assertRecusa(enviar(diretor, put(url), versao(0, pontos(ponto(p.get(0), "Praça do Eldorado", 75),
				ponto(p.get(1), "Praça do Eldorado", 65), ponto(p.get(2), "Trevo do Riacho", 55),
				ponto(p.get(3), "Posto da BR-040 (km 530)", 45), ponto(p.get(4), "Portaria — Mineração Pedra Alta", 0)))),
				422, "pontos[1].nome", "Já existe o ponto Praça do Eldorado nesta linha.");

		String ficha = ler(diretor, "/api/linhas/" + e.linha());
		assertThat(JsonPath.<List<String>>read(ficha, "$.pontos[*].nome")).hasSize(5).contains("Trevo do Riacho");
		assertThat((Integer) JsonPath.read(ficha, "$.versao")).isZero();
		assertThat((Integer) JsonPath.read(ler(diretor, "/api/linhas/" + e.linha() + "/historico"), "$.total")).isZero();
	}

	// --- CA-5 a CA-8: turnos, escala padrão e horários ---

	@Test
	void ca5_trocaOnibusEMotoristaPadraoDoTurnoB_comHistoricoPeloRotulo_eOAvisoDasMarcadas() throws Exception {
		Empresa e = empresa();
		ClienteDaApi trafego = entrarComo(e.id(), "trafego");
		String opcoes = ler(trafego, "/api/linhas/opcoes");
		assertThat(JsonPath.<List<String>>read(opcoes, "$.veiculos[*].rotulo")).containsExactly("1001", "1009");
		assertThat(JsonPath.<List<String>>read(opcoes, "$.motoristas[*].rotulo")).containsExactly("Ademir Pereira",
				"Cícero Valadares");

		MockHttpServletResponse r = enviar(trafego, put("/api/linhas/" + e.linha() + "/turnos/" + e.turnoB()),
				turno(0, e.onibus1009(), e.cicero(), horario("ida", "12:35", 1, 2, 3, 4, 5, 6, 7),
						horario("volta", "22:05", 1, 2, 3, 4, 5, 6, 7)));
		assertThat(r.getStatus()).isEqualTo(200);
		LocalDate ultima = hoje().plusDays(3);
		assertThat((String) JsonPath.read(texto(r), "$.aviso")).isEqualTo("As 3 viagens já marcadas desta linha (até "
				+ DATA.format(ultima) + ") não mudam. Para mudá-las, use a Escala do dia ou Viagens.");

		String ficha = ler(trafego, "/api/linhas/" + e.linha());
		assertThat(JsonPath.<List<String>>read(ficha, "$.escalaPadrao[?(@.turno == 'B')].veiculo")).containsExactly("1009");
		assertThat(JsonPath.<List<String>>read(ficha, "$.escalaPadrao[?(@.turno == 'B')].motorista"))
			.containsExactly("Cícero Valadares");
		String historico = ler(trafego, "/api/linhas/" + e.linha() + "/historico");
		List<Map<String, Object>> alteracoes = JsonPath.read(historico, "$.itens[0].alteracoes");
		assertThat(alteracoes).extracting(a -> a.get("campo") + ": " + a.get("antes") + " → " + a.get("depois"))
			.containsExactly("Turno B, ônibus padrão: 1001 → 1009",
					"Turno B, motorista padrão: Ademir Pereira → Cícero Valadares");

		assertRecusa(enviar(trafego, put("/api/linhas/" + e.linha() + "/turnos/" + e.turnoB()),
				turno(1, e.onibus1099(), e.cicero(), horario("ida", "12:35", 1, 2, 3, 4, 5, 6, 7))), 422, "veiculo",
				"Escolha um ônibus ativo.");
	}

	@Test
	void ca6_mudarOMoldeNaoMexeEmNenhumaViagemJaGerada() throws Exception {
		Empresa e = empresa();
		ClienteDaApi diretor = entrarComo(e.id(), "diretor");
		String consulta = """
				select string_agg(concat(id, veiculo_id, motorista_id, saida_prevista, chegada_prevista, status), '|'
				                  order by id) from movia.viagem""";
		String antes = texto(e.id(), consulta);
		assertThat(enviar(diretor, put("/api/linhas/" + e.linha() + "/turnos/" + e.turnoA()),
				turno(0, e.onibus1009(), e.ademir(), horario("ida", "04:40", 1, 2, 3, 4, 5, 6),
						horario("volta", "14:05", 1, 2, 3, 4, 5, 6, 7)))
			.getStatus()).isEqualTo(200);
		assertThat(texto(e.id(), consulta)).isEqualTo(antes);
		String historico = ler(diretor, "/api/linhas/" + e.linha() + "/historico");
		List<Map<String, Object>> alteracoes = JsonPath.read(historico, "$.itens[0].alteracoes");
		assertThat(alteracoes).extracting(a -> a.get("campo") + ": " + a.get("antes") + " → " + a.get("depois"))
			.contains("Turno A, ida — saída: 04:35 → 04:40", "Turno A, ida — dias: todos os dias → seg a sáb");
	}

	@Test
	void ca7_horariosComChegadaCalculada_diasDoContrato_umaIdaPorTurno_eTurnoDeOutroContratoRecusado()
			throws Exception {
		Empresa e = empresa();
		ClienteDaApi trafego = entrarComo(e.id(), "trafego");
		String id = json(enviar(trafego, post("/api/linhas"), novaLinha(e.contrato(), "403", hoje().toString())), "$.id");
		assertThat((String) JsonPath.read(ler(trafego, "/api/linhas/" + id), "$.diasDeOperacao")).isEqualTo("todos os dias");
		assertThat(JsonPath.<List<String>>read(ler(trafego, "/api/linhas/" + id), "$.turnosDoContrato[*].codigo"))
			.containsExactly("A", "B");

		assertThat(enviar(trafego, put("/api/linhas/" + id + "/turnos/" + e.turnoA()),
				turno(0, null, null, horario("ida", "07:10", 1, 2, 3, 4, 5), horario("volta", "17:20", 1, 2, 3, 4, 5)))
			.getStatus()).isEqualTo(200);
		String ficha = ler(trafego, "/api/linhas/" + id);
		assertThat(JsonPath.<List<String>>read(ficha, "$.escalaPadrao[0].horarios[*].chegada")).containsExactly("08:00",
				"18:10");
		assertThat(JsonPath.<List<Integer>>read(ficha, "$.escalaPadrao[0].horarios[0].dias")).containsExactly(1, 2, 3, 4, 5);
		assertThat((Object) JsonPath.read(ficha, "$.escalaPadrao[0].veiculo")).isNull();
		assertThat(JsonPath.<List<String>>read(ler(trafego, "/api/linhas"), "$[?(@.codigo == '403')].situacao"))
			.containsExactly("ativa");

		// Na 101 (75 min), a ida às 23:30 chega às 00:45 do dia seguinte.
		assertThat(enviar(trafego, put("/api/linhas/" + e.linha() + "/turnos/" + e.turnoB()),
				turno(0, e.onibus1001(), e.ademir(), horario("ida", "23:30", 1, 2, 3, 4, 5, 6, 7)))
			.getStatus()).isEqualTo(200);
		ficha = ler(trafego, "/api/linhas/" + e.linha());
		assertThat(JsonPath.<List<String>>read(ficha, "$.escalaPadrao[?(@.turno == 'B')].horarios[0].chegada"))
			.containsExactly("00:45");
		assertThat(JsonPath.<List<Boolean>>read(ficha, "$.escalaPadrao[?(@.turno == 'B')].horarios[0].chegaNoDiaSeguinte"))
			.containsExactly(true);

		assertRecusa(enviar(trafego, put("/api/linhas/" + e.linha() + "/turnos/" + e.turnoB()),
				turno(1, e.onibus1001(), e.ademir(), horario("ida", "12:35", 1), horario("ida", "13:00", 2))), 422, "ida",
				"Este turno já tem um horário de ida.");
		assertRecusa(enviar(trafego, put("/api/linhas/" + e.linha() + "/turnos/" + e.turnoB()),
				turno(1, e.onibus1001(), e.ademir(), horario("ida", "12:35"))), 422, "ida.dias", "Marque pelo menos um dia.");

		// Contrato sem turnos: a ficha não oferece nenhum, e um turno de outro contrato é recusado.
		UUID semTurnos = UUID.randomUUID();
		sql(e.id(), """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-2026-099', date '2026-01-01', date '2099-12-31', 'segunda a sexta', 10,
				    'por_viagem')""", semTurnos, e.id(), e.cliente());
		String outra = json(enviar(trafego, post("/api/linhas"), novaLinha(semTurnos, "404", hoje().toString())), "$.id");
		assertThat(JsonPath.<List<Object>>read(ler(trafego, "/api/linhas/" + outra), "$.turnosDoContrato")).isEmpty();
		assertRecusa(enviar(trafego, put("/api/linhas/" + outra + "/turnos/" + e.turnoA()),
				turno(0, null, null, horario("ida", "07:10", 1))), 422, "turno", "Escolha um turno do contrato.");
	}

	@Test
	void ca8_turnoComPassageirosNaoSai_eOSemPassageirosSaiComOsHorariosNoHistorico() throws Exception {
		Empresa e = empresa();
		ClienteDaApi diretor = entrarComo(e.id(), "diretor");
		assertRecusa(enviar(diretor, post("/api/linhas/" + e.linha() + "/turnos/" + e.turnoA() + "/remover"),
				"{\"versao\": 0}"), 422, "turno",
				"O turno A desta linha tem 2 passageiros. Ele só sai da linha quando não houver passageiros nele.");
		assertThat(enviar(diretor, post("/api/linhas/" + e.linha() + "/turnos/" + e.turnoB() + "/remover"),
				"{\"versao\": 0}").getStatus()).isEqualTo(200);
		String ficha = ler(diretor, "/api/linhas/" + e.linha());
		assertThat(JsonPath.<List<String>>read(ficha, "$.escalaPadrao[*].turno")).containsExactly("A");
		assertThat(contar(e.id(), "select count(*) from movia.linha_horario where turno_id = '" + e.turnoB() + "'"))
			.isZero();
		String historico = ler(diretor, "/api/linhas/" + e.linha() + "/historico");
		assertThat((String) JsonPath.read(historico, "$.itens[0].alteracoes[0].campo")).isEqualTo("Turno removido");
		assertThat((String) JsonPath.read(historico, "$.itens[0].alteracoes[0].antes"))
			.isEqualTo("B (ida 12:35, todos os dias; volta 22:05, todos os dias)");
	}

	// --- CA-9: o molde do dia, nas empresas do teste (os números da massa ficam em LinhasComOSeedTest) ---

	@Test
	void ca9_moldeDoDia_respeitaAsDiasAVigenciaEADesativacaoComAUltimaViagem() throws Exception {
		Empresa e = empresa();
		LocalDate hoje = hoje();
		ClienteDaApi diretor = entrarComo(e.id(), "diretor");
		assertThat(molde(e.id(), hoje)).hasSize(4);
		LinhasDaEmpresa.ViagemDoMolde ida = molde(e.id(), hoje).getFirst();
		assertThat(ida.linha()).isEqualTo("101");
		assertThat(ida.turno()).isEqualTo("A");
		assertThat(ida.sentido()).isEqualTo("ida");
		assertThat(ida.saidaPrevista()).isEqualTo(hoje.atTime(4, 35));
		assertThat(ida.chegadaPrevista()).isEqualTo(hoje.atTime(5, 50));
		assertThat(ida.veiculo()).isEqualTo("1001");
		assertThat(ida.motorista()).isEqualTo("Ademir Pereira");
		assertThat(ida.kmPrevisto()).isEqualByComparingTo("62");

		// A volta das 22:05 do turno B com 3 h chega no dia seguinte.
		sql(e.id(), "update movia.linha set duracao_min = 180 where id = ?", e.linha());
		assertThat(molde(e.id(), hoje).stream().filter(v -> v.saidaPrevista().getHour() == 22).findFirst().orElseThrow()
			.chegadaPrevista()).isEqualTo(hoje.plusDays(1).atTime(1, 5));

		// Desativada com a última viagem em D+2: entra no molde de D+2 e não no de D+3.
		assertThat(enviar(diretor, post("/api/linhas/" + e.linha() + "/desativar"), """
				{"versao": 0, "motivo": "Cliente encerrou a rota", "ultimaViagemEm": "%s"}""".formatted(hoje.plusDays(2)))
			.getStatus()).isEqualTo(200);
		assertThat(molde(e.id(), hoje.plusDays(2))).hasSize(4);
		assertThat(molde(e.id(), hoje.plusDays(3))).isEmpty();

		// "Vale de" no futuro: não entra antes.
		String id = json(enviar(diretor, post("/api/linhas"), novaLinha(e.contrato(), "403", hoje.plusDays(9).toString())),
				"$.id");
		enviar(diretor, put("/api/linhas/" + id + "/turnos/" + e.turnoA()),
				turno(0, null, null, horario("ida", "07:10", 1, 2, 3, 4, 5, 6, 7)));
		assertThat(molde(e.id(), hoje.plusDays(8))).isEmpty();
		assertThat(molde(e.id(), hoje.plusDays(9))).extracting(LinhasDaEmpresa.ViagemDoMolde::linha).containsExactly("403");
		assertThat(molde(e.id(), hoje.plusDays(9)).getFirst().veiculoId()).isNull();
	}

	// --- CA-10: desativar e reativar ---

	@Test
	void ca10_desativaComMotivoEData_naoEditaMais_asMarcadasContinuam_eReativa() throws Exception {
		Empresa e = empresa();
		ClienteDaApi diretor = entrarComo(e.id(), "diretor");
		String url = "/api/linhas/" + e.linha();
		assertThat((Integer) JsonPath.read(ler(diretor, url + "/programadas-depois?dia=" + hoje()), "$.marcadas"))
			.isEqualTo(3);
		assertThat((Integer) JsonPath.read(ler(diretor, url + "/programadas-depois?dia=" + hoje().plusDays(2)), "$.marcadas"))
			.isEqualTo(1);
		assertRecusa(enviar(diretor, post(url + "/desativar"), "{\"versao\": 0}"), 422, "motivo", "Informe o motivo.");
		assertRecusa(enviar(diretor, post(url + "/desativar"), "{\"versao\": 0, \"motivo\": \"ab\"}"), 422, "motivo",
				"Informe o motivo.");
		assertRecusa(enviar(diretor, post(url + "/desativar"), """
				{"versao": 0, "motivo": "Cliente encerrou", "ultimaViagemEm": "%s"}""".formatted(hoje().minusDays(1))), 422,
				"ultimaViagemEm", "A última viagem não pode ser antes de hoje.");

		MockHttpServletResponse r = enviar(diretor, post(url + "/desativar"),
				"{\"versao\": 0, \"motivo\": \"Cliente encerrou a rota de Itabirito\"}");
		assertThat(r.getStatus()).isEqualTo(200);
		String ficha = ler(diretor, url);
		assertThat((Boolean) JsonPath.read(ficha, "$.ativa")).isFalse();
		assertThat((String) JsonPath.read(ficha, "$.motivoDesativacao")).isEqualTo("Cliente encerrou a rota de Itabirito");
		assertThat((String) JsonPath.read(ficha, "$.ultimaViagemEm")).isEqualTo(hoje().toString());
		assertThat((String) JsonPath.read(ler(diretor, "/api/linhas"), "$[0].situacao")).isEqualTo("desativada");

		assertRecusa(enviar(diretor, put(url), editarLinha(1, "Novo nome")), 409, null, EdicaoDeLinhas.DESATIVADA);
		assertRecusa(enviar(diretor, put(url + "/pontos"), versao(1, pontos())), 409, null, EdicaoDeLinhas.DESATIVADA);
		assertRecusa(enviar(diretor, put(url + "/turnos/" + e.turnoB()), turno(1, null, null)), 409, null,
				EdicaoDeLinhas.DESATIVADA);
		assertThat(contar(e.id(), "select count(*) from movia.viagem where status = 'programada'")).isEqualTo(3);

		// Na escolha de linha de "Nova viagem" (018d), a 101 vem marcada como desativada.
		String opcoesDaViagem = ler(diretor, "/api/viagens/opcoes-da-nova");
		assertThat(JsonPath.<List<Boolean>>read(opcoesDaViagem, "$[*].linhas[?(@.codigo == '101')].ativa"))
			.containsExactly(false);

		String historico = ler(diretor, url + "/historico");
		assertThat((String) JsonPath.read(historico, "$.itens[0].operacao")).isEqualTo("desativacao");
		assertThat((String) JsonPath.read(historico, "$.itens[0].motivo")).isEqualTo("Cliente encerrou a rota de Itabirito");
		assertThat(JsonPath.<List<String>>read(historico, "$.itens[0].alteracoes[?(@.campo == 'Última viagem em')].depois"))
			.containsExactly(DATA.format(hoje()));

		assertThat(enviar(diretor, post(url + "/reativar"), "{\"versao\": 1}").getStatus()).isEqualTo(200);
		ficha = ler(diretor, url);
		assertThat((Boolean) JsonPath.read(ficha, "$.ativa")).isTrue();
		assertThat((Object) JsonPath.read(ficha, "$.motivoDesativacao")).isNull();
		assertThat((String) JsonPath.read(ler(diretor, url + "/historico"), "$.itens[0].operacao")).isEqualTo("reativacao");
		assertThat(enviar(diretor, put(url), editarLinha(2, "Novo nome")).getStatus()).isEqualTo(200);
	}

	// --- CA-11: edição simultânea ---

	@Test
	void ca11_quemSalvaDepoisAPartirDaTelaAntigaRecebe409ENadaEGravado() throws Exception {
		Empresa e = empresa();
		ClienteDaApi trafego = entrarComo(e.id(), "trafego");
		ClienteDaApi diretor = entrarComo(e.id(), "diretor");
		assertThat(enviar(trafego, put("/api/linhas/" + e.linha()), editarLinha(0, "Nome do tráfego")).getStatus())
			.isEqualTo(200);
		assertRecusa(enviar(diretor, put("/api/linhas/" + e.linha() + "/turnos/" + e.turnoB()),
				turno(0, e.onibus1009(), e.cicero(), horario("ida", "12:35", 1))), 409, null,
				"Esta linha foi alterada por outra pessoa. Recarregue para ver a versão atual.");
		assertRecusa(enviar(diretor, put("/api/linhas/" + e.linha()), editarLinha(0, "Nome do diretor")), 409, null,
				EdicaoDeLinhas.ALTERADA_POR_OUTRA_PESSOA);
		String ficha = ler(diretor, "/api/linhas/" + e.linha());
		assertThat((String) JsonPath.read(ficha, "$.nome")).isEqualTo("Nome do tráfego");
		assertThat(JsonPath.<List<String>>read(ficha, "$.escalaPadrao[?(@.turno == 'B')].veiculo")).containsExactly("1001");
		assertThat((Integer) JsonPath.read(ficha, "$.versao")).isEqualTo(1);
	}

	// --- CA-12: perfis ---

	@Test
	void ca12_administrativoSoVe_osOutrosPerfisNemVeem_eOAdminDoSistemaCria() throws Exception {
		Empresa e = empresa();
		ClienteDaApi administrativo = entrarComo(e.id(), "administrativo");
		assertThat(chamar(administrativo, get("/api/linhas/" + e.linha())).getStatus()).isEqualTo(200);
		for (MockHttpServletRequestBuilder gravacao : gravacoes(e)) {
			assertThat(chamarComCorpo(administrativo, gravacao).getStatus()).as("administrativo").isEqualTo(403);
		}
		for (String perfil : List.of("manutencao", "motorista", "cliente")) {
			ClienteDaApi api = entrarComo(e.id(), perfil);
			assertThat(chamar(api, get("/api/linhas/" + e.linha())).getStatus()).as(perfil).isEqualTo(403);
			assertThat(chamar(api, get("/api/linhas/" + e.linha() + "/historico")).getStatus()).as(perfil).isEqualTo(403);
			for (MockHttpServletRequestBuilder gravacao : gravacoes(e)) {
				assertThat(chamarComCorpo(api, gravacao).getStatus()).as(perfil).isEqualTo(403);
			}
		}
		assertThat(contar(e.id(), "select count(*) from movia.linha")).isEqualTo(1);

		String email = "equipe." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID equipe = BancoComoDono.criarUsuario("Equipe Movia", email, SENHA, true);
		BancoComoDono.marcarAdminDoSistema(equipe, true);
		ClienteDaApi admin = new ClienteDaApi(mvc);
		admin.entrar(email, SENHA, false);
		assertThat(admin.escolher(e.id()).getStatus()).isEqualTo(200);
		String id = json(enviar(admin, post("/api/linhas"), novaLinha(e.contrato(), "403", hoje().toString())), "$.id");
		assertThat((String) JsonPath.read(ler(admin, "/api/linhas/" + id + "/historico"), "$.itens[0].autorNome"))
			.isEqualTo("Equipe Movia");
	}

	List<MockHttpServletRequestBuilder> gravacoes(Empresa e) {
		String l = "/api/linhas/" + e.linha();
		return new ArrayList<>(List.of(post("/api/linhas").content(novaLinha(e.contrato(), "403", hoje().toString())),
				put(l).content(editarLinha(0, "X")), put(l + "/pontos").content(versao(0, pontos())),
				put(l + "/turnos/" + e.turnoB()).content(turno(0, null, null)),
				post(l + "/turnos/" + e.turnoB() + "/remover").content("{\"versao\": 0}"),
				post(l + "/desativar").content("{\"versao\": 0, \"motivo\": \"Motivo\"}"),
				post(l + "/reativar").content("{\"versao\": 0}"), get("/api/linhas/opcoes"), get(l + "/programadas-depois")));
	}

	// --- CA-13: isolamento ---

	@Test
	void ca13_usuarioDeBNaoMexeNaLinhaDeA_naoUsaCadastrosDeA_eSoVeOMoldeDeB() throws Exception {
		Empresa a = empresa();
		Empresa b = empresa();
		ClienteDaApi diretorB = entrarComo(b.id(), "diretor");
		String l = "/api/linhas/" + a.linha();
		assertThat(enviar(diretorB, put(l), editarLinha(0, "Invasão")).getStatus()).isEqualTo(404);
		assertThat(enviar(diretorB, put(l + "/pontos"), versao(0, pontos())).getStatus()).isEqualTo(404);
		assertThat(enviar(diretorB, put(l + "/turnos/" + a.turnoB()), turno(0, null, null)).getStatus()).isEqualTo(404);
		assertThat(enviar(diretorB, post(l + "/turnos/" + a.turnoB() + "/remover"), "{\"versao\": 0}").getStatus())
			.isEqualTo(404);
		assertThat(enviar(diretorB, post(l + "/desativar"), "{\"versao\": 0, \"motivo\": \"Invasão\"}").getStatus())
			.isEqualTo(404);
		assertThat(enviar(diretorB, post(l + "/reativar"), "{\"versao\": 0}").getStatus()).isEqualTo(404);
		assertThat(chamar(diretorB, get(l + "/historico")).getStatus()).isEqualTo(404);
		assertThat(texto(a.id(), "select nome || versao || ativa from movia.linha"))
			.isEqualTo("Contagem (Eldorado) → Mina Pedra Alta0true");

		assertRecusa(enviar(diretorB, post("/api/linhas"), novaLinha(a.contrato(), "403", hoje().toString())), 422,
				"contrato", "Escolha um contrato vigente ou a iniciar.");
		assertRecusa(enviar(diretorB, put("/api/linhas/" + b.linha() + "/turnos/" + b.turnoB()),
				turno(0, a.onibus1009(), null, horario("ida", "12:35", 1))), 422, "veiculo", "Escolha um ônibus ativo.");
		assertRecusa(enviar(diretorB, put("/api/linhas/" + b.linha() + "/turnos/" + b.turnoB()),
				turno(0, null, a.cicero(), horario("ida", "12:35", 1))), 422, "motorista", "Escolha um motorista ativo.");
		assertRecusa(enviar(diretorB, put("/api/linhas/" + b.linha() + "/turnos/" + a.turnoB()),
				turno(0, null, null, horario("ida", "12:35", 1))), 422, "turno", "Escolha um turno do contrato.");
		assertThat(contar(b.id(), "select count(*) from movia.linha")).isEqualTo(1);
		assertThat(contar(b.id(), "select versao from movia.linha")).isZero();

		assertThat(molde(b.id(), hoje())).extracting(LinhasDaEmpresa.ViagemDoMolde::linhaId).containsOnly(b.linha());
	}

	// --- apoio ---

	static LocalDate hoje() {
		return LocalDate.now(FUSO);
	}

	List<LinhasDaEmpresa.ViagemDoMolde> molde(UUID empresa, LocalDate dia) {
		return EmpresaContexto.executarComo(empresa, () -> linhas.moldeDoDia(dia));
	}

	static String novaLinha(UUID contrato, String codigo, String valeDe) {
		return """
				{"contratoId": "%s", "codigo": "%s", "nome": "Betim (Centro) → CD Atlas", "kmPorViagem": 38.5,
				 "duracaoMin": 50, "valeDe": "%s"}""".formatted(contrato, codigo, valeDe);
	}

	static String editarLinha(int versao, String nome) {
		return """
				{"versao": %d, "codigo": "101", "nome": "%s", "kmPorViagem": 62, "duracaoMin": 75,
				 "valeDe": "2024-03-01"}""".formatted(versao, nome);
	}

	static String ponto(UUID id, String nome, int minutos) {
		return """
				{"id": %s, "nome": "%s", "minutosAntesDaChegada": %d}""".formatted(id == null ? "null" : "\"" + id + "\"",
				nome, minutos);
	}

	static String pontos(String... pontos) {
		return "[" + String.join(", ", pontos) + "]";
	}

	static String versao(int versao, String pontos) {
		return "{\"versao\": " + versao + ", \"pontos\": " + pontos + "}";
	}

	static String horario(String sentido, String saida, int... dias) {
		return "{\"sentido\": \"" + sentido + "\", \"saida\": \"" + saida + "\", \"dias\": "
				+ java.util.Arrays.toString(dias) + "}";
	}

	static String turno(int versao, UUID veiculo, UUID motorista, String... horarios) {
		return "{\"versao\": " + versao + ", \"veiculoId\": " + (veiculo == null ? "null" : "\"" + veiculo + "\"")
				+ ", \"motoristaId\": " + (motorista == null ? "null" : "\"" + motorista + "\"") + ", \"horarios\": ["
				+ String.join(", ", horarios) + "]}";
	}

	ClienteDaApi entrarComo(UUID empresa, String perfil) throws Exception {
		String email = perfil + "." + UUID.randomUUID().toString().substring(0, 8) + "@exemplo.com.br";
		UUID usuario = BancoComoDono.criarUsuario("Usuário " + perfil, email, SENHA, true);
		BancoComoDono.vincular(empresa, usuario, perfil, true);
		ClienteDaApi api = new ClienteDaApi(mvc);
		api.entrar(email, SENHA, false);
		return api;
	}

	MockHttpServletResponse chamar(ClienteDaApi api, MockHttpServletRequestBuilder req) throws Exception {
		return mvc.perform(api.comSessao(req).with(csrf())).andReturn().getResponse();
	}

	MockHttpServletResponse chamarComCorpo(ClienteDaApi api, MockHttpServletRequestBuilder req) throws Exception {
		return mvc.perform(api.comSessao(req).with(csrf()).contentType(MediaType.APPLICATION_JSON)).andReturn().getResponse();
	}

	MockHttpServletResponse enviar(ClienteDaApi api, MockHttpServletRequestBuilder req, String corpo) throws Exception {
		return chamarComCorpo(api, req.content(corpo));
	}

	String ler(ClienteDaApi api, String url) throws Exception {
		MockHttpServletResponse r = chamar(api, get(url));
		assertThat(r.getStatus()).as(url).isEqualTo(200);
		return texto(r);
	}

	static String texto(MockHttpServletResponse r) throws Exception {
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	static String json(MockHttpServletResponse r, String caminho) throws Exception {
		Object v = JsonPath.read(texto(r), caminho);
		return v == null ? null : v.toString();
	}

	static void assertRecusa(MockHttpServletResponse r, int status, String campo, String titulo) throws Exception {
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(status);
		assertThat(json(r, "$.title")).isEqualTo(titulo);
		if (campo != null) {
			assertThat(json(r, "$.campo")).isEqualTo(campo);
		}
	}

	static void sql(UUID empresa, String sql, Object... valores) {
		DocumentosDeTeste.executarNoContexto(empresa, sql, valores);
	}

	static int contar(UUID empresa, String sql) throws SQLException {
		return Integer.parseInt(texto(empresa, sql));
	}

	static String texto(UUID empresa, String sql) throws SQLException {
		try (Connection c = BancoComoDono.conectar()) {
			c.setAutoCommit(false);
			try (PreparedStatement contexto = c.prepareStatement("select set_config('app.empresa_id', ?, true)");
					PreparedStatement st = c.prepareStatement(sql)) {
				contexto.setString(1, empresa.toString());
				contexto.execute();
				try (ResultSet rs = st.executeQuery()) {
					rs.next();
					return rs.getString(1);
				}
			}
			finally {
				c.rollback();
			}
		}
	}

	// --- 051b: só o cargo Motorista é motorista padrão, e quem está na escala não deixa de ser Motorista ---

	/** Rui Teixeira, mecânico (051a): no cadastro, mas sem o cargo Motorista. */
	static UUID mecanico(UUID empresa) {
		UUID rui = UUID.randomUUID();
		sql(empresa, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cargo_id)
				values (?, ?, 'Rui Teixeira', '52998224725', '31987654321',
				        (select id from movia.cargo where padrao = 'mecanico'))""", rui, empresa);
		return rui;
	}

	@Test
	void ca2_051b_oMecanicoNaoAparecePara_motoristaPadrao_ePelaApiERecusado() throws Exception {
		Empresa e = empresa();
		UUID rui = mecanico(e.id());
		ClienteDaApi trafego = entrarComo(e.id(), "trafego");
		String opcoes = ler(trafego, "/api/linhas/opcoes");
		assertThat(JsonPath.<List<String>>read(opcoes, "$.motoristas[*].rotulo")).contains("Cícero Valadares")
			.doesNotContain("Rui Teixeira");
		assertRecusa(enviar(trafego, put("/api/linhas/" + e.linha() + "/turnos/" + e.turnoB()),
				turno(0, null, rui, horario("ida", "12:35", 1))), 422, "motorista", "Escolha um motorista.");
		assertThat(contar(e.id(), "select count(*) from movia.escala_padrao where motorista_id = '" + rui + "'"))
			.isZero();
	}

	/** Muda o cargo pela edição do cadastro, como o painel do operador (051a). */
	MockHttpServletResponse mudarCargo(ClienteDaApi admin, UUID empresa, UUID motorista, String nome, String padrao)
			throws Exception {
		String cargo = texto(empresa, "select id from movia.cargo where padrao = '" + padrao + "'");
		int versao = contar(empresa, "select versao from movia.motorista where id = '" + motorista + "'");
		return enviar(admin, put("/api/motoristas/" + motorista), """
				{"versao": %d, "nome": "%s", "telefone": "31900001001", "cnhCategoria": "D", "cargoId": "%s"}"""
			.formatted(versao, nome, cargo));
	}

	/** A recusa do cadastro de operadores: a mensagem no título e no campo Cargo do painel. */
	static void assertRecusaDoCargo(MockHttpServletResponse r, String mensagem) throws Exception {
		assertThat(r.getStatus()).isEqualTo(422);
		assertThat(JsonPath.<String>read(texto(r), "$.title")).isEqualTo(mensagem);
		assertThat(JsonPath.<String>read(texto(r), "$.erros.cargoId")).isEqualTo(mensagem);
	}

	@Test
	void ca7_051b_oAdemirNaEscalaNaoDeixaDeSerMotorista_nemComoMotoristaPadrao() throws Exception {
		Empresa e = empresa();
		ClienteDaApi marcela = entrarComo(e.id(), "administrador");

		MockHttpServletResponse r = mudarCargo(marcela, e.id(), e.ademir(), "Ademir Pereira", "mecanico");
		assertRecusaDoCargo(r,
				"Ademir Pereira está em 3 viagens a partir de hoje. Tire-o dessas viagens antes de mudar o cargo.");

		// Sem as viagens, vale o motorista padrão: os 4 horários dos turnos A e B da 101.
		sql(e.id(), "update movia.viagem set motorista_id = null where motorista_id = ?", e.ademir());
		assertRecusaDoCargo(mudarCargo(marcela, e.id(), e.ademir(), "Ademir Pereira", "mecanico"),
				"Ademir Pereira é o motorista padrão de 4 horários de linha. Troque nas linhas antes de mudar o cargo.");
		assertThat(texto(e.id(), "select c.padrao from movia.motorista m join movia.cargo c on c.id = m.cargo_id"
				+ " where m.id = '" + e.ademir() + "'")).isEqualTo("motorista");

		// Linha desativada não conta (só horário de linha vigente).
		sql(e.id(), """
				update movia.linha set ativa = false, desativada_em = now(), desativada_por = 'Teste',
				       motivo_desativacao = 'Teste', ultima_viagem_em = current_date""");
		assertThat(mudarCargo(marcela, e.id(), e.ademir(), "Ademir Pereira", "mecanico").getStatus()).isEqualTo(200);
	}

	@Test
	void ca8_051b_semEscalaFutura_oCargoMuda_eAViagemConcluidaContinuaComONome() throws Exception {
		Empresa e = empresa();
		ClienteDaApi marcela = entrarComo(e.id(), "administrador");
		LocalDate semanaPassada = hoje().minusDays(7);
		UUID concluida = UUID.randomUUID();
		sql(e.id(), """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, chegada_prevista, veiculo_id, motorista_id, passageiros_previstos)
				values (?, ?, ?, 7, ?, ?, ?, 'ida', 'concluida', (?::date + time '04:35') at time zone 'America/Sao_Paulo',
				    (?::date + time '05:50') at time zone 'America/Sao_Paulo', ?, ?, 30)""", concluida, e.id(),
				semanaPassada, e.contrato(), e.linha(), e.turnoA(), semanaPassada, semanaPassada, e.onibus1001(),
				e.cicero());

		MockHttpServletResponse r = mudarCargo(marcela, e.id(), e.cicero(), "Cícero Valadares", "mecanico");
		assertThat(r.getStatus()).as(texto(r)).isEqualTo(200);
		assertThat(JsonPath.<String>read(texto(r), "$.motorista.cargo.nome")).isEqualTo("Mecânico");

		String viagem = ler(marcela, "/api/viagens/" + concluida);
		assertThat(viagem).contains("Cícero Valadares");
		assertThat(JsonPath.<List<String>>read(ler(marcela, "/api/linhas/opcoes"), "$.motoristas[*].rotulo"))
			.doesNotContain("Cícero Valadares");
	}

}
