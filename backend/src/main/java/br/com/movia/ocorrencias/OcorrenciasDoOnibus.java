package br.com.movia.ocorrencias;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import br.com.movia.empresas.Acesso;

/**
 * As ocorrências de um ônibus com a descrição, para a aba Problemas da ficha (demanda 037c, RN-1 e RN-20).
 * Só leitura, na empresa do contexto; o RLS isola as empresas. Segue o que cada perfil vê (023, RN-4): a
 * manutenção só vê as de veículo (quebra e avaria). O status da ocorrência ligada a um aviso vem do aviso
 * (016c, RN-13), como na lista de Ocorrências.
 */
public interface OcorrenciasDoOnibus {

	/**
	 * Uma ocorrência e a descrição dela.
	 * @param osId a OS ligada à ocorrência (016c; demanda 042, RN-12); nula sem
	 */
	record ComDescricao(OcorrenciasDaEmpresa.Resumo resumo, String descricao, UUID osId) {
	}

	/** As do ônibus de {@code desde} em diante (o dia no horário de Brasília), da mais recente para a mais antiga. */
	List<ComDescricao> doOnibus(UUID veiculoId, LocalDate desde, Acesso acesso);

}
