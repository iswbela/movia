package br.com.movia.ponto.internal;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * As batidas de um motorista depois dos ajustes (demanda 047b, RN-1), sem banco: a batida importada nunca muda; cada
 * ajuste é um registro novo. A inclusão e a correção geram uma batida; a correção e a desconsideração riscam a batida
 * que apontam; desfazer anula outro ajuste (CA-9). Só as batidas válidas entram no cálculo; as outras continuam na
 * tela, riscadas.
 */
final class AjustesDoPonto {

	static final String INCLUSAO = "inclusao";
	static final String CORRECAO = "correcao";
	static final String DESCONSIDERACAO = "desconsideracao";
	static final String DESFAZER = "desfazer";

	/** RN-2. */
	static final Set<String> MOTIVOS = Set.of("Esqueceu de bater", "Relógio com defeito", "Papeleta",
			"Batida duplicada", "Outro");
	static final String OUTRO = "Outro";
	static final int LIMITE_DO_TEXTO = 200;

	record Importada(UUID id, Instant quando, long nsr, UUID importacao) {
	}

	/**
	 * @param batida a batida importada apontada (correção e desconsideração)
	 * @param alvo o ajuste apontado: a batida que ele gerou (correção e desconsideração) ou ele mesmo (desfazer)
	 * @param quando a hora nova (inclusão e correção)
	 */
	record Ajuste(UUID id, LocalDate dia, String tipo, UUID batida, UUID alvo, Instant quando, String motivo,
			String texto, String autor, Instant feitoEm) {

		/** O motivo como a tela mostra: o texto, quando é "Outro". */
		String motivoNaTela() {
			return OUTRO.equals(motivo) && texto != null ? texto : motivo;
		}

		boolean geraBatida() {
			return INCLUSAO.equals(tipo) || CORRECAO.equals(tipo);
		}

		/** A chave da batida que a correção ou a desconsideração aponta. */
		String chaveDoAlvo() {
			return batida != null ? chave(batida, false) : chave(alvo, true);
		}

	}

	/**
	 * Uma batida na tela: importada ({@code origem} nula) ou gerada por um ajuste.
	 * @param chave "B:id" para a importada, "A:id" para a gerada por ajuste
	 * @param riscadaPor a correção ou desconsideração em vigor que a tirou do cálculo
	 * @param desfeitaPor o "desfazer" do ajuste que a gerou
	 */
	record Batida(String chave, Instant quando, Long nsr, UUID importacao, Ajuste origem, Ajuste riscadaPor,
			Ajuste desfeitaPor) {

		boolean valida() {
			return riscadaPor == null && desfeitaPor == null;
		}

		/** O dia do espelho em que a batida fora do cálculo aparece: o do ajuste que a tirou. */
		LocalDate diaDoAjuste() {
			if (riscadaPor != null) {
				return riscadaPor.dia();
			}
			return desfeitaPor != null ? desfeitaPor.dia() : origem == null ? null : origem.dia();
		}

	}

	private AjustesDoPonto() {
	}

	static String chave(UUID id, boolean doAjuste) {
		return (doAjuste ? "A:" : "B:") + id;
	}

	/** Os ajustes que outro "desfazer" anulou, pelo id do ajuste anulado. */
	static Map<UUID, Ajuste> desfeitos(List<Ajuste> ajustes) {
		Map<UUID, Ajuste> desfeitos = new HashMap<>();
		ajustes.stream().filter(a -> DESFAZER.equals(a.tipo())).forEach(a -> desfeitos.put(a.alvo(), a));
		return desfeitos;
	}

	/** Todas as batidas, válidas ou não, em ordem de hora (a riscada antes da válida na mesma hora). */
	static List<Batida> aplicar(List<Importada> importadas, List<Ajuste> ajustes) {
		Map<UUID, Ajuste> desfeitos = desfeitos(ajustes);
		Map<String, Ajuste> riscantes = new HashMap<>();
		ajustes.stream()
			.filter(a -> CORRECAO.equals(a.tipo()) || DESCONSIDERACAO.equals(a.tipo()))
			.filter(a -> !desfeitos.containsKey(a.id()))
			.sorted(Comparator.comparing(Ajuste::feitoEm))
			.forEach(a -> riscantes.putIfAbsent(a.chaveDoAlvo(), a));
		List<Batida> batidas = new ArrayList<>();
		for (Importada i : importadas) {
			String chave = chave(i.id(), false);
			batidas.add(new Batida(chave, i.quando(), i.nsr(), i.importacao(), null, riscantes.get(chave), null));
		}
		for (Ajuste a : ajustes) {
			if (a.geraBatida()) {
				String chave = chave(a.id(), true);
				batidas.add(new Batida(chave, a.quando(), null, null, a, riscantes.get(chave), desfeitos.get(a.id())));
			}
		}
		batidas.sort(Comparator.comparing(Batida::quando).thenComparing(Batida::valida));
		return batidas;
	}

	static List<Instant> validas(List<Batida> batidas) {
		return batidas.stream().filter(Batida::valida).map(Batida::quando).sorted().toList();
	}

}
