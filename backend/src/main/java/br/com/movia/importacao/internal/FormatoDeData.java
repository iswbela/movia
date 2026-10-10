package br.com.movia.importacao.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;

/**
 * Se o número de uma célula do .xlsx é uma data: pelo formato da célula, como o próprio Excel decide
 * (os formatos de data embutidos e os personalizados com dia, mês ou ano).
 */
final class FormatoDeData {

	/** O dia 0 do sistema de datas de 1900 do Excel, já descontado o 29/02/1900 que não existiu. */
	private static final LocalDate DIA_ZERO = LocalDate.of(1899, 12, 30);

	private FormatoDeData() {
	}

	static boolean ehData(Integer id, String formato) {
		if (id != null && ((id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47)
				|| (id >= 50 && id <= 58))) {
			return true;
		}
		if (formato == null || formato.isBlank() || formato.equalsIgnoreCase("General")) {
			return false;
		}
		// Sem o que está entre aspas, entre colchetes ([$-416], [Red]) e os caracteres escapados.
		String limpo = formato.replaceAll("\"[^\"]*\"", "").replaceAll("\\[[^]]*]", "").replaceAll("\\\\.", "");
		return limpo.matches("(?i).*[dmy].*") && !limpo.matches("(?i).*[0#?].*");
	}

	/** Data de um número de série do Excel (sistema de 1900); a parte da hora é ignorada. */
	static LocalDate deSerial(BigDecimal serial) {
		long dias = serial.setScale(0, RoundingMode.FLOOR).longValueExact();
		return dias < 61 ? DIA_ZERO.plusDays(dias + 1) : DIA_ZERO.plusDays(dias);
	}

}
