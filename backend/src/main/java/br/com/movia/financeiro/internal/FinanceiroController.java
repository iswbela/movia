package br.com.movia.financeiro.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.Optional;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * A tela do Financeiro (demandas 030a e 030b), só para ver: as contas numa chamada e o caixa projetado noutra;
 * período, filtros, abas, busca e ordem ficam na tela. Só administrador, diretor e administrativo (RN-17); os outros perfis recebem 403.
 */
@RestController
@RequestMapping("/api/financeiro")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO')")
class FinanceiroController {

	private final ServicoDoFinanceiro servico;
	private final Clock relogio;

	FinanceiroController(ServicoDoFinanceiro servico, Optional<Clock> relogio) {
		this.servico = servico;
		this.relogio = relogio.orElse(Clock.system(ServicoDoFinanceiro.FUSO));
	}

	@GetMapping
	ServicoDoFinanceiro.Painel consultar() {
		return servico.consultar(ZonedDateTime.ofInstant(relogio.instant(), ServicoDoFinanceiro.FUSO));
	}

	/** O caixa projetado dos próximos 30 dias (030b), à parte: se falhar, o resto da tela continua (CA-11). */
	@GetMapping("/caixa")
	CaixaProjetado.Caixa caixa() {
		return servico.caixa(LocalDate.ofInstant(relogio.instant(), ServicoDoFinanceiro.FUSO));
	}

}
