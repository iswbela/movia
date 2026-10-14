package br.com.movia.viagens.internal;

import java.util.List;

import com.fasterxml.jackson.annotation.JsonUnwrapped;

import br.com.movia.viagens.ViagensDaEmpresa;

/**
 * Uma linha da lista de Viagens (demanda 032a, RN-23): o resumo, com os mesmos campos de antes, mais o
 * nome da linha ("Contagem (Cidade Industrial) → Ferrovale"), os prefixos dos ônibus dos trechos em ordem
 * ("1009", "1007"; vazio sem trechos) e a marca da excluída (RN-9).
 */
record ViagemDaLista(@JsonUnwrapped ViagensDaEmpresa.Resumo resumo, String linhaNome,
		List<String> veiculosDosTrechos, boolean excluida) {
}
