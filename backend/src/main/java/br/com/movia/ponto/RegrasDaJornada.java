package br.com.movia.ponto;

/**
 * Regras de jornada da empresa do contexto (demanda 047a, RN-5). Os cálculos do ponto são feitos na leitura, então a
 * mudança vale na próxima leitura. Precisa de transação com empresa no contexto.
 */
public interface RegrasDaJornada {

	/**
	 * @param jornadaDiaria minutos (08:00 = 480)
	 * @param jornadaSemanal minutos (44:00 = 2640)
	 * @param extraUtil percentual da extra no dia útil e no sábado
	 * @param extraDomingo percentual da extra no domingo
	 * @param noturnoInicio minutos desde a meia-noite (22:00 = 1320)
	 * @param noturnoFim minutos desde a meia-noite (05:00 = 300)
	 * @param horaNoturna segundos da hora noturna reduzida (52:30 = 3150)
	 * @param adicionalNoturno percentual
	 * @param versao 0 enquanto a empresa não gravou regras próprias
	 */
	record Regras(int jornadaDiaria, int jornadaSemanal, int extraUtil, int extraDomingo, int noturnoInicio,
			int noturnoFim, int horaNoturna, int adicionalNoturno, int versao) {
	}

	/** Sem regras gravadas [HIPÓTESE, RN-5]: 08:00, 44:00, 50%, 100%, 22:00 às 05:00, 52:30 e 20%. */
	Regras PADRAO = new Regras(8 * 60, 44 * 60, 50, 100, 22 * 60, 5 * 60, 3150, 20, 0);

	Regras ler();

	/**
	 * Grava as regras se ainda estão na versão esperada. As faixas são conferidas também pelo banco; quem chama
	 * confere antes, para dar a mensagem certa.
	 * @return {@code false} se outra pessoa gravou antes (nada muda)
	 */
	boolean gravar(Regras regras, int versaoEsperada);

}
