package br.com.movia.empresas.internal;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Erros da API de sessão em {@code ProblemDetail}, com mensagens em pt-BR. */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
class ErrosDaApi {

	@ExceptionHandler(ErroDeAcesso.class)
	ResponseEntity<ProblemDetail> acesso(ErroDeAcesso erro) {
		ProblemDetail problema = ProblemDetail.forStatus(erro.status());
		problema.setTitle(erro.titulo());
		problema.setDetail(erro.detalhe());
		ResponseEntity.BodyBuilder resposta = ResponseEntity.status(erro.status());
		if (erro.tentarDepoisDe() != null) {
			resposta.header(HttpHeaders.RETRY_AFTER, erro.tentarDepoisDe().toString());
		}
		return resposta.body(problema);
	}

	@ExceptionHandler({ MethodArgumentNotValidException.class, HttpMessageNotReadableException.class })
	ProblemDetail invalido(Exception erro) {
		ProblemDetail problema = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
		problema.setTitle("Dados inválidos.");
		problema.setDetail("Confira os campos e tente novamente.");
		return problema;
	}

}
