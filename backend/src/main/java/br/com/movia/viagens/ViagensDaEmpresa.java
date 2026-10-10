package br.com.movia.viagens;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Viagens da empresa do contexto (demanda 018a, RN-7): as de um dia, as de um período e uma viagem com o
 * detalhe, para Escala (015a), Ocorrências (023), Mapa (025), Medições (026) e Relatórios (029). Só leitura; o isolamento vem do banco
 * (RLS). Horários em "HH:mm", no horário de Brasília.
 */
public interface ViagensDaEmpresa {

	/** As viagens do dia, pela saída prevista. */
	List<Resumo> doDia(LocalDate dia);

	/** As viagens de {@code inicio} a {@code fim}, inclusive, por dia e saída prevista (Relatórios, 029). */
	List<Resumo> doPeriodo(LocalDate inicio, LocalDate fim);

	/** A viagem com horários, km, trechos e os pontos da linha em ordem. */
	Optional<Viagem> buscar(UUID id);

	/**
	 * Uma linha da lista.
	 * @param numero "007": único por empresa e dia
	 * @param codigo "V-20261006-007", da data e do número
	 * @param status gravado: {@code programada}, {@code em_andamento}, {@code concluida}, {@code cancelada}
	 *        ou {@code nao_realizada}; o atraso é um selo, não um status (RN-2)
	 * @param acimaDaTolerancia atraso gravado maior que a tolerância do contrato (RN-3)
	 * @param motivo do atraso ou da não realização
	 * @param chegadaPrevista "HH:mm"; pode ser depois da meia-noite (Escala, 015a)
	 */
	record Resumo(UUID id, String numero, String codigo, LocalDate data, String saidaPrevista, String chegadaPrevista,
			String saidaReal,
			UUID contratoId, String contrato, UUID clienteId, String cliente, UUID linhaId, String linha, String turno,
			String sentido, String tipo, UUID veiculoId, String veiculo, UUID motoristaId, String motorista,
			Integer passageirosEmbarcados, Integer passageirosPrevistos, String status, int atrasoMin,
			boolean acimaDaTolerancia, String motivo) {
	}

	/** Um pedaço da viagem num veículo (ex.: até a quebra e depois no reserva). */
	record Trecho(int ordem, UUID veiculoId, String veiculo, String inicio, String fim, Integer kmInicial,
			Integer kmFinal, String observacao) {
	}

	record Ponto(int ordem, String nome, int minutosAntesDaChegada) {
	}

	/**
	 * @param kmRodado final menos inicial; com trechos, a soma dos trechos; nulo sem os dois km
	 */
	record Viagem(Resumo resumo, String linhaNome, int toleranciaAtrasoMin, String chegadaPrevista,
			String chegadaReal, BigDecimal kmPrevisto, Integer kmInicial, Integer kmFinal, Integer kmRodado,
			String observacao, List<Trecho> trechos, List<Ponto> pontos) {
	}

}
