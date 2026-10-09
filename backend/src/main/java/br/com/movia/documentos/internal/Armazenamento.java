package br.com.movia.documentos.internal;

/**
 * Onde ficam os arquivos dos documentos: object storage compatível com S3 (MinIO no local), bucket
 * privado. A chave é sempre gerada pela aplicação (ADR-024).
 */
interface Armazenamento {

	void guardar(String chave, String tipoDeConteudo, byte[] conteudo);

	byte[] ler(String chave);

	/** Falha ao guardar ou ler: vira "Não foi possível salvar agora" ou erro ao abrir. */
	class Indisponivel extends RuntimeException {

		Indisponivel(Throwable causa) {
			super("Armazenamento de arquivos indisponível", causa);
		}

	}

}
