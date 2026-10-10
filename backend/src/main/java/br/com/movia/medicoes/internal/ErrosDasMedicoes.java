package br.com.movia.medicoes.internal;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
class ErrosDasMedicoes {

	@ExceptionHandler(ProblemaDaMedicao.class)
	ProblemDetail problema(ProblemaDaMedicao problema) {
		ProblemDetail resposta = ProblemDetail.forStatus(problema.status());
		resposta.setTitle(problema.getMessage());
		if (problema.codigo() != null) {
			resposta.setProperty("codigo", problema.codigo());
		}
		return resposta;
	}

}
