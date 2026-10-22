package br.com.movia.pendencias;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Os problemas avisados de um ônibus (016b), em todas as situações, para a aba Problemas da ficha
 * (demanda 037c, RN-1 e RN-20). Só leitura, na empresa do contexto; o RLS isola as empresas. Os avisos têm
 * o ônibus como alvo, por isso todos os perfis da gestão os veem (a manutenção só não vê os de motorista).
 */
public interface AvisosDoOnibus {

	/**
	 * Um aviso.
	 * @param nomeDaCategoria "Pneu furado"
	 * @param observacao o texto de quem avisou; nulo sem
	 * @param status {@code aberta}, {@code em_andamento}, {@code resolvida} ou {@code cancelada}
	 * @param ocorrenciaId a ocorrência ligada ao aviso (016c); nula sem
	 * @param osId a OS ligada ao aviso (016c; demanda 042, RN-12); nula sem
	 */
	record AvisoDoOnibus(UUID id, String categoria, String nomeDaCategoria, String observacao, String status,
			Instant avisadaEm, UUID ocorrenciaId, UUID osId) {
	}

	/** Os avisos do ônibus avisados de {@code desde} em diante, do mais recente para o mais antigo. */
	List<AvisoDoOnibus> doOnibus(UUID veiculoId, Instant desde);

}
