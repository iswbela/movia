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

import br.com.movia.empresas.Pode;
import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.pendencias.internal.AlvosDoAviso.OpcaoDeAlvo;
import br.com.movia.pendencias.internal.ServicoDePendencias.Aviso;
import br.com.movia.pendencias.internal.ServicoDePendencias.Pendencia;
import br.com.movia.pendencias.internal.ServicoDePendencias.PessoaDaEquipe;
import br.com.movia.pendencias.internal.ServicoDePendencias.Repetido;
import br.com.movia.pendencias.internal.ServicoDePendencias.Troca;

/**
 * "Avisar um problema" e o painel da pendência (demanda 016b). Os 5 perfis da gestão avisam, leem,
 * trocam o responsável e assumem; a manutenção, só nas pendências de ônibus (RN-15). Motorista e
 * cliente recebem 403. Na 016c, dar como resolvido e cancelar (RN-8 e RN-9), com as mesmas regras de perfil.
 */
@RestController
@RequestMapping("/api/pendencias")
@PreAuthorize(Pode.ACESSAR_ALERTAS)
class PendenciasController {

	/** A versão que a tela mostrava (RN-9). */
	record Versao(Integer versao) {
	}

	/**
	 * @param motivo o motivo do cancelamento (016c, RN-9); nulo nas outras
	 * @param tarefa a tarefa do sistema ("Conferência de prazos", 017b, RN-19); nula quando o autor é uma pessoa
	 */
	record EntradaDoHistorico(Instant ocorridoEm, String autorNome, String operacao,
			List<HistoricoDeRegistros.Alteracao> alteracoes, String motivo, String tarefa) {
	}

	/** "O que foi feito?" (016c, RN-8). */
	record Resolucao(String texto) {
	}

	/** O motivo do cancelamento (016c, RN-9). */
	record Cancelamento(String motivo) {
	}

	record PaginaDoHistorico(List<EntradaDoHistorico> itens, int pagina, long total, boolean temMais) {
	}

	private final ServicoDePendencias servico;
	private final AlvosDoAviso alvos;

	PendenciasController(ServicoDePendencias servico, AlvosDoAviso alvos) {
		this.servico = servico;
		this.alvos = alvos;
	}

	@PostMapping
	@PreAuthorize(Pode.REPORTAR_PROBLEMA)
	@ResponseStatus(HttpStatus.CREATED)
	Pendencia avisar(@RequestBody Aviso aviso) {
		return servico.avisar(aviso);
	}

	@GetMapping("/{id}")
	Pendencia buscar(@PathVariable UUID id) {
		return servico.buscar(id);
	}

	@PostMapping("/{id}/assumir")
	@PreAuthorize(Pode.TRATAR_AVISOS)
	Pendencia assumir(@PathVariable UUID id, @RequestBody Versao versao) {
		return servico.assumir(id, versao.versao());
	}

	@PostMapping("/{id}/responsavel")
	@PreAuthorize(Pode.TRATAR_AVISOS)
	Pendencia trocar(@PathVariable UUID id, @RequestBody Troca troca) {
		return servico.trocar(id, troca);
	}

	/** "Dar como resolvido" (016c, RN-8). */
	@PostMapping("/{id}/resolver")
	@PreAuthorize(Pode.TRATAR_AVISOS)
	ServicoDePendencias.Resolvida resolver(@PathVariable UUID id, @RequestBody Resolucao resolucao) {
		return servico.resolver(id, resolucao.texto());
	}

	/** "Cancelar aviso" (016c, RN-9). */
	@PostMapping("/{id}/cancelar")
	@PreAuthorize(Pode.TRATAR_AVISOS)
	Pendencia cancelar(@PathVariable UUID id, @RequestBody Cancelamento cancelamento) {
		return servico.cancelar(id, cancelamento.motivo());
	}

	@GetMapping("/{id}/historico")
	PaginaDoHistorico historico(@PathVariable UUID id, @RequestParam(defaultValue = "0") int pagina,
			@RequestParam(defaultValue = "20") int tamanho) {
		HistoricoDeRegistros.Pagina p = servico.historico(id, Math.max(pagina, 0), Math.clamp(tamanho, 1, 50));
		List<EntradaDoHistorico> itens = p.itens()
			.stream()
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorNome(), e.operacao().codigo(), e.alteracoes(),
					e.motivo(), e.detalhe() == null ? null : e.tarefa()))
			.toList();
		return new PaginaDoHistorico(itens, p.pagina(), p.total(), (long) (p.pagina() + 1) * p.tamanho() < p.total());
	}

	/** Passo 2 do modal (RN-4; 041, RN-3). */
	@GetMapping("/alvos")
	@PreAuthorize(Pode.REPORTAR_PROBLEMA + " or " + Pode.ACESSAR_ALERTAS)
	List<OpcaoDeAlvo> alvos() {
		return alvos.listar();
	}

	/** "Outra pessoa" (RN-6). */
	@GetMapping("/equipe")
	@PreAuthorize(Pode.REPORTAR_PROBLEMA + " or " + Pode.ACESSAR_ALERTAS)
	List<PessoaDaEquipe> equipe() {
		return servico.equipe();
	}

	/** Aviso aberto igual (RN-8); 204 quando não há. */
	@GetMapping("/repetido")
	@PreAuthorize(Pode.REPORTAR_PROBLEMA + " or " + Pode.ACESSAR_ALERTAS)
	ResponseEntity<Repetido> repetido(@RequestParam String categoria, @RequestParam(required = false) UUID veiculoId,
			@RequestParam(required = false) UUID motoristaId) {
		return servico.repetido(categoria, veiculoId, motoristaId)
			.map(ResponseEntity::ok)
			.orElseGet(() -> ResponseEntity.noContent().build());
	}

}
