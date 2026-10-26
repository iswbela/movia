package br.com.movia.ponto.internal;

import org.springframework.http.HttpStatus;

/** Recusa no ponto, convertida em {@code ProblemDetail} pt-BR por {@link ErrosDoPonto}. */
class ProblemaDoPonto extends RuntimeException {

	static final String NAO_E_AFD = "Este arquivo não parece um AFD.";

	private final HttpStatus status;

	private ProblemaDoPonto(HttpStatus status, String mensagem) {
		super(mensagem);
		this.status = status;
	}

	/** 422: o arquivo não segue o layout do AFD (CA-9). */
	static ProblemaDoPonto naoEAfd() {
		return new ProblemaDoPonto(HttpStatus.UNPROCESSABLE_CONTENT, NAO_E_AFD);
	}

	static ProblemaDoPonto semArquivo() {
		return new ProblemaDoPonto(HttpStatus.UNPROCESSABLE_CONTENT, "Escolha o arquivo AFD do relógio.");
	}

	static ProblemaDoPonto grandeDemais() {
		return new ProblemaDoPonto(HttpStatus.UNPROCESSABLE_CONTENT, "Use um arquivo AFD de até 10 MB.");
	}

	static ProblemaDoPonto invalido(String mensagem) {
		return new ProblemaDoPonto(HttpStatus.BAD_REQUEST, mensagem);
	}

	static ProblemaDoPonto naoEncontrado() {
		return new ProblemaDoPonto(HttpStatus.NOT_FOUND, "Motorista não encontrado.");
	}

	HttpStatus status() {
		return status;
	}

}
