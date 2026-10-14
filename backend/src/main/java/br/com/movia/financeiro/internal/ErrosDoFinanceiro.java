package br.com.movia.financeiro.internal;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
class ErrosDoFinanceiro {

	@ExceptionHandler(ProblemaDoFinanceiro.class)
	ProblemDetail problema(ProblemaDoFinanceiro problema) {
		ProblemDetail resposta = ProblemDetail.forStatus(problema.status());
		resposta.setTitle(problema.getMessage());
		return resposta;
	}

}
