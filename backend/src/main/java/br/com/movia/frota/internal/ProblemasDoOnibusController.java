package br.com.movia.frota.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.empresas.UsuarioLogado;

/**
 * A aba Problemas da ficha do ônibus (demanda 037c, RN-18 e RN-20): os 5 perfis da gestão, cada fonte com a
 * regra dela; motorista e cliente recebem 403. De outra empresa, o ônibus não existe (404, pelo RLS).
 */
@RestController
@RequestMapping("/api/onibus")
class ProblemasDoOnibusController {

	private final ServicoDeOnibus servico;
	private final ProblemasDoOnibus problemas;

	ProblemasDoOnibusController(ServicoDeOnibus servico, ProblemasDoOnibus problemas) {
		this.servico = servico;
		this.problemas = problemas;
	}

	@GetMapping("/{id}/problemas")
	@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO', 'MANUTENCAO')")
	List<ProblemasDoOnibus.Problema> problemas(@PathVariable UUID id) {
		return problemas.doOnibus(servico.buscar(id).getId(), UsuarioLogado.atual().orElseThrow().perfil());
	}

}
