package br.com.movia.escala.internal;

import java.util.Map;
import java.util.UUID;

import br.com.movia.escala.internal.CalculoDosConflitos.Conflito;

/**
 * O rótulo e a cor de cada conflito em "Alertas de hoje" (036, RN-11), como no design da Escala:
 * <ul>
 * <li>veículo indisponível: "Alerta · veículo indisponível", laranja;</li>
 * <li>motorista que não pode dirigir pelo documento: "Vencido · documento", vermelho;</li>
 * <li>motorista que não vai dirigir por um problema avisado (016b): "Alerta · motorista indisponível",
 * laranja;</li>
 * <li>motorista ausente escalado (034): "Alerta · motorista ausente", laranja;</li>
 * <li>sobreposição: "Alerta · sobreposição de horário", laranja.</li>
 * </ul>
 * Só a Escala usa estes rótulos: o Início continua com "Bloqueante · escala" e "Bloqueante · horário".
 */
final class RotuloNaEscala {

	static final String VENCIDO = "vencido";
	static final String ALERTA = "alerta";

	/** @param nivel {@code vencido} (vermelho) ou {@code alerta} (laranja) */
	record Rotulo(String texto, String nivel) {
	}

	private static final String PREFIXO_DO_MOTORISTA = "motorista-";

	private RotuloNaEscala() {
	}

	/**
	 * @param trechosDosMotoristas motorista que não vai dirigir por um problema avisado → o trecho do texto;
	 *        quem não está aqui e não pode dirigir caiu pelo documento
	 */
	static Rotulo de(Conflito c, Map<UUID, String> trechosDosMotoristas) {
		UUID motorista = motorista(c);
		return switch (c.tipo()) {
			case VEICULO_INDISPONIVEL -> new Rotulo("Alerta · veículo indisponível", ALERTA);
			case MOTORISTA_NAO_PODE_DIRIGIR -> motorista != null && trechosDosMotoristas.containsKey(motorista)
					? new Rotulo("Alerta · motorista indisponível", ALERTA) : new Rotulo("Vencido · documento", VENCIDO);
			case MOTORISTA_AUSENTE -> new Rotulo("Alerta · motorista ausente", ALERTA);
			case SOBREPOSICAO -> new Rotulo("Alerta · sobreposição de horário", ALERTA);
		};
	}

	/** O id do conflito do motorista é "motorista-<id>" ({@link CalculoDosConflitos}). */
	private static UUID motorista(Conflito c) {
		if (!c.id().startsWith(PREFIXO_DO_MOTORISTA)) {
			return null;
		}
		try {
			return UUID.fromString(c.id().substring(PREFIXO_DO_MOTORISTA.length()));
		}
		catch (IllegalArgumentException e) {
			return null;
		}
	}

}
