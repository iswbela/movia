package br.com.movia.frota.internal;

import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Ônibus, micro ou van da frota de uma empresa (migração V5). */
@Entity
@Table(name = "veiculo")
class Veiculo {

	@Id
	private UUID id;

	@Column(name = "empresa_id", nullable = false)
	private UUID empresaId;

	@Column(nullable = false)
	private String prefixo;

	@Column(nullable = false)
	private String placa;

	@Column(nullable = false)
	private String tipo;

	@Column(nullable = false)
	private String modelo;

	private String carroceria;

	@Column(nullable = false)
	private short ano;

	@Column(nullable = false)
	private short lugares;

	@Column(name = "km_atual")
	private Integer kmAtual;

	@Column(name = "ar_condicionado", nullable = false)
	private boolean arCondicionado;

	@Column(nullable = false)
	private boolean acessibilidade;

	@Column(nullable = false)
	private boolean ativo;

	protected Veiculo() {
	}

	Veiculo(UUID empresaId, String prefixo, String placa, String tipo, String modelo, String carroceria, int ano,
			int lugares, Integer kmAtual, boolean arCondicionado, boolean acessibilidade) {
		this.id = UUID.randomUUID();
		this.empresaId = empresaId;
		this.prefixo = prefixo;
		this.placa = placa;
		this.tipo = tipo;
		this.modelo = modelo;
		this.carroceria = carroceria;
		this.ano = (short) ano;
		this.lugares = (short) lugares;
		this.kmAtual = kmAtual;
		this.arCondicionado = arCondicionado;
		this.acessibilidade = acessibilidade;
		this.ativo = true;
	}

	UUID getId() {
		return id;
	}

	UUID getEmpresaId() {
		return empresaId;
	}

	String getPrefixo() {
		return prefixo;
	}

	String getPlaca() {
		return placa;
	}

	String getTipo() {
		return tipo;
	}

	String getModelo() {
		return modelo;
	}

	String getCarroceria() {
		return carroceria;
	}

	int getAno() {
		return ano;
	}

	int getLugares() {
		return lugares;
	}

	Integer getKmAtual() {
		return kmAtual;
	}

	boolean isArCondicionado() {
		return arCondicionado;
	}

	boolean isAcessibilidade() {
		return acessibilidade;
	}

	boolean isAtivo() {
		return ativo;
	}

}
