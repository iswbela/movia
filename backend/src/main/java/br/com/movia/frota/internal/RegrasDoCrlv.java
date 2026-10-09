package br.com.movia.frota.internal;

import java.util.Locale;
import java.util.regex.Pattern;

/**
 * RENAVAM e chassi do ônibus, que vêm do CRLV (demanda 011c, RN-2). As mensagens são as da tela e
 * nunca repetem o valor digitado.
 */
final class RegrasDoCrlv {

	static final String RENAVAM_INVALIDO = "RENAVAM inválido. Confira os números.";
	static final String CHASSI_INVALIDO = "O chassi tem 17 letras e números, sem I, O e Q.";

	private static final Pattern SEPARADORES_DO_RENAVAM = Pattern.compile("[\\s.\\-]");
	private static final Pattern DIGITOS = Pattern.compile("^\\d{9,11}$");
	private static final Pattern CHASSI = Pattern.compile("^[A-HJ-NPR-Z0-9]{17}$");
	private static final int[] PESOS = { 3, 2, 9, 8, 7, 6, 5, 4, 3, 2 };

	private RegrasDoCrlv() {
	}

	/**
	 * Só os dígitos, com zeros à esquerda até 11, ou nulo se não for um RENAVAM válido (tamanho,
	 * dígitos iguais ou verificador).
	 */
	static String renavam(String digitado) {
		String limpo = SEPARADORES_DO_RENAVAM.matcher(digitado).replaceAll("");
		if (!DIGITOS.matcher(limpo).matches()) {
			return null;
		}
		String onze = "0".repeat(11 - limpo.length()) + limpo;
		if (onze.chars().distinct().count() == 1) {
			return null;
		}
		return onze.charAt(10) - '0' == verificador(onze) ? onze : null;
	}

	/**
	 * Dígito verificador do RENAVAM (cálculo padrão): os 10 primeiros dígitos pelos pesos
	 * 3, 2, 9, 8, 7, 6, 5, 4, 3, 2; o resto da soma × 10 por 11, e 10 vira 0.
	 */
	static int verificador(String onze) {
		int soma = 0;
		for (int i = 0; i < 10; i++) {
			soma += (onze.charAt(i) - '0') * PESOS[i];
		}
		int resto = (soma * 10) % 11;
		return resto == 10 ? 0 : resto;
	}

	/** Maiúsculas, sem espaços; nulo se não tiver 17 letras e números sem I, O e Q. */
	static String chassi(String digitado) {
		String limpo = digitado.replaceAll("\\s", "").toUpperCase(Locale.ROOT);
		return CHASSI.matcher(limpo).matches() ? limpo : null;
	}

}
