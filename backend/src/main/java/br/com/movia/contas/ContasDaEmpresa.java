package br.com.movia.contas;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Todas as contas a receber e a pagar da empresa do contexto, para a tela do Financeiro (demanda 030a). Só
 * leitura; o isolamento vem do banco (RLS): de outra empresa, nada aparece. Quem chama decide quem pode ver
 * (contas são financeiro).
 */
public interface ContasDaEmpresa {

	/** As contas a receber e as a pagar, pelo vencimento e pelo número. */
	List<Conta> todas();

	/** O último saldo bancário informado até {@code dia}, inclusive (027, RN-3); vazio se nunca foi informado. */
	Optional<BigDecimal> saldoAte(LocalDate dia);

	enum Tipo {
		RECEBER, PAGAR
	}

	/**
	 * Uma conta.
	 * @param numero "CR-1279", "CP-0901"
	 * @param descricao "NF 1.279 — medição ago/2026"; na conta a pagar, o fornecedor
	 * @param categoria só na conta a pagar ("Frota")
	 * @param clienteId só na conta a receber
	 * @param medicaoId a medição que lançou a conta a receber (026c); nula sem medição
	 * @param quitadaEm data do recebimento ou do pagamento; nula se não quitada
	 */
	record Conta(UUID id, Tipo tipo, String numero, String descricao, String categoria, UUID clienteId,
			UUID medicaoId, BigDecimal valor, LocalDate vencimento, LocalDate quitadaEm) {
	}

}
