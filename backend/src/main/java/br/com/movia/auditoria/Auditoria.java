package br.com.movia.auditoria;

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

	/** Motivo e operação informados para as alterações feitas dentro de {@link #comMotivo}. */
	public record Contexto(String motivo, Operacao operacao) {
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
	 * Executa a ação com o motivo (e, opcionalmente, a operação, ex.: desativação) valendo para o
	 * histórico. Se houver transação aberta, as alterações são enviadas ao banco antes de sair,
	 * para que o histórico receba o motivo.
	 */
	public <T> T comMotivo(String motivo, Operacao operacao, Supplier<T> acao) {
		return ScopedValue.where(CONTEXTO, new Contexto(motivo == null ? null : motivo.strip(), operacao)).call(() -> {
			T resultado = acao.get();
			if (TransactionSynchronizationManager.isActualTransactionActive()) {
				em.flush();
			}
			return resultado;
		});
	}

}
