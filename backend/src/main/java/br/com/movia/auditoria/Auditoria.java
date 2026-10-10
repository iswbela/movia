package br.com.movia.auditoria;

import java.util.Map;
import java.util.Optional;
import java.util.function.Supplier;

import jakarta.persistence.EntityManager;

import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Como outros módulos informam o motivo de uma alteração e, quando for o caso, exigem que ele
 * exista (RN-3 da demanda 003).
 *
 * <pre>
 * String motivo = Auditoria.exigirMotivo(pedido.motivo());      // 422 se vazio, antes de alterar
 * auditoria.comMotivo(motivo, Operacao.DESATIVACAO, () -> onibus.desativar());
 * </pre>
 */
@Component
public class Auditoria {

	private static final ScopedValue<Contexto> CONTEXTO = ScopedValue.newInstance();

	/**
	 * Motivo e operação informados para as alterações feitas dentro de {@link #comMotivo}.
	 * @param detalhe dados da origem da alteração que vão para o detalhe da entrada (ex.: a planilha da
	 *        importação, demanda 012); vazio quando não há
	 */
	public record Contexto(String motivo, Operacao operacao, Map<String, String> detalhe) {

		public Contexto(String motivo, Operacao operacao) {
			this(motivo, operacao, Map.of());
		}

	}

	private final EntityManager em;

	Auditoria(EntityManager em) {
		this.em = em;
	}

	/** Devolve o motivo sem espaços nas pontas, ou recusa a operação se ele estiver vazio. */
	public static String exigirMotivo(String motivo) {
		if (motivo == null || motivo.isBlank()) {
			throw new MotivoObrigatorioException();
		}
		return motivo.strip();
	}

	public static Optional<Contexto> contextoAtual() {
		return CONTEXTO.isBound() ? Optional.of(CONTEXTO.get()) : Optional.empty();
	}

	public <T> T comMotivo(String motivo, Supplier<T> acao) {
		return comMotivo(motivo, null, acao);
	}

	public void comMotivo(String motivo, Runnable acao) {
		comMotivo(motivo, null, acao);
	}

	/** Como {@link #comMotivo(String, Operacao, Supplier)}, para ações sem retorno. */
	public void comMotivo(String motivo, Operacao operacao, Runnable acao) {
		comMotivo(motivo, operacao, () -> {
			acao.run();
			return null;
		});
	}

	/**
	 * Executa a ação com um detalhe na entrada das alterações auditáveis feitas dentro dela (ex.:
	 * "Cadastrou o ônibus pela importação da planilha ...", demanda 012, RN-22). Sem valor sensível.
	 */
	public <T> T comDetalhe(Map<String, String> detalhe, Supplier<T> acao) {
		return executar(new Contexto(null, null, Map.copyOf(detalhe)), acao);
	}

	/**
	 * Executa a ação com o motivo (e, opcionalmente, a operação, ex.: desativação) valendo para o
	 * histórico. Se houver transação aberta, as alterações são enviadas ao banco antes de sair,
	 * para que o histórico receba o motivo.
	 */
	public <T> T comMotivo(String motivo, Operacao operacao, Supplier<T> acao) {
		return executar(new Contexto(motivo == null ? null : motivo.strip(), operacao), acao);
	}

	private <T> T executar(Contexto contexto, Supplier<T> acao) {
		return ScopedValue.where(CONTEXTO, contexto).call(() -> {
			T resultado = acao.get();
			if (TransactionSynchronizationManager.isActualTransactionActive()) {
				em.flush();
			}
			return resultado;
		});
	}

}
