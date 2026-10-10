package br.com.movia.medicoes.internal;

import org.springframework.http.HttpStatus;

/** Recusa de uma ação na medição, convertida em {@code ProblemDetail} pt-BR (demanda 026b). */
class ProblemaDaMedicao extends RuntimeException {

	static final String MUDOU = "A medição mudou desde que você a abriu. Abra de novo para ver a versão atual.";
	static final String INFORME_A_JUSTIFICATIVA = "Informe a justificativa.";
	static final String CONFIRA_A_PREVIA = "Confira a prévia da versão atual antes de enviar.";
	static final String CONTE_COMO_APROVOU = "Conte como o cliente aprovou.";
	static final String CONTE_O_QUE_CONTESTOU = "Conte o que o cliente contestou.";
	static final String INFORME_O_NUMERO_DA_NF = "Informe o número da NF.";
	static final String INFORME_O_VENCIMENTO = "Informe o vencimento.";

	private final HttpStatus status;
	/**
	 * {@code mudou} na recusa da RN-13, para a tela oferecer "Abrir de novo"; {@code nota_fiscal} na NF ou
	 * na conta a receber repetida (026c, RN-5), para a tela mostrar a mensagem junto ao campo.
	 */
	private final String codigo;

	private ProblemaDaMedicao(HttpStatus status, String mensagem, String codigo) {
		super(mensagem);
		this.status = status;
		this.codigo = codigo;
	}

	/** Também para o id de outra empresa, sem revelar que ele existe (RN-15). */
	static ProblemaDaMedicao naoEncontrada() {
		return new ProblemaDaMedicao(HttpStatus.NOT_FOUND, "Medição não encontrada.", null);
	}

	/** A falha não existe nesta medição, nesta empresa (RN-15). */
	static ProblemaDaMedicao falhaNaoEncontrada() {
		return new ProblemaDaMedicao(HttpStatus.NOT_FOUND, "Viagem com falha não encontrada nesta medição.", null);
	}

	/** RN-3: "Esta ação não vale para uma medição enviada ao cliente." */
	static ProblemaDaMedicao foraDoStatus(String status) {
		return new ProblemaDaMedicao(HttpStatus.CONFLICT,
				"Esta ação não vale para uma medição " + nomeDoStatus(status) + ".", null);
	}

	/** RN-13: outra pessoa mudou a medição depois que a tela a abriu. */
	static ProblemaDaMedicao mudou() {
		return new ProblemaDaMedicao(HttpStatus.CONFLICT, MUDOU, "mudou");
	}

	/** 026c, RN-5: a NF já está em outra medição, ou já existe a conta a receber com o número. */
	static ProblemaDaMedicao notaFiscalRepetida(String mensagem) {
		return new ProblemaDaMedicao(HttpStatus.CONFLICT, mensagem, "nota_fiscal");
	}

	static ProblemaDaMedicao conflito(String mensagem) {
		return new ProblemaDaMedicao(HttpStatus.CONFLICT, mensagem, null);
	}

	static ProblemaDaMedicao invalido(String mensagem) {
		return new ProblemaDaMedicao(HttpStatus.UNPROCESSABLE_CONTENT, mensagem, null);
	}

	/** Como o status aparece na frase "uma medição …" [HIPÓTESE nos textos fora da demanda]. */
	static String nomeDoStatus(String status) {
		return switch (status) {
			case "rascunho" -> "em rascunho";
			case "em_conferencia" -> "em conferência";
			case "enviada_ao_cliente" -> "enviada ao cliente";
			case "aprovada" -> "aprovada pelo cliente";
			case "faturada" -> "faturada";
			case "contestada" -> "contestada pelo cliente";
			default -> status;
		};
	}

	HttpStatus status() {
		return status;
	}

	String codigo() {
		return codigo;
	}

}
