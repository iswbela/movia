package br.com.movia.motoristas.internal;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** Recusa de uma operação no motorista, convertida em {@code ProblemDetail} pt-BR. */
class ProblemaDosMotoristas extends RuntimeException {

	private final HttpStatus status;
	private final Map<String, String> erros;

	private ProblemaDosMotoristas(HttpStatus status, String mensagem, Map<String, String> erros) {
		super(mensagem);
		this.status = status;
		this.erros = erros;
	}

	/** 422 com a mensagem de cada campo, as mesmas da tela, sem repetir o que foi digitado. */
	static ProblemaDosMotoristas camposInvalidos(Map<String, String> erros) {
		return new ProblemaDosMotoristas(HttpStatus.UNPROCESSABLE_CONTENT, "Corrija os campos marcados para continuar.",
				Map.copyOf(erros));
	}

	static ProblemaDosMotoristas invalido(String mensagem) {
		return new ProblemaDosMotoristas(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, Map.of());
	}

	/** 422 de um campo só (034): a mensagem é o título e também o erro do campo, para o painel marcá-lo. */
	static ProblemaDosMotoristas invalido(String campo, String mensagem) {
		return new ProblemaDosMotoristas(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, Map.of(campo, mensagem));
	}

	static ProblemaDosMotoristas conflito(String mensagem) {
		return new ProblemaDosMotoristas(HttpStatus.CONFLICT, mensagem, Map.of());
	}

	/** Também para o id de outra empresa, sem revelar que ele existe. */
	static ProblemaDosMotoristas naoEncontrado() {
		return new ProblemaDosMotoristas(HttpStatus.NOT_FOUND, "Motorista não encontrado.", Map.of());
	}

	/** A ausência de outra empresa ou de outro motorista também cai aqui (034, CA-10). */
	static ProblemaDosMotoristas ausenciaNaoEncontrada() {
		return new ProblemaDosMotoristas(HttpStatus.NOT_FOUND, "Ausência não encontrada.", Map.of());
	}

	/** O cargo excluído ou de outra empresa também cai aqui (051a, RN-10). */
	static ProblemaDosMotoristas cargoNaoEncontrado() {
		return new ProblemaDosMotoristas(HttpStatus.NOT_FOUND, "Cargo não encontrado.", Map.of());
	}

	static ProblemaDosMotoristas campoDesconhecido() {
		return new ProblemaDosMotoristas(HttpStatus.NOT_FOUND, "Campo não encontrado.", Map.of());
	}

	HttpStatus status() {
		return status;
	}

	Map<String, String> erros() {
		return erros;
	}

}
