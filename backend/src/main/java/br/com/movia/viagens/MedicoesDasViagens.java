package br.com.movia.viagens;

import java.time.YearMonth;
import java.util.UUID;

/**
 * O que as viagens precisam saber das medições (demanda 018b, RN-15), sem ciclo entre os módulos: o
 * módulo {@code medicoes}, que já depende de {@code viagens}, implementa esta interface. Sem
 * implementação, nenhuma viagem tem aviso.
 */
public interface MedicoesDasViagens {

	/**
	 * A medição do contrato naquele mês já saiu para o cliente: enviada, aprovada, faturada ou
	 * contestada. Rascunho e em conferência ainda estão com a empresa.
	 */
	boolean jaSaiuParaOCliente(UUID contratoId, YearMonth competencia);

}
