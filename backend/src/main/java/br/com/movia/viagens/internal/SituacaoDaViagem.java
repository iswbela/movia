package br.com.movia.viagens.internal;

import java.time.LocalDate;
import java.util.EnumSet;
import java.util.Set;

/**
 * A situação da viagem para as ações (demanda 018b, RN-1 e RN-2), pelo status gravado e pela data em
 * relação a hoje (D, em São Paulo), sem depender da aba. A tela repete a mesma tabela para mostrar só as
 * ações que valem; o servidor é quem decide (RN-14).
 */
final class SituacaoDaViagem {

	enum Acao {
		CANCELAR, DESFAZER_CANCELAMENTO, NAO_REALIZADA, EXCLUIR
	}

	private SituacaoDaViagem() {
	}

	/** Marcada: programada com data a partir de hoje. Excluí-la é "criada por engano" (RN-8). */
	static boolean marcada(String status, LocalDate data, LocalDate hoje) {
		return "programada".equals(status) && !data.isBefore(hoje);
	}

	/** As ações que a situação permite (RN-2); o perfil é conferido à parte (RN-16). */
	static Set<Acao> permitidas(String status, LocalDate data, LocalDate hoje) {
		return switch (status) {
			case "programada" -> {
				if (data.isAfter(hoje)) {
					yield EnumSet.of(Acao.CANCELAR, Acao.EXCLUIR);
				}
				if (data.isEqual(hoje)) {
					yield EnumSet.of(Acao.CANCELAR, Acao.NAO_REALIZADA, Acao.EXCLUIR);
				}
				yield EnumSet.of(Acao.NAO_REALIZADA, Acao.EXCLUIR);
			}
			case "concluida" -> EnumSet.of(Acao.NAO_REALIZADA, Acao.EXCLUIR);
			case "nao_realizada" -> EnumSet.of(Acao.EXCLUIR);
			case "cancelada" -> data.isBefore(hoje) ? EnumSet.noneOf(Acao.class) : EnumSet.of(Acao.DESFAZER_CANCELAMENTO);
			default -> EnumSet.noneOf(Acao.class);
		};
	}

	/** O status pelo nome da tela ("Não realizada"). */
	static String nomeDoStatus(String status) {
		return switch (status) {
			case "programada" -> "Programada";
			case "em_andamento" -> "Em andamento";
			case "concluida" -> "Concluída";
			case "cancelada" -> "Cancelada";
			case "nao_realizada" -> "Não realizada";
			default -> status;
		};
	}

}
