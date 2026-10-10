package br.com.movia.usuarios.internal;

import java.security.SecureRandom;

/**
 * Senha provisória (RN-15 da 008): 12 caracteres, com letras e números, sem os que se confundem
 * (0, O, 1, l, I).
 */
final class SenhaProvisoria {

	static final int TAMANHO = 12;
	static final String CARACTERES = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

	private static final SecureRandom SORTEIO = new SecureRandom();

	private SenhaProvisoria() {
	}

	static String gerar() {
		while (true) {
			StringBuilder senha = new StringBuilder(TAMANHO);
			for (int i = 0; i < TAMANHO; i++) {
				senha.append(CARACTERES.charAt(SORTEIO.nextInt(CARACTERES.length())));
			}
			String s = senha.toString();
			if (s.chars().anyMatch(Character::isDigit) && s.chars().anyMatch(Character::isLetter)) {
				return s;
			}
		}
	}

}
