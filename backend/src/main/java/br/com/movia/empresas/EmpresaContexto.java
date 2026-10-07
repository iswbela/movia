package br.com.movia.empresas;

import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Empresa (tenant) em nome da qual o código está rodando.
 *
 * <p>O contexto é ligado ao fluxo de execução com {@link ScopedValue} e lido no início de cada
 * transação, que o repassa ao banco com {@code set_config('app.empresa_id', id, true)}. Ele precisa
 * estar ligado <b>antes</b> de a transação começar. Sem contexto, o banco não devolve nem aceita
 * nenhuma linha de negócio (falha fechada).
 *
 * <p>O id vem do usuário autenticado ou do {@link ExecutorPorEmpresa}, nunca de parâmetro da requisição.
 */
public final class EmpresaContexto {

	private static final ScopedValue<UUID> EMPRESA = ScopedValue.newInstance();

	private EmpresaContexto() {
	}

	public static Optional<UUID> atual() {
		return EMPRESA.isBound() ? Optional.of(EMPRESA.get()) : Optional.empty();
	}

	public static void executarComo(UUID empresaId, Runnable acao) {
		ScopedValue.where(EMPRESA, Objects.requireNonNull(empresaId, "empresaId")).run(acao);
	}

	public static <T> T executarComo(UUID empresaId, Supplier<T> acao) {
		return ScopedValue.where(EMPRESA, Objects.requireNonNull(empresaId, "empresaId")).call(acao::get);
	}

}
