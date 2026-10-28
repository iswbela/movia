package br.com.movia.empresas;

import java.util.UUID;

/**
 * O que a nova senha provisória (demanda 009, RN-10), a troca de perfil e a desativação do acesso
 * (demanda 010, RN-14 e RN-16) fazem com o acesso de uma conta: as sessões e o bloqueio de login são
 * da identidade global (ADR-016, ADR-017 e ADR-023). Quem chama já conferiu que pode mexer nessa
 * conta.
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
	 * Encerra no servidor só as sessões da conta abertas na empresa dada (demanda 010, RN-14 e
	 * RN-16). As sessões em outras empresas e a que ainda não escolheu empresa continuam.
	 *
	 * @return quantas sessões foram encerradas
	 */
	int encerrarSessoesNaEmpresa(UUID usuarioId, UUID empresaId);

	/**
	 * Encerra no servidor as sessões de todas as pessoas abertas na empresa dada, quando o cliente é inativado
	 * (demanda 050d, RN-6). Cada sessão encerrada entra no histórico da empresa como sessão expirada (RN-10). Quem
	 * chama já confirmou a inativação: chamar depois da transação dela.
	 *
	 * @return quantas sessões foram encerradas
	 */
	int encerrarSessoesDaEmpresa(UUID empresaId);

	/**
	 * Encerra o bloqueio e zera as falhas de login do e-mail (021-b, RN-11 e RN-13). Grava no log só o
	 * e-mail mascarado.
	 */
	void encerrarBloqueioDeLogin(String email);

}
