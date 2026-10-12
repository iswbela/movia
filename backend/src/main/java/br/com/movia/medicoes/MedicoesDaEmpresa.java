package br.com.movia.medicoes;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.Collection;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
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
	 * A medição de um contrato na competência, com o km em linha e as viagens com falha, para a gaveta do
	 * contrato no Financeiro (030c); vazia sem medição.
	 */
	Optional<Operacao> doContrato(UUID contratoId, YearMonth competencia);

	/**
	 * A operação do mês de um contrato.
	 * @param falhas da mais antiga para a mais recente
	 */
	record Operacao(Resumo resumo, int kmEmLinha, List<Falha> falhas) {
	}

	/**
	 * Uma viagem com falha registrada na medição.
	 * @param viagem código da viagem ("V-20260902-028")
	 * @param linha código da linha ("103")
	 * @param linhaNome nome da linha ("Nova Lima (Centro) → Mina Pedra Alta")
	 * @param tipo {@code nao_realizada} ou {@code atraso}
	 * @param atrasoMin só no atraso
	 * @param glosa o desconto na medição; zero quando o contrato não desconta
	 * @param abonada a glosa foi abonada (026b)
	 */
	record Falha(UUID viagemId, String viagem, LocalDate data, String linha, String linhaNome, String turno,
			String sentido, String tipo, Integer atrasoMin, String motivo, BigDecimal glosa, boolean abonada) {
	}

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
