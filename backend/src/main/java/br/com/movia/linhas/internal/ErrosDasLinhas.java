package br.com.movia.linhas.internal;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Recusa de uma gravação na linha em {@code ProblemDetail}, com a frase no título e o campo (014d). */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
class ErrosDasLinhas {

	@ExceptionHandler(RecusaNaLinha.class)
	ProblemDetail recusa(RecusaNaLinha recusa) {
		ProblemDetail problema = ProblemDetail.forStatus(HttpStatus.valueOf(recusa.status()));
		problema.setTitle(recusa.getMessage());
		if (recusa.campo() != null) {
			problema.setProperty("campo", recusa.campo());
		}
		return problema;
	}

}
