package br.com.movia.linhas;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Linhas da empresa do contexto (demanda 014b, RN-4): a lista e uma linha com os pontos em ordem e a
 * escala padrão por turno, para Viagens (018a), Escala (015a), Mapa (025) e Passageiros (022). Só
 * leitura; o isolamento vem do banco (RLS).
 */
public interface LinhasDaEmpresa {

	/** Todas as linhas, por código; com {@code contrato}, só as dele. */
	List<Resumo> listar(UUID contrato);

	/**
	 * As linhas em que cada veículo está na escala padrão (037a, RN-11), pelo id do veículo, por código.
	 * Veículo sem linha (reserva) fica de fora. Duas consultas para a empresa inteira.
	 */
	Map<UUID, List<Resumo>> linhasDosVeiculos();

	/** A linha com os pontos e a escala padrão. */
	Optional<Linha> buscar(UUID id);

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

	record Resumo(UUID id, String codigo, String nome, UUID contratoId, String contrato, String cliente,
			List<String> turnos, int pontos, BigDecimal kmPorViagem, Integer duracaoMin) {
	}

	/** Horário de chegada como "N min antes da chegada" ao cliente. */
	record Ponto(int ordem, String nome, int minutosAntesDaChegada, BigDecimal latitude, BigDecimal longitude) {
	}

	/** Um turno do contrato com o veículo e o motorista padrão (nulos se não definidos). */
	record EscalaDoTurno(UUID turnoId, String turno, String inicio, String fim, UUID veiculoId, String veiculo,
			UUID motoristaId, String motorista) {
	}

	record Linha(UUID id, String codigo, String nome, UUID contratoId, String contrato, String cliente,
			BigDecimal kmPorViagem, Integer duracaoMin, List<Ponto> pontos, List<EscalaDoTurno> escalaPadrao) {
	}

}
