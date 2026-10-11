package br.com.movia.importacao.internal;

import org.springframework.http.HttpStatus;

/** Recusa de uma rota da importação, convertida em {@code ProblemDetail} pt-BR. */
class ProblemaDaImportacao extends RuntimeException {

	private final HttpStatus status;
	private final transient Object conferencia;

	private ProblemaDaImportacao(HttpStatus status, String mensagem, Object conferencia) {
		super(mensagem);
		this.status = status;
		this.conferencia = conferencia;
	}

	static ProblemaDaImportacao invalido(String mensagem) {
		return new ProblemaDaImportacao(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, null);
	}

	/** 409 com a conferência refeita agora, para a tela mostrar o passo 3 atualizado (RN-19). */
	static ProblemaDaImportacao mudou(String mensagem, Object conferencia) {
		return new ProblemaDaImportacao(HttpStatus.CONFLICT, mensagem, conferencia);
	}

	/** Também para o id de outra empresa, sem revelar que ele existe. */
	static ProblemaDaImportacao naoEncontrada() {
		return new ProblemaDaImportacao(HttpStatus.NOT_FOUND, "Importação não encontrada.", null);
	}

	HttpStatus status() {
		return status;
	}

	Object conferencia() {
		return conferencia;
	}

}
