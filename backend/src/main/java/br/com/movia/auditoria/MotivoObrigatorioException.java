package br.com.movia.auditoria;

/** Operação que exige motivo chamada sem motivo. Vira 422 "Informe o motivo." na API. */
public class MotivoObrigatorioException extends RuntimeException {

	public MotivoObrigatorioException() {
		super("Informe o motivo.");
	}

}
