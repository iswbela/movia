package br.com.movia.motoristas.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import br.com.movia.auditoria.Auditavel;
import br.com.movia.auditoria.Sensivel;

/**
 * Motorista de uma empresa (migrações V9 e V10). CPF e número da CNH são dados sensíveis: só saem
 * mascarados, o valor completo só sai pelo "mostrar" com registro da leitura, e no histórico
 * aparecem sem valor (demanda 013a, RN-5, RN-9 e RN-10). O estado ("pode dirigir") é derivado
 * dos documentos e não é guardado aqui. Com histórico, não é apagado: é desativado com motivo
 * (demanda 013b; ADR-010).
 */
@Entity
@Table(name = "motorista")
@Auditavel("motorista")
class Motorista {

	@Id
	private UUID id;

	@Column(name = "empresa_id", nullable = false)
	private UUID empresaId;

	@Column(nullable = false)
	private String nome;

	@Sensivel
	@Column(nullable = false)
	private String cpf;

	@Column(nullable = false)
	private String telefone;

	/** Só obrigatória para o cargo Motorista (051a, RN-6). */
	@Sensivel
	@Column(name = "cnh_numero")
	private String cnhNumero;

	@Column(name = "cnh_categoria")
	private String cnhCategoria;

	/** O cargo (051a): do próprio cliente. Gravado sem cargo, o banco põe Motorista (V72). */
	@Column(name = "cargo_id")
	private UUID cargoId;

	private LocalDate admissao;

	@Column(nullable = false)
	private boolean ativo;

	@Column(name = "desativado_em")
	private Instant desativadoEm;

	@Column(name = "motivo_desativacao")
	private String motivoDesativacao;

	@Version
	private int versao;

	protected Motorista() {
	}

	/** Sem cargo: o banco grava o cargo Motorista (testes e importação antigos). */
	Motorista(UUID empresaId, String nome, String cpf, String telefone, String cnhNumero, String cnhCategoria,
			LocalDate admissao) {
		this(empresaId, null, nome, cpf, telefone, cnhNumero, cnhCategoria, admissao);
	}

	Motorista(UUID empresaId, UUID cargoId, String nome, String cpf, String telefone, String cnhNumero,
			String cnhCategoria, LocalDate admissao) {
		this.cargoId = cargoId;
		this.id = UUID.randomUUID();
		this.empresaId = empresaId;
		this.nome = nome;
		this.cpf = cpf;
		this.telefone = telefone;
		this.cnhNumero = cnhNumero;
		this.cnhCategoria = cnhCategoria;
		this.admissao = admissao;
		this.ativo = true;
	}

	/** Troca os dados editáveis e devolve quantos campos mudaram (CPF e CNH contam, sem valor). */
	int atualizar(UUID cargoId, String nome, String cpf, String telefone, String cnhNumero, String cnhCategoria,
			LocalDate admissao) {
		int mudancas = mudou(this.cargoId, cargoId) + mudou(this.nome, nome) + mudou(this.cpf, cpf)
				+ mudou(this.telefone, telefone) + mudou(this.cnhNumero, cnhNumero)
				+ mudou(this.cnhCategoria, cnhCategoria) + mudou(this.admissao, admissao);
		if (mudancas > 0) {
			this.cargoId = cargoId;
			this.nome = nome;
			this.cpf = cpf;
			this.telefone = telefone;
			this.cnhNumero = cnhNumero;
			this.cnhCategoria = cnhCategoria;
			this.admissao = admissao;
		}
		return mudancas;
	}

	void desativar(String motivo, Instant em) {
		this.ativo = false;
		this.motivoDesativacao = motivo;
		this.desativadoEm = em;
	}

	void reativar() {
		this.ativo = true;
		this.motivoDesativacao = null;
		this.desativadoEm = null;
	}

	private static int mudou(Object antes, Object depois) {
		return Objects.equals(antes, depois) ? 0 : 1;
	}

	/** CPF com só do 4º ao 9º dígito à vista: {@code ***.339.907-**}. */
	static String mascararCpf(String cpf) {
		return "***." + cpf.substring(3, 6) + "." + cpf.substring(6, 9) + "-**";
	}

	/** Número da CNH com só os 4 últimos dígitos à vista: {@code *******4535}; sem CNH, nulo. */
	static String mascararCnh(String cnh) {
		if (cnh == null) {
			return null;
		}
		return "*".repeat(cnh.length() - 4) + cnh.substring(cnh.length() - 4);
	}

	UUID getId() {
		return id;
	}

	UUID getEmpresaId() {
		return empresaId;
	}

	String getNome() {
		return nome;
	}

	String getCpf() {
		return cpf;
	}

	String getTelefone() {
		return telefone;
	}

	String getCnhNumero() {
		return cnhNumero;
	}

	UUID getCargoId() {
		return cargoId;
	}

	String getCnhCategoria() {
		return cnhCategoria;
	}

	LocalDate getAdmissao() {
		return admissao;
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

	/** Sem CPF nem CNH: o valor completo nunca vai para log nem mensagem de erro (RN-10). */
	@Override
	public String toString() {
		return "Motorista[" + id + "]";
	}

}
