package br.com.movia.motoristas.internal;

import java.text.Normalizer;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import br.com.movia.auditoria.Auditavel;

/**
 * Cargo de um operador (demanda 051a, migração V72). Cada cliente tem os seus; Motorista e Mecânico vêm
 * em todo cliente, marcados como padrão, e não mudam (RN-3). Excluir só marca: o cargo sai da lista e
 * da escolha, e o nome continua no histórico dos operadores (RN-4). Criar, renomear e excluir entram no
 * histórico do cliente, com o nome antes → depois (RN-11).
 */
@Entity
@Table(name = "cargo")
@Auditavel("cargo")
class Cargo {

	static final String MOTORISTA = "motorista";

	@Id
	private UUID id;

	@Column(name = "empresa_id", nullable = false, updatable = false)
	private UUID empresaId;

	@Column(nullable = false)
	private String nome;

	@Column(updatable = false)
	private String padrao;

	@Column(name = "excluido_em")
	private Instant excluidoEm;

	@Version
	private int versao;

	protected Cargo() {
	}

	Cargo(UUID empresaId, String nome) {
		this.id = UUID.randomUUID();
		this.empresaId = empresaId;
		this.nome = nome;
	}

	void renomear(String nome) {
		this.nome = nome;
	}

	void excluir(Instant em) {
		this.excluidoEm = em;
	}

	/** O nome sem maiúsculas nem acentos, para conferir se já existe ("MECÂNICO" = "mecanico"). */
	static String chave(String nome) {
		return Normalizer.normalize(nome, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(Locale.ROOT);
	}

	UUID getId() {
		return id;
	}

	String getNome() {
		return nome;
	}

	/** {@code motorista}, {@code mecanico} ou nulo (cargo criado pelo cliente). */
	String getPadrao() {
		return padrao;
	}

	boolean isPadrao() {
		return padrao != null;
	}

	/** O cargo de quem dirige: só ele exige a CNH (RN-6). */
	boolean isMotorista() {
		return MOTORISTA.equals(padrao);
	}

	boolean isExcluido() {
		return excluidoEm != null;
	}

	@Override
	public String toString() {
		return "Cargo[" + id + "]";
	}

}
