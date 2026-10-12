package br.com.movia.rentabilidade.internal;

import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * A Rentabilidade no Financeiro (demanda 030c, sobre os custos da 028): a seção "Os contratos parecem
 * rentáveis?" e a gaveta do contrato. Só leitura: as premissas mudadas na tela não chegam aqui (RN-7). Só
 * administrador, diretor e administrativo (RN-13); os outros perfis recebem 403.
 */
@RestController
@RequestMapping("/api/rentabilidade")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO')")
class RentabilidadeController {

	private final ServicoDeRentabilidade servico;

	RentabilidadeController(ServicoDeRentabilidade servico) {
		this.servico = servico;
	}

	/** A última competência com custos (RN-2), as premissas de referência e os contratos. */
	@GetMapping
	ServicoDeRentabilidade.Rentabilidade consultar() {
		return servico.consultar();
	}

	/** A gaveta do contrato (RN-9); 404 se o contrato não existe na empresa da sessão (RN-13). */
	@GetMapping("/contratos/{id}")
	ServicoDeRentabilidade.Gaveta gaveta(@PathVariable UUID id) {
		return servico.gaveta(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
	}

}
