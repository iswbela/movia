package br.com.movia.auditoria.internal;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import br.com.movia.auditoria.MotivoObrigatorioException;

/** Motivo ausente numa operação que o exige: 422 em {@code ProblemDetail} (RN-3 da demanda 003). */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
class ErrosDaAuditoria {

	@ExceptionHandler(MotivoObrigatorioException.class)
	ProblemDetail motivoObrigatorio(MotivoObrigatorioException erro) {
		ProblemDetail problema = ProblemDetail.forStatus(HttpStatus.UNPROCESSABLE_CONTENT);
		problema.setTitle("Informe o motivo.");
		return problema;
	}

}
