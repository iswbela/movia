package br.com.movia.fadiga.internal;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * O descanso em 24 horas dos motoristas (demanda 045, RN-4), sem banco: recebe as viagens. Para cada viagem do
 * dia, olha as 24 horas antes da saída e acha o maior tempo sem viagem que termina nelas (inclusive na própria
 * saída); vale o pior do dia. Na dupla pegada, o intervalo longo entre as pegadas conta como descanso. Horários
 * previstos; viagens sobrepostas do mesmo motorista contam uma vez.
 */
final class CalculoDoDescanso {

	/** Começo da faixa do dia (04h), como na escala (015a): saída antes disso é da madrugada seguinte. */
	private static final LocalTime INICIO_DO_DIA = LocalTime.of(4, 0);
	/** Quantos dias antes do dia a busca do descanso alcança. */
	static final int DIAS_ANTES = 7;

	private static final Set<String> CONTAM = Set.of("programada", "em_andamento", "concluida");
	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");
	private static final DateTimeFormatter DIA_MES = DateTimeFormatter.ofPattern("dd/MM");

	/**
	 * Uma viagem como o cálculo a vê.
	 * @param saida "HH:mm" previsto
	 * @param chegada "HH:mm" previsto; antes da saída, é do dia seguinte; nula, a viagem não tem duração
	 */
	record Viagem(UUID id, String numero, LocalDate data, String saida, String chegada, String status, String tipo,
			String sentido, String linha, String turno, UUID motoristaId, String motorista) {

		boolean conta() {
			return motoristaId != null && saida != null && CONTAM.contains(status);
		}

		LocalDateTime inicio() {
			LocalTime hora = LocalTime.parse(saida);
			return (hora.isBefore(INICIO_DO_DIA) ? data.plusDays(1) : data).atTime(hora);
		}

		LocalDateTime fim() {
			if (chegada == null) {
				return inicio();
			}
			LocalDateTime fim = inicio().toLocalDate().atTime(LocalTime.parse(chegada));
			return fim.isBefore(inicio()) ? fim.plusDays(1) : fim;
		}

	}

	/**
	 * O descanso de um motorista num dia.
	 * @param viagem a viagem do dia cujas 24 horas anteriores tiveram o menor "maior descanso"
	 * @param de começo do descanso que definiu o valor (chegada de uma viagem)
	 * @param ate fim desse descanso (saída da viagem seguinte)
	 * @param doDia as viagens que contam no dia, pela saída
	 * @param nas24Horas as viagens que contam nas 24 horas antes da saída de {@code viagem}, e ela
	 */
	record Descanso(UUID motoristaId, String motorista, LocalDate dia, int minutos, Viagem viagem, LocalDateTime de,
			LocalDateTime ate, List<Viagem> doDia, List<Viagem> nas24Horas) {
	}

	private record Bloco(LocalDateTime inicio, LocalDateTime fim) {
	}

	/** Um tempo sem viagem; {@code inicio} nulo antes da primeira viagem conhecida (descanso não medido). */
	private record Intervalo(LocalDateTime inicio, LocalDateTime fim) {

		long minutos() {
			return inicio == null ? Long.MAX_VALUE : Duration.between(inicio, fim).toMinutes();
		}

	}

	private CalculoDoDescanso() {
	}

	/**
	 * Os descansos abaixo de {@code minimo} de {@code inicio} a {@code fim}, inclusive, do mais recente para o
	 * mais antigo pela saída da viagem que definiu cada um.
	 * @param viagens de {@code inicio} − 7 dias a {@code fim}, em qualquer ordem e status
	 */
	static List<Descanso> curtos(LocalDate inicio, LocalDate fim, List<Viagem> viagens, int minimo) {
		Map<UUID, List<Viagem>> porMotorista = porMotorista(viagens);
		List<Descanso> curtos = new ArrayList<>();
		for (LocalDate dia = inicio; !dia.isAfter(fim); dia = dia.plusDays(1)) {
			for (List<Viagem> doMotorista : porMotorista.values()) {
				descanso(dia, doMotorista).filter(d -> d.minutos() < minimo).ifPresent(curtos::add);
			}
		}
		curtos.sort(Comparator.comparing((Descanso d) -> d.viagem().inicio()).reversed()
			.thenComparing(Descanso::motorista, Comparator.nullsLast(Comparator.naturalOrder())));
		return curtos;
	}

	/**
	 * O descanso de um motorista num dia; vazio sem viagem dele no dia ou sem viagem nos 7 dias anteriores.
	 * @param viagens de {@code dia} − 7 dias a {@code dia}
	 */
	static Optional<Descanso> doMotorista(UUID motorista, LocalDate dia, List<Viagem> viagens) {
		List<Viagem> doMotorista = porMotorista(viagens).get(motorista);
		return doMotorista == null ? Optional.empty() : descanso(dia, doMotorista);
	}

	/**
	 * O maior descanso nas 24 horas antes da saída de uma viagem (a frase do evento, RN-8); vazio sem a viagem,
	 * sem motorista ou sem viagem dele nos 7 dias anteriores.
	 * @param viagens do dia da viagem − 7 dias ao dia da viagem
	 */
	static Optional<Integer> antesDa(UUID viagem, List<Viagem> viagens) {
		Viagem alvo = viagens.stream().filter(v -> v.id().equals(viagem) && v.conta()).findFirst().orElse(null);
		if (alvo == null) {
			return Optional.empty();
		}
		LocalDate busca = alvo.data().minusDays(DIAS_ANTES);
		List<Viagem> doMotorista = porMotorista(viagens).get(alvo.motoristaId()).stream()
			.filter(v -> !v.data().isBefore(busca) && !v.data().isAfter(alvo.data()))
			.toList();
		Intervalo maior = maior(intervalos(blocos(doMotorista)), alvo.inicio());
		return maior == null || maior.inicio() == null ? Optional.empty() : Optional.of((int) maior.minutos());
	}

	private static List<Intervalo> intervalos(List<Bloco> blocos) {
		List<Intervalo> intervalos = new ArrayList<>();
		intervalos.add(new Intervalo(null, blocos.getFirst().inicio()));
		for (int i = 1; i < blocos.size(); i++) {
			intervalos.add(new Intervalo(blocos.get(i - 1).fim(), blocos.get(i).inicio()));
		}
		return intervalos;
	}

	/** O maior intervalo que termina nas 24 horas antes de {@code saida}, inclusive nela. */
	private static Intervalo maior(List<Intervalo> intervalos, LocalDateTime saida) {
		LocalDateTime janela = saida.minusHours(24);
		return intervalos.stream()
			.filter(i -> i.fim().isAfter(janela) && !i.fim().isAfter(saida))
			.max(Comparator.comparingLong(Intervalo::minutos))
			.orElse(null);
	}

	private static Map<UUID, List<Viagem>> porMotorista(List<Viagem> viagens) {
		Map<UUID, List<Viagem>> porMotorista = new LinkedHashMap<>();
		viagens.stream()
			.filter(Viagem::conta)
			.sorted(Comparator.comparing(Viagem::inicio).thenComparing(Viagem::numero))
			.forEach(v -> porMotorista.computeIfAbsent(v.motoristaId(), k -> new ArrayList<>()).add(v));
		return porMotorista;
	}

	/** @param todas as viagens que contam do motorista, pela saída */
	private static Optional<Descanso> descanso(LocalDate dia, List<Viagem> todas) {
		List<Viagem> doDia = todas.stream().filter(v -> v.data().equals(dia)).toList();
		if (doDia.isEmpty()) {
			return Optional.empty();
		}
		LocalDate busca = dia.minusDays(DIAS_ANTES);
		List<Viagem> ateODia = todas.stream()
			.filter(v -> !v.data().isBefore(busca) && !v.data().isAfter(dia))
			.toList();
		List<Intervalo> intervalos = intervalos(blocos(ateODia));
		Viagem piorViagem = null;
		Intervalo pior = null;
		for (Viagem v : doDia) {
			Intervalo maior = maior(intervalos, v.inicio());
			if (maior != null && (pior == null || maior.minutos() < pior.minutos())) {
				pior = maior;
				piorViagem = v;
			}
		}
		if (pior == null || pior.inicio() == null) {
			return Optional.empty();
		}
		LocalDateTime saida = piorViagem.inicio();
		List<Viagem> nas24Horas = ateODia.stream()
			.filter(v -> v.fim().isAfter(saida.minusHours(24)) && !v.inicio().isAfter(saida))
			.toList();
		return Optional.of(new Descanso(piorViagem.motoristaId(), piorViagem.motorista(), dia, (int) pior.minutos(),
				piorViagem, pior.inicio(), pior.fim(), doDia, nas24Horas));
	}

	/** As viagens em blocos contínuos: as sobrepostas ou encostadas viram uma. */
	private static List<Bloco> blocos(List<Viagem> viagens) {
		List<Bloco> blocos = new ArrayList<>();
		viagens.stream().sorted(Comparator.comparing(Viagem::inicio)).forEach(v -> {
			Bloco ultimo = blocos.isEmpty() ? null : blocos.getLast();
			if (ultimo != null && !v.inicio().isAfter(ultimo.fim())) {
				if (v.fim().isAfter(ultimo.fim())) {
					blocos.set(blocos.size() - 1, new Bloco(ultimo.inicio(), v.fim()));
				}
			}
			else {
				blocos.add(new Bloco(v.inicio(), v.fim()));
			}
		});
		return blocos;
	}

	/**
	 * "Nas 24 horas antes da volta 037 (18:05), o maior descanso foi de 9:50 (das 07:50 às 17:40). Mínimo:
	 * 11:00." Com o descanso começando em outro dia, o dia vai junto ("das 23:20 de 05/10 às 07:25").
	 */
	static String frase(Descanso d, int minimo) {
		Viagem v = d.viagem();
		String viagem = "extra".equals(v.tipo()) ? "viagem extra" : v.sentido() == null ? "viagem" : v.sentido();
		String de = HORA.format(d.de()) + (d.de().toLocalDate().equals(d.ate().toLocalDate()) ? ""
				: " de " + DIA_MES.format(d.de()));
		return "Nas 24 horas antes da " + viagem + " " + v.numero() + " (" + v.saida() + "), o maior descanso foi de "
				+ horas(d.minutos()) + " (das " + de + " às " + HORA.format(d.ate()) + "). Mínimo: " + horas(minimo)
				+ ".";
	}

	/** A frase curta da lista (045c, RN-6): "Descansou só 9:50 nas 24 horas antes da volta 037 (18:05). Mínimo: 11:00." */
	static String resumo(Descanso d, int minimo) {
		Viagem v = d.viagem();
		String viagem = "extra".equals(v.tipo()) ? "viagem extra" : v.sentido() == null ? "viagem" : v.sentido();
		return "Descansou só " + horas(d.minutos()) + " nas 24 horas antes da " + viagem + " " + v.numero() + " ("
				+ v.saida() + "). Mínimo: " + horas(minimo) + ".";
	}

	/** 590 minutos viram "9:50"; 660, "11:00". */
	static String horas(long minutos) {
		return minutos / 60 + ":" + String.format("%02d", minutos % 60);
	}

}
