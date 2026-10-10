package br.com.movia.viagens;

import java.time.LocalDate;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;

import br.com.movia.auditoria.HistoricoDeRegistros;
import br.com.movia.auditoria.Operacao;

/**
 * Caminho de gravação das viagens (demanda 018b). Toda mudança numa viagem passa por aqui: a linha é
 * travada, a ação vale sobre o estado atual no servidor (RN-14) e o histórico é registrado
 * explicitamente, na mesma transação, com o autor da sessão, o motivo e os campos que mudaram (RN-11;
 * as viagens são gravadas com SQL, fora do ouvinte da JPA, ADR-019).
 *
 * <p>As operações prontas (cancelar, desfazer, não realizada e excluir) conferem a situação (RN-1 e
 * RN-2), o perfil (RN-16), o motivo e o aviso de medição (RN-15). Demandas seguintes (015b, trocar na
 * escala, que usa os campos {@code VEICULO} e {@code MOTORISTA}; 018d, editar e corrigir, em
 * {@link EdicaoDeViagens}) usam {@link #alterar} com a sua própria regra, sem repetir a trava, a gravação
 * e o histórico.
 *
 * <p>Recusas saem como {@link RecusaNaViagem}, com o status HTTP e a mensagem em pt-BR. Roda na empresa
 * do contexto; o RLS isola as empresas (viagem de outra empresa = não encontrada).
 */
public interface GravacaoDeViagens {

	/** Nome da entidade no histórico. */
	String ENTIDADE = "viagem";

	/** Programada → Cancelada, com o motivo (RN-4). */
	void cancelar(UUID viagem, String motivo);

	/** Cancelada → Programada, sem motivo, só com a data a partir de hoje (RN-5). */
	void desfazerCancelamento(UUID viagem);

	/**
	 * → Não realizada, com o motivo; na concluída, os dados reais são limpos e ficam no histórico (RN-6).
	 * @param cienteDaMedicao quem pediu viu o aviso de medição já enviada (RN-15)
	 */
	void marcarComoNaoRealizada(UUID viagem, String motivo, boolean cienteDaMedicao);

	/**
	 * Marca a viagem como excluída, sem apagar a linha (RN-8 a RN-10). Na marcada, o motivo é sempre
	 * "Criada por engano" e o informado é ignorado.
	 */
	void excluir(UUID viagem, String motivo, boolean cienteDaMedicao);

	/** "Isso altera a medição de setembro/2026, já enviada à Laticínios Vertente.", quando vale (RN-15). */
	Optional<String> avisoDeMedicao(UUID viagem);

	/** Todas as entradas do histórico da viagem, da mais recente para a mais antiga (RN-12). */
	List<HistoricoDeRegistros.Entrada> historico(UUID viagem);

	/**
	 * O bloco comum das gravações: trava a viagem, entrega o estado atual a {@code decidir} (que pode
	 * recusar com {@link RecusaNaViagem}), grava os campos que mudaram, sobe a versão e registra no
	 * histórico. Roda na transação de quem chama ou abre uma. Viagem excluída é recusada antes de
	 * {@code decidir}. Sem nenhum campo diferente do gravado, nada é gravado nem entra no histórico (018d,
	 * RN-12).
	 * @return se algum campo mudou
	 */
	boolean alterar(UUID viagem, Operacao operacao, Function<Gravada, Mudanca> decidir);

	/**
	 * A viagem como está gravada, para quem decide a mudança. Horários previstos e reais em "HH:mm" (a
	 * chegada pode ser depois da meia-noite).
	 * @param veiculo o veículo escalado (prefixo no rótulo), ou nulo (015b)
	 * @param motorista o motorista escalado (nome no rótulo), ou nulo (015b)
	 * @param linha a linha (código no rótulo, 018d)
	 * @param turno o turno do contrato (código no rótulo, 018d)
	 * @param versao sobe a cada gravação: a edição confere a versão que o painel abriu (018d, RN-14)
	 */
	record Gravada(UUID id, LocalDate data, String numero, UUID contratoId, String cliente, String status,
			String motivo, String saidaReal, String chegadaReal, Integer passageirosEmbarcados, Integer kmInicial,
			Integer kmFinal, int atrasoMin, Referencia veiculo, Referencia motorista, String tipo, Referencia linha,
			Referencia turno, String sentido, String saidaPrevista, String chegadaPrevista,
			Integer passageirosPrevistos, String observacao, int versao) {
	}

	/**
	 * Um cadastro citado pela viagem (veículo ou motorista, 015b): o caminho compara e grava o {@code id}
	 * e põe no histórico o {@code rotulo} (prefixo ou nome), nunca o id (RN-10 da 015b).
	 */
	record Referencia(UUID id, String rotulo) {

		@Override
		public String toString() {
			return rotulo;
		}

	}

	/**
	 * Os campos da viagem que o caminho de gravação sabe mudar, com o nome usado no histórico. Veículo e
	 * motorista (015b), linha e turno (018d) recebem uma {@link Referencia}, ou nulo; a data, um
	 * {@link LocalDate}; o nº, o texto com 3 dígitos ("053"); os horários, "HH:mm". A chegada (prevista ou
	 * real) antes da saída é do dia seguinte (018d, RN-1 e RN-8).
	 */
	enum Campo {

		STATUS("status"), MOTIVO("motivo"), SAIDA_REAL("saidaReal"), CHEGADA_REAL("chegadaReal"),
		PASSAGEIROS_EMBARCADOS("passageirosEmbarcados"), KM_INICIAL("kmInicial"), KM_FINAL("kmFinal"),
		ATRASO_MIN("atrasoMin"), VEICULO("veiculo"), MOTORISTA("motorista"), DATA("data"), NUMERO("numero"),
		LINHA("linha"), TURNO("turno"), SENTIDO("sentido"), SAIDA_PREVISTA("saidaPrevista"),
		CHEGADA_PREVISTA("chegadaPrevista"), PASSAGEIROS_PREVISTOS("passageirosPrevistos"),
		OBSERVACAO("observacao");

		private final String noHistorico;

		Campo(String noHistorico) {
			this.noHistorico = noHistorico;
		}

		public String noHistorico() {
			return noHistorico;
		}

	}

	/**
	 * O que muda. Campos com o mesmo valor de antes não entram no histórico; horários vão como "HH:mm" no
	 * dia da viagem, ou nulos.
	 * @param detalhe vai para o histórico (ex.: {@code acao}, {@code medicao})
	 */
	record Mudanca(Map<Campo, Object> campos, String motivo, Map<String, String> detalhe) {

		public Mudanca {
			campos = Collections.unmodifiableMap(new LinkedHashMap<>(campos));
			detalhe = detalhe == null ? Map.of() : Map.copyOf(detalhe);
		}

	}

}
