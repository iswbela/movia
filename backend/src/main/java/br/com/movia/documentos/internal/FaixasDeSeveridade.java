package br.com.movia.documentos.internal;

import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Faixas da empresa: "crítico" até N dias e "atenção" até M dias (RN-5 da 011a). */
@Entity
@Table(name = "faixa_severidade")
class FaixasDeSeveridade {

	/** Sem faixas gravadas, valem as do catálogo padrão. */
	static final FaixasDeSeveridade PADRAO = new FaixasDeSeveridade(15, 30);

	@Id
	@Column(name = "empresa_id")
	private UUID empresaId;

	@Column(name = "critico_dias", nullable = false)
	private short criticoDias;

	@Column(name = "atencao_dias", nullable = false)
	private short atencaoDias;

	protected FaixasDeSeveridade() {
	}

	private FaixasDeSeveridade(int critico, int atencao) {
		this.criticoDias = (short) critico;
		this.atencaoDias = (short) atencao;
	}

	int getCriticoDias() {
		return criticoDias;
	}

	int getAtencaoDias() {
		return atencaoDias;
	}

}
