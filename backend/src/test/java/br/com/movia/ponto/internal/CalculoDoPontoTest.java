package br.com.movia.ponto.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.ponto.RegrasDaJornada;
import br.com.movia.ponto.internal.CalculoDoPonto.Dia;
import br.com.movia.ponto.internal.CalculoDoPonto.Viagem;

/** Os cálculos do espelho (demanda 047a, RN-3, RN-4, RN-6 e RN-7), sem banco. */
class CalculoDoPontoTest {

	static final RegrasDaJornada.Regras PADRAO = RegrasDaJornada.PADRAO;
	static final int DESCANSO = 11 * 60;

	static Instant em(String quando) {
		return LocalDateTime.parse(quando).atZone(CalculoDoPonto.FUSO).toInstant();
	}

	static List<Instant> batidas(String... quando) {
		return Arrays.stream(quando).map(CalculoDoPontoTest::em).toList();
	}

	static Viagem viagem(String saida, String chegada) {
		return new Viagem(UUID.randomUUID(), "001", "302 A", em(saida), em(chegada));
	}

	static Dia dia(List<Dia> dias, int dia) {
		return dias.stream().filter(d -> d.data().getDayOfMonth() == dia).findFirst().orElseThrow();
	}

	static List<Dia> setembro(List<Instant> batidas, List<Viagem> viagens) {
		return CalculoDoPonto.espelho(LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 30), batidas, viagens, PADRAO,
				DESCANSO);
	}

	@Test
	void ca4_duplaPegada_doisPares_oIntervaloNaoConta() {
		List<Dia> dias = setembro(batidas("2026-09-01T04:50", "2026-09-01T07:55", "2026-09-01T17:05",
				"2026-09-01T20:40"), List.of(viagem("2026-09-01T05:10", "2026-09-01T06:31"),
						viagem("2026-09-01T18:05", "2026-09-01T19:40")));
		Dia d = dia(dias, 1);
		assertThat(d.pares()).hasSize(2);
		assertThat(d.trabalhado()).isEqualTo(3 * 60 + 5 + 3 * 60 + 35);
		assertThat(d.extraUtil()).isZero();
		assertThat(d.foraDoPonto()).isFalse();
		assertThat(d.viagens()).hasSize(2);
	}

	@Test
	void ca4_duplaPegadaComEsperaDeMaisDe11Horas_ficaNoMesmoDia() {
		List<Dia> dias = setembro(batidas("2026-09-01T04:55", "2026-09-01T06:41", "2026-09-01T17:50",
				"2026-09-01T19:50"), List.of());
		assertThat(dia(dias, 1).pares()).hasSize(2);
		assertThat(dia(dias, 1).trabalhado()).isEqualTo(106 + 120);
	}

	@Test
	void ca5_tresBatidas_incompleto_semTotal_eForaDaSoma() {
		Dia d = dia(setembro(batidas("2026-09-04T04:50", "2026-09-04T07:55", "2026-09-04T17:05"),
				List.of(viagem("2026-09-04T18:05", "2026-09-04T19:40"))), 4);
		assertThat(d.incompleto()).isTrue();
		assertThat(d.trabalhado()).isNull();
		assertThat(d.pares()).isEmpty();
		assertThat(d.foraDoPonto()).as("no dia incompleto não se confere").isFalse();
	}

	@Test
	void ca6_jornadaDas21As0530_ficaNoDiaEmQueComecou_comNoturnoReduzido() {
		List<Dia> dias = setembro(batidas("2026-09-05T21:00", "2026-09-06T05:30"), List.of());
		Dia sabado = dia(dias, 5);
		assertThat(sabado.trabalhado()).isEqualTo(8 * 60 + 30);
		// 22:00 às 05:00 = 7 h reais = 8 h reduzidas (52:30).
		assertThat(sabado.noturno()).isEqualTo(8 * 60);
		assertThat(sabado.extraUtil()).isEqualTo(30);
		assertThat(dia(dias, 6).comBatida()).isFalse();
	}

	@Test
	void ca6_jornadaNoturnaComIntervaloDepoisDaMeiaNoite_continuaNoMesmoDia() {
		List<Dia> dias = setembro(batidas("2026-09-10T21:10", "2026-09-10T23:40", "2026-09-11T00:40",
				"2026-09-11T05:20"), List.of());
		assertThat(dia(dias, 10).pares()).hasSize(2);
		assertThat(dia(dias, 11).comBatida()).isFalse();
	}

	@Test
	void rn6_extraNoDomingo_vaiPara100() {
		Dia domingo = dia(setembro(batidas("2026-09-20T06:00", "2026-09-20T16:00"), List.of()), 20);
		assertThat(domingo.extraDomingo()).isEqualTo(120);
		assertThat(domingo.extraUtil()).isZero();
	}

	@Test
	void rn3_descansoCurtoEntreDoisDias_naoJuntaOsDias() {
		List<Dia> dias = setembro(batidas("2026-09-16T17:05", "2026-09-16T20:40", "2026-09-17T06:30",
				"2026-09-17T10:00"), List.of());
		assertThat(dia(dias, 16).batidas()).hasSize(2);
		assertThat(dia(dias, 17).batidas()).hasSize(2);
	}

	@Test
	void rn7_viagemQueTerminaDepoisDaSaida_foraDoPonto() {
		Dia d = dia(setembro(batidas("2026-09-02T04:20", "2026-09-02T08:10"),
				List.of(viagem("2026-09-02T04:45", "2026-09-02T06:00"), viagem("2026-09-02T06:05", "2026-09-02T08:55"))),
				2);
		assertThat(d.foraDoPonto()).isTrue();
		assertThat(d.viagens()).extracting(CalculoDoPonto.ViagemNoDia::fora).containsExactly(false, true);
	}

	@Test
	void rn7_viagemSemNenhumaBatidaNoDia_foraDoPonto() {
		Dia d = dia(setembro(List.of(), List.of(viagem("2026-09-03T05:00", "2026-09-03T06:00"))), 3);
		assertThat(d.foraDoPonto()).isTrue();
		assertThat(d.trabalhado()).isNull();
	}

	@Test
	void rn5_regrasDaEmpresa_mudamOCalculo() {
		RegrasDaJornada.Regras r = new RegrasDaJornada.Regras(7 * 60, 40 * 60, 60, 100, 21 * 60, 6 * 60, 3600, 25, 1);
		Dia d = CalculoDoPonto.espelho(LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 1),
				batidas("2026-09-01T20:00", "2026-09-02T04:00"), List.of(), r, DESCANSO).getFirst();
		assertThat(d.extraUtil()).isEqualTo(60);
		assertThat(d.noturno()).as("21:00 às 04:00 com hora de 60 min").isEqualTo(7 * 60);
	}

}
