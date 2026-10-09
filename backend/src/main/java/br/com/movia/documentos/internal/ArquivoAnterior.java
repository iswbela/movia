package br.com.movia.documentos.internal;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Arquivo que um documento tinha antes de ter o arquivo substituído no painel (011c, RN-10). Continua
 * no storage, ligado ao documento; nada se apaga (ADR-010).
 */
@Entity
@Table(name = "documento_arquivo_anterior")
class ArquivoAnterior {

	@Id
	private UUID id;

	@Column(name = "empresa_id", nullable = false)
	private UUID empresaId;

	@Column(name = "documento_id", nullable = false)
	private UUID documentoId;

	@Column(name = "arquivo_chave", nullable = false)
	private String arquivoChave;

	@Column(name = "arquivo_nome", nullable = false)
	private String arquivoNome;

	@Column(name = "arquivo_tipo", nullable = false)
	private String arquivoTipo;

	@Column(name = "arquivo_tamanho", nullable = false)
	private int arquivoTamanho;

	@Column(name = "substituido_em", nullable = false)
	private Instant substituidoEm;

	protected ArquivoAnterior() {
	}

	ArquivoAnterior(Documento documento, Instant em) {
		this.id = UUID.randomUUID();
		this.empresaId = documento.getEmpresaId();
		this.documentoId = documento.getId();
		this.arquivoChave = documento.getArquivoChave();
		this.arquivoNome = documento.getArquivoNome();
		this.arquivoTipo = documento.getArquivoTipo();
		this.arquivoTamanho = documento.getArquivoTamanho();
		this.substituidoEm = em;
	}

	UUID getDocumentoId() {
		return documentoId;
	}

	String getArquivoChave() {
		return arquivoChave;
	}

	String getArquivoNome() {
		return arquivoNome;
	}

}
