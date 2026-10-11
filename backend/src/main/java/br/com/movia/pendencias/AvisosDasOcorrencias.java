package br.com.movia.pendencias;

import java.util.Map;
import java.util.UUID;

/**
 * As ocorrências ligadas a um aviso (demanda 016c, RN-13): o status e o responsável da ocorrência passam a
 * vir do aviso, com os textos daqui, para Ocorrências e o Início dizerem igual. Calculado na leitura, na
 * empresa do contexto; o RLS isola as empresas.
 */
public interface AvisosDasOcorrencias {

	/**
	 * O aviso de uma ocorrência.
	 * @param status da ocorrência, derivado do aviso: {@code aberta}, {@code em_tratamento} ou
	 *        {@code resolvida}; nulo no aviso cancelado (vale o status gravado na ocorrência)
	 * @param responsavel "Júlio Ramos (tráfego)" ou só "Tráfego"; nulo no aviso cancelado
	 * @param texto a linha "Aviso:" do detalhe: "Em andamento · Júlio Ramos (tráfego)"
	 */
	record AvisoDaOcorrencia(UUID pendencia, String status, String responsavel, String texto) {
	}

	/** Os avisos ligados a ocorrências, pelo id da ocorrência. */
	Map<UUID, AvisoDaOcorrencia> porOcorrencia();

}
