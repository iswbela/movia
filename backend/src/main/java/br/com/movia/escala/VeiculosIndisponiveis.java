package br.com.movia.escala;

import java.time.LocalDate;
import java.util.Collection;
import java.util.Map;
import java.util.UUID;

/**
 * Quem sabe que um veículo não pode rodar num dia (015a, RN-2) se apresenta à Escala por esta
 * interface, e a Escala recebe todas as implementações por injeção, na ordem do {@code @Order} (o
 * primeiro motivo vale). Hoje são três, internas da Escala: o documento vencido ("Parado (documento)",
 * 011a), a oficina ("Na oficina", pela consulta pública da Manutenção, 024) e o problema avisado que
 * impede rodar (pela consulta pública das Pendências, 016b). Roda na empresa do contexto; o isolamento
 * vem do banco (RLS).
 */
public interface VeiculosIndisponiveis {

	/** Dos veículos pedidos, os que não podem rodar no dia, com o motivo. Os outros ficam de fora. */
	Map<UUID, Motivo> naData(Collection<UUID> veiculos, LocalDate dia);

	/**
	 * Por que o veículo não pode rodar.
	 * @param situacao código da situação da frota ({@code parado_documento}, {@code na_oficina})
	 * @param rotulo como a situação aparece em "Livres" ("Parado (documento)", "Na oficina")
	 * @param masculino o trecho do texto do conflito para ônibus e micro ("está parado (documento
	 *        vencido)", "está na oficina")
	 * @param feminino o mesmo trecho para a van ("está parada (documento vencido)")
	 */
	record Motivo(String situacao, String rotulo, String masculino, String feminino) {
	}

}
