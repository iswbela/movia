package br.com.movia.medicoes.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Medições só para ver (demanda 026): a lista de uma competência (o mês anterior, sem o parâmetro) e o
 * detalhe com os itens, as falhas e o histórico. Só administrador, diretor e administrativo (RN-6); os
 * outros perfis recebem 403.
 */
@RestController
@RequestMapping("/api/medicoes")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO')")
class MedicoesController {

	private final ServicoDeMedicoes servico;
	private final Clock relogio;

	MedicoesController(ServicoDeMedicoes servico, Optional<Clock> relogio) {
		this.servico = servico;
		this.relogio = relogio.orElse(Clock.system(ServicoDeMedicoes.FUSO));
	}

	/** {@code competencia}: "2026-09"; sem ela, o mês anterior ao de hoje. */
	@GetMapping
	ServicoDeMedicoes.Lista listar(@RequestParam(required = false) String competencia) {
		YearMonth mes;
		if (competencia == null || competencia.isBlank()) {
			mes = YearMonth.from(LocalDate.ofInstant(relogio.instant(), ServicoDeMedicoes.FUSO)).minusMonths(1);
		} else {
			try {
				mes = YearMonth.parse(competencia);
			} catch (DateTimeParseException e) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Competência inválida: use AAAA-MM.");
			}
		}
		return servico.listar(mes);
	}

	@GetMapping("/{id}")
	ServicoDeMedicoes.Medicao detalhe(@PathVariable UUID id) {
		return servico.buscar(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Medição não encontrada."));
	}

}
