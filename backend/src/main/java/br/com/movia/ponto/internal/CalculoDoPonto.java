package br.com.movia.ponto.internal;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

import br.com.movia.ponto.RegrasDaJornada.Regras;

/**
 * O espelho de um motorista, calculado na leitura (demanda 047a, RN-3, RN-4, RN-6 e RN-7). Nada daqui é gravado.
 * <ul>
 * <li>A jornada começa na primeira batida e acaba na última antes de um descanso do mínimo da empresa (11 h, o da
 * Fadiga) ou mais; ela pertence ao dia em que começou, mesmo passando da meia-noite. Com os pares fechados, a
 * batida do dia seguinte depois de 4 h sem batida também começa outra jornada [HIPÓTESE], para o descanso curto
 * entre dois dias não juntar os dois.</li>
 * <li>As batidas formam pares entrada/saída; número ímpar deixa o dia incompleto, sem total.</li>
 * <li>Entre uma saída e a entrada seguinte é intervalo (inclusive a espera da dupla pegada) e não conta.</li>
 * <li>Extra = trabalhado − jornada diária, no domingo a do domingo; noturno = a parte dentro da faixa noturna,
 * convertida em hora reduzida.</li>
 * <li>Viagem realizada com algum trecho fora dos pares é "Viagem fora do ponto"; no dia incompleto não se confere.</li>
 * </ul>
 */
final class CalculoDoPonto {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** Pausa que, com os pares fechados e virando o dia, encerra a jornada mesmo antes do descanso [HIPÓTESE]. */
	static final int VIRADA = 4 * 60;

	record Viagem(UUID id, String numero, String linha, Instant saida, Instant chegada) {
	}

	record Par(Instant entrada, Instant saida) {
	}

	record ViagemNoDia(Viagem viagem, boolean fora) {
	}

	/**
	 * @param trabalhado minutos; nulo no dia incompleto e no dia sem batida
	 * @param extraUtil minutos de extra no dia útil ou sábado
	 * @param extraDomingo minutos de extra no domingo
	 * @param noturno minutos de hora noturna reduzida
	 */
	record Dia(LocalDate data, List<Instant> batidas, List<Par> pares, boolean incompleto, Integer trabalhado,
			int extraUtil, int extraDomingo, int noturno, List<ViagemNoDia> viagens) {

		boolean comBatida() {
			return !batidas.isEmpty();
		}

		boolean foraDoPonto() {
			return viagens.stream().anyMatch(ViagemNoDia::fora);
		}

	}

	private CalculoDoPonto() {
	}

	/**
	 * Os dias de {@code inicio} a {@code fim}, inclusive. As batidas e as viagens podem vir de uma janela maior
	 * (alguns dias antes e depois), para achar as jornadas que passam da meia-noite.
	 * @param descanso minutos de descanso que separam duas jornadas
	 */
	static List<Dia> espelho(LocalDate inicio, LocalDate fim, List<Instant> batidas, List<Viagem> viagens,
			Regras regras, int descanso) {
		List<List<Instant>> jornadas = jornadas(batidas, descanso);
		Map<LocalDate, List<List<Instant>>> porDia = new TreeMap<>();
		for (List<Instant> j : jornadas) {
			porDia.computeIfAbsent(dia(j.getFirst()), d -> new ArrayList<>()).add(j);
		}
		Map<LocalDate, List<Viagem>> viagensPorDia = new LinkedHashMap<>();
		for (Viagem v : viagens.stream().sorted((a, b) -> a.saida().compareTo(b.saida())).toList()) {
			LocalDate dia = jornadas.stream()
				.filter(j -> !v.chegada().isBefore(j.getFirst()) && !v.saida().isAfter(j.getLast()))
				.findFirst()
				.map(j -> dia(j.getFirst()))
				.orElse(dia(v.saida()));
			viagensPorDia.computeIfAbsent(dia, d -> new ArrayList<>()).add(v);
		}
		List<Dia> dias = new ArrayList<>();
		for (LocalDate d = inicio; !d.isAfter(fim); d = d.plusDays(1)) {
			dias.add(dia(d, porDia.getOrDefault(d, List.of()), viagensPorDia.getOrDefault(d, List.of()), regras));
		}
		return dias;
	}

	/** As batidas em ordem, cortadas a cada descanso de {@code descanso} minutos ou mais (RN-3). */
	static List<List<Instant>> jornadas(List<Instant> batidas, int descanso) {
		List<Instant> ordem = batidas.stream().sorted().toList();
		List<List<Instant>> jornadas = new ArrayList<>();
		List<Instant> atual = new ArrayList<>();
		for (Instant b : ordem) {
			if (!atual.isEmpty() && novaJornada(atual, b, descanso)) {
				jornadas.add(List.copyOf(atual));
				atual = new ArrayList<>();
			}
			atual.add(b);
		}
		if (!atual.isEmpty()) {
			jornadas.add(List.copyOf(atual));
		}
		return jornadas;
	}

	/**
	 * A batida começa outra jornada depois de um descanso do mínimo (RN-3) ou, com os pares fechados, quando cai num
	 * dia seguinte depois de {@link #VIRADA} minutos sem batida: sem isso, um descanso curto entre dois dias (o caso da
	 * 047c) juntaria os dois numa jornada só.
	 */
	private static boolean novaJornada(List<Instant> atual, Instant batida, int descanso) {
		long pausa = Duration.between(atual.getLast(), batida).toMinutes();
		boolean outroDia = dia(batida).isAfter(dia(atual.getFirst()));
		return pausa >= descanso || (atual.size() % 2 == 0 && outroDia && pausa >= VIRADA);
	}

	private static Dia dia(LocalDate data, List<List<Instant>> jornadas, List<Viagem> viagens, Regras regras) {
		List<Instant> batidas = jornadas.stream().flatMap(List::stream).toList();
		boolean incompleto = jornadas.stream().anyMatch(j -> j.size() % 2 != 0);
		List<Par> pares = new ArrayList<>();
		if (!incompleto) {
			for (List<Instant> j : jornadas) {
				for (int i = 0; i + 1 < j.size(); i += 2) {
					pares.add(new Par(j.get(i), j.get(i + 1)));
				}
			}
		}
		List<ViagemNoDia> noDia = viagens.stream()
			.map(v -> new ViagemNoDia(v, !incompleto && pares.stream()
				.noneMatch(p -> !v.saida().isBefore(p.entrada()) && !v.chegada().isAfter(p.saida()))))
			.toList();
		if (incompleto || batidas.isEmpty()) {
			return new Dia(data, batidas, List.of(), incompleto, null, 0, 0, 0, noDia);
		}
		long segundos = pares.stream().mapToLong(p -> Duration.between(p.entrada(), p.saida()).toSeconds()).sum();
		int trabalhado = (int) (segundos / 60);
		int extra = Math.max(0, trabalhado - regras.jornadaDiaria());
		boolean domingo = data.getDayOfWeek() == DayOfWeek.SUNDAY;
		long noturnoReal = pares.stream().mapToLong(p -> noturnoEmSegundos(p, regras)).sum();
		int noturno = (int) Math.round(noturnoReal / (double) regras.horaNoturna() * 60);
		return new Dia(data, batidas, List.copyOf(pares), false, trabalhado, domingo ? 0 : extra, domingo ? extra : 0,
				noturno, noDia);
	}

	/** Os segundos do par dentro da faixa noturna, no horário de Brasília (RN-6). */
	static long noturnoEmSegundos(Par par, Regras regras) {
		LocalTime de = LocalTime.ofSecondOfDay(regras.noturnoInicio() * 60L);
		LocalTime ate = LocalTime.ofSecondOfDay(regras.noturnoFim() * 60L);
		boolean viraODia = regras.noturnoInicio() > regras.noturnoFim();
		long total = 0;
		LocalDate primeiro = dia(par.entrada()).minusDays(1);
		LocalDate ultimo = dia(par.saida());
		for (LocalDate d = primeiro; !d.isAfter(ultimo); d = d.plusDays(1)) {
			Instant a = d.atTime(de).atZone(FUSO).toInstant();
			Instant b = (viraODia ? d.plusDays(1) : d).atTime(ate).atZone(FUSO).toInstant();
			Instant ini = a.isAfter(par.entrada()) ? a : par.entrada();
			Instant fim = b.isBefore(par.saida()) ? b : par.saida();
			if (fim.isAfter(ini)) {
				total += Duration.between(ini, fim).toSeconds();
			}
		}
		return total;
	}

	static LocalDate dia(Instant instante) {
		return LocalDate.ofInstant(instante, FUSO);
	}

}
