package br.com.movia.inicio.internal;

import static org.assertj.core.api.Assertions.assertThat;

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

/**
 * Isolamento do Início (019a CA-6; 031 CA-12 e CA-13; 031b CA-4): a empresa A tem um ônibus parado por
 * documento, um motorista que não pode dirigir, uma viagem concluída hoje com atraso, uma ocorrência e uma OS de
 * hoje e um motorista livre; um usuário de B chama {@code GET /api/inicio} e não vê nenhum número, resumo,
 * prefixo, nome ou linha do diário de A. O isolamento vem do banco (RLS), com o contexto da sessão. O motorista
 * (perfil) recebe 403.
 */
@AutoConfigureMockMvc
class InicioIsolamentoTest extends TesteIntegrado {

	static final String SENHA = "Senha-de-teste-1";
	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	@Autowired
	MockMvc mvc;

	@Test
	void ca13_usuarioDeBNaoVeNadaDeA_eOsNumerosDeBNaoContamA() throws Exception {
		UUID a = BancoComoDono.criarEmpresa("Viação Alfa Isolada", true);
		UUID b = BancoComoDono.criarEmpresa("Viação Beta Isolada", true);
		DocumentosDeTeste.criarCatalogo(a);
		DocumentosDeTeste.criarCatalogo(b);
		// 017b: a conferência de prazos de hoje concluída nas duas, para o diretor não ver "Sistema · prazos".
		for (UUID empresa : List.of(a, b)) {
			DocumentosDeTeste.executarNoContexto(empresa, """
					insert into movia.conferencia_de_prazos (id, empresa_id, dia, iniciada_em, terminada_em, inicio,
					    resultado)
					values (gen_random_uuid(), ?, (now() at time zone 'America/Sao_Paulo')::date, now(), now(), 'agendada',
					        'concluida')""", empresa);
		}
		LocalDate vencida = LocalDate.now(FUSO).minusDays(10);

		UUID onibus = UUID.randomUUID();
		UUID outro = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(a, """
				insert into movia.veiculo (id, empresa_id, prefixo, placa, tipo, modelo, carroceria, ano, lugares,
				                           km_atual, ar_condicionado, acessibilidade)
				values (?, ?, '9701', 'ISO9A01', 'onibus', 'Modelo Alfa', null, 2020, 44, 1000, true, false),
				       (?, ?, '9702', 'ISO9A02', 'onibus', 'Modelo Alfa', null, 2020, 44, 1000, true, false)""",
				onibus, a, outro, a);
		documento(a, "veiculo", onibus, "Licença de fretamento", vencida);
		UUID motorista = UUID.randomUUID();
		UUID livre = UUID.randomUUID();
		DocumentosDeTeste.executarNoContexto(a, """
				insert into movia.motorista (id, empresa_id, nome, cpf, telefone, cnh_numero, cnh_categoria, admissao)
				values (?, ?, 'Valdir Exclusivo da Alfa', '00197228348', '31900009701', '00000018065', 'D', '2015-01-01'),
				       (?, ?, 'Laura Livre da Alfa', '00000000191', '31900009702', '00000000001', 'D', '2015-01-01')""",
				motorista, a, livre, a);
		documento(a, "motorista", motorista, "Exame toxicológico", vencida);
		viagemConcluidaComAtraso(a, outro, livre);
		ocorrenciaEOsDeHoje(a, outro);

		UUID diretorA = BancoComoDono.criarUsuario("Diretor A", "diretor.a.031@exemplo.com.br", SENHA, true);
		BancoComoDono.vincular(a, diretorA, "diretor", true);
		UUID diretorB = BancoComoDono.criarUsuario("Diretor B", "diretor.b.031@exemplo.com.br", SENHA, true);
		BancoComoDono.vincular(b, diretorB, "diretor", true);

		// Na A, os dados existem e aparecem.
		String deA = corpo(inicio("diretor.a.031@exemplo.com.br"));
		assertThat(deA).contains("9701", "Valdir Exclusivo da Alfa");
		assertThat(JsonPath.<List<String>>read(deA, "$.cartoes[0].itens[*].resumo"))
			.containsExactlyInAnyOrder("9701 parado por documento", "Valdir Exclusivo da Alfa não pode dirigir");
		assertThat(JsonPath.<List<String>>read(deA, "$.cartoes[*].blocos[?(@.chave == 'viagens')].principal.rotulo"))
			.containsExactly("de 1 feita");
		assertThat(JsonPath.<List<String>>read(deA, "$.cartoes[*].blocos[?(@.chave == 'viagens')].detalhes[1].rotulo"))
			.containsExactly("chegou atrasada");
		assertThat(JsonPath.<List<Integer>>read(deA, "$.cartoes[*].blocos[?(@.chave == 'reserva')].principal.valor"))
			.containsExactly(1);
		assertThat(JsonPath.<List<Integer>>read(deA, "$.cartoes[*].blocos[?(@.chave == 'parados')].principal.valor"))
			.containsExactly(1);
		// 031b CA-4: o diário de A tem a viagem atrasada, a OS e a ocorrência de hoje.
		assertThat(JsonPath.<List<String>>read(deA, "$.cartoes[*].blocos[?(@.chave == 'diario')].diario[*].destaque"))
			.containsExactly("Linha 901", "Conserto do 9702", "Passageiro");

		// Na B, nada da A: números zerados, sem notificações e sem nomes nem prefixos.
		String deB = corpo(inicio("diretor.b.031@exemplo.com.br"));
		assertThat(deB).doesNotContain("9701", "9702", "Valdir", "Laura", "Alfa", a.toString(), onibus.toString(),
				motorista.toString());
		assertThat(JsonPath.<List<Object>>read(deB, "$.cartoes[0].itens")).isEmpty();
		assertThat(JsonPath.<List<Integer>>read(deB, "$.cartoes[*].blocos[*].principal.valor")).containsOnly(0);
		assertThat(JsonPath.<List<Integer>>read(deB, "$.cartoes[*].blocos[*].principal.apoio.valor")).containsOnly(0);
		assertThat(JsonPath.<List<Integer>>read(deB, "$.cartoes[*].blocos[*].detalhes[*].valor")).containsOnly(0);
		assertThat(JsonPath.<String>read(deB, "$.empresa.nome")).isEqualTo("Viação Beta Isolada");
		assertThat(JsonPath.<List<Object>>read(deB, "$.cartoes[*].blocos[?(@.chave == 'diario')].diario[*]")).isEmpty();
		assertThat(deB).doesNotContain("Linha 901", "Passageiro", "Conserto");
	}

	@Test
	void ca12_motoristaRecebe403() throws Exception {
		UUID empresa = BancoComoDono.criarEmpresa("Viação do Motorista 031", true);
		UUID usuario = BancoComoDono.criarUsuario("Motorista 031", "motorista.031@exemplo.com.br", SENHA, true);
		BancoComoDono.vincular(empresa, usuario, "motorista", true);

		assertThat(inicio("motorista.031@exemplo.com.br").getStatus()).isEqualTo(403);
	}

	private MockHttpServletResponse inicio(String email) throws Exception {
		ClienteDaApi api = new ClienteDaApi(mvc);
		assertThat(api.entrar(email, SENHA, false).getStatus()).isEqualTo(200);
		return api.inicio();
	}

	private static String corpo(MockHttpServletResponse r) throws Exception {
		assertThat(r.getStatus()).isEqualTo(200);
		return r.getContentAsString(StandardCharsets.UTF_8);
	}

	/**
	 * Um contrato com tolerância de 10 min, uma linha e a viagem 007 de hoje, concluída com 41 min de atraso
	 * (chegada às 06:31, prevista às 05:50).
	 */
	private static void viagemConcluidaComAtraso(UUID empresa, UUID veiculo, UUID motorista) {
		UUID cliente = UUID.randomUUID();
		UUID contrato = UUID.randomUUID();
		UUID turno = UUID.randomUUID();
		UUID linha = UUID.randomUUID();
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa,
				"insert into movia.cliente (id, empresa_id, nome) values (?, ?, 'Cliente Exclusivo da Alfa')", cliente,
				empresa);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato (id, empresa_id, cliente_id, numero, vigencia_inicio, vigencia_fim, dias_operacao,
				    tolerancia_atraso_min, cobranca_modelo)
				values (?, ?, ?, 'CT-2031-001', date '2023-01-01', date '2099-12-31', 'todos os dias', 10,
				    'fixo_mensal_por_veiculo')""", contrato, empresa, cliente);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.contrato_turno (id, empresa_id, contrato_id, codigo, inicio, fim, ordem)
				values (?, ?, ?, '1º', time '00:00', time '23:59', 1)""", turno, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.linha (id, empresa_id, contrato_id, codigo, nome) values (?, ?, ?, '901', 'Alfa → Alfa')""",
				linha, empresa, contrato);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.viagem (id, empresa_id, data, numero, contrato_id, linha_id, turno_id, sentido, status,
				    saida_prevista, saida_real, chegada_prevista, chegada_real, veiculo_id, motorista_id,
				    passageiros_previstos, passageiros_embarcados, km_previsto, atraso_min)
				values (?, ?, ?, 7, ?, ?, ?, 'ida', 'concluida', (?::date + time '05:10') at time zone 'America/Sao_Paulo',
				    (?::date + time '05:10') at time zone 'America/Sao_Paulo',
				    (?::date + time '05:50') at time zone 'America/Sao_Paulo',
				    (?::date + time '06:31') at time zone 'America/Sao_Paulo', ?, ?, 36, 32, 22, 41)""",
				UUID.randomUUID(), empresa, hoje, contrato, linha, turno, hoje, hoje, hoje, hoje, veiculo, motorista);
	}

	/** Uma ocorrência de passageiro às 04:31 e uma OS corretiva aberta às 05:40, hoje (031b CA-4). */
	private static void ocorrenciaEOsDeHoje(UUID empresa, UUID veiculo) {
		LocalDate hoje = LocalDate.now(FUSO);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ocorrencia (id, empresa_id, numero, data_hora, tipo, gravidade, status, descricao,
				    registrada_por)
				values (?, ?, 'OC-9001', (?::date + time '04:31') at time zone 'America/Sao_Paulo', 'passageiro', 'baixa',
				    'aberta', 'Passageiro exclusivo da Alfa', 'tráfego')""", UUID.randomUUID(), empresa, hoje);
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.ordem_servico (id, empresa_id, numero, veiculo_id, tipo, status, origem, descricao,
				    oficina_tipo, abertura)
				values (?, ?, 9001, ?, 'corretiva', 'aberta', 'teste', 'Conserto exclusivo da Alfa', 'propria',
				    (?::date + time '05:40') at time zone 'America/Sao_Paulo')""", UUID.randomUUID(), empresa, veiculo,
				hoje);
	}

	private static void documento(UUID empresa, String donoTipo, UUID dono, String tipo, LocalDate validade) {
		DocumentosDeTeste.executarNoContexto(empresa, """
				insert into movia.documento (id, empresa_id, dono_tipo, dono_id, tipo_id, validade)
				values (?, ?, ?, ?, ?, ?)""", UUID.randomUUID(), empresa, donoTipo, dono,
				DocumentosDeTeste.idDoTipo(empresa, donoTipo, tipo), validade);
	}

}
