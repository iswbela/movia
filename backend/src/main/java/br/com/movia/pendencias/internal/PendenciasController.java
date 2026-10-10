package br.com.movia.pendencias.internal;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.pendencias.internal.ServicoDePendencias.Aviso;
import br.com.movia.pendencias.internal.ServicoDePendencias.OpcaoDeAlvo;
import br.com.movia.pendencias.internal.ServicoDePendencias.Pendencia;
import br.com.movia.pendencias.internal.ServicoDePendencias.PessoaDaEquipe;
import br.com.movia.pendencias.internal.ServicoDePendencias.Repetido;
import br.com.movia.pendencias.internal.ServicoDePendencias.Troca;

/**
 * "Avisar um problema" e o painel da pendência (demanda 016b). Os 5 perfis da gestão avisam, leem,
 * trocam o responsável e assumem; a manutenção, só nas pendências de ônibus (RN-15). Motorista e
 * cliente recebem 403.
 */
@RestController
@RequestMapping("/api/pendencias")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO', 'MANUTENCAO')")
class PendenciasController {

	/** A versão que a tela mostrava (RN-9). */
	record Versao(Integer versao) {
	}

	record EntradaDoHistorico(Instant ocorridoEm, String autorNome, String operacao,
			List<HistoricoDeRegistros.Alteracao> alteracoes) {
	}

	record PaginaDoHistorico(List<EntradaDoHistorico> itens, int pagina, long total, boolean temMais) {
	}

	private final ServicoDePendencias servico;

	PendenciasController(ServicoDePendencias servico) {
		this.servico = servico;
	}

	@PostMapping
	@ResponseStatus(HttpStatus.CREATED)
	Pendencia avisar(@RequestBody Aviso aviso) {
		return servico.avisar(aviso);
	}

	@GetMapping("/{id}")
	Pendencia buscar(@PathVariable UUID id) {
		return servico.buscar(id);
	}

	@PostMapping("/{id}/assumir")
	Pendencia assumir(@PathVariable UUID id, @RequestBody Versao versao) {
		return servico.assumir(id, versao.versao());
	}

	@PostMapping("/{id}/responsavel")
	Pendencia trocar(@PathVariable UUID id, @RequestBody Troca troca) {
		return servico.trocar(id, troca);
	}

	@GetMapping("/{id}/historico")
	PaginaDoHistorico historico(@PathVariable UUID id, @RequestParam(defaultValue = "0") int pagina,
			@RequestParam(defaultValue = "20") int tamanho) {
		HistoricoDeRegistros.Pagina p = servico.historico(id, Math.max(pagina, 0), Math.clamp(tamanho, 1, 50));
		List<EntradaDoHistorico> itens = p.itens()
			.stream()
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorNome(), e.operacao().codigo(), e.alteracoes()))
			.toList();
		return new PaginaDoHistorico(itens, p.pagina(), p.total(), (long) (p.pagina() + 1) * p.tamanho() < p.total());
	}

	/** Passo 2 do modal (RN-4). */
	@GetMapping("/alvos")
	List<OpcaoDeAlvo> alvos() {
		return servico.alvos();
	}

	/** "Outra pessoa" (RN-6). */
	@GetMapping("/equipe")
	List<PessoaDaEquipe> equipe() {
		return servico.equipe();
	}

	/** Aviso aberto igual (RN-8); 204 quando não há. */
	@GetMapping("/repetido")
	ResponseEntity<Repetido> repetido(@RequestParam String categoria, @RequestParam(required = false) UUID veiculoId,
			@RequestParam(required = false) UUID motoristaId) {
		return servico.repetido(categoria, veiculoId, motoristaId)
			.map(ResponseEntity::ok)
			.orElseGet(() -> ResponseEntity.noContent().build());
	}

}
