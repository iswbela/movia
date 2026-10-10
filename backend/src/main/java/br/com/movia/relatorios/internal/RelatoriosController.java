package br.com.movia.relatorios.internal;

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
 * Relatório do mês por cliente, só para ver (demanda 029). Administrador, diretor, administrativo e tráfego
 * (RN-4); manutenção, motorista e cliente recebem 403.
 */
@RestController
@RequestMapping("/api/relatorios")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')")
class RelatoriosController {

	private final ServicoDeRelatorios servico;
	private final Clock relogio;

	RelatoriosController(ServicoDeRelatorios servico, Optional<Clock> relogio) {
		this.servico = servico;
		this.relogio = relogio.orElse(Clock.system(ServicoDeRelatorios.FUSO));
	}

	/** {@code mes}: "2026-09"; sem ele, o mês anterior ao de hoje [HIPÓTESE]. */
	@GetMapping
	ServicoDeRelatorios.Relatorio doMes(@RequestParam(required = false) String mes) {
		LocalDate hoje = LocalDate.ofInstant(relogio.instant(), ServicoDeRelatorios.FUSO);
		YearMonth escolhido;
		if (mes == null || mes.isBlank()) {
			escolhido = YearMonth.from(hoje).minusMonths(1);
		} else {
			try {
				escolhido = YearMonth.parse(mes);
			} catch (DateTimeParseException e) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Mês inválido: use AAAA-MM.");
			}
		}
		return servico.doMes(escolhido, hoje);
	}

}
