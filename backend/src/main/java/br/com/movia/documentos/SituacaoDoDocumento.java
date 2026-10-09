package br.com.movia.documentos;

/**
 * Situação de um documento numa data, pelas faixas da empresa (RN-8 da 011a). Calculada, nunca
 * gravada: muda sozinha com o passar dos dias.
 */
public enum SituacaoDoDocumento {

	VENCIDO, CRITICO, ATENCAO, EM_DIA, SEM_DATA

}
