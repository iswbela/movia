package br.com.movia.isolamento;

import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Entidade da tabela de amostra que só existe no ambiente de teste (V9000). */
@Entity
@Table(name = "amostra")
public class Amostra {

	@Id
	private UUID id;

	@Column(name = "empresa_id", nullable = false)
	private UUID empresaId;

	@Column(nullable = false)
	private String descricao;

	protected Amostra() {
	}

	public Amostra(UUID empresaId, String descricao) {
		this.id = UUID.randomUUID();
		this.empresaId = empresaId;
		this.descricao = descricao;
	}

	public UUID getId() {
		return id;
	}

	public UUID getEmpresaId() {
		return empresaId;
	}

	public String getDescricao() {
		return descricao;
	}

}
