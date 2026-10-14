package br.com.movia.configuracoes.internal;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** Recusa nas configurações, convertida em {@code ProblemDetail} pt-BR por {@link ErrosDasConfiguracoes}. */
class ProblemaDeConfiguracoes extends RuntimeException {

	static final String CONFLITO = "Estas configurações foram alteradas por outra pessoa. Atualize e tente de novo.";
	static final String STORAGE_FORA_DO_AR = "Não foi possível guardar a imagem agora. Tente de novo.";

	private final HttpStatus status;
	private final Map<String, String> erros;

	private ProblemaDeConfiguracoes(HttpStatus status, String mensagem, Map<String, String> erros) {
		super(mensagem);
		this.status = status;
		this.erros = erros;
	}

	/** 422 com a mensagem de cada campo, as mesmas da tela. */
	static ProblemaDeConfiguracoes camposInvalidos(Map<String, String> erros) {
		return new ProblemaDeConfiguracoes(HttpStatus.UNPROCESSABLE_CONTENT, "Corrija os campos marcados para continuar.",
				Map.copyOf(erros));
	}

	/** 409: outro administrador salvou a mesma seção depois que a tela foi aberta (RN-10). */
	static ProblemaDeConfiguracoes conflito() {
		return new ProblemaDeConfiguracoes(HttpStatus.CONFLICT, CONFLITO, Map.of());
	}

	/** 503: o object storage não guardou o logo (CA-4). */
	static ProblemaDeConfiguracoes storageForaDoAr() {
		return new ProblemaDeConfiguracoes(HttpStatus.SERVICE_UNAVAILABLE, STORAGE_FORA_DO_AR, Map.of());
	}

	/** 503: o object storage não devolveu o logo; o menu volta ao selo com o código. */
	static ProblemaDeConfiguracoes logoIndisponivel() {
		return new ProblemaDeConfiguracoes(HttpStatus.SERVICE_UNAVAILABLE, "Não foi possível abrir o logo agora.",
				Map.of());
	}

	/** 404: a empresa não tem logo. */
	static ProblemaDeConfiguracoes semLogo() {
		return new ProblemaDeConfiguracoes(HttpStatus.NOT_FOUND, "A empresa não tem logo.", Map.of());
	}

	HttpStatus status() {
		return status;
	}

	Map<String, String> erros() {
		return erros;
	}

}
