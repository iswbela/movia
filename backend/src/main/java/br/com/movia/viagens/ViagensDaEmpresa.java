package br.com.movia.viagens;

import java.math.BigDecimal;
import java.time.Instant;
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

	/** As viagens do dia, pela saída prevista, sem as excluídas (018b, RN-10). */
	List<Resumo> doDia(LocalDate dia);

	/**
	 * As viagens de {@code inicio} a {@code fim}, inclusive, por dia e saída prevista (Relatórios, 029), sem
	 * as excluídas (018b, RN-10).
	 */
	List<Resumo> doPeriodo(LocalDate inicio, LocalDate fim);

	/**
	 * As viagens de {@code inicio} a {@code fim}, inclusive, em que o veículo é o da viagem, por dia e saída
	 * prevista, sem as excluídas (aba Viagens da ficha do ônibus, 037b RN-10). Uma consulta.
	 */
	List<Resumo> doVeiculo(UUID veiculo, LocalDate inicio, LocalDate fim);

	/**
	 * A viagem com horários, km, trechos e os pontos da linha em ordem. A excluída também vem, com a marca
	 * em {@link Viagem#exclusao()} (018b, RN-10: o link da falha da medição continua abrindo a viagem).
	 */
	Optional<Viagem> buscar(UUID id);

	/**
	 * O dia da viagem mais antiga, sem as excluídas; vazio sem viagem (Financeiro, 030d: "Os registros de
	 * viagens começam em setembro/2026").
	 */
	Optional<LocalDate> primeiroDia();

	/**
	 * Uma linha da lista.
	 * @param numero "007": único por empresa e dia
	 * @param codigo "V-20261006-007", da data e do número
	 * @param status gravado: {@code programada}, {@code em_andamento}, {@code concluida}, {@code cancelada}
	 *        ou {@code nao_realizada}; o atraso é um selo, não um status (RN-2)
	 * @param acimaDaTolerancia atraso gravado maior que a tolerância do contrato (RN-3)
	 * @param motivo do atraso ou da não realização
	 * @param chegadaPrevista "HH:mm"; pode ser depois da meia-noite (Escala, 015a)
	 * @param nova criada pela tela há menos de 24 horas: selo "Nova" (018d, RN-5)
	 */
	record Resumo(UUID id, String numero, String codigo, LocalDate data, String saidaPrevista, String chegadaPrevista,
			String saidaReal,
			UUID contratoId, String contrato, UUID clienteId, String cliente, UUID linhaId, String linha, String turno,
			String sentido, String tipo, UUID veiculoId, String veiculo, UUID motoristaId, String motorista,
			Integer passageirosEmbarcados, Integer passageirosPrevistos, String status, int atrasoMin,
			boolean acimaDaTolerancia, String motivo, boolean nova) {
	}

	/** Um pedaço da viagem num veículo (ex.: até a quebra e depois no reserva). */
	record Trecho(int ordem, UUID veiculoId, String veiculo, String inicio, String fim, Integer kmInicial,
			Integer kmFinal, String observacao) {
	}

	record Ponto(int ordem, String nome, int minutosAntesDaChegada) {
	}

	/**
	 * @param kmRodado final menos inicial; com trechos, a soma dos trechos; nulo sem os dois km
	 * @param exclusao quem excluiu, quando e por quê; nulo na viagem que não foi excluída (018b)
	 * @param turnoId o turno do contrato, para o painel de edição (018d)
	 * @param versao a versão gravada: a edição e a correção mandam a que o painel abriu (018d, RN-14)
	 */
	record Viagem(Resumo resumo, String linhaNome, int toleranciaAtrasoMin, String chegadaPrevista,
			String chegadaReal, BigDecimal kmPrevisto, Integer kmInicial, Integer kmFinal, Integer kmRodado,
			String observacao, List<Trecho> trechos, List<Ponto> pontos, Exclusao exclusao, UUID turnoId,
			int versao) {
	}

	/** A marca da viagem excluída (018b, RN-10). @param por o nome de quem excluiu ("Equipe Movia") */
	record Exclusao(Instant em, String por, String motivo) {
	}

}
