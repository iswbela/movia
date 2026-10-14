package br.com.movia.notificacoes.internal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Quando o resumo roda (020, RN-8): a cada minuto ({@code movia.resumo.verificacao}; "-" desliga), a partir da hora
 * do resumo. Depois que todos os envios do dia saíram ou falharam, descansa até o dia seguinte. No perfil local,
 * {@code movia.resumo.enviar-ao-subir} gera e envia o resumo do dia ao subir, fora do horário, para testar.
 */
@Component
class AgendadorDoResumo {

	private static final Logger log = LoggerFactory.getLogger(AgendadorDoResumo.class);

	private final ResumoDiario resumo;
	private final ConfiguracaoDoResumo config;
	private final Clock relogio;
	private final Environment ambiente;
	/** O dia que já terminou (nada pendente, nenhuma falha): não precisa olhar de novo. */
	private volatile LocalDate concluido;

	AgendadorDoResumo(ResumoDiario resumo, ConfiguracaoDoResumo config, Optional<Clock> relogio,
			Environment ambiente) {
		this.resumo = resumo;
		this.ambiente = ambiente;
		this.config = config;
		this.relogio = relogio.orElse(Clock.system(ResumoDiario.FUSO));
	}

	@Scheduled(cron = "${movia.resumo.verificacao:0 * * * * *}", zone = "America/Sao_Paulo")
	void verificar() {
		Instant agora = Instant.now(relogio);
		LocalDate dia = LocalDate.ofInstant(agora, ResumoDiario.FUSO);
		Instant hora = dia.atTime(config.horaDoDia()).atZone(ResumoDiario.FUSO).toInstant();
		if (dia.equals(concluido) || agora.isBefore(hora)) {
			return;
		}
		ResumoDiario.Resultado r = resumo.executar(agora);
		if (r.ligado() && r.falhas() == 0 && r.pendentes() == 0) {
			concluido = dia;
		}
	}

	@EventListener(ApplicationReadyEvent.class)
	void aoSubir() {
		if (!config.enviarAoSubir()) {
			return;
		}
		if (!ambiente.acceptsProfiles(Profiles.of("local"))) {
			log.warn("movia.resumo.enviar-ao-subir só vale no perfil local; ignorado.");
			return;
		}
		Instant agora = Instant.now(relogio);
		LocalTime hora = LocalTime.ofInstant(agora, ResumoDiario.FUSO).truncatedTo(ChronoUnit.MINUTES);
		log.info("Resumo diário disparado ao subir (perfil local), com a hora {}.", hora);
		resumo.executar(agora, hora);
	}

}
