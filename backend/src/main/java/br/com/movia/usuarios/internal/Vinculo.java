package br.com.movia.usuarios.internal;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/**
 * Acesso de um usuário a uma empresa, com o perfil que vale nela (002 RN-2). Tabela de negócio,
 * isolada por empresa (RLS). O histórico é registrado explicitamente pelo serviço, com os dados da
 * pessoa (RN-19 da 008; RN-17 da 010). Tirar o acesso é desativar, nunca apagar (ADR-010).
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

	@Column(name = "desativado_em")
	private Instant desativadoEm;

	@Column(name = "motivo_desativacao")
	private String motivoDesativacao;

	/** Edição simultânea (RN-11 da 010). */
	@Version
	@Column(nullable = false)
	private int versao;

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

	Instant getDesativadoEm() {
		return desativadoEm;
	}

	String getMotivoDesativacao() {
		return motivoDesativacao;
	}

	int getVersao() {
		return versao;
	}

	void trocarPerfil(String novo) {
		this.perfil = novo;
	}

	/** O perfil continua o mesmo, para a reativação (RN-15 da 010). */
	void desativar(String motivo, Instant quando) {
		this.ativo = false;
		this.motivoDesativacao = motivo;
		this.desativadoEm = quando;
	}

	void reativar() {
		this.ativo = true;
		this.motivoDesativacao = null;
		this.desativadoEm = null;
	}

}
