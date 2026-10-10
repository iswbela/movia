package br.com.movia.viagens.internal;

import java.util.Map;
import java.util.stream.Collectors;

/** Monta o corpo JSON dos pedidos dos testes da 018d: textos, números, booleanos, ids e nulos. */
final class Json {

	private Json() {
	}

	static String de(Map<String, ?> campos) {
		return campos.entrySet()
			.stream()
			.map(e -> "\"" + e.getKey() + "\":" + valor(e.getValue()))
			.collect(Collectors.joining(",", "{", "}"));
	}

	private static String valor(Object v) {
		if (v == null) {
			return "null";
		}
		if (v instanceof Number || v instanceof Boolean) {
			return v.toString();
		}
		return "\"" + v.toString().replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
	}

}
