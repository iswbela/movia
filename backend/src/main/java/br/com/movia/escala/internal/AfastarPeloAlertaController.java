package br.com.movia.escala.internal;

import java.util.List;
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
 * "Afastar" a partir da linha de Alertas (demanda 044): a situação de hoje dos motoristas das linhas de documento
 * vencido (a segunda chamada da tela de Alertas), a prévia do modal, a confirmação e o "Desfazer". A situação é vista
 * por quem vê a Escala (o administrativo vê o contexto e o selo, sem "Afastar"); a prévia, a confirmação e o desfazer
 * são de quem troca a escala (015b, RN-13). Manutenção, motorista e cliente recebem 403.
 */
@RestController
@RequestMapping("/api/escala/afastar-pelo-alerta")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')")
class AfastarPeloAlertaController {

	private final AfastarPeloAlerta afastar;

	AfastarPeloAlertaController(AfastarPeloAlerta afastar) {
		this.afastar = afastar;
	}

	/** RN-1, RN-2 e RN-9: a situação de hoje dos motoristas pedidos (só os com documento obrigatório vencido). */
	@GetMapping
	List<AfastarPeloAlerta.Situacao> situacoes(@RequestParam(required = false) List<UUID> motoristas) {
		return afastar.situacoes(motoristas);
	}

	/** O modal "Afastar Rogério Campos" (RN-4 a RN-8). */
	@GetMapping("/{motorista}")
	@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'TRAFEGO')")
	AfastarPeloAlerta.Previa previa(@PathVariable UUID motorista) {
		return afastar.previa(motorista);
	}

	/** A confirmação (RN-8), numa transação só. */
	@PostMapping("/{motorista}")
	@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'TRAFEGO')")
	AfastarPeloAlerta.Feito confirmar(@PathVariable UUID motorista, @RequestBody AfastarPeloAlerta.Pedido pedido) {
		return afastar.confirmar(motorista, pedido);
	}

	/** @param acoes as ações devolvidas pela confirmação */
	record PedidoDeDesfazer(List<UUID> acoes) {
	}

	/** "Desfazer" (RN-10), numa transação só. */
	@PostMapping("/{motorista}/desfazer")
	@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'TRAFEGO')")
	AfastarPeloAlerta.Situacao desfazer(@PathVariable UUID motorista, @RequestBody PedidoDeDesfazer pedido) {
		return afastar.desfazer(motorista, pedido == null ? null : pedido.acoes());
	}

}
