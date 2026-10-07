package br.com.movia.auditados;

import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import br.com.movia.auditoria.Auditavel;

/**
 * A mesma tabela de teste, com um nome de entidade maior que a coluna do histórico: a gravação do
 * histórico falha e prova que a alteração é desfeita junto (CA-6).
 */
@Entity
@Table(name = "amostra_auditavel")
@Auditavel("nome-de-entidade-grande-demais-para-a-coluna-entidade-do-historico-de-proposito")
public class AmostraQueFalhaNoHistorico {

	@Id
	private UUID id;

	@Column(nullable = false)
	private String nome;

	protected AmostraQueFalhaNoHistorico() {
	}

	public void setNome(String nome) {
		this.nome = nome;
	}

}
