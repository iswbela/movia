package br.com.movia.teste;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;

/** Relógio que o teste ajusta e avança, para prazos sem esperar o tempo passar. */
public final class RelogioDeTeste extends Clock {

	public static final ZoneId BRASILIA = ZoneId.of("America/Sao_Paulo");

	private final AtomicReference<Instant> agora;

	public RelogioDeTeste(Instant inicio) {
		this.agora = new AtomicReference<>(inicio);
	}

	/** Instante de uma data e hora de Brasília, ex.: {@code brasilia(2026, 10, 8, 10, 0, 0)}. */
	public static Instant brasilia(int ano, int mes, int dia, int hora, int minuto, int segundo) {
		return LocalDateTime.of(ano, mes, dia, hora, minuto, segundo).atZone(BRASILIA).toInstant();
	}

	public void ajustar(Instant instante) {
		agora.set(instante);
	}

	public void avancar(Duration duracao) {
		agora.updateAndGet(i -> i.plus(duracao));
	}

	@Override
	public Instant instant() {
		return agora.get();
	}

	@Override
	public ZoneId getZone() {
		return ZoneOffset.UTC;
	}

	@Override
	public Clock withZone(ZoneId zona) {
		throw new UnsupportedOperationException();
	}

}
