package br.com.movia.ponto.internal;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Leitura do AFD, o arquivo-fonte de dados do relógio de ponto (demanda 047a, RN-2). Lê o cabeçalho (tipo 1), de onde
 * sai o nº de série do relógio, e as marcações: o tipo 7 da Portaria 671/2021 e o tipo 3, no layout da 671 (data e
 * hora com fuso e CPF) e no layout antigo da Portaria 1510/2009 (data e hora local e 12 dígitos do trabalhador). Os
 * outros tipos (empresa, ajuste de relógio, empregados, trailer, assinatura) são ignorados. Nada é guardado aqui.
 */
final class LeitorDeAfd {

	static final ZoneId FUSO = ZoneId.of("America/Sao_Paulo");

	/** Uma marcação: o CPF tem os 11 dígitos (o campo do AFD tem 12, com um zero à esquerda). */
	record Marcacao(long nsr, Instant quando, String cpf) {
	}

	record Arquivo(String serie, List<Marcacao> marcacoes) {
	}

	/** O arquivo não segue o layout do AFD. */
	static final class Invalido extends RuntimeException {

		Invalido(String detalhe) {
			super(detalhe);
		}

	}

	private static final Pattern REGISTRO = Pattern.compile("^\\d{9}[1-9].*");
	private static final DateTimeFormatter COM_FUSO = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ssZ");
	private static final DateTimeFormatter ANTIGO = DateTimeFormatter.ofPattern("ddMMyyyyHHmm");

	private LeitorDeAfd() {
	}

	static Arquivo ler(byte[] conteudo) {
		String texto = new String(conteudo, StandardCharsets.ISO_8859_1);
		if (texto.indexOf('\0') >= 0) {
			throw new Invalido("arquivo binário");
		}
		String serie = null;
		List<Marcacao> marcacoes = new ArrayList<>();
		int numero = 0;
		for (String bruta : texto.split("\r?\n|\r")) {
			numero++;
			String linha = stripFinal(bruta);
			if (linha.isEmpty()) {
				continue;
			}
			if (serie == null) {
				serie = cabecalho(linha);
				continue;
			}
			if (!REGISTRO.matcher(linha).matches()) {
				continue;
			}
			char tipo = linha.charAt(9);
			if (tipo == '7' || tipo == '3') {
				marcacoes.add(marcacao(linha, tipo, numero));
			}
		}
		if (serie == null) {
			throw new Invalido("sem cabeçalho");
		}
		return new Arquivo(serie, List.copyOf(marcacoes));
	}

	/** O nº de série do relógio no cabeçalho: posições 190–206 na 671, 188–204 na 1510. */
	private static String cabecalho(String linha) {
		if (!linha.startsWith("0000000001")) {
			throw new Invalido("a primeira linha não é o cabeçalho");
		}
		boolean layout671 = linha.length() >= 253 && linha.charAt(210) == '-';
		String serie;
		if (layout671) {
			serie = linha.substring(189, 206);
		}
		else if (linha.length() >= 232) {
			serie = linha.substring(187, 204);
		}
		else {
			throw new Invalido("cabeçalho curto");
		}
		serie = serie.strip();
		if (serie.isEmpty()) {
			throw new Invalido("cabeçalho sem o número do relógio");
		}
		return serie;
	}

	private static Marcacao marcacao(String linha, char tipo, int numero) {
		try {
			long nsr = Long.parseLong(linha.substring(0, 9));
			if (nsr <= 0) {
				throw new Invalido("NSR zerado na linha " + numero);
			}
			boolean comFuso = linha.length() >= 46 && linha.charAt(14) == '-' && linha.charAt(20) == 'T';
			if (comFuso) {
				Instant quando = OffsetDateTime.parse(linha.substring(10, 34), COM_FUSO).toInstant();
				return new Marcacao(nsr, quando, cpf(linha.substring(34, 46), numero));
			}
			if (tipo == '3' && linha.length() >= 34) {
				Instant quando = LocalDateTime.parse(linha.substring(10, 22), ANTIGO).atZone(FUSO).toInstant();
				return new Marcacao(nsr, quando, cpf(linha.substring(22, 34), numero));
			}
			throw new Invalido("marcação fora do layout na linha " + numero);
		}
		catch (NumberFormatException | DateTimeParseException | StringIndexOutOfBoundsException e) {
			throw new Invalido("marcação fora do layout na linha " + numero);
		}
	}

	private static String cpf(String campo, int numero) {
		String digitos = campo.strip();
		if (!digitos.matches("\\d{11,12}")) {
			throw new Invalido("CPF fora do layout na linha " + numero);
		}
		return digitos.substring(digitos.length() - 11);
	}

	private static String stripFinal(String linha) {
		int fim = linha.length();
		while (fim > 0 && (linha.charAt(fim - 1) == ' ' || linha.charAt(fim - 1) == '\t')) {
			fim--;
		}
		return linha.substring(0, fim);
	}

	/** "12345678900" vira "***.***.*89-00" (RN-2 e RN-9). */
	static String mascarar(String cpf) {
		if (cpf == null || cpf.length() != 11) {
			return "***.***.***-**";
		}
		return "***.***.*" + cpf.substring(7, 9) + "-" + cpf.substring(9);
	}

}
