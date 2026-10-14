package br.com.movia.manutencao;

/**
 * Limites da preventiva "próxima" da empresa do contexto (024, RN-2; demanda 035, RN-9): próxima quando
 * faltam até N km ou N dias. A situação do plano é calculada na leitura, então a mudança vale na próxima
 * leitura. Precisa de transação com empresa no contexto.
 */
public interface LimitesDaPreventiva {

	/** Sem limites gravados: 1.000 km e 15 dias (024, "Decisões"). */
	int KM_PADRAO = 1000;
	int DIAS_PADRAO = 15;

	/** @param versao 0 enquanto a empresa não gravou limites próprios */
	record Limites(int km, int dias, int versao) {
	}

	Limites ler();

	/**
	 * Grava os limites se ainda estão na versão esperada. Os intervalos (100 a 20.000 km, 1 a 90 dias) são
	 * conferidos pelo banco; quem chama confere antes, para dar a mensagem certa.
	 * @return {@code false} se outra pessoa gravou antes (nada muda)
	 */
	boolean gravar(int km, int dias, int versaoEsperada);

}
