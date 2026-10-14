package br.com.movia.financeiro.internal;

import org.springframework.http.HttpStatus;

/** Recusa de uma ação no Financeiro, convertida em {@code ProblemDetail} pt-BR (demanda 030d). */
class ProblemaDoFinanceiro extends RuntimeException {

	static final String NAO_ESTA_VENCIDA = "Esta nota não está mais vencida.";
	static final String JA_COBRADA_HOJE = "Esta nota já foi cobrada hoje.";
	/** [HIPÓTESE no texto]: a tela não oferece "Cobrar" sem telefone (RN-5). */
	static final String SEM_TELEFONE = "O contato deste cliente não tem telefone.";

	private final HttpStatus status;

	private ProblemaDoFinanceiro(HttpStatus status, String mensagem) {
		super(mensagem);
		this.status = status;
	}

	/** Também para a conta de outra empresa, sem revelar que ela existe (RN-13). */
	static ProblemaDoFinanceiro contaNaoEncontrada() {
		return new ProblemaDoFinanceiro(HttpStatus.NOT_FOUND, "Conta não encontrada.");
	}

	static ProblemaDoFinanceiro conflito(String mensagem) {
		return new ProblemaDoFinanceiro(HttpStatus.CONFLICT, mensagem);
	}

	static ProblemaDoFinanceiro invalido(String mensagem) {
		return new ProblemaDoFinanceiro(HttpStatus.UNPROCESSABLE_CONTENT, mensagem);
	}

	HttpStatus status() {
		return status;
	}

}
