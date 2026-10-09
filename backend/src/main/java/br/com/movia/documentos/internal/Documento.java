package br.com.movia.documentos.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

/**
 * Documento de um dono (migração V16). Renovar cria outro e marca este como substituído; nada se
 * apaga (ADR-010). As entradas do histórico vão para o dono, por registro explícito.
 */
@Entity
@Table(name = "documento")
class Documento {

	@Id
	private UUID id;

	@Column(name = "empresa_id", nullable = false)
	private UUID empresaId;

	@Column(name = "dono_tipo", nullable = false)
	private String donoTipo;

	@Column(name = "dono_id", nullable = false)
	private UUID donoId;

	@Column(name = "tipo_id", nullable = false)
	private UUID tipoId;

	@Column(nullable = false)
	private LocalDate validade;

	@Column(nullable = false)
	private boolean atual;

	@Column(name = "substituido_em")
	private Instant substituidoEm;

	@Column(name = "arquivo_chave")
	private String arquivoChave;

	@Column(name = "arquivo_nome")
	private String arquivoNome;

	@Column(name = "arquivo_tipo")
	private String arquivoTipo;

	@Column(name = "arquivo_tamanho")
	private Integer arquivoTamanho;

	@Version
	private int versao;

	protected Documento() {
	}

	Documento(UUID empresaId, String donoTipo, UUID donoId, UUID tipoId, LocalDate validade) {
		this.id = UUID.randomUUID();
		this.empresaId = empresaId;
		this.donoTipo = donoTipo;
		this.donoId = donoId;
		this.tipoId = tipoId;
		this.validade = validade;
		this.atual = true;
	}

	void anexar(String chave, String nome, String tipo, int tamanho) {
		this.arquivoChave = chave;
		this.arquivoNome = nome;
		this.arquivoTipo = tipo;
		this.arquivoTamanho = tamanho;
	}

	/** Validade digitada errada, corrigida no painel: o mesmo documento, sem renovação (011c, RN-9). */
	void corrigir(LocalDate validade) {
		this.validade = validade;
	}

		void substituir(Instant em) {
		this.atual = false;
		this.substituidoEm = em;
	}

	UUID getId() {
		return id;
	}

	String getDonoTipo() {
		return donoTipo;
	}

	UUID getDonoId() {
		return donoId;
	}

	UUID getTipoId() {
		return tipoId;
	}

	LocalDate getValidade() {
		return validade;
	}

	boolean isAtual() {
		return atual;
	}

	boolean temArquivo() {
		return arquivoChave != null;
	}

	String getArquivoChave() {
		return arquivoChave;
	}

	String getArquivoNome() {
		return arquivoNome;
	}

	String getArquivoTipo() {
		return arquivoTipo;
	}

	Integer getArquivoTamanho() {
		return arquivoTamanho;
	}

	UUID getEmpresaId() {
		return empresaId;
	}

	int getVersao() {
		return versao;
	}

}
