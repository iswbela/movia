package br.com.movia.manutencao.internal;

import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * Manutenção só para ver (demanda 024): o kanban das OS, o detalhe, o plano preventivo e a aba
 * Manutenção da ficha do ônibus. Os 5 perfis da gestão veem (CA-6); o cliente e o motorista recebem
 * 403. Sem nenhuma ação nesta demanda.
 */
@RestController
@RequestMapping("/api/manutencao")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO', 'MANUTENCAO')")
class ManutencaoController {

	private final ServicoDeManutencao servico;

	ManutencaoController(ServicoDeManutencao servico) {
		this.servico = servico;
	}

	@GetMapping("/os")
	List<ServicoDeManutencao.OrdemDeServico> kanban() {
		return servico.doKanban();
	}

	@GetMapping("/os/{id}")
	ServicoDeManutencao.OrdemDeServico detalhe(@PathVariable UUID id) {
		return servico.buscar(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "OS não encontrada."));
	}

	@GetMapping("/plano")
	List<ServicoDeManutencao.ItemDoPlano> plano() {
		return servico.plano();
	}

	@GetMapping("/onibus/{id}")
	ServicoDeManutencao.DoOnibus doOnibus(@PathVariable UUID id) {
		return servico.abaDoOnibus(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ônibus não encontrado."));
	}

}
