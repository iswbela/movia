package br.com.movia.documentos.internal;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** Recusa de uma operação com documentos, convertida em {@code ProblemDetail} pt-BR. */
class ProblemaDosDocumentos extends RuntimeException {

	static final String SALVAR_AGORA = "Não foi possível salvar agora. Verifique sua conexão e tente de novo.";

	private final HttpStatus status;
	private final Map<String, String> erros;

	private ProblemaDosDocumentos(HttpStatus status, String mensagem, Map<String, String> erros) {
		super(mensagem);
		this.status = status;
		this.erros = erros;
	}

	/** 422 com a mensagem de cada campo ({@code validade}, {@code arquivo}), as mesmas da tela. */
	static ProblemaDosDocumentos campo(String campo, String mensagem) {
		return new ProblemaDosDocumentos(HttpStatus.UNPROCESSABLE_CONTENT, "Corrija os campos marcados para continuar.",
				Map.of(campo, mensagem));
	}

	/** 422 com a mensagem de vários campos (passo Documentos do painel, 011c). */
	static ProblemaDosDocumentos campos(Map<String, String> erros) {
		return new ProblemaDosDocumentos(HttpStatus.UNPROCESSABLE_CONTENT, "Corrija os campos marcados para continuar.",
				Map.copyOf(erros));
	}

	static ProblemaDosDocumentos naoEncontrado(String mensagem) {
		return new ProblemaDosDocumentos(HttpStatus.NOT_FOUND, mensagem, Map.of());
	}

	static ProblemaDosDocumentos conflito() {
		return new ProblemaDosDocumentos(HttpStatus.CONFLICT, "Este documento foi atualizado por outra pessoa enquanto "
				+ "você editava. Feche e abra de novo para ver a versão atual.", Map.of());
	}

	/** Storage fora do ar: nada foi gravado. */
	static ProblemaDosDocumentos armazenamentoIndisponivel() {
		return new ProblemaDosDocumentos(HttpStatus.SERVICE_UNAVAILABLE, SALVAR_AGORA, Map.of());
	}

	/** Storage fora do ar ao abrir um arquivo: a linha mostra a mesma mensagem (RN-15). */
	static ProblemaDosDocumentos arquivoIndisponivel() {
		return new ProblemaDosDocumentos(HttpStatus.SERVICE_UNAVAILABLE,
				"Não foi possível abrir o arquivo agora. Tente de novo.", Map.of());
	}

	HttpStatus status() {
		return status;
	}

	Map<String, String> erros() {
		return erros;
	}

}
