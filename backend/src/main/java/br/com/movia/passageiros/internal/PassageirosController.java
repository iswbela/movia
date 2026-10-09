package br.com.movia.passageiros.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.passageiros.PassageirosDaEmpresa;

/** Passageiros (demanda 022), só leitura, para os mesmos perfis de Clientes e contratos (RN-3). */
@RestController
@RequestMapping("/api/passageiros")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')")
class PassageirosController {

	private final PassageirosDaEmpresa passageiros;

	PassageirosController(PassageirosDaEmpresa passageiros) {
		this.passageiros = passageiros;
	}

	/** Aba Passageiros da ficha da linha. */
	@GetMapping
	List<PassageirosDaEmpresa.Passageiro> daLinha(@RequestParam UUID linha) {
		return passageiros.daLinha(linha);
	}

	/** Aba Passageiros da ficha do contrato. */
	@GetMapping("/contagem")
	List<PassageirosDaEmpresa.ContagemDaLinha> contagem(@RequestParam UUID contrato) {
		return passageiros.contagemDoContrato(contrato);
	}

}
