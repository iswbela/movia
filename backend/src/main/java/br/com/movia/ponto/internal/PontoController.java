package br.com.movia.ponto.internal;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.time.Clock;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.Optional;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * O ponto dos motoristas (demanda 047a, RN-8). Ver: administrador, administrativo e diretor; importar: administrador
 * e administrativo. O tráfego e os demais recebem 403. Nenhuma rota recebe id de empresa: vale a da sessão.
 */
@RestController
@RequestMapping("/api/ponto")
@PreAuthorize("hasAnyRole('ADMINISTRADOR', 'ADMINISTRATIVO', 'DIRETOR')")
class PontoController {

	static final String IMPORTAM = "hasAnyRole('ADMINISTRADOR', 'ADMINISTRATIVO')";

	private final ServicoDoPonto servico;
	private final Clock relogio;

	PontoController(ServicoDoPonto servico, Optional<Clock> relogio) {
		this.servico = servico;
		this.relogio = relogio.orElse(Clock.system(ServicoDoPonto.FUSO));
	}

	/** {@code mes}: "AAAA-MM"; sem ele, o mês de hoje. */
	@GetMapping
	ServicoDoPonto.Mes mes(@RequestParam(required = false) String mes) {
		return servico.mes(mes(mes, relogio));
	}

	@GetMapping("/motoristas/{id}")
	ServicoDoPonto.Espelho espelho(@PathVariable UUID id, @RequestParam(required = false) String mes) {
		return servico.espelho(id, mes(mes, relogio));
	}

	/** A gaveta do dia (047b): batidas com a origem, viagens e histórico. O diretor também vê. */
	@GetMapping("/motoristas/{id}/dias/{data}")
	ServicoDoPonto.DiaDetalhado dia(@PathVariable UUID id, @PathVariable String data) {
		return servico.dia(id, dia(data));
	}

	/** Inclui, corrige, desconsidera ou desfaz (047b). Só administrador e administrativo (CA-6). */
	@PostMapping("/motoristas/{id}/ajustes")
	@PreAuthorize(IMPORTAM)
	@ResponseStatus(HttpStatus.CREATED)
	ServicoDoPonto.DiaDetalhado ajustar(@PathVariable UUID id,
			@org.springframework.web.bind.annotation.RequestBody ServicoDoPonto.PedidoDeAjuste pedido) {
		return servico.ajustar(id, pedido);
	}

	private static java.time.LocalDate dia(String data) {
		try {
			return java.time.LocalDate.parse(data);
		}
		catch (DateTimeParseException e) {
			throw ProblemaDoPonto.invalido("Dia inválido: use AAAA-MM-DD.");
		}
	}

	/** Lê o AFD e conta o que entraria, sem gravar (o modal "Importar"). */
	@PostMapping(path = "/importacoes/previa", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize(IMPORTAM)
	ServicoDoPonto.Resultado previa(@RequestPart(name = "arquivo", required = false) MultipartFile arquivo) {
		return servico.previa(nome(arquivo), conteudo(arquivo));
	}

	@PostMapping(path = "/importacoes", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	@PreAuthorize(IMPORTAM)
	@ResponseStatus(HttpStatus.CREATED)
	ServicoDoPonto.Resultado importar(@RequestPart(name = "arquivo", required = false) MultipartFile arquivo) {
		return servico.importar(nome(arquivo), conteudo(arquivo));
	}

	static YearMonth mes(String mes, Clock relogio) {
		if (mes == null || mes.isBlank()) {
			return YearMonth.now(relogio.withZone(ServicoDoPonto.FUSO));
		}
		try {
			return YearMonth.parse(mes);
		}
		catch (DateTimeParseException e) {
			throw ProblemaDoPonto.invalido("Mês inválido: use AAAA-MM.");
		}
	}

	private static String nome(MultipartFile arquivo) {
		String nome = arquivo == null ? null : arquivo.getOriginalFilename();
		if (nome == null || nome.isBlank()) {
			return "arquivo do relógio";
		}
		nome = nome.replaceAll("^.*[\\\\/]", "").strip();
		return nome.length() > 255 ? nome.substring(0, 255) : nome;
	}

	private static byte[] conteudo(MultipartFile arquivo) {
		if (arquivo == null || arquivo.isEmpty()) {
			throw ProblemaDoPonto.semArquivo();
		}
		if (arquivo.getSize() > ServicoDoPonto.LIMITE_DO_ARQUIVO) {
			throw ProblemaDoPonto.grandeDemais();
		}
		try {
			return arquivo.getBytes();
		}
		catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

}
