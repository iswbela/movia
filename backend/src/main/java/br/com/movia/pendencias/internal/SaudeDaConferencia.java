package br.com.movia.pendencias.internal;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.stereotype.Component;

/**
 * O indicador de saúde da conferência de prazos para a equipe Movia (017b, RN-18), em
 * {@code /actuator/health/prazos}: quantas empresas ativas estão sem conferência concluída hoje, sem nome
 * de empresa nem dado de negócio. Fica sempre UP (ou UNKNOWN, se não der para ler): uma conferência
 * atrasada não derruba a aplicação nem a verificação de saúde do contêiner. A leitura passa por cada
 * empresa no contexto dela e é guardada por um minuto.
 */
@Component("conferenciaDePrazosHealthIndicator")
class SaudeDaConferencia implements HealthIndicator {

	private static final Logger log = LoggerFactory.getLogger(SaudeDaConferencia.class);
	private static final Duration VALIDADE = Duration.ofMinutes(1);

	private record Leitura(Instant em, Health saude) {
	}

	private final ConferenciaDePrazos conferencia;
	private final Clock relogio;
	private volatile Leitura ultima;

	SaudeDaConferencia(ConferenciaDePrazos conferencia, Optional<Clock> relogio) {
		this.conferencia = conferencia;
		this.relogio = relogio.orElse(Clock.systemUTC());
	}

	@Override
	public Health health() {
		Leitura l = ultima;
		Instant agora = relogio.instant();
		if (l != null && l.em().plus(VALIDADE).isAfter(agora) && !l.em().isAfter(agora)) {
			return l.saude();
		}
		Health saude = ler();
		ultima = new Leitura(agora, saude);
		return saude;
	}

	/** Lê de novo, sem o que estava guardado (os testes e o suporte). */
	Health lerAgora() {
		ultima = null;
		return health();
	}

	private Health ler() {
		try {
			long sem = conferencia.situacaoDasEmpresas().values().stream().filter(s -> !"em_dia".equals(s)).count();
			return Health.up().withDetail("empresasAtivasSemConferenciaConcluidaHoje", sem).build();
		}
		catch (RuntimeException erro) {
			log.error("Conferência de prazos: não foi possível ler a situação das empresas", erro);
			return Health.unknown().build();
		}
	}

}
