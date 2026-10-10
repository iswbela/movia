package br.com.movia.viagens.internal;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.viagens.GravacaoDeViagens;
import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Viagens (demandas 018a e 018b): a lista de cada aba, o detalhe, o histórico e as ações. Ver é só para
 * administrador, diretor, administrativo e tráfego (018a, RN-6); as ações, só para administrador, diretor
 * e tráfego (018b, RN-16), e excluir a que já aconteceu, só para administrador e diretor (conferido na
 * gravação). Os outros perfis recebem 403.
 */
@RestController
@RequestMapping("/api/viagens")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')")
class ViagensController {

	private static final String QUEM_ALTERA = "hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'TRAFEGO')";

	/** @param cienteDaMedicao marcou "Estou ciente" no aviso de medição já enviada (RN-15) */
	record PedidoDaAcao(String motivo, Boolean cienteDaMedicao) {

		boolean ciente() {
			return Boolean.TRUE.equals(cienteDaMedicao);
		}

	}

	record EntradaDoHistorico(Instant ocorridoEm, String autorNome, String operacao,
			List<HistoricoDeRegistros.Alteracao> alteracoes, String motivo, Map<String, String> detalhe) {
	}

	record AvisoDeMedicao(String texto) {
	}

	private final ServicoDeViagens servico;
	private final GravacaoDeViagens gravacao;
	private final Clock relogio;

	ViagensController(ServicoDeViagens servico, GravacaoDeViagens gravacao, Optional<Clock> relogio) {
		this.servico = servico;
		this.gravacao = gravacao;
		this.relogio = relogio.orElse(Clock.system(ServicoDeViagens.FUSO));
	}

	/** {@code aba}: {@code aconteceram} (padrão), {@code hoje} ou {@code marcadas}. */
	@GetMapping
	List<ViagensDaEmpresa.Resumo> listar(@RequestParam(defaultValue = "aconteceram") String aba) {
		ServicoDeViagens.Aba qual = switch (aba) {
			case "aconteceram" -> ServicoDeViagens.Aba.ACONTECERAM;
			case "hoje" -> ServicoDeViagens.Aba.HOJE;
			case "marcadas" -> ServicoDeViagens.Aba.MARCADAS;
			default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Aba desconhecida.");
		};
		return servico.daAba(qual, LocalDate.ofInstant(relogio.instant(), ServicoDeViagens.FUSO));
	}

	@GetMapping("/{id}")
	ViagensDaEmpresa.Viagem detalhe(@PathVariable UUID id) {
		return servico.buscar(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Viagem não encontrada."));
	}

	/** Todas as entradas, da mais recente para a mais antiga (RN-12); a excluída também tem. */
	@GetMapping("/{id}/historico")
	List<EntradaDoHistorico> historico(@PathVariable UUID id) {
		return gravacao.historico(id)
			.stream()
			.map(e -> new EntradaDoHistorico(e.ocorridoEm(), e.autorNome(), e.operacao().codigo(), e.alteracoes(),
					e.motivo(), e.detalhe()))
			.toList();
	}

	/** O texto do aviso de medição já enviada, ou nulo (RN-15). */
	@GetMapping("/{id}/aviso-de-medicao")
	@PreAuthorize(QUEM_ALTERA)
	AvisoDeMedicao avisoDeMedicao(@PathVariable UUID id) {
		return new AvisoDeMedicao(gravacao.avisoDeMedicao(id).orElse(null));
	}

	@PostMapping("/{id}/cancelar")
	@PreAuthorize(QUEM_ALTERA)
	void cancelar(@PathVariable UUID id, @RequestBody(required = false) PedidoDaAcao pedido) {
		gravacao.cancelar(id, pedido == null ? null : pedido.motivo());
	}

	@PostMapping("/{id}/desfazer-cancelamento")
	@PreAuthorize(QUEM_ALTERA)
	void desfazerCancelamento(@PathVariable UUID id) {
		gravacao.desfazerCancelamento(id);
	}

	@PostMapping("/{id}/nao-realizada")
	@PreAuthorize(QUEM_ALTERA)
	void naoRealizada(@PathVariable UUID id, @RequestBody(required = false) PedidoDaAcao pedido) {
		gravacao.marcarComoNaoRealizada(id, pedido == null ? null : pedido.motivo(), pedido != null && pedido.ciente());
	}

	@PostMapping("/{id}/excluir")
	@PreAuthorize(QUEM_ALTERA)
	void excluir(@PathVariable UUID id, @RequestBody(required = false) PedidoDaAcao pedido) {
		gravacao.excluir(id, pedido == null ? null : pedido.motivo(), pedido != null && pedido.ciente());
	}

}
