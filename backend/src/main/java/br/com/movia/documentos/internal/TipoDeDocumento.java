package br.com.movia.documentos.internal;

import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Tipo de documento da empresa (configuração; muda no banco pelo procedimento do README). */
@Entity
@Table(name = "tipo_documento")
class TipoDeDocumento {

	@Id
	private UUID id;

	@Column(name = "empresa_id", nullable = false)
	private UUID empresaId;

	@Column(nullable = false)
	private String nome;

	@Column(name = "dono_tipo", nullable = false)
	private String donoTipo;

	@Column(nullable = false)
	private boolean obrigatorio;

	@Column(name = "abertura_registrada", nullable = false)
	private boolean aberturaRegistrada;

	@Column(nullable = false)
	private short ordem;

	@Column(nullable = false)
	private boolean ativo;

	protected TipoDeDocumento() {
	}

	UUID getId() {
		return id;
	}

	String getNome() {
		return nome;
	}

	String getDonoTipo() {
		return donoTipo;
	}

	boolean isObrigatorio() {
		return obrigatorio;
	}

	boolean isAberturaRegistrada() {
		return aberturaRegistrada;
	}

	int getOrdem() {
		return ordem;
	}

	boolean isAtivo() {
		return ativo;
	}

}
