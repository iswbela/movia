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
		RegrasDaJornada.Regras r = new RegrasDaJornada.Regras(7 * 60, 40 * 60, 60, 100, 21 * 60, 6 * 60, 3600, 25,
				RegrasDaJornada.LIMITES_PADRAO, 1);
		Dia d = CalculoDoPonto.espelho(LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 1),
				batidas("2026-09-01T20:00", "2026-09-02T04:00"), List.of(), r, DESCANSO).getFirst();
		assertThat(d.extraUtil()).isEqualTo(60);
		assertThat(d.noturno()).as("21:00 às 04:00 com hora de 60 min").isEqualTo(7 * 60);
	}

	// --- 047c: infrações da jornada ---

	static List<String> selos(Dia d) {
		return d.infracoes().stream().map(CalculoDoPonto.Infracao::selo).toList();
	}

	static List<String> frases(Dia d) {
		return d.infracoes().stream().map(CalculoDoPonto.Infracao::frase).toList();
	}

	/** A dupla pegada do Paulo (07:10 às 08:00 e 17:50 às 18:40) de 28 a 30/09; em 29/09 ele sai na hora dada. */
	static List<Instant> paulo(String saidaDe29) {
		return batidas("2026-09-28T07:10", "2026-09-28T08:00", "2026-09-28T17:50", "2026-09-28T18:40",
				"2026-09-29T07:10", "2026-09-29T08:00", "2026-09-29T17:50", "2026-09-29T" + saidaDe29,
				"2026-09-30T07:10", "2026-09-30T08:00", "2026-09-30T17:50", "2026-09-30T18:40");
	}

	@Test
	void ca1_047c_descansoDe950NasVinteEQuatroHoras_seloEFrase() {
		List<Dia> dias = setembro(paulo("21:20"), List.of());
		Dia d = dia(dias, 30);
		assertThat(selos(d)).containsExactly("Descanso curto");
		assertThat(frases(d)).containsExactly(
				"Descansou só 9:50 nas 24 horas antes da entrada das 07:10 (das 21:20 de 29/09 às 07:10). Mínimo: 11:00.");
		assertThat(d.infracoes().getFirst().tipo()).isEqualTo(CalculoDoPonto.DESCANSO);
		assertThat(dia(dias, 29).infracoes()).isEmpty();
		assertThat(dia(dias, 28).infracoes()).as("sem batida antes: o descanso não se mede").isEmpty();
	}

	@Test
	void ca1_047c_semODescansoCurto_nadaAparece() {
		assertThat(setembro(paulo("18:40"), List.of()).stream().flatMap(d -> d.infracoes().stream())).isEmpty();
	}

	@Test
	void rn1_047c_aEsperaDaDuplaPegadaContaComoDescanso_comoNaFadiga() {
		// 22:00 às 05:50 são só 7:50, mas nas 24 horas antes de cada entrada houve 13:10 sem trabalho (07:20 às 20:30).
		List<Dia> dias = setembro(batidas("2026-09-01T05:50", "2026-09-01T07:20", "2026-09-01T20:30",
				"2026-09-01T22:00", "2026-09-02T05:50", "2026-09-02T07:20", "2026-09-02T20:30", "2026-09-02T22:00"),
				List.of());
		assertThat(dias.stream().flatMap(d -> d.infracoes().stream())).isEmpty();
	}

	@Test
	void rn1_047c_usaOMinimoDaFadiga_quePassaPorParametro() {
		List<Dia> dias = CalculoDoPonto.espelho(LocalDate.of(2026, 9, 1), LocalDate.of(2026, 9, 30), paulo("21:20"),
				List.of(), PADRAO, 9 * 60);
		assertThat(dia(dias, 30).infracoes()).isEmpty();
	}

	@Test
	void rn1_047c_janelaComDiaIncompleto_naoSeConfere() {
		List<Instant> b = new java.util.ArrayList<>(paulo("21:20"));
		b.remove(em("2026-09-29T17:50"));
		Dia d = dia(setembro(b, List.of()), 30);
		assertThat(d.infracoes()).isEmpty();
	}

	@Test
	void ca2_047c_direcaoContinuaDe435_comPausasMenoresQue30Min() {
		Dia d = dia(setembro(batidas("2026-09-03T04:55", "2026-09-03T10:00"),
				List.of(viagem("2026-09-03T05:10", "2026-09-03T06:40"), viagem("2026-09-03T06:50", "2026-09-03T08:20"),
						viagem("2026-09-03T08:30", "2026-09-03T09:45"))),
				3);
		assertThat(selos(d)).containsExactly("Direção contínua");
		assertThat(frases(d))
			.containsExactly("Dirigiu 4:35 sem pausa de 30 min (das 05:10 às 09:45). Limite: 4:00.");
	}

	@Test
	void ca2_047c_pausaDe30MinZeraAConta() {
		Dia d = dia(setembro(batidas("2026-09-03T04:55", "2026-09-03T10:30"),
				List.of(viagem("2026-09-03T05:10", "2026-09-03T07:40"), viagem("2026-09-03T08:10", "2026-09-03T10:15"))),
				3);
		assertThat(d.infracoes()).isEmpty();
	}

	@Test
	void ca2_047c_rn7_casoDoDesign_viagemForaDoPontoComAsHoras_eDirecaoContinua() {
		Dia d = dia(setembro(batidas("2026-09-11T04:20", "2026-09-11T08:10"),
				List.of(viagem("2026-09-11T04:45", "2026-09-11T06:00"), viagem("2026-09-11T06:05", "2026-09-11T08:55"))),
				11);
		assertThat(d.viagens()).extracting(CalculoDoPonto.ViagemNoDia::motivo).containsExactly(null,
				"A viagem das 06:05 às 08:55 termina depois da saída batida às 08:10.");
		assertThat(frases(d))
			.containsExactly("Dirigiu 4:10 sem pausa de 30 min (das 04:45 às 08:55). Limite: 4:00.");
	}

	@Test
	void rn7_047c_motivoDaViagemForaDoPonto() {
		CalculoDoPonto.Par manha = new CalculoDoPonto.Par(em("2026-09-01T05:00"), em("2026-09-01T08:00"));
		CalculoDoPonto.Par tarde = new CalculoDoPonto.Par(em("2026-09-01T14:00"), em("2026-09-01T18:00"));
		assertThat(CalculoDoPonto.motivoDoFora(viagem("2026-09-01T04:40", "2026-09-01T06:00"), List.of(manha, tarde)))
			.isEqualTo("A viagem das 04:40 às 06:00 começa antes da entrada batida às 05:00.");
		assertThat(CalculoDoPonto.motivoDoFora(viagem("2026-09-01T07:30", "2026-09-01T14:30"), List.of(manha, tarde)))
			.isEqualTo("A viagem das 07:30 às 14:30 passa pelo intervalo das 08:00 às 14:00.");
		assertThat(CalculoDoPonto.motivoDoFora(viagem("2026-09-01T10:00", "2026-09-01T11:00"), List.of(manha, tarde)))
			.isEqualTo("A viagem das 10:00 às 11:00 fica fora dos horários batidos.");
		assertThat(CalculoDoPonto.motivoDoFora(viagem("2026-09-01T04:00", "2026-09-01T09:00"), List.of(manha)))
			.isEqualTo("A viagem das 04:00 às 09:00 começa antes da entrada batida às 05:00 e termina depois da saída "
					+ "batida às 08:00.");
		Dia semBatida = dia(setembro(List.of(), List.of(viagem("2026-09-03T05:00", "2026-09-03T06:00"))), 3);
		assertThat(semBatida.viagens().getFirst().motivo())
			.isEqualTo("A viagem das 05:00 às 06:00 não tem batida de ponto no dia.");
	}

	@Test
	void ca3_047c_jornadaDe7HorasComIntervaloDe40Min_intervaloCurto() {
		Dia d = dia(setembro(batidas("2026-09-07T05:00", "2026-09-07T08:50", "2026-09-07T09:30", "2026-09-07T12:40"),
				List.of()), 7);
		assertThat(d.trabalhado()).isEqualTo(7 * 60);
		assertThat(selos(d)).containsExactly("Intervalo curto");
		assertThat(frases(d))
			.containsExactly("Intervalo curto: maior intervalo de 0:40 numa jornada de 7:00. Mínimo: 1:00.");
	}

	@Test
	void ca3_047c_semNenhumIntervalo_eAteSeisHorasNaoPrecisa() {
		Dia semIntervalo = dia(setembro(batidas("2026-09-07T05:00", "2026-09-07T12:00"), List.of()), 7);
		assertThat(frases(semIntervalo))
			.containsExactly("Intervalo curto: nenhum intervalo numa jornada de 7:00. Mínimo: 1:00.");
		Dia seis = dia(setembro(batidas("2026-09-07T05:00", "2026-09-07T11:00"), List.of()), 7);
		assertThat(seis.infracoes()).isEmpty();
	}

	@Test
	void ca4_047c_extraDe230_acimaDe2Horas() {
		Dia d = dia(setembro(batidas("2026-09-07T05:00", "2026-09-07T10:00", "2026-09-07T11:00", "2026-09-07T16:30"),
				List.of()), 7);
		assertThat(selos(d)).containsExactly("Extra acima de 2 h");
		assertThat(frases(d)).containsExactly("Fez 2:30 de extra no dia. Limite: 2:00.");
		Dia duas = dia(setembro(batidas("2026-09-07T05:00", "2026-09-07T10:00", "2026-09-07T11:00", "2026-09-07T16:00"),
				List.of()), 7);
		assertThat(duas.infracoes()).as("2:00 de extra: no limite").isEmpty();
	}

	@Test
	void rn5_047c_diaIncompleto_naoGeraIntervaloNemExtra() {
		Dia d = dia(setembro(batidas("2026-09-07T05:00", "2026-09-07T16:30", "2026-09-07T17:00"), List.of()), 7);
		assertThat(d.incompleto()).isTrue();
		assertThat(d.infracoes()).isEmpty();
	}

	@Test
	void rn_047c_limitesDaEmpresa_mudamAsInfracoes() {
		RegrasDaJornada.Regras r = new RegrasDaJornada.Regras(8 * 60, 44 * 60, 50, 100, 22 * 60, 5 * 60, 3150, 20,
				new RegrasDaJornada.Limites(4 * 60, 30, 30, 5 * 60, 90), 1);
		Dia d = CalculoDoPonto.espelho(LocalDate.of(2026, 9, 7), LocalDate.of(2026, 9, 7),
				batidas("2026-09-07T05:00", "2026-09-07T10:00", "2026-09-07T10:40", "2026-09-07T16:30"), List.of(), r,
				DESCANSO).getFirst();
		assertThat(selos(d)).as("intervalo de 0:40 basta com o mínimo de 0:30").containsExactly("Extra acima de 1:30");
		assertThat(frases(d)).containsExactly("Fez 2:50 de extra no dia. Limite: 1:30.");
		RegrasDaJornada.Regras curta = new RegrasDaJornada.Regras(8 * 60, 44 * 60, 50, 100, 22 * 60, 5 * 60, 3150, 20,
				new RegrasDaJornada.Limites(2 * 60, 5, 60, 6 * 60, 120), 1);
		Dia direcao = CalculoDoPonto.espelho(LocalDate.of(2026, 9, 7), LocalDate.of(2026, 9, 7),
				batidas("2026-09-07T05:00", "2026-09-07T09:00"),
				List.of(viagem("2026-09-07T05:10", "2026-09-07T06:40"), viagem("2026-09-07T06:50", "2026-09-07T08:20")),
				curta, DESCANSO).getFirst();
		assertThat(direcao.infracoes()).as("a pausa de 10 min zera a conta com a pausa mínima de 5 min").isEmpty();
	}

}
