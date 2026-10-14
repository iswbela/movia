package br.com.movia.documentos;

/**
 * Faixas de severidade dos prazos dos documentos da empresa do contexto (011a, RN-5; demanda 035, RN-7):
 * "crítico" até N dias e "atenção" até M dias. A situação dos documentos é calculada na leitura (ADR-025),
 * então a mudança vale na próxima leitura. Precisa de transação com empresa no contexto.
 */
public interface FaixasDosPrazos {

	/** @param versao 0 enquanto a empresa não gravou faixas próprias */
	record Faixas(int criticoDias, int atencaoDias, int versao) {
	}

	/** As faixas gravadas, ou as do catálogo padrão (15 e 30 dias). */
	Faixas ler();

	/**
	 * Grava as faixas se ainda estão na versão esperada. A regra 0 ≤ crítico < atenção ≤ 365 é conferida
	 * pelo banco; quem chama confere antes, para dar a mensagem certa.
	 * @return {@code false} se outra pessoa gravou antes (nada muda)
	 */
	boolean gravar(int criticoDias, int atencaoDias, int versaoEsperada);

}
