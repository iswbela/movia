package br.com.movia.medicoes;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * Medições da empresa do contexto (demanda 026, RN-7): as de uma competência, com o valor de cada contrato,
 * para a Rentabilidade (028) e as Contas (027). Só leitura; o isolamento vem do banco (RLS). Quem chama
 * decide o que o perfil vê (medição é financeiro).
 */
public interface MedicoesDaEmpresa {

	/** As medições da competência, na ordem das linhas dos contratos e depois pelo número do contrato. */
	List<Resumo> daCompetencia(YearMonth competencia);

	/** As medições com esses ids que existem na empresa, sem ordem (Financeiro, 030a). */
	List<Resumo> porIds(Collection<UUID> ids);

	/**
	 * Uma linha da lista.
	 * @param competencia "2026-09"
	 * @param contrato número do contrato ("CT-2024-007")
	 * @param atrasos atrasos acima da tolerância do contrato
	 * @param toleranciaMin a tolerância de atraso do contrato ("Atrasos &gt; 10 min"); nula se o contrato não
	 *        está visível
	 * @param pontualidade (realizadas - atrasos) / realizadas, em %, com uma casa (RN-3); nula sem viagem
	 *        realizada
	 * @param valor total a faturar, gravado (RN-2)
	 * @param status {@code rascunho}, {@code em_conferencia}, {@code enviada_ao_cliente}, {@code aprovada},
	 *        {@code faturada} ou {@code contestada}
	 * @param notaFiscal "NF 1.284" quando faturada; nula antes
	 */
	record Resumo(UUID id, String competencia, UUID contratoId, String contrato, String cliente, int previstas,
			int realizadas, int naoRealizadas, int extras, int atrasos, Integer toleranciaMin, BigDecimal pontualidade,
			BigDecimal valor, String status, String notaFiscal) {
	}

}
