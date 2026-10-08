package br.com.movia.documentos;

/** A quem o documento pertence, como gravado na coluna {@code dono_tipo}. */
public enum DonoTipo {

	VEICULO("veiculo"),
	MOTORISTA("motorista"),
	EMPRESA("empresa"),
	CONTRATO("contrato");

	private final String codigo;

	DonoTipo(String codigo) {
		this.codigo = codigo;
	}

	public String codigo() {
		return codigo;
	}

}
