package br.com.movia.mapa.internal;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

/**
 * Posição estimada de um veículo em viagem, sem rastreador (025, RN-3, toda em [HIPÓTESE]):
 * <ul>
 * <li>início = saída real (ou a prevista); duração = chegada prevista − saída prevista;</li>
 * <li>percentual = (agora − início) ÷ duração, arredondado e limitado entre 0 e 100; chegada estimada =
 * início + duração;</li>
 * <li>ida: sai do ponto 1 e passa no ponto k no minuto (minutos do ponto 1 − minutos do ponto k);</li>
 * <li>volta: sai da portaria e passa no ponto k no minuto (minutos do ponto k), na ordem inversa;</li>
 * <li>entre dois pontos, anda em linha reta, proporcional ao tempo; pontos sem coordenada são pulados;</li>
 * <li>a 100%, fica no último ponto do sentido.</li>
 * </ul>
 */
final class EstimativaDaPosicao {

	/** Um ponto da linha, como na {@code LinhasDaEmpresa}. */
	record Ponto(int ordem, String nome, int minutosAntesDaChegada, BigDecimal latitude, BigDecimal longitude) {
	}

	/**
	 * @param latitude nula quando a linha não tem nenhum ponto com coordenada (idem a longitude)
	 * @param anterior o último ponto por que o veículo passou (ou onde está)
	 * @param proximo o próximo ponto; nulo no fim do trajeto
	 * @param horaDoProximo quando passa no próximo; nula no fim do trajeto
	 */
	record Posicao(int percentual, LocalDateTime chegadaEstimada, Double latitude, Double longitude,
			String anterior, String proximo, LocalDateTime horaDoProximo) {
	}

	/** Um ponto com coordenada, no minuto em que o veículo passa por ele. */
	private record Passagem(Ponto ponto, int minuto) {
	}

	private EstimativaDaPosicao() {
	}

	/** @param volta {@code true} no sentido volta (sai da portaria) */
	static Posicao estimar(List<Ponto> pontos, boolean volta, LocalDateTime inicio,
			int duracaoMin, LocalDateTime agora) {
		List<Passagem> trajeto = trajeto(pontos, volta);
		double decorridos = Duration.between(inicio, agora).toSeconds() / 60.0;
		int percentual = duracaoMin <= 0 ? 100
				: (int) Math.max(0, Math.min(100, Math.round(decorridos * 100.0 / duracaoMin)));
		LocalDateTime chegada = inicio.plusMinutes(duracaoMin);
		if (trajeto.isEmpty()) {
			return new Posicao(percentual, chegada, null, null, null, null, null);
		}
		Passagem ultima = trajeto.getLast();
		if (percentual >= 100 || decorridos >= ultima.minuto()) {
			return new Posicao(percentual, chegada, lat(ultima), lon(ultima), ultima.ponto().nome(),
					null, null);
		}
		Passagem de = trajeto.getFirst();
		Passagem para = null;
		for (Passagem p : trajeto) {
			if (p.minuto() <= decorridos) {
				de = p;
			}
			else {
				para = p;
				break;
			}
		}
		if (para == null || decorridos <= de.minuto()) {
			Passagem proximo = para;
			return new Posicao(percentual, chegada, lat(de), lon(de), de.ponto().nome(),
					proximo == null ? null : proximo.ponto().nome(),
					proximo == null ? null : inicio.plusMinutes(proximo.minuto()));
		}
		double fracao = (decorridos - de.minuto()) / (para.minuto() - de.minuto());
		double latitude = lat(de) + fracao * (lat(para) - lat(de));
		double longitude = lon(de) + fracao * (lon(para) - lon(de));
		return new Posicao(percentual, chegada, latitude, longitude, de.ponto().nome(),
				para.ponto().nome(), inicio.plusMinutes(para.minuto()));
	}

	/**
	 * Um ponto do itinerário no sentido da viagem (040, RN-8).
	 * @param minuto quando o veículo passa por ele, desde o início
	 * @param latitude nula no ponto sem coordenada (idem a longitude)
	 */
	record PontoDoItinerario(String nome, int minuto, Double latitude, Double longitude) {
	}

	/**
	 * Todos os pontos na ordem do sentido, com ou sem coordenada, cada um no seu minuto desde o início, pela
	 * mesma regra da estimativa (040, RN-8: o itinerário do painel do ônibus).
	 */
	static List<PontoDoItinerario> itinerario(List<Ponto> pontos, boolean volta) {
		int doPrimeiro = pontos.stream()
			.min(Comparator.comparingInt(Ponto::ordem))
			.map(Ponto::minutosAntesDaChegada)
			.orElse(0);
		Comparator<Ponto> ordem = Comparator
			.comparingInt(p -> volta ? p.minutosAntesDaChegada() : doPrimeiro - p.minutosAntesDaChegada());
		ordem = ordem.thenComparingInt(p -> volta ? -p.ordem() : p.ordem());
		return pontos.stream()
			.sorted(ordem)
			.map(p -> new PontoDoItinerario(p.nome(),
					volta ? p.minutosAntesDaChegada() : doPrimeiro - p.minutosAntesDaChegada(),
					p.latitude() == null ? null : p.latitude().doubleValue(),
					p.longitude() == null ? null : p.longitude().doubleValue()))
			.toList();
	}

	/** Os pontos com coordenada na ordem do sentido, cada um no seu minuto desde o início. */
	private static List<Passagem> trajeto(List<Ponto> pontos, boolean volta) {
		int doPrimeiro = pontos.stream()
			.min(Comparator.comparingInt(Ponto::ordem))
			.map(Ponto::minutosAntesDaChegada)
			.orElse(0);
		List<Passagem> trajeto = new ArrayList<>();
		for (Ponto p : pontos) {
			if (p.latitude() != null && p.longitude() != null) {
				int minuto = volta ? p.minutosAntesDaChegada() : doPrimeiro - p.minutosAntesDaChegada();
				trajeto.add(new Passagem(p, minuto));
			}
		}
		Comparator<Passagem> ordem = Comparator.comparingInt(Passagem::minuto);
		ordem = ordem.thenComparingInt(p -> volta ? -p.ponto().ordem() : p.ponto().ordem());
		trajeto.sort(ordem);
		return trajeto;
	}

	private static double lat(Passagem p) {
		return p.ponto().latitude().doubleValue();
	}

	private static double lon(Passagem p) {
		return p.ponto().longitude().doubleValue();
	}

}
