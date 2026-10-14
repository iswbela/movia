package br.com.movia.medicoes.internal;

import java.math.BigDecimal;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.Locale;

/** Valores em reais nos textos do histórico das medições: 410535 vira "R$ 410.535,00". */
final class Reais {

	private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

	private Reais() {
	}

	static String formatar(BigDecimal valor) {
		DecimalFormat formato = new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(PT_BR));
		return "R$ " + formato.format(valor);
	}

}
