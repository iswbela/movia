package br.com.movia.documentos;

/**
 * Arquivos da empresa do contexto no object storage dos documentos (ADR-024): bucket privado, chave gerada
 * aqui com o id da empresa, sem o nome do arquivo. Serve a quem guarda arquivos que não são documentos com
 * validade, como o logo da empresa (demanda 035). Nada é apagado.
 */
public interface ArquivosDaEmpresa {

	/**
	 * @param pasta parte fixa da chave, ex.: {@code logo}
	 * @return a chave gerada
	 * @throws Indisponivel com o storage fora do ar
	 */
	String guardar(String pasta, String tipoDeConteudo, byte[] conteudo);

	/**
	 * Lê o arquivo pela chave, só se a chave é da empresa do contexto.
	 * @throws Indisponivel com o storage fora do ar
	 */
	byte[] ler(String chave);

	/** O object storage não respondeu. */
	class Indisponivel extends RuntimeException {

		public Indisponivel(Throwable causa) {
			super("Armazenamento de arquivos indisponível", causa);
		}

	}

}
