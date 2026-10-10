package br.com.movia.usuarios.internal;

import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Acesso de um usuário a uma empresa, com o perfil que vale nela (002 RN-2). Tabela de negócio,
 * isolada por empresa (RLS). O histórico do cadastro é registrado explicitamente pelo serviço,
 * com os dados da pessoa (RN-19 da 008).
 */
@Entity
@Table(name = "vinculo")
class Vinculo {

	@Id
	private UUID id;

	@Column(name = "empresa_id", nullable = false)
	private UUID empresaId;

	@Column(name = "usuario_id", nullable = false)
	private UUID usuarioId;

	@Column(nullable = false)
	private String perfil;

	@Column(nullable = false)
	private boolean ativo;

	protected Vinculo() {
	}

	Vinculo(UUID empresaId, UUID usuarioId, String perfil) {
		this.id = UUID.randomUUID();
		this.empresaId = empresaId;
		this.usuarioId = usuarioId;
		this.perfil = perfil;
		this.ativo = true;
	}

	UUID getId() {
		return id;
	}

	UUID getEmpresaId() {
		return empresaId;
	}

	UUID getUsuarioId() {
		return usuarioId;
	}

	String getPerfil() {
		return perfil;
	}

	boolean isAtivo() {
		return ativo;
	}

}
