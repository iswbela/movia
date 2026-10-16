package br.com.movia.fadiga.internal;

import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * A Fadiga da gestão (demanda 045). Ver: administrador, diretor, administrativo e tráfego, os perfis da Escala
 * (RN-5); mudar a situação: administrador, diretor e tráfego (RN-3). Os demais recebem 403.
 */
@RestController
@RequestMapping("/api/fadiga")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'ADMINISTRATIVO', 'TRAFEGO')")
class FadigaController {

	record PedidoDeSituacao(String situacao, String texto, int versao) {
	}

	private final ServicoDeEventos servico;
	private final Clock relogio;

	FadigaController(ServicoDeEventos servico, Optional<Clock> relogio) {
		this.servico = servico;
		this.relogio = relogio.orElse(Clock.system(ServicoDeEventos.FUSO));
	}

	/** {@code periodo}: {@code hoje} (padrão), {@code 7} ou {@code 30} dias até hoje (RN-6). */
	@GetMapping("/eventos")
	ServicoDeEventos.Lista lista(@RequestParam(defaultValue = "hoje") String periodo) {
		LocalDate hoje = LocalDate.ofInstant(relogio.instant(), ServicoDeEventos.FUSO);
		int dias = switch (periodo) {
			case "hoje" -> 1;
			case "7" -> 7;
			case "30" -> 30;
			default -> throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Período inválido: use hoje, 7 ou 30.");
		};
		return servico.lista(hoje.minusDays(dias - 1L), hoje);
	}

	@GetMapping("/eventos/{id}")
	ServicoDeEventos.Detalhe detalhe(@PathVariable UUID id) {
		return servico.detalhe(id);
	}

	@PostMapping("/eventos/{id}/situacao")
	@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'DIRETOR', 'TRAFEGO')")
	ServicoDeEventos.Detalhe mudarSituacao(@PathVariable UUID id, @RequestBody PedidoDeSituacao pedido) {
		return servico.mudarSituacao(id, pedido.situacao(), pedido.texto(), pedido.versao());
	}

	/** O vídeo do fornecedor, da empresa da sessão, sem cache compartilhado e sem adivinhar o tipo (RN-9). */
	@GetMapping("/eventos/{id}/videos/{video}")
	ResponseEntity<byte[]> video(@PathVariable UUID id, @PathVariable UUID video) {
		ServicoDeEventos.ArquivoDoVideo arquivo = servico.video(id, video);
		return ResponseEntity.ok()
			.contentType(MediaType.parseMediaType(arquivo.tipo()))
			.header("Cache-Control", "private, max-age=3600")
			.header("X-Content-Type-Options", "nosniff")
			.body(arquivo.conteudo());
	}

	@GetMapping("/descanso/{motorista}/{dia}")
	ServicoDeEventos.DetalheDoDescanso descanso(@PathVariable UUID motorista, @PathVariable String dia) {
		try {
			return servico.descanso(motorista, LocalDate.parse(dia));
		}
		catch (DateTimeParseException e) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Dia inválido: use AAAA-MM-DD.");
		}
	}

}
