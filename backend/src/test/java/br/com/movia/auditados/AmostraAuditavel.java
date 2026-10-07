package br.com.movia.auditados;

import java.math.BigDecimal;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import br.com.movia.auditoria.Auditavel;
import br.com.movia.auditoria.Sensivel;

/** Entidade auditável de teste (V9001). */
@Entity
@Table(name = "amostra_auditavel")
@Auditavel("amostra_auditavel")
public class AmostraAuditavel {

	@Id
	private UUID id;

	@Column(name = "empresa_id", nullable = false)
	private UUID empresaId;

	@Column(nullable = false)
	private String nome;

	@Column(nullable = false)
	private BigDecimal valor;

	@Sensivel
	private String segredo;

	protected AmostraAuditavel() {
	}

	public AmostraAuditavel(UUID empresaId, String nome, BigDecimal valor) {
		this.id = UUID.randomUUID();
		this.empresaId = empresaId;
		this.nome = nome;
		this.valor = valor;
	}

	public UUID getId() {
		return id;
	}

	public String getNome() {
		return nome;
	}

	public BigDecimal getValor() {
		return valor;
	}

	public void setNome(String nome) {
		this.nome = nome;
	}

	public void setValor(BigDecimal valor) {
		this.valor = valor;
	}

	public void setSegredo(String segredo) {
		this.segredo = segredo;
	}

}
