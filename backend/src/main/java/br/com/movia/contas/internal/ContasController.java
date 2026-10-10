package br.com.movia.contas.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Optional;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Contas a pagar e a receber só para ver (demanda 027): o resumo e as contas dos próximos 30 dias, das duas
 * abas, numa chamada só; as abas e os filtros ficam na tela. Só administrador, diretor e administrativo
 * (RN-5); os outros perfis recebem 403.
 */
@RestController
@RequestMapping("/api/contas")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO')")
class ContasController {

	private final ServicoDeContas servico;
	private final Clock relogio;

	ContasController(ServicoDeContas servico, Optional<Clock> relogio) {
		this.servico = servico;
		this.relogio = relogio.orElse(Clock.system(ServicoDeContas.FUSO));
	}

	@GetMapping
	ServicoDeContas.Painel consultar() {
		return servico.consultar(LocalDate.ofInstant(relogio.instant(), ServicoDeContas.FUSO));
	}

}
