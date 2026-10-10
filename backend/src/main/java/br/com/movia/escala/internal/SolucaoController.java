package br.com.movia.escala.internal;

import java.util.UUID;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Solução sugerida" e "Resolver agora" de um aviso de problema (demanda 016c): a solução do aviso ainda no
 * modal, a do aviso gravado (painel) e a aplicação. Os 5 perfis da gestão veem a solução (a manutenção, só a
 * de aviso de ônibus); cada opção do "Resolver agora" segue a permissão da 015b (trocar e avisar) e da 024c
 * (abrir OS), RN-17. Motorista e cliente recebem 403.
 */
@RestController
@RequestMapping("/api/solucao")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO', 'MANUTENCAO')")
class SolucaoController {

	private final SolucaoSugerida solucao;

	SolucaoController(SolucaoSugerida solucao) {
		this.solucao = solucao;
	}

	/** A solução do aviso que ainda está no modal (RN-1). */
	@GetMapping
	SolucaoSugerida.Solucao doRascunho(@RequestParam(required = false) String categoria,
			@RequestParam(required = false) UUID veiculoId, @RequestParam(required = false) UUID motoristaId,
			@RequestParam(required = false) Boolean impedeRodar) {
		return solucao.doRascunho(categoria, veiculoId, motoristaId, impedeRodar);
	}

	/** "Ver solução sugerida" no painel do aviso (RN-1). */
	@GetMapping("/avisos/{id}")
	SolucaoSugerida.Solucao doAviso(@PathVariable UUID id) {
		return solucao.doAviso(id);
	}

	/** "Resolver agora" (RN-6), tudo numa transação. */
	@PostMapping("/aplicar")
	SolucaoSugerida.Aplicada aplicar(@RequestBody SolucaoSugerida.Pedido pedido) {
		return solucao.aplicar(pedido);
	}

}
