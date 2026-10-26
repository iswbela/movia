package br.com.movia.ponto.internal;

import java.time.YearMonth;

import org.springframework.stereotype.Component;

/**
 * Ponto de extensão para o fechamento do mês (demanda 047d, RN-4 da 047b): o ajuste de batida só vale em mês aberto.
 * Até a 047d todo mês está aberto; ela troca este componente por um que leia o fechamento da empresa.
 */
interface TravaDoMes {

	boolean aberto(YearMonth mes);

	@Component
	class TodoMesAberto implements TravaDoMes {

		@Override
		public boolean aberto(YearMonth mes) {
			return true;
		}

	}

}
