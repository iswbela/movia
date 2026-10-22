package br.com.movia.plataforma.internal;

/**
 * Confere o logo pelo conteúdo, e não pela extensão (ADR-024): PNG ou JPG, até 1 MB (demandas 035, RN-6, e 046).
 * SVG, PDF e o resto são recusados.
 */
final class ConferenciaDoLogo {

	static final int LIMITE = 1024 * 1024;
	static final String RECUSADO = "Envie uma imagem PNG ou JPG de até 1 MB.";

	private static final int[] PNG = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A };
	private static final int[] JPG = { 0xFF, 0xD8, 0xFF };

	private ConferenciaDoLogo() {
	}

	/** @return {@code image/png} ou {@code image/jpeg}; nulo se o arquivo é recusado */
	static String tipo(byte[] conteudo) {
		if (conteudo == null || conteudo.length == 0 || conteudo.length > LIMITE) {
			return null;
		}
		if (comeca(conteudo, PNG)) {
			return "image/png";
		}
		if (comeca(conteudo, JPG)) {
			return "image/jpeg";
		}
		return null;
	}

	private static boolean comeca(byte[] c, int[] assinatura) {
		if (c.length < assinatura.length) {
			return false;
		}
		for (int i = 0; i < assinatura.length; i++) {
			if ((c[i] & 0xFF) != assinatura[i]) {
				return false;
			}
		}
		return true;
	}

}
