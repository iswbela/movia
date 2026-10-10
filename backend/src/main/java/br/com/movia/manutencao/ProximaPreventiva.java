package br.com.movia.manutencao;

import java.util.Map;
import java.util.UUID;

/**
 * A próxima preventiva de cada ônibus, na empresa do contexto, para a coluna "Próxima preventiva" da
 * lista de ônibus. Vem do plano preventivo calculado na leitura (demanda 024, RN-2): o item de pior
 * situação (vencida, depois próxima, depois em dia) e, entre os de mesma situação, o que já percorreu
 * mais do intervalo. O isolamento vem do banco (RLS).
 */
public interface ProximaPreventiva {

	/** Pelo id do ônibus; ônibus sem item calculável no plano ficam de fora. */
	Map<UUID, Item> daFrota();

	/**
	 * @param situacao {@code vencida}, {@code proxima} ou {@code em_dia}
	 * @param medida {@code km} ou {@code dias}: a que decide a situação
	 * @param progresso quanto do intervalo já passou, de 0 a 100
	 */
	record Item(String item, String situacao, String medida, Integer faltamKm, Integer faltamDias, int progresso) {
	}

}
