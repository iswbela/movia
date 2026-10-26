package br.com.movia.ponto.internal;

import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

import br.com.movia.ponto.RegrasDaJornada.Limites;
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
 * As infrações da jornada (demanda 047c), também na leitura, cada uma com a frase e os números (RN-7):
 * <ul>
 * <li>RN-1 descanso curto: em cada entrada, o maior descanso das 24 horas antes dela, medido pelas batidas (a regra
 * da Fadiga, com o mesmo mínimo); vale o pior do dia. A janela que pega uma jornada incompleta não é conferida (não
 * se sabe onde ficam os intervalos dela), nem a que começa antes da primeira batida conhecida.</li>
 * <li>RN-2 direção contínua: as viagens realizadas encadeadas, sem que as pausas menores que a pausa mínima zerem a
 * conta; o tempo vai da saída da primeira à chegada da última.</li>
 * <li>RN-3 intervalo curto e RN-4 extra acima do limite: só no dia completo (RN-5).</li>
 * </ul>
 */
final class CalculoDoPonto {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");
	/** Pausa que, com os pares fechados e virando o dia, encerra a jornada mesmo antes do descanso [HIPÓTESE]. */
	static final int VIRADA = 4 * 60;

	/** Os códigos das infrações (047c), na ordem em que aparecem no dia. */
	static final String DESCANSO = "descanso";
	static final String DIRECAO = "direcao";
	static final String INTERVALO = "intervalo";
	static final String EXTRA = "extra";

	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm").withZone(FUSO);
	private static final DateTimeFormatter DIA_MES = DateTimeFormatter.ofPattern("dd/MM").withZone(FUSO);

	record Viagem(UUID id, String numero, String linha, Instant saida, Instant chegada) {
	}

	record Par(Instant entrada, Instant saida) {
	}

	/** @param motivo por que está fora do ponto, com as horas da viagem e da batida (047c); nulo quando não está */
	record ViagemNoDia(Viagem viagem, boolean fora, String motivo) {
	}

	/**
	 * Uma infração da jornada (047c).
	 * @param tipo {@link #DESCANSO}, {@link #DIRECAO}, {@link #INTERVALO} ou {@link #EXTRA}
	 * @param selo "Descanso curto", "Direção contínua", "Intervalo curto" ou "Extra acima de 2 h"
	 * @param frase a frase com os números (RN-7)
	 */
	record Infracao(String tipo, String selo, String frase) {
	}

	/**
	 * @param trabalhado minutos; nulo no dia incompleto e no dia sem batida
	 * @param extraUtil minutos de extra no dia útil ou sábado
	 * @param extraDomingo minutos de extra no domingo
	 * @param noturno minutos de hora noturna reduzida
	 * @param infracoes as infrações da jornada do dia (047c), na ordem das regras
	 */
	record Dia(LocalDate data, List<Instant> batidas, List<Par> pares, boolean incompleto, Integer trabalhado,
			int extraUtil, int extraDomingo, int noturno, List<ViagemNoDia> viagens, List<Infracao> infracoes) {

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
	 * (alguns dias antes e depois), para achar as jornadas que passam da meia-noite e o descanso das 24 horas antes
	 * do primeiro dia.
	 * @param descanso minutos de descanso que separam duas jornadas: o mínimo da Fadiga, que também é o do descanso
	 *        curto (047c, RN-1)
	 */
	static List<Dia> espelho(LocalDate inicio, LocalDate fim, List<Instant> batidas, List<Viagem> viagens,
			Regras regras, int descanso) {
		List<List<Instant>> jornadas = jornadas(batidas, descanso);
		Map<LocalDate, List<List<Instant>>> porDia = new TreeMap<>();
		for (List<Instant> j : jornadas) {
			porDia.computeIfAbsent(dia(j.getFirst()), d -> new ArrayList<>()).add(j);
		}
		List<Viagem> emOrdem = viagens.stream().sorted(Comparator.comparing(Viagem::saida)).toList();
		Map<LocalDate, List<Viagem>> viagensPorDia = new LinkedHashMap<>();
		Map<UUID, LocalDate> diaDaViagem = new HashMap<>();
		for (Viagem v : emOrdem) {
			LocalDate dia = jornadas.stream()
				.filter(j -> !v.chegada().isBefore(j.getFirst()) && !v.saida().isAfter(j.getLast()))
				.findFirst()
				.map(j -> dia(j.getFirst()))
				.orElse(dia(v.saida()));
			viagensPorDia.computeIfAbsent(dia, d -> new ArrayList<>()).add(v);
			diaDaViagem.put(v.id(), dia);
		}
		Map<LocalDate, Infracao> descansos = descansosCurtos(jornadas, descanso);
		Map<LocalDate, List<Infracao>> direcoes = direcaoContinua(emOrdem, diaDaViagem, regras.limites());
		List<Dia> dias = new ArrayList<>();
		for (LocalDate d = inicio; !d.isAfter(fim); d = d.plusDays(1)) {
			List<Infracao> doDia = new ArrayList<>();
			if (descansos.containsKey(d)) {
				doDia.add(descansos.get(d));
			}
			doDia.addAll(direcoes.getOrDefault(d, List.of()));
			dias.add(dia(d, porDia.getOrDefault(d, List.of()), viagensPorDia.getOrDefault(d, List.of()), regras,
					doDia));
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

	/**
	 * Um trecho de trabalho para o descanso: um par de batidas, ou a jornada incompleta inteira, cujos intervalos não
	 * se conhecem.
	 */
	private record Bloco(Instant inicio, Instant fim, boolean conhecido, LocalDate dia) {
	}

	private record Pior(Instant entrada, long minutos, Instant de) {
	}

	/**
	 * RN-1 (047c): em cada entrada, o maior descanso que termina nas 24 horas antes dela (inclusive o que termina
	 * nela), como na Fadiga ({@code CalculoDoDescanso}); abaixo do mínimo é "Descanso curto", e vale o pior do dia. Na
	 * dupla pegada, a espera entre as pegadas conta como descanso (ADR-036).
	 */
	private static Map<LocalDate, Infracao> descansosCurtos(List<List<Instant>> jornadas, int minimo) {
		List<Bloco> blocos = new ArrayList<>();
		for (List<Instant> j : jornadas) {
			LocalDate dia = dia(j.getFirst());
			if (j.size() % 2 != 0) {
				blocos.add(new Bloco(j.getFirst(), j.getLast(), false, dia));
				continue;
			}
			for (int i = 0; i + 1 < j.size(); i += 2) {
				blocos.add(new Bloco(j.get(i), j.get(i + 1), true, dia));
			}
		}
		Map<LocalDate, Pior> piores = new HashMap<>();
		for (int i = 1; i < blocos.size(); i++) {
			Bloco entrada = blocos.get(i);
			Instant janela = entrada.inicio().minus(Duration.ofHours(24));
			boolean medido = true;
			long maior = -1;
			Instant de = null;
			int k = i;
			for (; k >= 1; k--) {
				Bloco depois = blocos.get(k);
				Bloco antes = blocos.get(k - 1);
				if (!depois.inicio().isAfter(janela)) {
					break;
				}
				if (!antes.conhecido() && antes.fim().isAfter(janela)) {
					medido = false;
					break;
				}
				long minutos = Duration.between(antes.fim(), depois.inicio()).toMinutes();
				if (minutos > maior) {
					maior = minutos;
					de = antes.fim();
				}
			}
			// Chegou à primeira batida conhecida ainda dentro da janela: o descanso antes dela não se mede.
			if (k == 0 && blocos.getFirst().inicio().isAfter(janela)) {
				medido = false;
			}
			if (!medido || maior >= minimo) {
				continue;
			}
			Pior atual = piores.get(entrada.dia());
			if (atual == null || maior < atual.minutos()) {
				piores.put(entrada.dia(), new Pior(entrada.inicio(), maior, de));
			}
		}
		Map<LocalDate, Infracao> infracoes = new HashMap<>();
		piores.forEach((dia, p) -> {
			String desde = hora(p.de()) + (dia(p.de()).equals(dia(p.entrada())) ? "" : " de " + DIA_MES.format(p.de()));
			String entrada = hora(p.entrada()) + (dia(p.entrada()).equals(dia) ? "" : " de " + DIA_MES.format(p.entrada()));
			infracoes.put(dia, new Infracao(DESCANSO, "Descanso curto",
					"Descansou só " + horas(p.minutos()) + " nas 24 horas antes da entrada das " + entrada + " (das "
							+ desde + " às " + hora(p.entrada()) + "). Mínimo: " + horas(minimo) + "."));
		});
		return infracoes;
	}

	/**
	 * RN-2 (047c): as viagens realizadas em sequência, sem uma pausa do mínimo entre elas (as menores não zeram a
	 * conta), formam um trecho de direção; mais que o limite, da saída da primeira à chegada da última, é "Direção
	 * contínua", no dia da primeira viagem.
	 * @param viagens em ordem de saída
	 */
	private static Map<LocalDate, List<Infracao>> direcaoContinua(List<Viagem> viagens, Map<UUID, LocalDate> dias,
			Limites limites) {
		Map<LocalDate, List<Infracao>> porDia = new HashMap<>();
		int i = 0;
		while (i < viagens.size()) {
			Viagem primeira = viagens.get(i);
			Instant fim = primeira.chegada();
			int j = i + 1;
			while (j < viagens.size()
					&& Duration.between(fim, viagens.get(j).saida()).toMinutes() < limites.pausaDaDirecao()) {
				if (viagens.get(j).chegada().isAfter(fim)) {
					fim = viagens.get(j).chegada();
				}
				j++;
			}
			long minutos = Duration.between(primeira.saida(), fim).toMinutes();
			if (minutos > limites.direcaoContinua()) {
				LocalDate dia = dias.getOrDefault(primeira.id(), dia(primeira.saida()));
				String ate = hora(fim) + (dia(fim).equals(dia(primeira.saida())) ? "" : " de " + DIA_MES.format(fim));
				porDia.computeIfAbsent(dia, d -> new ArrayList<>())
					.add(new Infracao(DIRECAO, "Direção contínua",
							"Dirigiu " + horas(minutos) + " sem pausa de " + duracao(limites.pausaDaDirecao()) + " (das "
									+ hora(primeira.saida()) + " às " + ate + "). Limite: "
									+ horas(limites.direcaoContinua()) + "."));
			}
			i = j;
		}
		return porDia;
	}

	private static Dia dia(LocalDate data, List<List<Instant>> jornadas, List<Viagem> viagens, Regras regras,
			List<Infracao> infracoes) {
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
		List<ViagemNoDia> noDia = viagens.stream().map(v -> {
			boolean fora = !incompleto && pares.stream()
				.noneMatch(p -> !v.saida().isBefore(p.entrada()) && !v.chegada().isAfter(p.saida()));
			return new ViagemNoDia(v, fora, fora ? motivoDoFora(v, pares) : null);
		}).toList();
		if (incompleto || batidas.isEmpty()) {
			return new Dia(data, batidas, List.of(), incompleto, null, 0, 0, 0, noDia, List.copyOf(infracoes));
		}
		long segundos = pares.stream().mapToLong(p -> Duration.between(p.entrada(), p.saida()).toSeconds()).sum();
		int trabalhado = (int) (segundos / 60);
		int extra = Math.max(0, trabalhado - regras.jornadaDiaria());
		boolean domingo = data.getDayOfWeek() == DayOfWeek.SUNDAY;
		long noturnoReal = pares.stream().mapToLong(p -> noturnoEmSegundos(p, regras)).sum();
		int noturno = (int) Math.round(noturnoReal / (double) regras.horaNoturna() * 60);
		List<Infracao> todas = new ArrayList<>(infracoes);
		todas.addAll(infracoesDoDiaCompleto(pares, trabalhado, extra, regras.limites()));
		return new Dia(data, batidas, List.copyOf(pares), false, trabalhado, domingo ? 0 : extra, domingo ? extra : 0,
				noturno, noDia, List.copyOf(todas));
	}

	/**
	 * RN-3 e RN-4 (047c), só no dia completo (RN-5): "Intervalo curto: maior intervalo de 0:40 numa jornada de 7:00.
	 * Mínimo: 1:00." e "Fez 2:30 de extra no dia. Limite: 2:00.".
	 */
	private static List<Infracao> infracoesDoDiaCompleto(List<Par> pares, int trabalhado, int extra, Limites l) {
		List<Infracao> infracoes = new ArrayList<>();
		List<Par> emOrdem = pares.stream().sorted(Comparator.comparing(Par::entrada)).toList();
		long maiorIntervalo = -1;
		for (int i = 1; i < emOrdem.size(); i++) {
			maiorIntervalo = Math.max(maiorIntervalo,
					Duration.between(emOrdem.get(i - 1).saida(), emOrdem.get(i).entrada()).toMinutes());
		}
		if (trabalhado > l.jornadaComIntervalo() && maiorIntervalo < l.intervaloMinimo()) {
			String qual = maiorIntervalo < 0 ? "nenhum intervalo" : "maior intervalo de " + horas(maiorIntervalo);
			infracoes.add(new Infracao(INTERVALO, "Intervalo curto", "Intervalo curto: " + qual + " numa jornada de "
					+ horas(trabalhado) + ". Mínimo: " + horas(l.intervaloMinimo()) + "."));
		}
		if (extra > l.extraMaxima()) {
			infracoes.add(new Infracao(EXTRA, "Extra acima de " + limiteCurto(l.extraMaxima()),
					"Fez " + horas(extra) + " de extra no dia. Limite: " + horas(l.extraMaxima()) + "."));
		}
		return infracoes;
	}

	/**
	 * O aviso da viagem fora do ponto com as horas (047c): "A viagem das 06:05 às 08:55 termina depois da saída batida
	 * às 08:10."
	 */
	static String motivoDoFora(Viagem v, List<Par> pares) {
		String viagem = "A viagem das " + hora(v.saida()) + " às " + hora(v.chegada());
		if (pares.isEmpty()) {
			return viagem + " não tem batida de ponto no dia.";
		}
		List<Par> cruzam = pares.stream()
			.filter(p -> p.entrada().isBefore(v.chegada()) && v.saida().isBefore(p.saida()))
			.sorted(Comparator.comparing(Par::entrada))
			.toList();
		if (cruzam.isEmpty()) {
			return viagem + " fica fora dos horários batidos.";
		}
		if (cruzam.size() > 1) {
			return viagem + " passa pelo intervalo das " + hora(cruzam.get(0).saida()) + " às "
					+ hora(cruzam.get(1).entrada()) + ".";
		}
		Par p = cruzam.getFirst();
		boolean antes = v.saida().isBefore(p.entrada());
		boolean depois = v.chegada().isAfter(p.saida());
		if (antes && depois) {
			return viagem + " começa antes da entrada batida às " + hora(p.entrada())
					+ " e termina depois da saída batida às " + hora(p.saida()) + ".";
		}
		if (antes) {
			return viagem + " começa antes da entrada batida às " + hora(p.entrada()) + ".";
		}
		return viagem + " termina depois da saída batida às " + hora(p.saida()) + ".";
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

	static String hora(Instant instante) {
		return HORA.format(instante);
	}

	/** 590 minutos viram "9:50"; 240, "4:00" (como na Fadiga). */
	static String horas(long minutos) {
		return minutos / 60 + ":" + String.format("%02d", minutos % 60);
	}

	/** A pausa na frase: "30 min" abaixo de uma hora, "1:30" a partir dela. */
	static String duracao(int minutos) {
		return minutos < 60 ? minutos + " min" : horas(minutos);
	}

	/** O limite no selo: "2 h" em horas cheias, "1:30" fora delas. */
	static String limiteCurto(int minutos) {
		return minutos % 60 == 0 ? minutos / 60 + " h" : horas(minutos);
	}

}
