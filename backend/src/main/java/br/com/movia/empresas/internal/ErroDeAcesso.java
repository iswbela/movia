package br.com.movia.empresas.internal;

import org.springframework.http.HttpStatus;

/** Recusa da autenticação ou da escolha de empresa, convertida em {@code ProblemDetail}. */
class ErroDeAcesso extends RuntimeException {

	private final HttpStatus status;
	private final String titulo;
	private final String detalhe;

	ErroDeAcesso(HttpStatus status, String titulo, String detalhe) {
		super(titulo);
		this.status = status;
		this.titulo = titulo;
		this.detalhe = detalhe;
	}

	static ErroDeAcesso credenciaisInvalidas() {
		return new ErroDeAcesso(HttpStatus.UNAUTHORIZED, "E-mail ou senha incorretos.",
				"Verifique seus dados e tente novamente.");
	}

	static ErroDeAcesso semEmpresa() {
		return new ErroDeAcesso(HttpStatus.FORBIDDEN, "Sua conta não tem acesso a nenhuma empresa.",
				"Fale com o suporte Movia.");
	}

	static ErroDeAcesso empresaSemVinculo() {
		return new ErroDeAcesso(HttpStatus.FORBIDDEN, "Você não tem acesso a esta empresa.", null);
	}

	HttpStatus status() {
		return status;
	}

	String titulo() {
		return titulo;
	}

	String detalhe() {
		return detalhe;
	}

}
