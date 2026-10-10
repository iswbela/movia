package br.com.movia.escala.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Optional;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Escala do dia só para ver (015a): o quadro de hoje, os conflitos calculados e quem está livre. Só
 * administrador, diretor, administrativo e tráfego (RN-8); manutenção, motorista e cliente recebem 403.
 */
@RestController
@RequestMapping("/api/escala")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')")
class EscalaController {

	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

	private final ServicoDaEscala servico;
	private final Clock relogio;

	EscalaController(ServicoDaEscala servico, Optional<Clock> relogio) {
		this.servico = servico;
		this.relogio = relogio.orElse(Clock.system(ServicoDaEscala.FUSO));
	}

	/** A escala de hoje, no horário de Brasília. */
	@GetMapping
	ServicoDaEscala.EscalaDoDia hoje() {
		var agora = relogio.instant().atZone(ServicoDaEscala.FUSO);
		return servico.montar(LocalDate.from(agora), agora.format(HORA));
	}

}
