package br.com.movia.empresas.internal;

import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/**
 * Acesso de um usuário a uma empresa, com o perfil que vale nela. Tabela de negócio, isolada por
 * empresa. A tela de usuários e perfis (Configurações) vai usar esta entidade.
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
