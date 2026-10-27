package br.com.movia.linhas;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Linhas da empresa do contexto (demanda 014b, RN-4): a lista e uma linha com os pontos em ordem e a
 * escala padrão por turno, para Viagens (018a), Escala (015a), Mapa (025) e Passageiros (022). Só
 * leitura; o isolamento vem do banco (RLS). Com a 014d, a ficha traz também a vigência, a situação, a
 * versão e os horários de cada turno, e o módulo entrega o molde de viagens de um dia
 * ({@link #moldeDoDia}), que a 018e usa para gerar as viagens sem ler as tabelas.
 */
public interface LinhasDaEmpresa {

	/** Todas as linhas, por código; com {@code contrato}, só as dele. */
	List<Resumo> listar(UUID contrato);

	/**
	 * As linhas em que cada veículo está na escala padrão (037a, RN-11), pelo id do veículo, por código.
	 * Veículo sem linha (reserva) fica de fora. Duas consultas para a empresa inteira.
	 */
	Map<UUID, List<Resumo>> linhasDosVeiculos();

	/** A linha com os pontos (sem os removidos) e a escala padrão dos turnos que ela atende. */
	Optional<Linha> buscar(UUID id);

	/**
	 * O molde de viagens do dia (014d, RN-12): os horários das linhas ativas (ou desativadas com a última
	 * viagem no dia ou depois), com o dia dentro da vigência da linha e da do contrato e com o dia da semana
	 * marcado no horário. Cada item vira uma viagem regular na 018e; feriados, passageiros previstos e o nº
	 * ficam com ela. Pela saída e pelo código da linha.
	 */
	List<ViagemDoMolde> moldeDoDia(LocalDate dia);

	/**
	 * Os contratos na ordem das linhas: pelo menor código de linha de cada um (101 antes de 201), como a
	 * massa e o design listam os contratos em Medições e Rentabilidade. Contrato sem linha vai para o fim.
	 */
	default Comparator<UUID> contratosNaOrdemDasLinhas() {
		Map<UUID, Integer> posicao = new HashMap<>();
		List<Resumo> linhas = listar(null);
		for (int i = 0; i < linhas.size(); i++) {
			posicao.putIfAbsent(linhas.get(i).contratoId(), i);
		}
		return Comparator.comparing(id -> posicao.getOrDefault(id, Integer.MAX_VALUE));
	}

	/**
	 * @param turnos os turnos que a linha atende (os da escala padrão), na ordem do contrato
	 * @param ativa falso depois de "Desativar linha" (014d, RN-14)
	 * @param situacao {@code ativa}, {@code sem_horarios} (nenhum turno com horário) ou {@code desativada}
	 */
	record Resumo(UUID id, String codigo, String nome, UUID contratoId, String contrato, String cliente,
			List<String> turnos, int pontos, BigDecimal kmPorViagem, Integer duracaoMin, boolean ativa,
			String situacao) {
	}

	/** Horário de chegada como "N min antes da chegada" ao cliente. */
	record Ponto(UUID id, int ordem, String nome, int minutosAntesDaChegada, BigDecimal latitude,
			BigDecimal longitude) {
	}

	/**
	 * Um horário do turno (014d, RN-10).
	 * @param sentido {@code ida} ou {@code volta}
	 * @param saida e {@code chegada} em "HH:mm"; a chegada é a saída + a duração da linha (nula sem duração)
	 * @param chegaNoDiaSeguinte a chegada passa da meia-noite: "00:45 (+1)"
	 * @param dias os dias da semana da saída, de 1 (segunda) a 7 (domingo)
	 */
	record Horario(String sentido, String saida, String chegada, boolean chegaNoDiaSeguinte, List<Integer> dias) {
	}

	/**
	 * Um turno que a linha atende, com o veículo e o motorista padrão (nulos se não definidos) e os horários
	 * (014d), ida antes da volta.
	 */
	record EscalaDoTurno(UUID turnoId, String turno, String inicio, String fim, UUID veiculoId, String veiculo,
			UUID motoristaId, String motorista, List<Horario> horarios) {
	}

	/** Um turno do contrato da linha, para "Adicionar turno" (014d, RN-8). */
	record TurnoDoContrato(UUID id, String codigo, String inicio, String fim) {
	}

	/**
	 * @param valeDe e {@code valeAte}: a vigência da linha (014d, RN-2); "Vale até" nulo acompanha o contrato
	 * @param vigenciaDoContratoInicio e {@code vigenciaDoContratoFim}: a do contrato, para o painel
	 * @param diasDeOperacao do contrato ("segunda a sexta"), para marcar os dias de um horário novo
	 * @param desativadaEm, {@code motivoDesativacao} e {@code ultimaViagemEm}: nulos na linha ativa
	 * @param versao sobe a cada gravação (014d, RN-21)
	 */
	record Linha(UUID id, String codigo, String nome, UUID contratoId, String contrato, String cliente,
			BigDecimal kmPorViagem, Integer duracaoMin, List<Ponto> pontos, List<EscalaDoTurno> escalaPadrao,
			LocalDate valeDe, LocalDate valeAte, LocalDate vigenciaDoContratoInicio, LocalDate vigenciaDoContratoFim,
			String diasDeOperacao, List<TurnoDoContrato> turnosDoContrato, boolean ativa,
			OffsetDateTime desativadaEm, String motivoDesativacao, LocalDate ultimaViagemEm, int versao) {
	}

	/**
	 * Uma viagem do molde do dia (014d, RN-12).
	 * @param saidaPrevista no dia pedido; {@code chegadaPrevista} no mesmo dia ou no seguinte, quando passa
	 *        da meia-noite (nula na linha sem duração)
	 * @param kmPrevisto os km por viagem da linha
	 * @param veiculoId e {@code motoristaId}: os padrões do turno, nulos quando "a definir"
	 */
	record ViagemDoMolde(LocalDate data, UUID linhaId, String linha, UUID contratoId, UUID turnoId, String turno,
			String sentido, LocalDateTime saidaPrevista, LocalDateTime chegadaPrevista, BigDecimal kmPrevisto,
			UUID veiculoId, String veiculo, UUID motoristaId, String motorista) {
	}

}
