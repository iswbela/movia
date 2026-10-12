package br.com.movia.financeiro.internal;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.MonthDay;
import java.util.Map;
import java.util.Optional;

/**
 * Os feriados nacionais, numa lista do produto (030b, RN-4 e P-1): sem os estaduais, os municipais e os dias
 * sem expediente bancário, que viram configuração da empresa quando o cliente confirmar quais usa. O nome vai
 * para a tela no formato "Feriado de &lt;nome&gt;".
 */
final class Feriados {

	private static final Map<MonthDay, String> FIXOS = Map.of(MonthDay.of(1, 1), "Confraternização Universal",
			MonthDay.of(4, 21), "Tiradentes", MonthDay.of(5, 1), "Dia do Trabalho", MonthDay.of(9, 7), "Independência",
			MonthDay.of(10, 12), "N. Sra. Aparecida", MonthDay.of(11, 2), "Finados", MonthDay.of(11, 15),
			"Proclamação da República", MonthDay.of(11, 20), "Consciência Negra", MonthDay.of(12, 25), "Natal");

	private Feriados() {
	}

	/** "Feriado de N. Sra. Aparecida" em 12/10; vazio em dia sem feriado nacional. */
	static Optional<String> nome(LocalDate dia) {
		String nome = FIXOS.get(MonthDay.from(dia));
		if (nome == null && dia.equals(pascoa(dia.getYear()).minusDays(2))) {
			nome = "Sexta-feira Santa";
		}
		return Optional.ofNullable(nome).map(n -> "Feriado de " + n);
	}

	static boolean fimDeSemana(LocalDate dia) {
		return dia.getDayOfWeek() == DayOfWeek.SATURDAY || dia.getDayOfWeek() == DayOfWeek.SUNDAY;
	}

	/** Dia útil: nem fim de semana nem feriado nacional. */
	static boolean diaUtil(LocalDate dia) {
		return !fimDeSemana(dia) && nome(dia).isEmpty();
	}

	/** O próximo dia útil a partir de {@code dia}, inclusive. */
	static LocalDate proximoDiaUtil(LocalDate dia) {
		LocalDate d = dia;
		while (!diaUtil(d)) {
			d = d.plusDays(1);
		}
		return d;
	}

	/** O dia útil anterior a {@code dia}, inclusive. */
	static LocalDate diaUtilAnterior(LocalDate dia) {
		LocalDate d = dia;
		while (!diaUtil(d)) {
			d = d.minusDays(1);
		}
		return d;
	}

	/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher, calendário gregoriano). */
	static LocalDate pascoa(int ano) {
		int a = ano % 19;
		int b = ano / 100;
		int c = ano % 100;
		int d = b / 4;
		int e = b % 4;
		int f = (b + 8) / 25;
		int g = (b - f + 1) / 3;
		int h = (19 * a + b - d - g + 15) % 30;
		int i = c / 4;
		int k = c % 4;
		int l = (32 + 2 * e + 2 * i - h - k) % 7;
		int m = (a + 11 * h + 22 * l) / 451;
		int mes = (h + l - 7 * m + 114) / 31;
		int dia = ((h + l - 7 * m + 114) % 31) + 1;
		return LocalDate.of(ano, mes, dia);
	}

}
