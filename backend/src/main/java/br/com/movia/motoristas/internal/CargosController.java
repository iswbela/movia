package br.com.movia.motoristas.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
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

/**
 * Cargos dos operadores (demanda 051a, RN-4 e RN-8): veem quem vê a lista de operadores; criam, renomeiam e
 * excluem quem edita operadores. As constantes são as do cadastro, que a 050a troca por permissões.
 */
@RestController
@RequestMapping("/api/motoristas/cargos")
@PreAuthorize(MotoristasController.VEEM)
class CargosController {

	record Nome(String nome) {
	}

	private final ServicoDeCargos servico;

	CargosController(ServicoDeCargos servico) {
		this.servico = servico;
	}

	@GetMapping
	List<ServicoDeCargos.CargoDaLista> listar() {
		return servico.listar();
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	@PreAuthorize(MotoristasController.SO_ADMINISTRADOR)
	ServicoDeCargos.CargoDaLista criar(@RequestBody(required = false) Nome nome) {
		Cargo cargo = servico.criar(nome == null ? null : nome.nome());
		return new ServicoDeCargos.CargoDaLista(cargo.getId(), cargo.getNome(), false, null, 0);
	}

	@PutMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	@PreAuthorize(MotoristasController.SO_ADMINISTRADOR)
	void renomear(@PathVariable UUID id, @RequestBody(required = false) Nome nome) {
		servico.renomear(id, nome == null ? null : nome.nome());
	}

	@DeleteMapping("/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	@PreAuthorize(MotoristasController.SO_ADMINISTRADOR)
	void excluir(@PathVariable UUID id) {
		servico.excluir(id);
	}

}
