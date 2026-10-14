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
	 * @param resumo o trecho curto do resumo do conflito no Início ("1009 escalado e na oficina", 031 RN-6):
	 *        "parado por documento", "na oficina" ou "sem rodar"
	 * @param resumoFeminino o mesmo trecho para a van ("parada por documento")
	 */
	record Motivo(String situacao, String rotulo, String masculino, String feminino, String resumo,
			String resumoFeminino) {

		/** Motivo sem o trecho do resumo (antes da 031): o resumo diz "indisponível". */
		public Motivo(String situacao, String rotulo, String masculino, String feminino) {
			this(situacao, rotulo, masculino, feminino, "indisponível", "indisponível");
		}

	}

}
