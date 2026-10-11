package br.com.movia.motoristas;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Map;
import java.util.UUID;

/**
 * As folgas, férias e afastamentos dos motoristas (demanda 034), para quem precisa saber quem não vem
 * trabalhar num dia (a Escala, 015a e 015b). Roda na transação de quem chama, na empresa do contexto (o
 * RLS isola as empresas). A ausência cancelada nunca entra (RN-9).
 */
public interface AusenciasDosMotoristas {

	/**
	 * Uma ausência não cancelada.
	 * @param tipo {@code folga}, {@code ferias} ou {@code afastamento}
	 */
	record Ausencia(UUID id, UUID motoristaId, String tipo, LocalDate inicio, LocalDate fim) {

		private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

		/** "Folga", "Férias", "Afastamento". */
		public String rotulo() {
			return rotulo(tipo);
		}

		/**
		 * O texto da ausência num dia, na escala e em quem pode substituir (RN-9): "Folga", "Férias até
		 * 20/10/2026", "Afastamento até 08/10/2026"; sem o "até" quando ela acaba no próprio dia.
		 */
		public String textoNoDia(LocalDate dia) {
			return fim.equals(dia) ? rotulo() : rotulo() + " até " + fim.format(DATA);
		}

		/** No meio da frase do conflito (RN-10): "de folga", "de férias", "em afastamento". */
		public String naFrase() {
			return naFrase(tipo);
		}

		public static String naFrase(String tipo) {
			return switch (tipo) {
				case "ferias" -> "de férias";
				case "afastamento" -> "em afastamento";
				default -> "de folga";
			};
		}

		public static String rotulo(String tipo) {
			return switch (tipo) {
				case "ferias" -> "Férias";
				case "afastamento" -> "Afastamento";
				default -> "Folga";
			};
		}

	}

	/** Motorista → a ausência não cancelada que cobre o dia (a que começa primeiro, se houver mais de uma). */
	Map<UUID, Ausencia> naData(LocalDate dia);

}
