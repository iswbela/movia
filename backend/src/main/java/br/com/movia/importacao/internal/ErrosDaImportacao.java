package br.com.movia.importacao.internal;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
class ErrosDaImportacao {

	@ExceptionHandler(ProblemaDaImportacao.class)
	ProblemDetail problema(ProblemaDaImportacao problema) {
		ProblemDetail resposta = ProblemDetail.forStatus(problema.status());
		resposta.setTitle(problema.getMessage());
		if (problema.conferencia() != null) {
			resposta.setProperty("conferencia", problema.conferencia());
		}
		return resposta;
	}

	/** A planilha não serve (formato, tamanho, linhas, não abre ou vazia): 422 com a mensagem da tela. */
	@ExceptionHandler(LeitorDePlanilha.PlanilhaRecusada.class)
	ProblemDetail recusada(LeitorDePlanilha.PlanilhaRecusada recusa) {
		ProblemDetail resposta = ProblemDetail.forStatus(HttpStatus.UNPROCESSABLE_CONTENT);
		resposta.setTitle(recusa.getMessage());
		resposta.setProperty("campo", "arquivo");
		return resposta;
	}

}
