package br.com.movia.documentos;

import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Textos de documento vencido no meio de uma frase, iguais aos da ficha (011a, RN-11): sem
 * concordância de gênero, porque o nome do tipo é configurável.
 */
public final class TextosDosDocumentos {

	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	/** O tipo protegido (abertura registrada) nos textos que saem do sistema (020, RN-6). */
	public static final String DOCUMENTO_PROTEGIDO = "documento obrigatório";

	private TextosDosDocumentos() {
	}

	/**
	 * "licença de fretamento venceu em 30/09/2026"; com mais de um, "licença de fretamento (venceu em
	 * 30/09/2026) e CRLV (venceu em 01/10/2026)", na ordem recebida.
	 */
	public static String vencidos(List<DocumentosDosDonos.Vencido> vencidos) {
		return vencidos(vencidos, false);
	}

	/**
	 * Como {@link #vencidos(List)}; para fora do sistema (o resumo diário por e-mail e o link público, 020
	 * RN-6), o tipo com abertura registrada vira "documento obrigatório": "documento obrigatório venceu em
	 * 05/10/2026".
	 */
	public static String vencidos(List<DocumentosDosDonos.Vencido> vencidos, boolean foraDoSistema) {
		if (vencidos.size() == 1) {
			DocumentosDosDonos.Vencido v = vencidos.getFirst();
			return nome(v, foraDoSistema) + " venceu em " + DATA.format(v.validade());
		}
		List<String> partes = vencidos.stream()
			.map(v -> nome(v, foraDoSistema) + " (venceu em " + DATA.format(v.validade()) + ")")
			.toList();
		return emLista(partes);
	}

	/** O nome do tipo no meio da frase, ou "documento obrigatório" para o protegido fora do sistema. */
	private static String nome(DocumentosDosDonos.Vencido v, boolean foraDoSistema) {
		return foraDoSistema && v.aberturaRegistrada() ? DOCUMENTO_PROTEGIDO : naFrase(v.tipo());
	}

	/** Nome do tipo no meio da frase: minúsculo, menos siglas ("CRLV"; "Seguro APP/RC" vira "seguro APP/RC"). */
	public static String naFrase(String tipo) {
		String primeira = tipo.split(" ")[0];
		if (primeira.length() > 1 && primeira.equals(primeira.toUpperCase())) {
			return tipo;
		}
		return Character.toLowerCase(tipo.charAt(0)) + tipo.substring(1);
	}

	/** "a, b e c". */
	public static String emLista(List<String> itens) {
		if (itens.size() <= 1) {
			return String.join("", itens);
		}
		return String.join(", ", itens.subList(0, itens.size() - 1)) + " e " + itens.getLast();
	}

}
