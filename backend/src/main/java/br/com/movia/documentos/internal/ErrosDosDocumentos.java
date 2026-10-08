package br.com.movia.documentos.internal;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;

@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
class ErrosDosDocumentos {

	@ExceptionHandler(ProblemaDosDocumentos.class)
	ProblemDetail problema(ProblemaDosDocumentos problema) {
		ProblemDetail resposta = ProblemDetail.forStatus(problema.status());
		resposta.setTitle(problema.getMessage());
		if (!problema.erros().isEmpty()) {
			resposta.setProperty("erros", problema.erros());
		}
		return resposta;
	}

	@ExceptionHandler(Armazenamento.Indisponivel.class)
	ProblemDetail armazenamento(Armazenamento.Indisponivel erro) {
		return problema(ProblemaDosDocumentos.armazenamentoIndisponivel());
	}

	/** Arquivo acima do limite do servidor: a mesma mensagem da tela, em pt-BR. */
	@ExceptionHandler(MaxUploadSizeExceededException.class)
	ProblemDetail grandeDemais(MaxUploadSizeExceededException erro) {
		ProblemDetail resposta = problema(ProblemaDosDocumentos.campo("arquivo", ConferenciaDoArquivo.GRANDE_DEMAIS));
		resposta.setStatus(HttpStatus.UNPROCESSABLE_CONTENT.value());
		return resposta;
	}

}
