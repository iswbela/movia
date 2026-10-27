package br.com.movia.linhas;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Quantas viagens Programadas uma linha já tem (014d, RN-13 e RN-14), sem ciclo entre os módulos: o módulo
 * {@code viagens}, que já depende de {@code linhas}, implementa esta interface. Serve só para os avisos
 * ("As 8 viagens já marcadas desta linha (até 13/10/2026) não mudam."): mudar o molde nunca mexe em viagem
 * gerada. Roda na empresa do contexto (RLS).
 */
public interface ViagensMarcadasDasLinhas {

	/** As Programadas (não excluídas) da linha com data igual ou depois de {@code aPartirDe}. */
	Marcadas daLinha(UUID linha, LocalDate aPartirDe);

	/** @param ate a data da última; nula quando não há nenhuma */
	record Marcadas(int total, LocalDate ate) {
	}

}
