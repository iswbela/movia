package br.com.movia.viagens.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.time.LocalTime;

import org.junit.jupiter.api.Test;

/** As contas da criação e da correção (demanda 018d), sem banco. */
class RegrasDaEdicaoTest {

	@Test
	void rn9_oAtrasoEAChegadaRealMenosAPrevista_nuncaMenorQueZero_eConfereComAMassa() {
		// 004 de D: 06:04 − 05:50 = 14; corrigida para 05:58, 8 (CA-8).
		assertThat(ServicoDeEdicao.atraso("05:10", "05:50", "05:12", "06:04")).isEqualTo(14);
		assertThat(ServicoDeEdicao.atraso("05:10", "05:50", "05:12", "05:58")).isEqualTo(8);
		// 007 de D: 06:31 − 05:50 = 41.
		assertThat(ServicoDeEdicao.atraso("05:10", "05:50", "05:10", "06:31")).isEqualTo(41);
		// Chegou antes: 0.
		assertThat(ServicoDeEdicao.atraso("05:10", "05:50", "05:10", "05:45")).isZero();
	}

	@Test
	void rn8_aChegadaQuePassaDaMeiaNoiteContaNoDiaSeguinte() {
		assertThat(ServicoDeEdicao.atraso("23:53", "00:33", "23:55", "00:40")).isEqualTo(7);
		assertThat(ServicoDeEdicao.atraso("23:00", "23:50", "23:05", "00:10")).isEqualTo(20);
	}

	@Test
	void rn1_aChegadaPrevistaAntesDaSaidaEDoDiaSeguinte() {
		LocalDate dia = LocalDate.of(2026, 10, 7);
		assertThat(GravacaoNoBanco.instante(dia, "00:15", "23:50").toLocalDate()).isEqualTo(dia.plusDays(1));
		assertThat(GravacaoNoBanco.instante(dia, "18:15", "17:50").toLocalDate()).isEqualTo(dia);
		assertThat(GravacaoNoBanco.instante(dia, "17:50", null).toLocalDate()).isEqualTo(dia);
	}

	@Test
	void rn1_horarioEmHHmm() {
		assertThat(ServicoDeEdicao.hora("17:50")).isEqualTo(LocalTime.of(17, 50));
		assertThat(ServicoDeEdicao.hora("7:05")).isEqualTo(LocalTime.of(7, 5));
		assertThat(ServicoDeEdicao.hora("25:00")).isNull();
		assertThat(ServicoDeEdicao.hora("17h50")).isNull();
		assertThat(ServicoDeEdicao.hora(null)).isNull();
	}

}
