package br.com.movia.fadiga.internal;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** Recusa na fadiga, convertida em {@code ProblemDetail} pt-BR por {@link ErrosDaFadiga}. */
class ProblemaDaFadiga extends RuntimeException {

	static final String CONFLITO = "Este evento foi alterado por outra pessoa. Atualize e tente de novo.";

	private final HttpStatus status;
	private final Map<String, String> erros;

	private ProblemaDaFadiga(HttpStatus status, String mensagem, Map<String, String> erros) {
		super(mensagem);
		this.status = status;
		this.erros = erros;
	}

	/** 422 com a mensagem de cada campo, as mesmas da tela. */
	static ProblemaDaFadiga camposInvalidos(Map<String, String> erros) {
		return new ProblemaDaFadiga(HttpStatus.UNPROCESSABLE_CONTENT, "Corrija os campos marcados para continuar.",
				Map.copyOf(erros));
	}

	static ProblemaDaFadiga conflito() {
		return new ProblemaDaFadiga(HttpStatus.CONFLICT, CONFLITO, Map.of());
	}

	static ProblemaDaFadiga naoEncontrado(String mensagem) {
		return new ProblemaDaFadiga(HttpStatus.NOT_FOUND, mensagem, Map.of());
	}

	static ProblemaDaFadiga armazenamentoForaDoAr() {
		return new ProblemaDaFadiga(HttpStatus.SERVICE_UNAVAILABLE,
				"Não foi possível acessar o vídeo agora. Tente de novo.", Map.of());
	}

	HttpStatus status() {
		return status;
	}

	Map<String, String> erros() {
		return erros;
	}

}
