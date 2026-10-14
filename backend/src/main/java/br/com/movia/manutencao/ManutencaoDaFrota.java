package br.com.movia.manutencao;

import java.util.Map;
import java.util.UUID;

/**
 * O que vale na manutenção de cada ônibus, na empresa do contexto, para o filtro Manutenção e o "Só com
 * pendência" da lista de ônibus (demanda 037a, RN-7 e RN-8). Calculado na leitura, numa consulta para a
 * frota inteira; o isolamento vem do banco (RLS).
 */
public interface ManutencaoDaFrota {

	/** Pelo id do ônibus; ônibus sem plano e sem OS aberta ficam de fora. */
	Map<UUID, Resumo> resumo();

	/**
	 * @param preventivaVencida algum item do plano vencido (024, RN-2)
	 * @param preventivaProxima algum item do plano próximo
	 * @param consertosAbertos OS que não estão concluídas nem canceladas
	 * @param preventivasVencidasOuProximas quantos itens do plano estão vencidos ou próximos (selo da aba
	 *        Manutenção da ficha, 037b RN-3)
	 */
	record Resumo(boolean preventivaVencida, boolean preventivaProxima, int consertosAbertos,
			int preventivasVencidasOuProximas) {
	}

}
