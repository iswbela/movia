package br.com.movia.ponto.internal;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** Recusa no ponto, convertida em {@code ProblemDetail} pt-BR por {@link ErrosDoPonto}. */
class ProblemaDoPonto extends RuntimeException {

	static final String NAO_E_AFD = "Este arquivo não parece um AFD.";

	private final HttpStatus status;
	private final Map<String, String> erros;

	private ProblemaDoPonto(HttpStatus status, String mensagem) {
		this(status, mensagem, Map.of());
	}

	private ProblemaDoPonto(HttpStatus status, String mensagem, Map<String, String> erros) {
		super(mensagem);
		this.status = status;
		this.erros = erros;
	}

	/** 422 com a mensagem de cada campo, as mesmas do painel "Lançar ponto" (052, CA-4). */
	static ProblemaDoPonto camposInvalidos(Map<String, String> erros) {
		return new ProblemaDoPonto(HttpStatus.UNPROCESSABLE_CONTENT,
				erros.size() == 1 ? erros.values().iterator().next() : "Corrija os campos marcados para continuar.",
				Map.copyOf(erros));
	}

	Map<String, String> erros() {
		return erros;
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

	/** 404 também para a batida ou o ajuste de outra empresa, que o RLS esconde (047b, CA-7). */
	static ProblemaDoPonto batidaNaoEncontrada() {
		return new ProblemaDoPonto(HttpStatus.NOT_FOUND, "Batida não encontrada.");
	}

	static ProblemaDoPonto ajusteNaoEncontrado() {
		return new ProblemaDoPonto(HttpStatus.NOT_FOUND, "Ajuste não encontrado.");
	}

	/** 422: o ajuste não passa nas regras (motivo, horário). */
	static ProblemaDoPonto recusado(String mensagem) {
		return new ProblemaDoPonto(HttpStatus.UNPROCESSABLE_CONTENT, mensagem);
	}

	/** 409: o estado mudou (a batida já foi ajustada, o ajuste já foi desfeito, o mês fechou). */
	static ProblemaDoPonto conflito(String mensagem) {
		return new ProblemaDoPonto(HttpStatus.CONFLICT, mensagem);
	}

	HttpStatus status() {
		return status;
	}

}
