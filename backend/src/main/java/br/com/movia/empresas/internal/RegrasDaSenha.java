package br.com.movia.empresas.internal;

import java.util.Optional;

/**
 * Regras da senha criada no primeiro acesso (RN-3 da 009), com as mesmas mensagens da tela. A
 * comparação com a senha provisória precisa do hash e fica no {@link SessaoController}.
 */
final class RegrasDaSenha {

	static final int MINIMO = 8;
	static final int MAXIMO = 128;

	static final String VAZIA = "Informe a nova senha";
	static final String FRACA = "Use pelo menos 8 caracteres, com letras e números.";
	static final String LONGA = "Use no máximo 128 caracteres.";
	static final String IGUAL_A_PROVISORIA = "A nova senha precisa ser diferente da provisória.";
	static final String DIFERENTES = "As senhas não são iguais.";

	private RegrasDaSenha() {
	}

	/** A primeira regra que a nova senha e a repetição não cumprem, ou vazio se cumprem todas. */
	static Optional<String> recusa(String nova, String repeticao) {
		if (nova == null || nova.isEmpty()) {
			return Optional.of(VAZIA);
		}
		if (nova.length() > MAXIMO) {
			return Optional.of(LONGA);
		}
		boolean temLetra = nova.codePoints().anyMatch(Character::isLetter);
		boolean temNumero = nova.codePoints().anyMatch(Character::isDigit);
		if (nova.length() < MINIMO || !temLetra || !temNumero) {
			return Optional.of(FRACA);
		}
		if (!nova.equals(repeticao)) {
			return Optional.of(DIFERENTES);
		}
		return Optional.empty();
	}

}
