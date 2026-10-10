package br.com.movia.mapa.internal;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Optional;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Mapa (025): as linhas, os pontos e os veículos em viagem agora, na posição estimada. Só
 * administrador, diretor, administrativo e tráfego (RN-5): as linhas são dados de contrato, e
 * manutenção, motorista e cliente recebem 403.
 */
@RestController
@RequestMapping("/api/mapa")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')")
class MapaController {

	private final ServicoDoMapa servico;
	private final Clock relogio;

	MapaController(ServicoDoMapa servico, Optional<Clock> relogio) {
		this.servico = servico;
		this.relogio = relogio.orElse(Clock.system(ServicoDoMapa.FUSO));
	}

	@GetMapping
	ServicoDoMapa.Mapa mapa() {
		return servico.montar(LocalDateTime.ofInstant(relogio.instant(), ServicoDoMapa.FUSO));
	}

}
