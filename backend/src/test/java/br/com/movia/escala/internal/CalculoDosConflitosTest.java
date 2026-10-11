package br.com.movia.escala.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.escala.VeiculosIndisponiveis.Motivo;
import br.com.movia.escala.internal.CalculoDosConflitos.Conflito;
import br.com.movia.escala.internal.CalculoDosConflitos.Tipo;
import br.com.movia.escala.internal.CalculoDosConflitos.Viagem;

/** As regras do cálculo dos conflitos (015a, RN-1 a RN-4), sem banco. */
class CalculoDosConflitosTest {

	static final UUID V1009 = UUID.randomUUID();
	static final UUID V1003 = UUID.randomUUID();
	static final UUID V1016 = UUID.randomUUID();
	static final UUID V1017 = UUID.randomUUID();
	static final UUID BRUNO = UUID.randomUUID();
	static final UUID ROGERIO = UUID.randomUUID();
	static final UUID PAULO = UUID.randomUUID();
	static final UUID HELIO = UUID.randomUUID();
	/** O "Na oficina" que a 024 liga pelo ponto de extensão. */
	static final Motivo NA_OFICINA = new Motivo("na_oficina", "Na oficina", "está na oficina", "está na oficina");

	static Viagem viagem(String numero, String saida, String chegada, String status, String tipo, UUID veiculo,
			String prefixo, String tipoDoVeiculo, UUID motorista, String nome) {
		return new Viagem(UUID.randomUUID(), numero, saida, chegada, status, tipo, veiculo, prefixo, tipoDoVeiculo,
				motorista, nome);
	}

	static Viagem onibus(String numero, String saida, String chegada, String status, UUID veiculo, String prefixo,
			UUID motorista, String nome) {
		return viagem(numero, saida, chegada, status, "regular", veiculo, prefixo, "onibus", motorista, nome);
	}

	@Test
	void ca3_veiculoNaOficina_umConflitoComAsTresViagensPelaSaida_cf1() {
		List<Viagem> viagens = List.of(onibus("051", "23:53", "00:33", "programada", V1009, "1009", BRUNO, "Bruno"),
				onibus("031", "14:10", "14:50", "programada", V1009, "1009", BRUNO, "Bruno"),
				onibus("034", "15:05", "15:45", "programada", V1009, "1009", UUID.randomUUID(), "Vinícius"),
				onibus("007", "05:10", "05:50", "concluida", V1009, "1009", UUID.randomUUID(), "Vinícius"));

		List<Conflito> conflitos = CalculoDosConflitos.calcular(viagens, Map.of(V1009, NA_OFICINA), Set.of());

		assertThat(conflitos).hasSize(1);
		assertThat(conflitos.getFirst().tipo()).isEqualTo(Tipo.VEICULO_INDISPONIVEL);
		assertThat(conflitos.getFirst().texto()).isEqualTo(
				"Ônibus 1009 está na oficina e continua escalado em 3 viagens: 031 (14:10), 034 (15:05) e 051 (23:53).");
		assertThat(conflitos.getFirst().viagens()).extracting(CalculoDosConflitos.Citada::numero)
			.containsExactly("031", "034", "051");
	}

	@Test
	void ca3_paradoPorDocumentoEmUmaViagem_eAVanNoFeminino() {
		Conflito onibus = CalculoDosConflitos
			.calcular(List.of(onibus("015", "07:05", "07:40", "programada", V1003, "1011", HELIO, "Hélio")),
					Map.of(V1003, ParadoPorDocumento.PARADO), Set.of())
			.getFirst();
		assertThat(onibus.texto())
			.isEqualTo("Ônibus 1011 está parado (documento vencido) e continua escalado em 1 viagem: 015 (07:05).");

		Conflito van = CalculoDosConflitos.calcular(
				List.of(viagem("037", "18:05", "18:30", "programada", "regular", V1016, "1016", "van", PAULO, "Paulo")),
				Map.of(V1016, ParadoPorDocumento.PARADO), Set.of())
			.getFirst();
		assertThat(van.texto())
			.isEqualTo("Van 1016 está parada (documento vencido) e continua escalada em 1 viagem: 037 (18:05).");
	}

	@Test
	void ca3_motoristaQueNaoPodeDirigir_aEmAndamentoMarcada_eAConcluidaFicaDeFora_cf2() {
		Viagem v012 = onibus("012", "06:05", "06:52", "em_andamento", V1003, "1003", ROGERIO, "Rogério Campos");
		Viagem v042 = onibus("042", "21:05", "21:50", "programada", V1003, "1003", ROGERIO, "Rogério Campos");

		Conflito cf2 = CalculoDosConflitos.calcular(List.of(v042, v012), Map.of(), Set.of(ROGERIO)).getFirst();
		assertThat(cf2.tipo()).isEqualTo(Tipo.MOTORISTA_NAO_PODE_DIRIGIR);
		assertThat(cf2.texto()).isEqualTo(
				"Rogério Campos não pode dirigir e está escalado em 2 viagens: 012 (06:05, em andamento) e 042 (21:05).");

		Viagem v012Concluida = onibus("012", "06:05", "06:52", "concluida", V1003, "1003", ROGERIO, "Rogério Campos");
		assertThat(CalculoDosConflitos.calcular(List.of(v012Concluida, v042), Map.of(), Set.of(ROGERIO))
			.getFirst()
			.texto()).isEqualTo("Rogério Campos não pode dirigir e está escalado em 1 viagem: 042 (21:05).");
	}

	@Test
	void rn1_canceladaENaoRealizadaNaoGeramConflito() {
		List<Viagem> viagens = List.of(onibus("031", "14:10", "14:50", "cancelada", V1009, "1009", BRUNO, "Bruno"),
				onibus("034", "15:05", "15:45", "nao_realizada", V1009, "1009", BRUNO, "Bruno"));
		assertThat(CalculoDosConflitos.calcular(viagens, Map.of(V1009, NA_OFICINA), Set.of(BRUNO))).isEmpty();
	}

	@Test
	void ca2_sobreposicaoDoMesmoMotoristaEDaMesmaVan_cf3() {
		Viagem v053 = viagem("053", "17:40", "18:20", "programada", "extra", V1016, "1016", "van", PAULO,
				"Paulo Barbosa");
		Viagem v037 = viagem("037", "18:05", "18:30", "programada", "regular", V1016, "1016", "van", PAULO,
				"Paulo Barbosa");

		List<Conflito> conflitos = CalculoDosConflitos.calcular(List.of(v037, v053), Map.of(), Set.of());

		assertThat(conflitos).hasSize(1);
		assertThat(conflitos.getFirst().tipo()).isEqualTo(Tipo.SOBREPOSICAO);
		assertThat(conflitos.getFirst().texto()).isEqualTo(
				"Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: 053 (extra, 17:40–18:20) e 037 (18:05–18:30).");
	}

	@Test
	void rn3_sobreposicaoComSoUmEmComumCitaSoEle() {
		Viagem a = onibus("010", "06:05", "07:00", "programada", V1017, "1017", HELIO, "Hélio Correia");
		Viagem mesmoMotorista = onibus("011", "06:30", "07:10", "programada", V1003, "1003", HELIO, "Hélio Correia");
		assertThat(CalculoDosConflitos.calcular(List.of(a, mesmoMotorista), Map.of(), Set.of()).getFirst().texto())
			.isEqualTo("Hélio Correia está em duas viagens ao mesmo tempo: 010 (06:05–07:00) e 011 (06:30–07:10).");

		Viagem mesmoOnibus = onibus("013", "06:50", "07:20", "programada", V1017, "1017", PAULO, "Paulo Barbosa");
		assertThat(CalculoDosConflitos.calcular(List.of(a, mesmoOnibus), Map.of(), Set.of()).getFirst().texto())
			.isEqualTo("O ônibus 1017 está em duas viagens ao mesmo tempo: 010 (06:05–07:00) e 013 (06:50–07:20).");
	}

	@Test
	void rn4_encostarNaoConta_eAChegadaDepoisDaMeiaNoiteConta() {
		Viagem ida = onibus("001", "06:00", "06:40", "programada", V1017, "1017", HELIO, "Hélio");
		Viagem encostada = onibus("002", "06:40", "07:20", "programada", V1017, "1017", HELIO, "Hélio");
		assertThat(CalculoDosConflitos.calcular(List.of(ida, encostada), Map.of(), Set.of())).isEmpty();

		Viagem noite = onibus("051", "23:53", "00:33", "programada", V1017, "1017", HELIO, "Hélio");
		Viagem madrugada = onibus("052", "00:10", "00:50", "programada", V1017, "1017", HELIO, "Hélio");
		assertThat(CalculoDosConflitos.calcular(List.of(noite, madrugada), Map.of(), Set.of())).hasSize(1);
	}

	@Test
	void conflitosSaemPelaSaidaDaPrimeiraViagem() {
		Viagem v012 = onibus("012", "06:05", "06:52", "em_andamento", V1003, "1003", ROGERIO, "Rogério Campos");
		Viagem v031 = onibus("031", "14:10", "14:50", "programada", V1009, "1009", BRUNO, "Bruno");
		Viagem v053 = viagem("053", "17:40", "18:20", "programada", "extra", V1016, "1016", "van", PAULO, "Paulo");
		Viagem v037 = viagem("037", "18:05", "18:30", "programada", "regular", V1016, "1016", "van", PAULO, "Paulo");

		List<Conflito> conflitos = CalculoDosConflitos.calcular(List.of(v053, v037, v031, v012),
				Map.of(V1009, NA_OFICINA), Set.of(ROGERIO));

		assertThat(conflitos).extracting(Conflito::tipo)
			.containsExactly(Tipo.MOTORISTA_NAO_PODE_DIRIGIR, Tipo.VEICULO_INDISPONIVEL, Tipo.SOBREPOSICAO);
	}

	@Test
	void polimentoDoInicio_destaquesEContinuacaoParaJuntarAoDocumento() {
		Viagem v012 = onibus("012", "06:05", "06:52", "em_andamento", V1003, "1003", ROGERIO, "Rogério Campos");
		Viagem v042 = onibus("042", "21:05", "21:50", "programada", V1003, "1003", ROGERIO, "Rogério Campos");
		Conflito motorista = CalculoDosConflitos.calcular(List.of(v012, v042), Map.of(), Set.of(ROGERIO)).getFirst();
		assertThat(motorista.destaques()).containsExactly("Rogério Campos", "2 viagens");
		assertThat(motorista.continuacao())
			.isEqualTo("Está escalado em 2 viagens: 012 (06:05, em andamento) e 042 (21:05).");
		assertThat(motorista.id()).isEqualTo("motorista-" + ROGERIO);

		Conflito van = CalculoDosConflitos.calcular(
				List.of(viagem("037", "18:05", "18:30", "programada", "regular", V1016, "1016", "van", PAULO, "Paulo")),
				Map.of(V1016, ParadoPorDocumento.PARADO), Set.of())
			.getFirst();
		assertThat(van.destaques()).containsExactly("1016", "1 viagem");
		assertThat(van.continuacao()).isEqualTo("Continua escalada em 1 viagem: 037 (18:05).");

		Viagem v053 = viagem("053", "17:40", "18:20", "programada", "extra", V1016, "1016", "van", PAULO,
				"Paulo Barbosa");
		Viagem v037 = viagem("037", "18:05", "18:30", "programada", "regular", V1016, "1016", "van", PAULO,
				"Paulo Barbosa");
		Conflito sobreposicao = CalculoDosConflitos.calcular(List.of(v037, v053), Map.of(), Set.of()).getFirst();
		assertThat(sobreposicao.destaques()).containsExactly("Paulo Barbosa", "1016");
		assertThat(sobreposicao.continuacao()).isNull();
	}

	@Test
	void ca10_016b_problemaAvisadoNoVeiculo_umConflitoComOTextoDoAviso() {
		UUID v1014 = UUID.randomUUID();
		Motivo naoRoda = new Motivo("na_oficina", "Não roda (pneu furado)", "não roda (pneu furado, avisado às 06:40)",
				"não roda (pneu furado, avisado às 06:40)");
		List<Viagem> viagens = List.of(
				viagem("045", "21:45", "22:30", "programada", "regular", v1014, "1014", "micro", PAULO, "Paulo"),
				viagem("019", "12:35", "13:10", "programada", "regular", v1014, "1014", "micro", PAULO, "Paulo"),
				viagem("025", "13:25", "14:00", "programada", "regular", v1014, "1014", "micro", HELIO, "Hélio"));

		List<Conflito> conflitos = CalculoDosConflitos.calcular(viagens, Map.of(v1014, naoRoda), Set.of());

		assertThat(conflitos).singleElement()
			.extracting(Conflito::texto)
			.isEqualTo("Micro 1014 não roda (pneu furado, avisado às 06:40) e continua escalado em 3 viagens: "
					+ "019 (12:35), 025 (13:25) e 045 (21:45).");
	}

	@Test
	void ca11_016b_motoristaQueFaltou_oTrechoDoAvisoNoLugarDeNaoPodeDirigir_eSemTrechoContinuaODocumento() {
		UUID thiago = UUID.randomUUID();
		List<Viagem> viagens = List.of(onibus("036", "18:05", "18:45", "programada", V1017, "1012", thiago, "Thiago Santos"),
				onibus("015", "07:05", "07:40", "programada", V1017, "1012", thiago, "Thiago Santos"),
				onibus("042", "21:05", "21:50", "programada", V1003, "1003", ROGERIO, "Rogério Campos"));

		List<Conflito> conflitos = CalculoDosConflitos.calcular(viagens, Map.of(), Set.of(thiago, ROGERIO), Map.of(),
				Map.of(thiago, "não vai dirigir (faltou, avisado às 06:40)"));

		assertThat(conflitos).extracting(Conflito::texto)
			.containsExactly(
					"Thiago Santos não vai dirigir (faltou, avisado às 06:40) e está escalado em 2 viagens: 015 (07:05) e 036 (18:05).",
					"Rogério Campos não pode dirigir e está escalado em 1 viagem: 042 (21:05).");
	}

	@Test
	void ca3_034_motoristaAusenteEscalado_soAsProgramadasNaOrdemDaSaida_eOAssuntoDoMotorista() {
		UUID thiago = UUID.randomUUID();
		List<Viagem> viagens = List.of(onibus("036", "18:05", "18:45", "programada", V1017, "1012", thiago, "Thiago Santos"),
				onibus("015", "07:05", "07:40", "programada", V1017, "1012", thiago, "Thiago Santos"),
				onibus("009", "05:30", "06:10", "concluida", V1017, "1012", thiago, "Thiago Santos"),
				onibus("011", "06:15", "06:50", "cancelada", V1017, "1012", thiago, "Thiago Santos"));

		List<Conflito> conflitos = CalculoDosConflitos.calcular(viagens, Map.of(), Set.of(), Map.of(), Map.of(),
				Map.of(thiago, "de folga"));

		assertThat(conflitos).singleElement().satisfies(c -> {
			assertThat(c.tipo()).isEqualTo(Tipo.MOTORISTA_AUSENTE);
			assertThat(c.id()).isEqualTo("motorista-" + thiago);
			assertThat(c.rotulo()).isEqualTo("Bloqueante · motorista ausente");
			assertThat(c.texto())
				.isEqualTo("Thiago Santos está de folga e está escalado em 2 viagens: 015 (07:05) e 036 (18:05).");
			assertThat(c.viagens()).extracting(CalculoDosConflitos.Citada::numero).containsExactly("015", "036");
			assertThat(c.destaques()).containsExactly("Thiago Santos", "2 viagens");
			assertThat(c.continuacao()).isEqualTo("Está escalado em 2 viagens: 015 (07:05) e 036 (18:05).");
		});
	}

	@Test
	void rn10_034_feriasEAfastamento_aEmAndamentoNaoEntra_eQuemNaoPodeDirigirFicaComUmConflitoSo() {
		UUID dirigindo = UUID.randomUUID();
		UUID emFerias = UUID.randomUUID();
		UUID afastado = UUID.randomUUID();
		List<Viagem> viagens = List.of(
				onibus("010", "06:05", "07:20", "em_andamento", V1003, "1001", dirigindo, "Ademir Pereira"),
				onibus("020", "13:20", "14:00", "programada", V1009, "1004", emFerias, "Bruno Carvalho"),
				onibus("042", "21:05", "21:50", "programada", V1016, "1003", ROGERIO, "Rogério Campos"),
				onibus("043", "21:20", "21:50", "programada", V1017, "1005", afastado, "Marcos Nogueira"));

		List<Conflito> conflitos = CalculoDosConflitos.calcular(viagens, Map.of(), Set.of(ROGERIO), Map.of(), Map.of(),
				Map.of(dirigindo, "de folga", emFerias, "de férias", ROGERIO, "de folga", afastado, "em afastamento"));

		assertThat(conflitos).extracting(Conflito::texto)
			.containsExactly("Bruno Carvalho está de férias e está escalado em 1 viagem: 020 (13:20).",
					"Rogério Campos não pode dirigir e está escalado em 1 viagem: 042 (21:05).",
					"Marcos Nogueira está em afastamento e está escalado em 1 viagem: 043 (21:20).");
	}

	@Test
	void rn6_031_resumoDeCadaConflitoParaOInicio() {
		// Veículo: pela causa do conflito, com a van no feminino.
		Viagem v031 = onibus("031", "14:10", "14:50", "programada", V1009, "1009", BRUNO, "Bruno");
		assertThat(CalculoDosConflitos.calcular(List.of(v031), Map.of(V1009, NaOficina.NA_OFICINA), Set.of())
			.getFirst()
			.resumo()).isEqualTo("1009 escalado e na oficina");
		Viagem v015 = onibus("015", "07:05", "07:40", "programada", V1003, "1011", HELIO, "Hélio");
		assertThat(CalculoDosConflitos.calcular(List.of(v015), Map.of(V1003, ParadoPorDocumento.PARADO), Set.of())
			.getFirst()
			.resumo()).isEqualTo("1011 escalado e parado por documento");
		Viagem van = viagem("037", "18:05", "18:30", "programada", "regular", V1016, "1016", "van", PAULO, "Paulo");
		assertThat(CalculoDosConflitos.calcular(List.of(van), Map.of(V1016, ParadoPorDocumento.PARADO), Set.of())
			.getFirst()
			.resumo()).isEqualTo("1016 escalada e parada por documento");
		Motivo naoRoda = new Motivo("na_oficina", "Não roda (pneu furado)", "não roda (pneu furado)",
				"não roda (pneu furado)", "sem rodar", "sem rodar");
		assertThat(CalculoDosConflitos.calcular(List.of(v031), Map.of(V1009, naoRoda), Set.of()).getFirst().resumo())
			.isEqualTo("1009 escalado e sem rodar");

		// Motorista: o documento, o aviso (016b) e a ausência (034).
		UUID thiago = UUID.randomUUID();
		UUID ana = UUID.randomUUID();
		List<Viagem> viagens = List.of(onibus("042", "21:05", "21:50", "programada", V1003, "1003", ROGERIO,
				"Rogério Campos"), onibus("015", "07:05", "07:40", "programada", V1017, "1012", thiago, "Thiago Santos"),
				onibus("020", "08:05", "08:40", "programada", V1009, "1009", ana, "Ana Lima"));
		List<Conflito> conflitos = CalculoDosConflitos.calcular(viagens, Map.of(), Set.of(ROGERIO, thiago), Map.of(),
				Map.of(thiago, "não vai dirigir (faltou, avisado às 06:40)"), Map.of(ana, "de folga"),
				Map.of(thiago, "faltou"));
		assertThat(conflitos).extracting(Conflito::resumo)
			.containsExactlyInAnyOrder("Rogério Campos escalado e não pode dirigir", "Thiago Santos escalado e faltou",
					"Ana Lima escalado e de folga");

		// Sobreposição: "viagem extra em conflito" quando uma é extra.
		Viagem v053 = viagem("053", "17:40", "18:20", "programada", "extra", V1016, "1016", "van", PAULO,
				"Paulo Barbosa");
		Viagem v037 = viagem("037", "18:05", "18:30", "programada", "regular", V1016, "1016", "van", PAULO,
				"Paulo Barbosa");
		assertThat(CalculoDosConflitos.calcular(List.of(v037, v053), Map.of(), Set.of()).getFirst().resumo())
			.isEqualTo("viagem extra em conflito");
		Viagem regular = viagem("053", "17:40", "18:20", "programada", "regular", V1016, "1016", "van", PAULO,
				"Paulo Barbosa");
		assertThat(CalculoDosConflitos.calcular(List.of(v037, regular), Map.of(), Set.of()).getFirst().resumo())
			.isEqualTo("viagens em conflito de horário");
	}

}
