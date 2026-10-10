package br.com.movia.manutencao.internal;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
class ErrosDaManutencao {

	@ExceptionHandler(ProblemaDaManutencao.class)
	ProblemDetail problema(ProblemaDaManutencao problema) {
		ProblemDetail resposta = ProblemDetail.forStatus(problema.status());
		resposta.setTitle(problema.getMessage());
		if (!problema.erros().isEmpty()) {
			resposta.setProperty("erros", problema.erros());
		}
		if (problema.statusAtual() != null) {
			resposta.setProperty("statusAtual", problema.statusAtual());
		}
		return resposta;
	}

}
