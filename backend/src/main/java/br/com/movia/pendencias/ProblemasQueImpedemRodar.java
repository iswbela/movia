package br.com.movia.pendencias;

import java.time.Instant;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Os problemas avisados que impedem rodar (demanda 016b, RN-11 a RN-13): pendências abertas (status
 * {@code aberta} ou {@code em_andamento}) com "impede rodar". Calculado na leitura, na empresa do
 * contexto; o isolamento vem do banco (RLS). Só os alvos ativos entram. Com mais de um problema no
 * mesmo alvo, vale o avisado primeiro.
 */
public interface ProblemasQueImpedemRodar {

	/** Os veículos que não rodam por um problema avisado, pelo id do veículo. */
	Map<UUID, Problema> veiculos();

	/** Os motoristas que não vão dirigir por um problema avisado, pelo id do motorista. */
	Map<UUID, Problema> motoristas();

	/**
	 * Os veículos com algum problema avisado em aberto ({@code aberta} ou {@code em_andamento}), impedindo
	 * rodar ou não: o "Só com pendência" da lista de ônibus (037a, RN-7).
	 */
	Set<UUID> veiculosComProblemaEmAberto();

	/** O problema que impede o veículo de rodar, se houver. */
	default Optional<Problema> doVeiculo(UUID veiculo) {
		return Optional.ofNullable(veiculos().get(veiculo));
	}

	/**
	 * Um problema avisado.
	 * @param pendencia id da pendência, para o link "Ver o aviso" ({@code /pendencias/<id>})
	 * @param categoria código ({@code pneu_furado}, {@code motorista_faltou}, …)
	 * @param nomeDaCategoria em minúsculas, para o meio da frase ("pneu furado", "quebrou / não liga")
	 * @param avisadaPor nome de quem avisou ("Sr. Lessa")
	 * @param responsavel quem cuida, como a tela mostra ("Oficina", "Tráfego · Júlio Ramos")
	 */
	record Problema(UUID pendencia, String categoria, String nomeDaCategoria, Instant avisadaEm, String avisadaPor,
			String responsavel) {
	}

}
