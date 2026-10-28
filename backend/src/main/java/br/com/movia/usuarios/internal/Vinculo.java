package br.com.movia.usuarios.internal;

import java.time.Instant;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/**
 * Acesso de um usuário a uma empresa (002 RN-2). Os perfis que valem nela ficam em {@code vinculo_perfil}
 * ({@link PerfisDosVinculos}, 050a): um ou mais. Tabela de negócio,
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

	Vinculo(UUID empresaId, UUID usuarioId) {
		this.id = UUID.randomUUID();
		this.empresaId = empresaId;
		this.usuarioId = usuarioId;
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

	/** Os perfis continuam os mesmos, para a reativação (RN-15 da 010; 050a, RN-8). */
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
