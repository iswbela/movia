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
	 * @param limites os limites das infrações (047c)
	 * @param versao 0 enquanto a empresa não gravou regras próprias
	 */
	record Regras(int jornadaDiaria, int jornadaSemanal, int extraUtil, int extraDomingo, int noturnoInicio,
			int noturnoFim, int horaNoturna, int adicionalNoturno, Limites limites, int versao) {
	}

	/**
	 * Os limites da jornada que viram infração no ponto (demanda 047c), em minutos. O descanso entre jornadas não está
	 * aqui: é o mínimo da Fadiga ({@link br.com.movia.fadiga.LimitesDaFadiga}), um número só.
	 * @param direcaoContinua mais que isto dirigindo sem a pausa é "Direção contínua" (RN-2)
	 * @param pausaDaDirecao a pausa entre viagens que zera a conta da direção (RN-2)
	 * @param intervaloMinimo o intervalo que a jornada longa precisa ter (RN-3)
	 * @param jornadaComIntervalo acima disto trabalhado no dia, a jornada precisa do intervalo mínimo (RN-3)
	 * @param extraMaxima mais que isto de extra no dia é "Extra acima do limite" (RN-4)
	 */
	record Limites(int direcaoContinua, int pausaDaDirecao, int intervaloMinimo, int jornadaComIntervalo,
			int extraMaxima) {
	}

	/** Sem limites gravados [HIPÓTESE, 047c]: 04:00 de direção, pausa de 0:30, intervalo de 1:00 acima de 6:00, 2:00 de extra. */
	Limites LIMITES_PADRAO = new Limites(4 * 60, 30, 60, 6 * 60, 2 * 60);

	/** Sem regras gravadas [HIPÓTESE, RN-5]: 08:00, 44:00, 50%, 100%, 22:00 às 05:00, 52:30 e 20%. */
	Regras PADRAO = new Regras(8 * 60, 44 * 60, 50, 100, 22 * 60, 5 * 60, 3150, 20, LIMITES_PADRAO, 0);

	Regras ler();

	/**
	 * Grava as regras se ainda estão na versão esperada. As faixas são conferidas também pelo banco; quem chama
	 * confere antes, para dar a mensagem certa.
	 * @return {@code false} se outra pessoa gravou antes (nada muda)
	 */
	boolean gravar(Regras regras, int versaoEsperada);

}
