package br.com.movia.documentos.internal;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;

import br.com.movia.documentos.SituacaoDoDocumento;

/**
 * Situação de um documento numa data (RN-8 da 011a): vale até o fim do dia da validade; até a
 * faixa crítica é crítico, até a de atenção é atenção, depois em dia. Nunca é gravada.
 */
final class CalculoDaSituacao {

	private CalculoDaSituacao() {
	}

	static long dias(LocalDate validade, LocalDate data) {
		return ChronoUnit.DAYS.between(data, validade);
	}

	static SituacaoDoDocumento situacao(LocalDate validade, LocalDate data, FaixasDeSeveridade faixas) {
		if (validade == null) {
			return SituacaoDoDocumento.SEM_DATA;
		}
		long dias = dias(validade, data);
		if (dias < 0) {
			return SituacaoDoDocumento.VENCIDO;
		}
		if (dias <= faixas.getCriticoDias()) {
			return SituacaoDoDocumento.CRITICO;
		}
		if (dias <= faixas.getAtencaoDias()) {
			return SituacaoDoDocumento.ATENCAO;
		}
		return SituacaoDoDocumento.EM_DIA;
	}

}
