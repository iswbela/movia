package br.com.movia.contas;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

/**
 * Contas a receber da empresa do contexto (demanda 026c, RN-6): a medição faturada lança a sua conta a
 * receber, na transação de quem chama (se a medição não muda, a conta não fica). O isolamento vem do banco
 * (RLS): a conta é lançada na empresa do contexto, a mesma da medição. Quem chama decide quem pode lançar.
 */
public interface ContasAReceber {

	/** Se a empresa já tem uma conta a receber com o número ("CR-1276"), com ou sem medição. */
	boolean existe(String numero);

	/**
	 * Lança a conta a receber da medição, sem data de recebimento, e registra a criação na auditoria.
	 * @return o id da conta lançada
	 */
	UUID lancarDaMedicao(ContaDaMedicao conta);

	/** O número da conta a receber lançada pela medição ("CR-1285"); vazio se não há. */
	Optional<String> numeroDaMedicao(UUID medicaoId);

	/**
	 * A conta a lançar.
	 * @param numero "CR-1285"
	 * @param clienteId o cliente do contrato da medição
	 * @param descricao "NF 1.285 — medição set/2026"
	 * @param valor o total da medição
	 */
	record ContaDaMedicao(UUID medicaoId, String numero, UUID clienteId, String descricao, BigDecimal valor,
			LocalDate vencimento) {
	}

}
