package br.com.movia.plataforma.internal;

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
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.empresas.Pode;

/**
 * Plataforma › Planos (demanda 050e): só o admin Movia (RN-3). O Administrador do cliente e os outros perfis recebem
 * 403. Não há exclusão de plano: ele só fica inativo (RN-5).
 */
@RestController
@RequestMapping("/api/plataforma/planos")
@PreAuthorize(Pode.ADMIN_MOVIA)
class PlanosController {

	private final ServicoDePlanos servico;

	PlanosController(ServicoDePlanos servico) {
		this.servico = servico;
	}

	@GetMapping
	List<ServicoDePlanos.Plano> listar() {
		return servico.listar();
	}

	/** O catálogo de funcionalidades, com o nome exibido e a descrição (RN-1 e RN-4). */
	@GetMapping("/funcionalidades")
	List<ServicoDePlanos.FuncionalidadeDoPlano> funcionalidades() {
		return servico.funcionalidades();
	}

	@PutMapping("/funcionalidades/{codigo}")
	ServicoDePlanos.FuncionalidadeDoPlano alterarFuncionalidade(@PathVariable String codigo,
			@RequestBody ServicoDePlanos.PedidoDaFuncionalidade pedido) {
		return servico.alterarFuncionalidade(codigo, pedido);
	}

	@GetMapping("/{id}")
	ServicoDePlanos.Plano buscar(@PathVariable UUID id) {
		return servico.buscar(id);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	ServicoDePlanos.Plano criar(@RequestBody ServicoDePlanos.Pedido pedido) {
		return servico.criar(pedido);
	}

	@PutMapping("/{id}")
	ServicoDePlanos.Plano alterar(@PathVariable UUID id, @RequestBody ServicoDePlanos.Pedido pedido) {
		return servico.alterar(id, pedido);
	}

}
