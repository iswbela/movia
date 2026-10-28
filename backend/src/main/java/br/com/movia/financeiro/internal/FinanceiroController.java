package br.com.movia.financeiro.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.Optional;
import java.util.UUID;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import br.com.movia.empresas.Pode;

/**
 * A tela do Financeiro (demandas 030a a 030d): as contas numa chamada e o caixa projetado noutra, a gaveta da
 * conta e o registro da cobrança pelo WhatsApp (030d);
 * período, filtros, abas, busca e ordem ficam na tela. Só administrador, diretor e administrativo (RN-17); os outros perfis recebem 403.
 */
@RestController
@RequestMapping("/api/financeiro")
@PreAuthorize(Pode.ACESSAR_FINANCEIRO)
class FinanceiroController {

	private final ServicoDoFinanceiro servico;
	private final DeOndeVem deOndeVem;
	private final CobrancasDasContas cobrancas;
	private final Clock relogio;

	FinanceiroController(ServicoDoFinanceiro servico, DeOndeVem deOndeVem, CobrancasDasContas cobrancas,
			Optional<Clock> relogio) {
		this.servico = servico;
		this.deOndeVem = deOndeVem;
		this.cobrancas = cobrancas;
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

	/** "De onde vem" a conta (030d, RN-3 e RN-4); 404 se a conta não existe na empresa da sessão (RN-13). */
	@GetMapping("/contas/{id}")
	DeOndeVem.Gaveta gaveta(@PathVariable UUID id) {
		return deOndeVem.daConta(id, LocalDate.ofInstant(relogio.instant(), ServicoDoFinanceiro.FUSO))
			.orElseThrow(ProblemaDoFinanceiro::contaNaoEncontrada);
	}

	/** Registra a cobrança da nota vencida pelo WhatsApp (030d, RN-7 e RN-8). */
	@PostMapping("/contas/{id}/cobrancas")
	@PreAuthorize(Pode.LANCAR_CONTAS)
	CobrancasDasContas.Cobranca cobrar(@PathVariable UUID id, @RequestBody CobrancasDasContas.Pedido pedido) {
		return cobrancas.cobrar(id, pedido);
	}

}
