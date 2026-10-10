package br.com.movia.manutencao.internal;

import java.util.Arrays;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Transições permitidas da OS (demanda 024b, RN-1, massa {@code transicoes_os}) e as mensagens de
 * transição não permitida (RN-3). A tela tem a mesma tabela para recusar o arrastar sem chamar a API;
 * a API decide pelo status gravado.
 */
final class RegrasDaOs {

	enum Status {

		ABERTA("aberta", "Aberta"), EM_DIAGNOSTICO("em_diagnostico", "Em diagnóstico"),
		AGUARDANDO_PECA("aguardando_peca", "Aguardando peça"), EM_EXECUCAO("em_execucao", "Em execução"),
		CONCLUIDA("concluida", "Concluída"), CANCELADA("cancelada", "Cancelada");

		final String codigo;
		final String rotulo;

		Status(String codigo, String rotulo) {
			this.codigo = codigo;
			this.rotulo = rotulo;
		}

		static Optional<Status> doCodigo(String codigo) {
			return Arrays.stream(values()).filter(s -> s.codigo.equals(codigo)).findFirst();
		}

		/** Conta no "N OS abertas" e pode prender o ônibus (024, RN-3). */
		boolean aberto() {
			return this != CONCLUIDA && this != CANCELADA;
		}

	}

	/** Massa {@code regras_os.mensagem_transicao_invalida}. */
	static final String ANTES_DE_CONCLUIR = "Antes de concluir, a OS precisa passar por Em execução.";
	static final String NAO_VOLTA_PARA_ABERTA = "Uma OS não volta para Aberta.";
	static final String PARA_REABRIR = "Para reabrir, mova a OS para Em diagnóstico.";
	static final String CANCELADA_NAO_MUDA = "OS cancelada não muda de status.";
	static final String EM_EXECUCAO_NAO_CANCELA = "OS em execução não pode ser cancelada. Mova para Aguardando peça ou "
			+ "conclua.";
	/** Massa {@code regras_os.mensagem_campos_faltando}. */
	static final String CAMPOS_FALTANDO = "Para concluir, informe custo de peças, mão de obra e o km do veículo.";

	private static final Map<Status, List<Status>> TRANSICOES = new EnumMap<>(Map.of(
			Status.ABERTA, List.of(Status.EM_DIAGNOSTICO, Status.EM_EXECUCAO, Status.CANCELADA),
			Status.EM_DIAGNOSTICO, List.of(Status.AGUARDANDO_PECA, Status.EM_EXECUCAO, Status.CANCELADA),
			Status.AGUARDANDO_PECA, List.of(Status.EM_EXECUCAO, Status.CANCELADA),
			Status.EM_EXECUCAO, List.of(Status.AGUARDANDO_PECA, Status.CONCLUIDA),
			Status.CONCLUIDA, List.of(Status.EM_DIAGNOSTICO),
			Status.CANCELADA, List.of()));

	private RegrasDaOs() {
	}

	/** Os destinos permitidos a partir de {@code de}, na ordem da RN-1. */
	static List<Status> destinos(Status de) {
		return TRANSICOES.get(de);
	}

	static boolean permitida(Status de, Status para) {
		return destinos(de).contains(para);
	}

	/** A mensagem da RN-3 quando a transição não é permitida; vazio quando é. */
	static Optional<String> recusa(Status de, Status para) {
		if (permitida(de, para)) {
			return Optional.empty();
		}
		if (de == Status.CANCELADA) {
			return Optional.of(CANCELADA_NAO_MUDA);
		}
		if (para == Status.ABERTA) {
			return Optional.of(NAO_VOLTA_PARA_ABERTA);
		}
		if (de == Status.CONCLUIDA) {
			return Optional.of(PARA_REABRIR);
		}
		if (para == Status.CONCLUIDA) {
			return Optional.of(ANTES_DE_CONCLUIR);
		}
		if (de == Status.EM_EXECUCAO && para == Status.CANCELADA) {
			return Optional.of(EM_EXECUCAO_NAO_CANCELA);
		}
		return Optional.of("De " + de.rotulo + ", a OS só pode ir para " + lista(destinos(de)) + ".");
	}

	/** "Em execução ou Cancelada"; "Aguardando peça, Em execução ou Cancelada". */
	private static String lista(List<Status> destinos) {
		List<String> rotulos = destinos.stream().map(s -> s.rotulo).toList();
		if (rotulos.size() == 1) {
			return rotulos.getFirst();
		}
		return String.join(", ", rotulos.subList(0, rotulos.size() - 1)) + " ou " + rotulos.getLast();
	}

	/** RN-5: outra pessoa mudou o status depois que a tela carregou. */
	static String mudouEnquantoOlhava(Status atual) {
		return "Esta OS mudou de status enquanto você olhava (agora: " + atual.rotulo + "). O quadro foi atualizado.";
	}

}
