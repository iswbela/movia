package br.com.movia.mapa.internal;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Optional;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Mapa (025 e 040): onde está cada ônibus, as linhas e os pontos, na posição estimada. Só
 * administrador, diretor, administrativo e tráfego (025 RN-5, 040 RN-13): as linhas são dados de contrato
 * e o painel mostra o telefone dos motoristas; manutenção, motorista e cliente recebem 403.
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
