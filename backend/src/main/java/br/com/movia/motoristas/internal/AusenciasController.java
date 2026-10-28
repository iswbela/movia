package br.com.movia.motoristas.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import br.com.movia.empresas.Pode;

/**
 * Aba Ausências da ficha do motorista (demanda 034, RN-15): veem administrador, diretor, administrativo e
 * tráfego; registram, editam e cancelam administrador, diretor e tráfego. Manutenção, motorista e cliente
 * recebem 403 em tudo. Motorista ou ausência de outra empresa: 404 (RLS).
 */
@RestController
@RequestMapping("/api/motoristas/{motorista}/ausencias")
@PreAuthorize(MotoristasController.VEEM)
class AusenciasController {

	static final String ALTERAM = Pode.REGISTRAR_AUSENCIAS;

	/** Editar: o painel manda a versão que abriu (RN-8) e os campos. Datas aaaa-mm-dd. */
	record Edicao(Integer versao, String tipo, String inicio, String fim, String observacao) {
	}

	record Cancelamento(Integer versao, String motivo) {
	}

	private final ServicoDeAusencias servico;

	AusenciasController(ServicoDeAusencias servico) {
		this.servico = servico;
	}

	@GetMapping
	List<ServicoDeAusencias.Linha> listar(@PathVariable UUID motorista) {
		return servico.listar(motorista);
	}

	/** As viagens programadas do motorista no período, para o aviso do painel (RN-12). */
	@GetMapping("/viagens")
	@PreAuthorize(ALTERAM)
	ServicoDeAusencias.Aviso viagens(@PathVariable UUID motorista, @RequestParam String inicio,
			@RequestParam String fim) {
		return servico.aviso(motorista, inicio, fim);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	@PreAuthorize(ALTERAM)
	ServicoDeAusencias.Linha registrar(@PathVariable UUID motorista, @RequestBody ServicoDeAusencias.Pedido pedido) {
		return servico.registrar(motorista, pedido);
	}

	@PutMapping("/{ausencia}")
	@PreAuthorize(ALTERAM)
	ServicoDeAusencias.Linha editar(@PathVariable UUID motorista, @PathVariable UUID ausencia,
			@RequestBody Edicao edicao) {
		return servico.editar(motorista, ausencia, edicao.versao(),
				new ServicoDeAusencias.Pedido(edicao.tipo(), edicao.inicio(), edicao.fim(), edicao.observacao()));
	}

	@PostMapping("/{ausencia}/cancelar")
	@PreAuthorize(ALTERAM)
	ServicoDeAusencias.Linha cancelar(@PathVariable UUID motorista, @PathVariable UUID ausencia,
			@RequestBody Cancelamento cancelamento) {
		return servico.cancelar(motorista, ausencia, cancelamento.versao(), cancelamento.motivo());
	}

}
