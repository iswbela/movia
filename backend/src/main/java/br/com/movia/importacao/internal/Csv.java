package br.com.movia.importacao.internal;

import java.util.ArrayList;
import java.util.List;

/**
 * Registros de um CSV como o Excel salva: separador {@code ;} ou {@code ,}, detectado pelo cabeçalho
 * (a primeira linha com conteúdo), aspas duplas em volta de campos com separador ou quebra de linha, e
 * {@code ""} para uma aspa dentro do campo.
 */
final class Csv {

	private Csv() {
	}

	static List<List<String>> registros(String texto) {
		char separador = separador(texto);
		List<List<String>> registros = new ArrayList<>();
		List<String> atual = new ArrayList<>();
		StringBuilder campo = new StringBuilder();
		boolean entreAspas = false;
		int i = 0;
		while (i < texto.length()) {
			char c = texto.charAt(i);
			if (entreAspas) {
				if (c == '"') {
					if (i + 1 < texto.length() && texto.charAt(i + 1) == '"') {
						campo.append('"');
						i++;
					}
					else {
						entreAspas = false;
					}
				}
				else {
					campo.append(c);
				}
			}
			else if (c == '"' && campo.isEmpty()) {
				entreAspas = true;
			}
			else if (c == separador) {
				atual.add(campo.toString());
				campo.setLength(0);
			}
			else if (c == '\r' || c == '\n') {
				atual.add(campo.toString());
				campo.setLength(0);
				registros.add(atual);
				atual = new ArrayList<>();
				if (c == '\r' && i + 1 < texto.length() && texto.charAt(i + 1) == '\n') {
					i++;
				}
			}
			else {
				campo.append(c);
			}
			i++;
		}
		if (!campo.isEmpty() || !atual.isEmpty()) {
			atual.add(campo.toString());
			registros.add(atual);
		}
		return registros;
	}

	/** {@code ;} ou {@code ,}, o que aparece mais na primeira linha com conteúdo (fora de aspas). */
	static char separador(String texto) {
		int pontoEVirgula = 0;
		int virgula = 0;
		boolean entreAspas = false;
		boolean comConteudo = false;
		for (int i = 0; i < texto.length(); i++) {
			char c = texto.charAt(i);
			if (c == '"') {
				entreAspas = !entreAspas;
			}
			else if (!entreAspas && (c == '\r' || c == '\n')) {
				if (comConteudo) {
					break;
				}
			}
			else if (!entreAspas && c == ';') {
				pontoEVirgula++;
				comConteudo = true;
			}
			else if (!entreAspas && c == ',') {
				virgula++;
				comConteudo = true;
			}
			else if (!Character.isWhitespace(c)) {
				comConteudo = true;
			}
		}
		return virgula > pontoEVirgula ? ',' : ';';
	}

}
