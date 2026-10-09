package br.com.movia.contratos.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import br.com.movia.contratos.ContratosDaEmpresa;

/**
 * Clientes e contratos (demanda 014a), só leitura. Veem administrador, diretor, administrativo e
 * tráfego; o tráfego não vê os valores de cobrança, glosa e reajuste, que são financeiro (RN-3).
 */
@RestController
@RequestMapping("/api/contratos")
@PreAuthorize(ContratosController.VEEM)
class ContratosController {

	static final String VEEM = "hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')";

	private final ContratosDaEmpresa contratos;

	ContratosController(ContratosDaEmpresa contratos) {
		this.contratos = contratos;
	}

	@GetMapping
	List<ContratosDaEmpresa.Resumo> listar() {
		return contratos.listar();
	}

	@GetMapping("/{id}")
	ContratosDaEmpresa.Contrato ficha(@PathVariable UUID id, Authentication sessao) {
		ContratosDaEmpresa.Contrato contrato = contratos.buscar(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Contrato não encontrado."));
		return veFinanceiro(sessao) ? contrato : contrato.semFinanceiro();
	}

	private static boolean veFinanceiro(Authentication sessao) {
		return sessao.getAuthorities().stream().noneMatch(a -> "ROLE_TRAFEGO".equals(a.getAuthority()));
	}

}
