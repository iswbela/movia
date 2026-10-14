package br.com.movia.escala.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import br.com.movia.escala.VeiculosIndisponiveis;
import br.com.movia.pendencias.ProblemasQueImpedemRodar;
import br.com.movia.pendencias.ProblemasQueImpedemRodar.Problema;

/**
 * Problema avisado que impede rodar (016b, RN-11 e RN-12), pela API pública das pendências: o veículo
 * fica indisponível ("não roda (pneu furado, avisado às 06:42)") e o motorista não vai dirigir ("não vai
 * dirigir (faltou, avisado às 06:42)"). A pendência aberta vale para qualquer dia da escala, até ser
 * resolvida (P-3 da 016b). Fica por último entre as fontes: o documento e a oficina pela OS dão o texto
 * quando também valem.
 */
@Component
@Order(3)
class ProblemaAvisado implements VeiculosIndisponiveis {

	private static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");
	private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

	/**
	 * Por que o motorista não vai dirigir.
	 * @param rotulo como aparece em "Livres" ("Não vai dirigir (faltou)")
	 * @param trecho o meio do texto do conflito ("não vai dirigir (faltou, avisado às 06:42)")
	 * @param resumo o fim do resumo do conflito no Início ("Thiago Santos escalado e faltou", 031 RN-6):
	 *        "faltou" ou "não vai dirigir"
	 */
	record MotivoDoMotorista(String rotulo, String trecho, String resumo) {
	}

	private final ProblemasQueImpedemRodar problemas;

	ProblemaAvisado(ProblemasQueImpedemRodar problemas) {
		this.problemas = problemas;
	}

	@Override
	public Map<UUID, Motivo> naData(Collection<UUID> veiculos, LocalDate dia) {
		Map<UUID, Motivo> naoRodam = new LinkedHashMap<>();
		if (veiculos.isEmpty()) {
			return naoRodam;
		}
		problemas.veiculos().forEach((veiculo, p) -> {
			if (veiculos.contains(veiculo)) {
				String motivo = motivoDoVeiculo(p);
				String trecho = "não roda (" + motivo + ", " + avisado(p.avisadaEm(), dia) + ")";
				naoRodam.put(veiculo, new Motivo("na_oficina", "Não roda (" + motivo + ")", trecho, trecho, "sem rodar",
						"sem rodar"));
			}
		});
		return naoRodam;
	}

	/** Os motoristas que não vão dirigir no dia por um problema avisado. */
	Map<UUID, MotivoDoMotorista> motoristas(Collection<UUID> motoristas, LocalDate dia) {
		Map<UUID, MotivoDoMotorista> naoDirigem = new LinkedHashMap<>();
		if (motoristas.isEmpty()) {
			return naoDirigem;
		}
		problemas.motoristas().forEach((motorista, p) -> {
			if (motoristas.contains(motorista)) {
				String motivo = motivoDoMotorista(p);
				naoDirigem.put(motorista, new MotivoDoMotorista("Não vai dirigir (" + motivo + ")",
						"não vai dirigir (" + motivo + ", " + avisado(p.avisadaEm(), dia) + ")",
						"motorista_faltou".equals(p.categoria()) ? "faltou" : "não vai dirigir"));
			}
		});
		return naoDirigem;
	}

	private static String motivoDoVeiculo(Problema p) {
		return "outro".equals(p.categoria()) ? "outro problema" : p.nomeDaCategoria();
	}

	private static String motivoDoMotorista(Problema p) {
		return switch (p.categoria()) {
			case "motorista_faltou" -> "faltou";
			case "outro" -> "outro problema";
			default -> p.nomeDaCategoria();
		};
	}

	/** "avisado às 06:42" no dia da escala; "avisado em 05/10/2026 às 06:42" antes dele. */
	private static String avisado(Instant avisadaEm, LocalDate dia) {
		LocalDateTime local = LocalDateTime.ofInstant(avisadaEm, ServicoDaEscala.FUSO);
		return local.toLocalDate().equals(dia) ? "avisado às " + local.format(HORA)
				: "avisado em " + local.format(DATA) + " às " + local.format(HORA);
	}

}
