package br.com.movia.usuarios.internal;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** Recusa no cadastro de usuários, convertida em {@code ProblemDetail} pt-BR por {@link ErrosDosUsuarios}. */
class ProblemaDeUsuarios extends RuntimeException {

	private final HttpStatus status;
	private final Map<String, String> erros;

	private ProblemaDeUsuarios(HttpStatus status, String mensagem, Map<String, String> erros) {
		super(mensagem);
		this.status = status;
		this.erros = erros;
	}

	/** 422 com a mensagem de cada campo, as mesmas da tela (RN-11 e RN-12). */
	static ProblemaDeUsuarios camposInvalidos(Map<String, String> erros) {
		return new ProblemaDeUsuarios(HttpStatus.UNPROCESSABLE_CONTENT, "Corrija os campos marcados para continuar.",
				Map.copyOf(erros));
	}

	/** 403 para empresa fora do acesso de quem cadastra, inativa ou inexistente (RN-12). */
	static ProblemaDeUsuarios empresaSemAcesso() {
		return new ProblemaDeUsuarios(HttpStatus.FORBIDDEN, "Você não tem acesso a esta empresa.", Map.of());
	}

	/** 404 para quem não tem acesso à empresa da sessão, inclusive pessoa de outra empresa (CA-14 da 009). */
	static ProblemaDeUsuarios usuarioNaoEncontrado() {
		return new ProblemaDeUsuarios(HttpStatus.NOT_FOUND, "Usuário não encontrado.", Map.of());
	}

	/**
	 * 403 para quem só a equipe Movia atende (RN-8 da 009). O texto não diz o motivo nem cita outra
	 * empresa.
	 */
	static ProblemaDeUsuarios soPeloSuporte() {
		return new ProblemaDeUsuarios(HttpStatus.FORBIDDEN, QuemGeraSenhaProvisoria.SO_PELO_SUPORTE, Map.of());
	}

	/** 403 para a própria conta: o item nem aparece na linha de quem está logado (RN-7 da 009). */
	static ProblemaDeUsuarios propriaConta() {
		return new ProblemaDeUsuarios(HttpStatus.FORBIDDEN,
				"Você não pode gerar uma nova senha provisória para a sua própria conta.", Map.of());
	}

	/** 422 com uma mensagem só, sem campos (ex.: o e-mail não muda, 010 RN-10). */
	static ProblemaDeUsuarios invalido(String mensagem) {
		return new ProblemaDeUsuarios(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, Map.of());
	}

	/** 409: o estado mudou (edição simultânea, acesso já desativado ou já ativo; 010, RN-11 a RN-15). */
	static ProblemaDeUsuarios conflito(String mensagem) {
		return new ProblemaDeUsuarios(HttpStatus.CONFLICT, mensagem, Map.of());
	}

	/** 403 com a mensagem dada (ex.: o nome de quem acessa outra empresa, 010 RN-8). */
	static ProblemaDeUsuarios proibido(String mensagem) {
		return new ProblemaDeUsuarios(HttpStatus.FORBIDDEN, mensagem, Map.of());
	}

	HttpStatus status() {
		return status;
	}

	Map<String, String> erros() {
		return erros;
	}

}
