package br.com.movia.fadiga.internal;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import br.com.movia.fadiga.internal.CalculoDoDescanso.Descanso;
import br.com.movia.fadiga.internal.CalculoDoDescanso.Viagem;

/** Demanda 045, RN-4 e CA-9: o descanso em 24 horas, sem banco. D = 06/10/2026 (terça). */
class CalculoDoDescansoTest {

	static final LocalDate D = LocalDate.of(2026, 10, 6);
	static final UUID PAULO = UUID.randomUUID();
	static final UUID FERNANDO = UUID.randomUUID();
	static final int MINIMO = 11 * 60;

	private static Viagem viagem(UUID motorista, String nome, LocalDate dia, String numero, String saida,
			String chegada, String sentido, String status) {
		return new Viagem(UUID.randomUUID(), numero, dia, saida, chegada, status, "regular", sentido, "402", "ADM",
				motorista, nome);
	}

	private static Viagem paulo(LocalDate dia, String numero, String saida, String chegada, String sentido) {
		return viagem(PAULO, "Paulo Barbosa", dia, numero, saida, chegada, sentido, "concluida");
	}

	/** A semana de Paulo na massa: 017 (07:25) e 037 (18:05), com a 046 de ontem por cobertura e a 053 extra hoje. */
	private static List<Viagem> massaDoPaulo() {
		List<Viagem> v = new ArrayList<>();
		for (int d = 7; d >= 1; d--) {
			v.add(paulo(D.minusDays(d), "017", "07:25", "07:50", "ida"));
			v.add(paulo(D.minusDays(d), "037", "18:05", "18:30", "volta"));
		}
		v.add(paulo(D.minusDays(1), "046", "22:05", "23:20", "volta"));
		v.add(paulo(D, "017", "07:25", "07:50", "ida"));
		v.add(new Viagem(UUID.randomUUID(), "053", D, "17:40", "18:20", "programada", "extra", "volta", "402", "ADM",
				PAULO, "Paulo Barbosa"));
		v.add(paulo(D, "037", "18:05", "18:30", "volta"));
		return v;
	}

	@Test
	void ca1_pauloCobriuANoiteDeOntem_descansou9h50AntesDaVolta037() {
		Descanso d = CalculoDoDescanso.doMotorista(PAULO, D, massaDoPaulo()).orElseThrow();
		assertThat(CalculoDoDescanso.horas(d.minutos())).isEqualTo("9:50");
		assertThat(d.viagem().numero()).isEqualTo("037");
		assertThat(CalculoDoDescanso.frase(d, MINIMO)).isEqualTo(
				"Nas 24 horas antes da volta 037 (18:05), o maior descanso foi de 9:50 (das 07:50 às 17:40). Mínimo: 11:00.");
		assertThat(CalculoDoDescanso.curtos(D, D, massaDoPaulo(), MINIMO)).extracting(Descanso::motorista)
			.containsExactly("Paulo Barbosa");
	}

	@Test
	void semACobertura_pauloDescansa12h55eNaoEntraNosCurtos() {
		List<Viagem> semCobertura = massaDoPaulo().stream().filter(v -> !"046".equals(v.numero())).toList();
		assertThat(CalculoDoDescanso.horas(CalculoDoDescanso.doMotorista(PAULO, D, semCobertura).orElseThrow().minutos()))
			.isEqualTo("12:55");
		assertThat(CalculoDoDescanso.curtos(D, D, semCobertura, MINIMO)).isEmpty();
	}

	@Test
	void ca9_duplaPegadaDoFernando_descansa13h15entreAsPegadas_eNao8h15entreOsDias() {
		List<Viagem> v = new ArrayList<>();
		for (int d = 1; d >= 0; d--) {
			v.add(viagem(FERNANDO, "Fernando Martins", D.minusDays(d), "010", "06:05", "07:20", "ida", "concluida"));
			v.add(viagem(FERNANDO, "Fernando Martins", D.minusDays(d), "043", "20:35", "21:50", "volta", "programada"));
		}
		Descanso d = CalculoDoDescanso.doMotorista(FERNANDO, D, v).orElseThrow();
		assertThat(CalculoDoDescanso.horas(d.minutos())).isEqualTo("13:15");
		assertThat(CalculoDoDescanso.curtos(D, D, v, MINIMO)).isEmpty();
	}

	@Test
	void ca9_viagemQuePassaDaMeiaNoite_chegaNoDiaSeguinte() {
		Viagem v = viagem(UUID.randomUUID(), "Sabrina Silva", D.minusDays(1), "050", "23:53", "00:33", "volta",
				"concluida");
		assertThat(v.inicio()).isEqualTo(D.minusDays(1).atTime(23, 53));
		assertThat(v.fim()).isEqualTo(D.atTime(0, 33));
	}

	@Test
	void ca9_saidaAntesDas4h_eDaMadrugadaSeguinte() {
		UUID motorista = UUID.randomUUID();
		List<Viagem> v = List.of(
				viagem(motorista, "Bruno Carvalho", D.minusDays(2), "050", "22:00", "23:00", "volta", "concluida"),
				viagem(motorista, "Bruno Carvalho", D.minusDays(1), "001", "05:00", "12:00", "ida", "concluida"),
				viagem(motorista, "Bruno Carvalho", D.minusDays(1), "040", "17:00", "20:00", "volta", "concluida"),
				// 00:10 com a data de ontem é a madrugada de hoje (como na escala, 015a).
				viagem(motorista, "Bruno Carvalho", D.minusDays(1), "052", "00:10", "00:50", "volta", "concluida"),
				viagem(motorista, "Bruno Carvalho", D, "001", "06:00", "06:40", "ida", "concluida"));
		Descanso d = CalculoDoDescanso.doMotorista(motorista, D, v).orElseThrow();
		assertThat(CalculoDoDescanso.horas(d.minutos())).isEqualTo("5:10");
		assertThat(CalculoDoDescanso.frase(d, MINIMO)).contains("(das 00:50 às 06:00)");
	}

	@Test
	void ca9_sobrepostasContamUmaVez() {
		Descanso d = CalculoDoDescanso.doMotorista(PAULO, D, massaDoPaulo()).orElseThrow();
		// A 053 (17:40–18:20) e a 037 (18:05–18:30) viram um bloco: o descanso termina às 17:40, não às 18:05.
		assertThat(d.ate().toLocalTime()).hasToString("17:40");
	}

	@Test
	void ca9_canceladasENaoRealizadasNaoContam() {
		List<Viagem> v = new ArrayList<>(massaDoPaulo().stream().filter(x -> !"046".equals(x.numero())).toList());
		v.add(viagem(PAULO, "Paulo Barbosa", D.minusDays(1), "046", "22:05", "23:20", "volta", "cancelada"));
		v.add(viagem(PAULO, "Paulo Barbosa", D.minusDays(1), "047", "22:05", "23:20", "volta", "nao_realizada"));
		List<Viagem> semExtra = v.stream().filter(x -> !"053".equals(x.numero())).toList();
		assertThat(CalculoDoDescanso.doMotorista(PAULO, D, semExtra).orElseThrow().minutos()).isEqualTo(12 * 60 + 55);
	}

	@Test
	void ca9_semViagemNos7DiasAnteriores_oDescansoNaoEMedido() {
		List<Viagem> v = List.of(paulo(D, "017", "07:25", "07:50", "ida"), paulo(D, "037", "18:05", "18:30", "volta"),
				paulo(D.minusDays(8), "017", "07:25", "07:50", "ida"));
		assertThat(CalculoDoDescanso.doMotorista(PAULO, D, v)).isEmpty();
		assertThat(CalculoDoDescanso.curtos(D, D, v, MINIMO)).isEmpty();
	}

	@Test
	void antesDaViagem_oMaiorDescansoNas24HorasAntesDaSaida() {
		List<Viagem> v = massaDoPaulo();
		Viagem cobertura = v.stream().filter(x -> "046".equals(x.numero())).findFirst().orElseThrow();
		// Antes das 22:05 de ontem: o maior foi das 18:30 de anteontem às 07:25 de ontem (12:55).
		assertThat(CalculoDoDescanso.antesDa(cobertura.id(), v)).contains(12 * 60 + 55);
		Viagem volta = v.stream().filter(x -> "037".equals(x.numero()) && x.data().equals(D)).findFirst().orElseThrow();
		assertThat(CalculoDoDescanso.antesDa(volta.id(), v)).contains(9 * 60 + 50);
	}

}
