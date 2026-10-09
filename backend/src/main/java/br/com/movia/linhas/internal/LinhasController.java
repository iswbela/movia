package br.com.movia.linhas.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import br.com.movia.linhas.LinhasDaEmpresa;

/** Linhas e pontos (demanda 014b), só leitura, para os mesmos perfis de Clientes e contratos (RN-3). */
@RestController
@RequestMapping("/api/linhas")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')")
class LinhasController {

	private final LinhasDaEmpresa linhas;

	LinhasController(LinhasDaEmpresa linhas) {
		this.linhas = linhas;
	}

	/** Com {@code contrato}, só as linhas dele (aba Linhas e pontos da ficha do contrato). */
	@GetMapping
	List<LinhasDaEmpresa.Resumo> listar(@RequestParam(required = false) UUID contrato) {
		return linhas.listar(contrato);
	}

	@GetMapping("/{id}")
	LinhasDaEmpresa.Linha ficha(@PathVariable UUID id) {
		return linhas.buscar(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Linha não encontrada."));
	}

}
