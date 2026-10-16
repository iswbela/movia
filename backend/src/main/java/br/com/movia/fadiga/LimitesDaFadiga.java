package br.com.movia.fadiga;

/**
 * Mínimo de descanso em 24 horas da empresa do contexto (demanda 045, RN-4), em minutos. O descanso curto é
 * calculado na leitura, então a mudança vale na próxima leitura. Precisa de transação com empresa no contexto.
 */
public interface LimitesDaFadiga {

	/** Sem limite gravado: 11 horas (Lei 13.103/2015 [HIPÓTESE]). */
	int DESCANSO_PADRAO = 11 * 60;

	/** Faixa aceita, conferida também pelo banco. */
	int DESCANSO_MINIMO = 8 * 60;
	int DESCANSO_MAXIMO = 16 * 60;

	/** @param versao 0 enquanto a empresa não gravou um limite próprio */
	record Limites(int descanso, int versao) {
	}

	Limites ler();

	/**
	 * Grava o mínimo de descanso se ainda está na versão esperada. A faixa é conferida pelo banco; quem chama
	 * confere antes, para dar a mensagem certa.
	 * @return {@code false} se outra pessoa gravou antes (nada muda)
	 */
	boolean gravar(int descanso, int versaoEsperada);

}
