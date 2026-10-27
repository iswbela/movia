package br.com.movia.contratos.internal;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** Recusa de um cadastro ou de uma ação em cliente ou contrato, em {@code ProblemDetail} pt-BR (014c RN-19). */
class ProblemaDosContratos extends RuntimeException {

	static final String CORRIJA = "Corrija os campos marcados para continuar.";

	private final HttpStatus status;
	private final Map<String, String> erros;

	private ProblemaDosContratos(HttpStatus status, String mensagem, Map<String, String> erros) {
		super(mensagem);
		this.status = status;
		this.erros = erros;
	}

	/** 422 com a mensagem geral e o erro de cada campo, com a mesma mensagem da tela. */
	static ProblemaDosContratos camposInvalidos(Map<String, String> erros) {
		return new ProblemaDosContratos(HttpStatus.UNPROCESSABLE_CONTENT, CORRIJA, Map.copyOf(erros));
	}

	/** 422 de um campo só, com a mensagem do campo também no título. */
	static ProblemaDosContratos campo(String campo, String mensagem) {
		return new ProblemaDosContratos(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, Map.of(campo, mensagem));
	}

	static ProblemaDosContratos conflito(String mensagem) {
		return new ProblemaDosContratos(HttpStatus.CONFLICT, mensagem, Map.of());
	}

	/** Também para o id de outra empresa, sem revelar que ele existe. */
	static ProblemaDosContratos naoEncontrado(String mensagem) {
		return new ProblemaDosContratos(HttpStatus.NOT_FOUND, mensagem, Map.of());
	}

	HttpStatus status() {
		return status;
	}

	Map<String, String> erros() {
		return erros;
	}

}
