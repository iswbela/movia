package br.com.movia.medicoes.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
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
import br.com.movia.empresas.Pode;

/**
 * Medições só para ver (demanda 026): a lista de uma competência (o mês anterior, sem o parâmetro) e o
 * detalhe com os itens, as falhas e o histórico. As ações até "Enviada ao cliente" (026b): iniciar a
 * conferência, abonar a glosa, conferir a prévia e marcar como enviada; cada uma leva a versão e o status
 * que a tela viu (RN-13) e devolve o detalhe atualizado. Até "Faturada" (026c): registrar a aprovação ou a
 * contestação do cliente, retomar a conferência e registrar a nota fiscal. Só administrador, diretor e
 * administrativo (RN-6 da 026, RN-14 da 026b e RN-9 da 026c); os outros perfis recebem 403.
 */
@RestController
@RequestMapping("/api/medicoes")
@PreAuthorize(Pode.ACESSAR_MEDICOES)
class MedicoesController {

	private final ServicoDeMedicoes servico;
	private final AcoesNaMedicao acoes;
	private final Clock relogio;

	MedicoesController(ServicoDeMedicoes servico, AcoesNaMedicao acoes, Optional<Clock> relogio) {
		this.servico = servico;
		this.acoes = acoes;
		this.relogio = relogio.orElse(Clock.system(ServicoDeMedicoes.FUSO));
	}

	/** {@code competencia}: "2026-09"; sem ela, o mês anterior ao de hoje. */
	@GetMapping
	ServicoDeMedicoes.Lista listar(@RequestParam(required = false) String competencia) {
		YearMonth mes;
		if (competencia == null || competencia.isBlank()) {
			mes = YearMonth.from(LocalDate.ofInstant(relogio.instant(), ServicoDeMedicoes.FUSO)).minusMonths(1);
		} else {
			try {
				mes = YearMonth.parse(competencia);
			} catch (DateTimeParseException e) {
				throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Competência inválida: use AAAA-MM.");
			}
		}
		return servico.listar(mes);
	}

	@GetMapping("/{id}")
	ServicoDeMedicoes.Medicao detalhe(@PathVariable UUID id) {
		return servico.buscar(id)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Medição não encontrada."));
	}

	@PostMapping("/{id}/iniciar-conferencia")
	@PreAuthorize(Pode.CONDUZIR_MEDICOES)
	ServicoDeMedicoes.Medicao iniciarConferencia(@PathVariable UUID id, @RequestBody AcoesNaMedicao.Pedido pedido) {
		return acoes.iniciarConferencia(id, pedido);
	}

	/** {@code glosa}: o id da viagem com falha da medição, cuja glosa é abonada. */
	@PostMapping("/{id}/glosas/{glosa}/abonar")
	@PreAuthorize(Pode.CONDUZIR_MEDICOES)
	ServicoDeMedicoes.Medicao abonar(@PathVariable UUID id, @PathVariable UUID glosa,
			@RequestBody AcoesNaMedicao.Pedido pedido) {
		return acoes.abonar(id, glosa, pedido);
	}

	@PostMapping("/{id}/confirmar-previa")
	@PreAuthorize(Pode.CONDUZIR_MEDICOES)
	ServicoDeMedicoes.Medicao confirmarPrevia(@PathVariable UUID id, @RequestBody AcoesNaMedicao.Pedido pedido) {
		return acoes.confirmarPrevia(id, pedido);
	}

	@PostMapping("/{id}/enviar")
	@PreAuthorize(Pode.CONDUZIR_MEDICOES)
	ServicoDeMedicoes.Medicao marcarComoEnviada(@PathVariable UUID id, @RequestBody AcoesNaMedicao.Pedido pedido) {
		return acoes.marcarComoEnviada(id, pedido);
	}

	/** 026c, RN-2: {@code texto} é como o cliente aprovou. */
	@PostMapping("/{id}/aprovacao")
	@PreAuthorize(Pode.CONDUZIR_MEDICOES)
	ServicoDeMedicoes.Medicao registrarAprovacao(@PathVariable UUID id, @RequestBody AcoesNaMedicao.Pedido pedido) {
		return acoes.registrarAprovacao(id, pedido);
	}

	/** 026c, RN-3: {@code texto} é o que o cliente contestou. */
	@PostMapping("/{id}/contestacao")
	@PreAuthorize(Pode.CONDUZIR_MEDICOES)
	ServicoDeMedicoes.Medicao registrarContestacao(@PathVariable UUID id, @RequestBody AcoesNaMedicao.Pedido pedido) {
		return acoes.registrarContestacao(id, pedido);
	}

	@PostMapping("/{id}/retomar-conferencia")
	@PreAuthorize(Pode.CONDUZIR_MEDICOES)
	ServicoDeMedicoes.Medicao retomarConferencia(@PathVariable UUID id, @RequestBody AcoesNaMedicao.Pedido pedido) {
		return acoes.retomarConferencia(id, pedido);
	}

	/** 026c, RN-4: {@code numero} e {@code vencimento}; lança a conta a receber (RN-6). */
	@PostMapping("/{id}/nota-fiscal")
	@PreAuthorize(Pode.CONDUZIR_MEDICOES)
	ServicoDeMedicoes.Medicao registrarNotaFiscal(@PathVariable UUID id, @RequestBody AcoesNaMedicao.Pedido pedido) {
		return acoes.registrarNotaFiscal(id, pedido);
	}

}
