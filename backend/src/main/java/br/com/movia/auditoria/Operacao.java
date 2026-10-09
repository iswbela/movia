package br.com.movia.auditoria;

/** O que aconteceu, como gravado na coluna {@code historico.operacao}. */
public enum Operacao {

	CRIACAO("criacao"),
	ALTERACAO("alteracao"),
	DESATIVACAO("desativacao"),
	REATIVACAO("reativacao"),
	CANCELAMENTO("cancelamento"),
	EXCLUSAO("exclusao"),
	ENTRADA("entrada"),
	ESCOLHA_EMPRESA("escolha_empresa"),
	SAIDA("saida"),
	SESSAO_EXPIRADA("sessao_expirada"),
	/** Leitura de dado sensível, como "mostrar CPF" (demanda 013a). */
	LEITURA("leitura");

	private final String codigo;

	Operacao(String codigo) {
		this.codigo = codigo;
	}

	public String codigo() {
		return codigo;
	}

	public static Operacao doCodigo(String codigo) {
		for (Operacao o : values()) {
			if (o.codigo.equals(codigo)) {
				return o;
			}
		}
		throw new IllegalArgumentException("Operação desconhecida: " + codigo);
	}

}
