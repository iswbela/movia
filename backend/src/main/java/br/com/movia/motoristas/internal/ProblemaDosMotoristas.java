package br.com.movia.motoristas.internal;

import org.springframework.http.HttpStatus;

/** Recusa de uma operação no motorista, convertida em {@code ProblemDetail} pt-BR. */
class ProblemaDosMotoristas extends RuntimeException {

	private final HttpStatus status;

	private ProblemaDosMotoristas(HttpStatus status, String mensagem) {
		super(mensagem);
		this.status = status;
	}

	/** Também para o id de outra empresa, sem revelar que ele existe. */
	static ProblemaDosMotoristas naoEncontrado() {
		return new ProblemaDosMotoristas(HttpStatus.NOT_FOUND, "Motorista não encontrado.");
	}

	static ProblemaDosMotoristas campoDesconhecido() {
		return new ProblemaDosMotoristas(HttpStatus.NOT_FOUND, "Campo não encontrado.");
	}

	HttpStatus status() {
		return status;
	}

}
