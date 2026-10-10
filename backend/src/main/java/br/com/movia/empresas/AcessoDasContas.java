package br.com.movia.empresas;

import java.util.UUID;

/**
 * O que a nova senha provisória (demanda 009, RN-10) faz com o acesso de uma conta, fora de
 * qualquer empresa: as sessões e o bloqueio de login são da identidade global (ADR-016, ADR-017 e
 * ADR-023). Quem chama já conferiu que pode mexer nessa conta.
 */
public interface AcessoDasContas {

	/**
	 * Encerra no servidor todas as sessões abertas da conta, em qualquer empresa e também a que ainda
	 * não escolheu empresa. A próxima ação de cada uma recebe 401 ("Sua sessão terminou.").
	 *
	 * @return quantas sessões foram encerradas
	 */
	int encerrarSessoes(UUID usuarioId);

	/**
	 * Encerra o bloqueio e zera as falhas de login do e-mail (021-b, RN-11 e RN-13). Grava no log só o
	 * e-mail mascarado.
	 */
	void encerrarBloqueioDeLogin(String email);

}
