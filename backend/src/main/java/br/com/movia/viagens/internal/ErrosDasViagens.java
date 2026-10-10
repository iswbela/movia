package br.com.movia.viagens.internal;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import br.com.movia.viagens.RecusaNaViagem;

/** Recusa de uma ação na viagem em {@code ProblemDetail}, com a mensagem no título (018b) e o campo (018d). */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
class ErrosDasViagens {

	@ExceptionHandler(RecusaNaViagem.class)
	ProblemDetail recusa(RecusaNaViagem recusa) {
		ProblemDetail problema = ProblemDetail.forStatus(HttpStatus.valueOf(recusa.status()));
		problema.setTitle(recusa.getMessage());
		if (recusa.campo() != null) {
			problema.setProperty("campo", recusa.campo());
		}
		return problema;
	}

}
