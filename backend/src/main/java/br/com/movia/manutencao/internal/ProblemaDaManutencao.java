package br.com.movia.manutencao.internal;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** Recusa de uma ação na OS, convertida em {@code ProblemDetail} pt-BR (demanda 024b). */
class ProblemaDaManutencao extends RuntimeException {

	private final HttpStatus status;
	private final Map<String, String> erros;
	private final String statusAtual;

	private ProblemaDaManutencao(HttpStatus status, String mensagem, Map<String, String> erros, String statusAtual) {
		super(mensagem);
		this.status = status;
		this.erros = erros;
		this.statusAtual = statusAtual;
	}

	/** 422 com a mensagem geral e o erro de cada campo (RN-8). */
	static ProblemaDaManutencao camposInvalidos(String mensagem, Map<String, String> erros) {
		return new ProblemaDaManutencao(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, Map.copyOf(erros), null);
	}

	static ProblemaDaManutencao invalido(String mensagem) {
		return new ProblemaDaManutencao(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, Map.of(), null);
	}

	/** 409 da transição não permitida (RN-3). */
	static ProblemaDaManutencao conflito(String mensagem) {
		return new ProblemaDaManutencao(HttpStatus.CONFLICT, mensagem, Map.of(), null);
	}

	/** 409 da RN-5, com o status gravado para a tela. */
	static ProblemaDaManutencao mudouDeStatus(RegrasDaOs.Status atual) {
		return new ProblemaDaManutencao(HttpStatus.CONFLICT, RegrasDaOs.mudouEnquantoOlhava(atual), Map.of(),
				atual.codigo);
	}

	/** Também para o id de outra empresa, sem revelar que ele existe. */
	static ProblemaDaManutencao naoEncontrada() {
		return new ProblemaDaManutencao(HttpStatus.NOT_FOUND, "OS não encontrada.", Map.of(), null);
	}

	HttpStatus status() {
		return status;
	}

	Map<String, String> erros() {
		return erros;
	}

	String statusAtual() {
		return statusAtual;
	}

}
