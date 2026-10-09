package br.com.movia.mapa.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.com.movia.mapa.internal.EstimativaDaPosicao.Ponto;
import br.com.movia.mapa.internal.EstimativaDaPosicao.Posicao;

/** Demanda 025, RN-3: a posição estimada pelo horário e pelos pontos, com a linha 101 da massa. */
class EstimativaDaPosicaoTest {

	/** Linha 101 da massa (014b): 5 pontos, do Eldorado à portaria. */
	static final List<Ponto> LINHA_101 = List.of(
			ponto(1, "Praça do Eldorado", 75, "-19.942", "-44.039"),
			ponto(2, "Av. João César de Oliveira, 2500", 65, "-19.98545", "-44.00628"),
			ponto(3, "Trevo do Riacho", 55, "-20.0289", "-43.97355"),
			ponto(4, "Posto da BR-040 (km 530)", 45, "-20.07235", "-43.94083"),
			ponto(5, "Portaria — Mineração Pedra Alta", 0, "-20.258", "-43.801"));

	static final LocalDateTime SAIDA_REAL_010 = LocalDateTime.of(2026, 10, 6, 6, 8);

	@Test
	void ca2_as0640O1001NaVoltaEstaEntreAPortariaEOPostoDaBr040() {
		Posicao p = EstimativaDaPosicao.estimar(LINHA_101, true, SAIDA_REAL_010, 75,
				LocalDateTime.of(2026, 10, 6, 6, 40));

		assertThat(p.percentual()).isEqualTo(43);
		assertThat(p.chegadaEstimada()).isEqualTo(LocalDateTime.of(2026, 10, 6, 7, 23));
		assertThat(p.latitude()).isCloseTo(-20.126, within(0.001));
		assertThat(p.longitude()).isCloseTo(-43.900, within(0.001));
		assertThat(p.anterior()).isEqualTo("Portaria — Mineração Pedra Alta");
		assertThat(p.proximo()).isEqualTo("Posto da BR-040 (km 530)");
		assertThat(p.horaDoProximo()).isEqualTo(LocalDateTime.of(2026, 10, 6, 6, 53));
	}

	@Test
	void ca2_as0730O1001EstaA100PorCentoNaPracaDoEldorado() {
		Posicao p = EstimativaDaPosicao.estimar(LINHA_101, true, SAIDA_REAL_010, 75,
				LocalDateTime.of(2026, 10, 6, 7, 30));

		assertThat(p.percentual()).isEqualTo(100);
		assertThat(p.latitude()).isCloseTo(-19.942, within(0.0001));
		assertThat(p.longitude()).isCloseTo(-44.039, within(0.0001));
		assertThat(p.anterior()).isEqualTo("Praça do Eldorado");
		assertThat(p.proximo()).isNull();
		assertThat(p.horaDoProximo()).isNull();
	}

	@Test
	void rn3_naIdaSaiDoPonto1EPassaNoPontoKNoMinutoDoPonto1MenosODoPontoK() {
		LocalDateTime saida = LocalDateTime.of(2026, 10, 6, 5, 0);

		Posicao noPonto2 = EstimativaDaPosicao.estimar(LINHA_101, false, saida, 75, saida.plusMinutes(10));
		assertThat(noPonto2.latitude()).isCloseTo(-19.98545, within(0.00001));
		assertThat(noPonto2.anterior()).isEqualTo("Av. João César de Oliveira, 2500");
		assertThat(noPonto2.proximo()).isEqualTo("Trevo do Riacho");
		assertThat(noPonto2.horaDoProximo()).isEqualTo(saida.plusMinutes(20));

		Posicao antes = EstimativaDaPosicao.estimar(LINHA_101, false, saida, 75, saida.minusMinutes(5));
		assertThat(antes.percentual()).isZero();
		assertThat(antes.latitude()).isCloseTo(-19.942, within(0.00001));

		Posicao noFim = EstimativaDaPosicao.estimar(LINHA_101, false, saida, 75, saida.plusMinutes(75));
		assertThat(noFim.percentual()).isEqualTo(100);
		assertThat(noFim.anterior()).isEqualTo("Portaria — Mineração Pedra Alta");
	}

	@Test
	void rn3_pontoSemCoordenadaEPulado_eLinhaSemNenhumaDaSoOPercentual() {
		List<Ponto> semOPosto = LINHA_101.stream()
			.map(p -> p.ordem() == 4 ? new Ponto(4, p.nome(), 45, null, null) : p)
			.toList();
		Posicao p = EstimativaDaPosicao.estimar(semOPosto, true, SAIDA_REAL_010, 75,
				LocalDateTime.of(2026, 10, 6, 6, 40));
		assertThat(p.proximo()).isEqualTo("Trevo do Riacho");
		assertThat(p.horaDoProximo()).isEqualTo(LocalDateTime.of(2026, 10, 6, 7, 3));

		List<Ponto> semNenhuma = LINHA_101.stream()
			.map(q -> new Ponto(q.ordem(), q.nome(), q.minutosAntesDaChegada(), null, null))
			.toList();
		Posicao sem = EstimativaDaPosicao.estimar(semNenhuma, true, SAIDA_REAL_010, 75,
				LocalDateTime.of(2026, 10, 6, 6, 40));
		assertThat(sem.percentual()).isEqualTo(43);
		assertThat(sem.latitude()).isNull();
		assertThat(sem.longitude()).isNull();
	}

	private static Ponto ponto(int ordem, String nome, int minutos, String latitude, String longitude) {
		return new Ponto(ordem, nome, minutos, new BigDecimal(latitude), new BigDecimal(longitude));
	}

}
