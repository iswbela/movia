package br.com.movia.viagens.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.util.List;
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

import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Viagens só para ver (demanda 018a): a lista de cada aba e o detalhe. Só administrador, diretor,
 * administrativo e tráfego (RN-6); os outros perfis recebem 403.
 */
@RestController
@RequestMapping("/api/viagens")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')")
class ViagensController {

	private final ServicoDeViagens servico;
	private final Clock relogio;

	ViagensController(ServicoDeViagens servico, Optional<Clock> relogio) {
		this.servico = servico;
		this.relogio = relogio.orElse(Clock.system(ServicoDeViagens.FUSO));
	}

	/** {@code aba}: {@code aconteceram} (padrão), {@code hoje} ou {@code marcadas}. */
	@GetMapping
	List<ViagensDaEmpresa.Resumo> listar(@RequestParam(defaultValue = "aconteceram") String aba) {
		ServicoDeViagens.Aba qual = switch (aba) {
			case "aconteceram" -> ServicoDeViagens.Aba.ACONTECERAM;
			case "hoje" -> ServicoDeViagens.Aba.HOJE;
			case "marcadas" -> ServicoDeViagens.Aba.MARCADAS;
			default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Aba desconhecida.");
		};
		return servico.daAba(qual, LocalDate.ofInstant(relogio.instant(), ServicoDeViagens.FUSO));
	}

	@GetMapping("/{id}")
	ViagensDaEmpresa.Viagem detalhe(@PathVariable UUID id) {
		return servico.buscar(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Viagem não encontrada."));
	}

}
