package br.com.movia.viagens.internal;

import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonUnwrapped;

import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * O detalhe da viagem para o painel no design (demanda 032b, RN-21): a {@link ViagensDaEmpresa.Viagem} de
 * sempre, com os mesmos campos, mais o {@link Complemento} que só o painel usa.
 */
record DetalheDaViagem(@JsonUnwrapped ViagensDaEmpresa.Viagem viagem, Complemento complemento) {

	/**
	 * @param contatoDoCliente o nome do contato do cadastro do cliente (014a); nulo sem contato
	 * @param onibus o da viagem e os dos trechos, cada um uma vez
	 * @param motorista nulo sem motorista
	 * @param avulsa regular criada à mão pela tela (018d): "Regular avulsa"
	 */
	record Complemento(String contatoDoCliente, List<Onibus> onibus, Motorista motorista, boolean avulsa) {
	}

	/** @param tipo {@code onibus}, {@code micro} ou {@code van} */
	record Onibus(UUID id, String prefixo, String tipo, int lugares, int ano) {
	}

	/**
	 * @param cnh a categoria da CNH ("D")
	 * @param situacao "documentos em dia" ou o motivo de não poder dirigir ("exame toxicológico vencido")
	 */
	record Motorista(UUID id, String cnh, String situacao) {
	}

}
