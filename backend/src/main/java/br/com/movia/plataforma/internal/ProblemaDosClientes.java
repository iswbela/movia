package br.com.movia.plataforma.internal;

import java.util.Map;

import org.springframework.http.HttpStatus;

/** Recusa no cadastro de clientes, convertida em {@code ProblemDetail} pt-BR por {@link ErrosDosClientes}. */
class ProblemaDosClientes extends RuntimeException {

	static final String CONFLITO = "Este cliente foi alterado por outra pessoa. Atualize e tente de novo.";
	static final String STORAGE_FORA_DO_AR = "Não foi possível guardar a imagem agora. Tente de novo.";

	private final HttpStatus status;
	private final Map<String, String> erros;

	private ProblemaDosClientes(HttpStatus status, String mensagem, Map<String, String> erros) {
		super(mensagem);
		this.status = status;
		this.erros = erros;
	}

	/** 422 com a mensagem de cada campo, as mesmas da tela. */
	static ProblemaDosClientes camposInvalidos(Map<String, String> erros) {
		return new ProblemaDosClientes(HttpStatus.UNPROCESSABLE_CONTENT, "Corrija os campos marcados para continuar.",
				Map.copyOf(erros));
	}

	/** 409: outra pessoa salvou o cliente depois que a tela foi aberta. */
	static ProblemaDosClientes conflito() {
		return new ProblemaDosClientes(HttpStatus.CONFLICT, CONFLITO, Map.of());
	}

	/** 404: nenhum cliente com este id. */
	static ProblemaDosClientes naoEncontrado() {
		return new ProblemaDosClientes(HttpStatus.NOT_FOUND, "Cliente não encontrado.", Map.of());
	}

	/** 503: o object storage não guardou o logo. */
	static ProblemaDosClientes storageForaDoAr() {
		return new ProblemaDosClientes(HttpStatus.SERVICE_UNAVAILABLE, STORAGE_FORA_DO_AR, Map.of());
	}

	/** 503: o object storage não devolveu o logo; a lista volta ao selo com a sigla. */
	static ProblemaDosClientes logoIndisponivel() {
		return new ProblemaDosClientes(HttpStatus.SERVICE_UNAVAILABLE, "Não foi possível abrir o logo agora.",
				Map.of());
	}

	/** 404: o cliente não tem logo. */
	static ProblemaDosClientes semLogo() {
		return new ProblemaDosClientes(HttpStatus.NOT_FOUND, "O cliente não tem logo.", Map.of());
	}

	/** 422 sem campo: a recusa de uma regra (ex.: editar o Administrador, 050b RN-6). */
	static ProblemaDosClientes recusado(String mensagem) {
		return new ProblemaDosClientes(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, Map.of());
	}

	/** 409 do perfil (050b, RN-8). */
	static ProblemaDosClientes perfilMudou() {
		return new ProblemaDosClientes(HttpStatus.CONFLICT,
				"Este perfil mudou enquanto você editava. Abra de novo para ver a versão atual.", Map.of());
	}

	/** 404: nenhum perfil com este código (050b). */
	static ProblemaDosClientes perfilNaoEncontrado() {
		return new ProblemaDosClientes(HttpStatus.NOT_FOUND, "Perfil não encontrado.", Map.of());
	}

	/** 409 com a mensagem dada: o plano ou a funcionalidade mudou enquanto a tela estava aberta (050e, RN-7). */
	static ProblemaDosClientes conflitoCom(String mensagem) {
		return new ProblemaDosClientes(HttpStatus.CONFLICT, mensagem, Map.of());
	}

	/** 404: nenhum plano com este id (050e). */
	static ProblemaDosClientes planoNaoEncontrado() {
		return new ProblemaDosClientes(HttpStatus.NOT_FOUND, "Plano não encontrado.", Map.of());
	}

	/** 404: nenhuma funcionalidade com este código (050e). */
	static ProblemaDosClientes funcionalidadeNaoEncontrada() {
		return new ProblemaDosClientes(HttpStatus.NOT_FOUND, "Funcionalidade não encontrada.", Map.of());
	}

	HttpStatus status() {
		return status;
	}

	Map<String, String> erros() {
		return erros;
	}

}
