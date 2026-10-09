package br.com.movia.documentos.internal;

import java.util.Arrays;

import br.com.movia.documentos.DocumentosDosDonos.ArquivoEnviado;

/**
 * Confere o arquivo enviado pelo conteúdo, e não só pela extensão: PDF, JPG ou PNG, até 10 MB
 * (RN-21 da 011a). O nome é limpo de caminho e de caracteres de controle e só serve para a tela.
 */
final class ConferenciaDoArquivo {

	static final int LIMITE = 10 * 1024 * 1024;
	static final String GRANDE_DEMAIS = "O arquivo passa de 10 MB. Envie um arquivo menor.";
	static final String TIPO_NAO_ACEITO = "Envie um PDF ou uma foto (JPG ou PNG).";

	record ArquivoConferido(String nome, String tipo, byte[] conteudo) {
	}

	private ConferenciaDoArquivo() {
	}

	static ArquivoConferido conferir(ArquivoEnviado arquivo) {
		byte[] c = arquivo.conteudo();
		if (c.length > LIMITE) {
			throw ProblemaDosDocumentos.campo("arquivo", GRANDE_DEMAIS);
		}
		String tipo = tipoPeloConteudo(c);
		if (tipo == null) {
			throw ProblemaDosDocumentos.campo("arquivo", TIPO_NAO_ACEITO);
		}
		return new ArquivoConferido(nomeLimpo(arquivo.nome()), tipo, c);
	}

	static String tipoPeloConteudo(byte[] c) {
		if (comeca(c, 0x25, 0x50, 0x44, 0x46, 0x2D)) {
			return "application/pdf";
		}
		if (comeca(c, 0xFF, 0xD8, 0xFF)) {
			return "image/jpeg";
		}
		if (comeca(c, 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)) {
			return "image/png";
		}
		return null;
	}

	static String nomeLimpo(String nome) {
		String base = nome == null ? "" : nome.substring(Math.max(nome.lastIndexOf('/'), nome.lastIndexOf('\\')) + 1);
		String limpo = base.replaceAll("\\p{Cntrl}", "").strip();
		if (limpo.isEmpty()) {
			return "arquivo";
		}
		return limpo.length() > 120 ? limpo.substring(0, 120) : limpo;
	}

	private static boolean comeca(byte[] c, int... assinatura) {
		if (c.length < assinatura.length) {
			return false;
		}
		int[] inicio = new int[assinatura.length];
		for (int i = 0; i < assinatura.length; i++) {
			inicio[i] = c[i] & 0xFF;
		}
		return Arrays.equals(inicio, assinatura);
	}

}
