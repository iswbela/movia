package br.com.movia.rentabilidade.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.Optional;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Rentabilidade por contrato (demanda 028): a tabela de uma competência (o mês anterior, sem o parâmetro).
 * Só administrador, diretor e administrativo (RN-5); os outros perfis recebem 403.
 */
@RestController
@RequestMapping("/api/rentabilidade")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO')")
class RentabilidadeController {

	private final ServicoDeRentabilidade servico;
	private final Clock relogio;

	RentabilidadeController(ServicoDeRentabilidade servico, Optional<Clock> relogio) {
		this.servico = servico;
		this.relogio = relogio.orElse(Clock.system(ServicoDeRentabilidade.FUSO));
	}

	/** {@code competencia}: "2026-09"; sem ela, o mês anterior ao de hoje. */
	@GetMapping
	ServicoDeRentabilidade.Tabela listar(@RequestParam(required = false) String competencia) {
		YearMonth mes;
		if (competencia == null || competencia.isBlank()) {
			mes = YearMonth.from(LocalDate.ofInstant(relogio.instant(), ServicoDeRentabilidade.FUSO)).minusMonths(1);
		} else {
			try {
				mes = YearMonth.parse(competencia);
			} catch (DateTimeParseException e) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Competência inválida: use AAAA-MM.");
			}
		}
		return servico.tabela(mes);
	}

}
