package br.com.movia.ocorrencias.internal;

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

import br.com.movia.empresas.Perfil;
import br.com.movia.empresas.UsuarioLogado;
import br.com.movia.ocorrencias.OcorrenciasDaEmpresa;

/**
 * Ocorrências só para ver (demanda 023): a lista (toda, ou a de uma viagem para o painel da viagem) e o
 * detalhe com o histórico. Os 5 perfis da gestão; a manutenção vê só as de veículo (RN-4). Motorista e
 * cliente recebem 403.
 */
@RestController
@RequestMapping("/api/ocorrencias")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO', 'MANUTENCAO')")
class OcorrenciasController {

	private final ServicoDeOcorrencias servico;

	OcorrenciasController(ServicoDeOcorrencias servico) {
		this.servico = servico;
	}

	@GetMapping
	List<OcorrenciasDaEmpresa.Resumo> listar(@RequestParam(required = false) UUID viagem) {
		return servico.listar(perfil(), viagem);
	}

	@GetMapping("/{id}")
	ServicoDeOcorrencias.Ocorrencia detalhe(@PathVariable UUID id) {
		return servico.buscar(id, perfil())
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Ocorrência não encontrada."));
	}

	private static Perfil perfil() {
		return UsuarioLogado.atual().orElseThrow().perfil();
	}

}
