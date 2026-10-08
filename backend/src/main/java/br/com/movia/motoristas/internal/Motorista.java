package br.com.movia.motoristas.internal;

import java.time.LocalDate;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import br.com.movia.auditoria.Auditavel;
import br.com.movia.auditoria.Sensivel;

/**
 * Motorista de uma empresa (migração V7). CPF e número da CNH são dados sensíveis: só saem
 * mascarados, o valor completo só sai pelo "mostrar" com registro da leitura, e no histórico
 * aparecem sem valor (demanda 013a, RN-5, RN-9 e RN-10). O estado ("pode dirigir") é derivado
 * dos documentos e não é guardado aqui.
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

	@Sensivel
	@Column(name = "cnh_numero", nullable = false)
	private String cnhNumero;

	@Column(name = "cnh_categoria", nullable = false)
	private String cnhCategoria;

	private LocalDate admissao;

	protected Motorista() {
	}

	Motorista(UUID empresaId, String nome, String cpf, String telefone, String cnhNumero, String cnhCategoria,
			LocalDate admissao) {
		this.id = UUID.randomUUID();
		this.empresaId = empresaId;
		this.nome = nome;
		this.cpf = cpf;
		this.telefone = telefone;
		this.cnhNumero = cnhNumero;
		this.cnhCategoria = cnhCategoria;
		this.admissao = admissao;
	}

	/** CPF com só do 4º ao 9º dígito à vista: {@code ***.339.907-**}. */
	static String mascararCpf(String cpf) {
		return "***." + cpf.substring(3, 6) + "." + cpf.substring(6, 9) + "-**";
	}

	/** Número da CNH com só os 4 últimos dígitos à vista: {@code *******4535}. */
	static String mascararCnh(String cnh) {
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

	String getCnhCategoria() {
		return cnhCategoria;
	}

	LocalDate getAdmissao() {
		return admissao;
	}

	/** Sem CPF nem CNH: o valor completo nunca vai para log nem mensagem de erro (RN-10). */
	@Override
	public String toString() {
		return "Motorista[" + id + "]";
	}

}
