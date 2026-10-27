package br.com.movia.contratos.internal;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.time.MonthDay;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Formatos pt-BR do cadastro de clientes e contratos (014c, CA-22), iguais na tela e no histórico, e as
 * conferências que não dependem do banco: CNPJ com dígitos verificadores, telefone com DDD, e-mail, data-base
 * do reajuste e o próximo reajuste (RN-13).
 */
final class Formatos {

	static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");
	private static final Pattern DATA_BASE = Pattern.compile("^(\\d{2})/(\\d{2})$");
	private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
	private static final List<String> NOMES_DOS_DIAS = List.of("segunda", "terça", "quarta", "quinta", "sexta",
			"sábado", "domingo");
	static final Map<String, String> TIPOS = Map.of("onibus", "ônibus", "micro", "micro", "van", "van");

	private Formatos() {
	}

	/** 58500 vira "R$ 58.500,00"; nulo vira nulo. */
	static String reais(BigDecimal valor) {
		if (valor == null) {
			return null;
		}
		DecimalFormat f = new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(Locale.of("pt", "BR")));
		return "R$ " + f.format(valor.setScale(2, RoundingMode.HALF_UP));
	}

	static String data(LocalDate data) {
		return data == null ? null : data.format(DATA);
	}

	/**
	 * Os dias da semana por extenso, como na 014a: "todos os dias", "segunda a sexta", "segunda a sábado";
	 * os outros conjuntos viram a lista ("segunda, quarta e sexta").
	 * @param dias 1 = segunda ... 7 = domingo
	 */
	static String diasPorExtenso(Collection<Integer> dias) {
		List<Integer> ordem = dias.stream().distinct().sorted().toList();
		if (ordem.equals(List.of(1, 2, 3, 4, 5, 6, 7))) {
			return "todos os dias";
		}
		if (ordem.equals(List.of(1, 2, 3, 4, 5))) {
			return "segunda a sexta";
		}
		if (ordem.equals(List.of(1, 2, 3, 4, 5, 6))) {
			return "segunda a sábado";
		}
		List<String> nomes = ordem.stream().map(d -> NOMES_DOS_DIAS.get(d - 1)).toList();
		if (nomes.size() == 1) {
			return nomes.getFirst();
		}
		return String.join(", ", nomes.subList(0, nomes.size() - 1)) + " e " + nomes.getLast();
	}

	/** "onibus" e "micro ou van", o texto que a escala ainda lê (014c RN-25); vazio = nulo (qualquer tipo). */
	static String tiposEmTexto(Collection<String> tipos) {
		List<String> ordem = List.of("onibus", "micro", "van").stream().filter(tipos::contains).toList();
		if (ordem.isEmpty()) {
			return null;
		}
		if (ordem.size() == 1) {
			return ordem.getFirst();
		}
		return String.join(", ", ordem.subList(0, ordem.size() - 1)) + " ou " + ordem.getLast();
	}

	/** Os 14 dígitos do CNPJ com os dois verificadores válidos, ou vazio. */
	static Optional<String> cnpj(String texto) {
		String d = texto.replaceAll("\\D", "");
		if (d.length() != 14 || d.chars().distinct().count() == 1) {
			return Optional.empty();
		}
		if (verificador(d, 12) != d.charAt(12) - '0' || verificador(d, 13) != d.charAt(13) - '0') {
			return Optional.empty();
		}
		return Optional.of(d);
	}

	private static int verificador(String d, int ate) {
		int soma = 0;
		int peso = ate - 7;
		for (int i = 0; i < ate; i++) {
			soma += (d.charAt(i) - '0') * peso;
			peso = peso == 2 ? 9 : peso - 1;
		}
		int resto = soma % 11;
		return resto < 2 ? 0 : 11 - resto;
	}

	/** "11222333000181" vira "11.222.333/0001-81". */
	static String cnpjFormatado(String digitos) {
		return digitos.substring(0, 2) + "." + digitos.substring(2, 5) + "." + digitos.substring(5, 8) + "/"
				+ digitos.substring(8, 12) + "-" + digitos.substring(12);
	}

	/** DDD + 8 ou 9 dígitos, como "(31) 90000-0101" ou "(31) 3000-0101"; vazio se não for telefone. */
	static Optional<String> telefone(String texto) {
		String d = texto.replaceAll("\\D", "");
		if (d.length() != 10 && d.length() != 11 || d.charAt(0) == '0') {
			return Optional.empty();
		}
		String numero = d.substring(2);
		int meio = numero.length() - 4;
		return Optional.of("(" + d.substring(0, 2) + ") " + numero.substring(0, meio) + "-" + numero.substring(meio));
	}

	static boolean email(String texto) {
		return EMAIL.matcher(texto).matches();
	}

	/** "01/03" que existe em qualquer ano (29/02 não), ou vazio. */
	static Optional<MonthDay> dataBase(String texto) {
		Matcher m = DATA_BASE.matcher(texto.strip());
		if (!m.matches()) {
			return Optional.empty();
		}
		int dia = Integer.parseInt(m.group(1));
		int mes = Integer.parseInt(m.group(2));
		if (mes < 1 || mes > 12 || dia < 1 || dia > java.time.Month.of(mes).minLength()) {
			return Optional.empty();
		}
		return Optional.of(MonthDay.of(mes, dia));
	}

	/**
	 * O próximo reajuste (RN-13): a primeira data-base depois de hoje e do início da vigência. Ex.: hoje
	 * 14/10/2026 e data-base 01/03 → 01/03/2027; contrato que começa em 01/11/2026 com data-base 01/11 →
	 * 01/11/2027 (o primeiro reajuste é um ano depois do início).
	 */
	static LocalDate proximoReajuste(String dataBase, LocalDate inicio, LocalDate hoje) {
		Optional<MonthDay> base = dataBase == null ? Optional.empty() : dataBase(dataBase);
		if (base.isEmpty()) {
			return null;
		}
		LocalDate depoisDe = hoje.isAfter(inicio) ? hoje : inicio;
		LocalDate candidato = base.get().atYear(depoisDe.getYear());
		return candidato.isAfter(depoisDe) ? candidato : base.get().atYear(depoisDe.getYear() + 1);
	}

	/** As linhas das outras exigências, sem as vazias. */
	static List<String> linhas(String texto) {
		List<String> linhas = new ArrayList<>();
		if (texto != null) {
			for (String l : texto.split("\n")) {
				if (!l.isBlank()) {
					linhas.add(l.strip());
				}
			}
		}
		return linhas;
	}

}
