package br.com.movia.linhas.internal;

/**
 * Gravação na linha recusada (demanda 014d), com o status HTTP e a frase que a tela mostra: 403 (perfil),
 * 404 (linha de outra empresa ou inexistente), 409 (outra pessoa salvou antes, linha desativada) e 422
 * (campo inválido, com o campo do painel). Nada é gravado.
 */
class RecusaNaLinha extends RuntimeException {

	private final int status;
	private final String campo;

	RecusaNaLinha(int status, String mensagem) {
		this(status, null, mensagem);
	}

	RecusaNaLinha(int status, String campo, String mensagem) {
		super(mensagem);
		this.status = status;
		this.campo = campo;
	}

	int status() {
		return status;
	}

	/** O campo do painel com o problema ({@code codigo}, {@code pontos[2].latitude}...), ou nulo. */
	String campo() {
		return campo;
	}

}
