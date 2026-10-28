package br.com.movia.frota.internal;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** Recusa de uma operação no ônibus, convertida em {@code ProblemDetail} pt-BR. */
class ProblemaDaFrota extends RuntimeException {

	private final HttpStatus status;
	private final Map<String, String> erros;

	private ProblemaDaFrota(HttpStatus status, String mensagem, Map<String, String> erros) {
		super(mensagem);
		this.status = status;
		this.erros = erros;
	}

	/** 422 com a mensagem de cada campo, as mesmas da tela. */
	static ProblemaDaFrota camposInvalidos(Map<String, String> erros) {
		return new ProblemaDaFrota(HttpStatus.UNPROCESSABLE_CONTENT, "Corrija os campos marcados para continuar.",
				Map.copyOf(erros));
	}

	static ProblemaDaFrota invalido(String mensagem) {
		return new ProblemaDaFrota(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, Map.of());
	}

	static ProblemaDaFrota conflito(String mensagem) {
		return new ProblemaDaFrota(HttpStatus.CONFLICT, mensagem, Map.of());
	}

	/** 503: o object storage não respondeu; nada foi gravado (054, RN-4). */
	static ProblemaDaFrota indisponivel(String mensagem) {
		return new ProblemaDaFrota(HttpStatus.SERVICE_UNAVAILABLE, mensagem, Map.of());
	}

	/** Também para o id de outra empresa, sem revelar que ele existe. */
	static ProblemaDaFrota naoEncontrado() {
		return new ProblemaDaFrota(HttpStatus.NOT_FOUND, "Ônibus não encontrado.", Map.of());
	}

	HttpStatus status() {
		return status;
	}

	Map<String, String> erros() {
		return erros;
	}

}
