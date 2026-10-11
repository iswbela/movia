package br.com.movia.importacao;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Uma célula da planilha, como foi lida. No .xlsx, a célula de número traz {@code numero} e a de data
 * traz {@code data} (as fórmulas valem pelo valor calculado guardado no arquivo); no CSV, só o texto.
 *
 * @param texto o valor como o usuário vê ("1009", "10/03/2027", "Micro"); vazio, nunca nulo
 * @param numero o número da célula numérica do .xlsx; nulo nas outras
 * @param data a data da célula com formato de data do .xlsx; nula nas outras
 */
public record Celula(String texto, BigDecimal numero, LocalDate data) {

	public static final Celula VAZIA = new Celula("", null, null);

	public Celula {
		texto = texto == null ? "" : texto;
	}

	public static Celula deTexto(String texto) {
		return new Celula(texto, null, null);
	}

	public boolean vazia() {
		return texto.isBlank() && numero == null && data == null;
	}

}
