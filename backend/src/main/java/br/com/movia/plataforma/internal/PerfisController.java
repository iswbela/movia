package br.com.movia.plataforma.internal;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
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
 * Plataforma › Perfis (demanda 050b): só o admin Movia (RN-1). O Administrador do cliente e os outros perfis
 * recebem 403.
 */
@RestController
@RequestMapping("/api/plataforma/perfis")
@PreAuthorize(Pode.ADMIN_MOVIA)
class PerfisController {

	private final ServicoDePerfis servico;

	PerfisController(ServicoDePerfis servico) {
		this.servico = servico;
	}

	@GetMapping
	List<ServicoDePerfis.Perfil> listar() {
		return servico.listar();
	}

	/** O catálogo de permissões por funcionalidade, para o painel (RN-4). */
	@GetMapping("/catalogo")
	List<ServicoDePerfis.Funcionalidade> catalogo() {
		return ServicoDePerfis.catalogo();
	}

	@GetMapping("/{codigo}")
	ServicoDePerfis.Perfil buscar(@PathVariable String codigo) {
		return servico.buscar(codigo);
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	ServicoDePerfis.Perfil criar(@RequestBody ServicoDePerfis.Pedido pedido) {
		return servico.criar(pedido);
	}

	@PutMapping("/{codigo}")
	ServicoDePerfis.Perfil alterar(@PathVariable String codigo, @RequestBody ServicoDePerfis.Pedido pedido) {
		return servico.alterar(codigo, pedido);
	}

	@DeleteMapping("/{codigo}")
	ResponseEntity<Void> excluir(@PathVariable String codigo) {
		servico.excluir(codigo);
		return ResponseEntity.noContent().build();
	}

}
