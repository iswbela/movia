package br.com.movia.importacao;

import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.DateTimeException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Como os valores comuns de uma planilha são lidos (demanda 012, RN-12), para todo importador ler
 * do mesmo jeito: inteiros, sim ou não e datas. Cada leitura devolve vazio quando o valor não serve;
 * a mensagem fica com quem chama, que sabe o nome do campo.
 */
public final class ValoresDaPlanilha {

	private static final Pattern INTEIRO = Pattern.compile("^\\d+$");
	private static final Pattern COM_MILHAR = Pattern.compile("^\\d{1,3}(\\.\\d{3})+$");
	private static final Pattern INTEIRO_COM_ZEROS = Pattern.compile("^(\\d+)[.,]0+$");
	private static final Pattern DATA_BR = Pattern.compile("^(\\d{1,2})/(\\d{1,2})/(\\d{2}|\\d{4})$");
	private static final DateTimeFormatter ISO = DateTimeFormatter.ofPattern("uuuu-MM-dd")
		.withResolverStyle(ResolverStyle.STRICT);

	private ValoresDaPlanilha() {
	}

	/** Sem acentos, em minúsculas, sem espaços nas pontas e com um espaço só entre as palavras. */
	public static String normalizar(String texto) {
		if (texto == null) {
			return "";
		}
		String semAcento = Normalizer.normalize(texto, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
		return semAcento.strip().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
	}

	/**
	 * Texto de um código (prefixo, RENAVAM): a célula de número vira o inteiro ("1009" de 1009,0), e o
	 * texto "1009,0" também.
	 */
	public static String codigo(Celula c) {
		if (c.numero() != null) {
			BigDecimal n = c.numero().stripTrailingZeros();
			return n.scale() <= 0 ? n.toPlainString() : c.texto().strip();
		}
		String texto = c.texto().strip();
		Matcher m = INTEIRO_COM_ZEROS.matcher(texto);
		return m.matches() ? m.group(1) : texto;
	}

	/** Número inteiro, sem ponto de milhar (ano, lugares). Vazio se não for inteiro. */
	public static Optional<Long> inteiro(Celula c) {
		return inteiro(c, false);
	}

	/** Número inteiro, com ou sem ponto de milhar ({@code 778.310} ou {@code 778310}, km). */
	public static Optional<Long> inteiroComMilhar(Celula c) {
		return inteiro(c, true);
	}

	private static Optional<Long> inteiro(Celula c, boolean milhar) {
		if (c.numero() != null) {
			BigDecimal n = c.numero().stripTrailingZeros();
			if (n.scale() > 0) {
				return Optional.empty();
			}
			try {
				return Optional.of(n.longValueExact());
			}
			catch (ArithmeticException grande) {
				return Optional.empty();
			}
		}
		String texto = c.texto().strip();
		if (milhar && COM_MILHAR.matcher(texto).matches()) {
			texto = texto.replace(".", "");
		}
		if (!INTEIRO.matcher(texto).matches() || texto.length() > 15) {
			return Optional.empty();
		}
		return Optional.of(Long.parseLong(texto));
	}

	/** sim, s, com, x → verdadeiro; não, nao, n, sem → falso; outro valor → vazio. */
	public static Optional<Boolean> simOuNao(Celula c) {
		return switch (normalizar(c.texto())) {
			case "sim", "s", "com", "x" -> Optional.of(true);
			case "nao", "n", "sem" -> Optional.of(false);
			default -> Optional.empty();
		};
	}

	/**
	 * Data da célula de data do Excel, ou do texto {@code dd/mm/aaaa}, {@code dd/mm/aa} (lido como 20aa)
	 * ou {@code aaaa-mm-dd}. Data que não existe (31/02) dá vazio.
	 */
	public static Optional<LocalDate> data(Celula c) {
		if (c.data() != null) {
			return Optional.of(c.data());
		}
		if (c.numero() != null) {
			return Optional.empty();
		}
		String texto = c.texto().strip();
		Matcher m = DATA_BR.matcher(texto);
		try {
			if (m.matches()) {
				int ano = Integer.parseInt(m.group(3));
				return Optional.of(LocalDate.of(m.group(3).length() == 2 ? 2000 + ano : ano,
						Integer.parseInt(m.group(2)), Integer.parseInt(m.group(1))));
			}
			return Optional.of(LocalDate.parse(texto, ISO));
		}
		catch (DateTimeException invalida) {
			return Optional.empty();
		}
	}

}
