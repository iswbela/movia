package br.com.movia.usuarios.internal;

import java.util.UUID;

import br.com.movia.empresas.UsuarioLogado;

/**
 * Quem pode gerar uma nova senha provisória para quem (demanda 009, RN-7 e RN-8). É o único lugar
 * com essa regra: a lista (item liberado ou não) e a API usam este método.
 *
 * <p>Hoje vale a opção (a) da pergunta P-6 da 008: o admin da empresa e a equipe Movia geram. Para
 * a opção (b), só a equipe Movia, basta {@link #ADMIN_DA_EMPRESA_GERA} passar a {@code false}.
 */
final class QuemGeraSenhaProvisoria {

	/** Dica do item desabilitado e título do 403, sem o motivo e sem citar outra empresa (RN-8). */
	static final String SO_PELO_SUPORTE = "Peça a nova senha desta pessoa ao suporte Movia.";

	/** Opção (a) da P-6 da 008. */
	static final boolean ADMIN_DA_EMPRESA_GERA = true;

	enum Resposta {

		PODE,
		/** A própria conta: o item nem aparece (RN-7). */
		PROPRIA_CONTA,
		/** Só a equipe Movia gera: o item aparece desabilitado, com a dica (RN-8). */
		SO_PELO_SUPORTE

	}

	private QuemGeraSenhaProvisoria() {
	}

	/**
	 * @param quem administrador na empresa da sessão (a rota já exige o perfil)
	 * @param alvo pessoa com vínculo ativo na empresa da sessão
	 */
	static Resposta para(UsuarioLogado quem, UUID alvo, boolean alvoSoPeloSuporte) {
		if (quem.usuarioId().equals(alvo)) {
			return Resposta.PROPRIA_CONTA;
		}
		if (quem.adminDoSistema()) {
			return Resposta.PODE;
		}
		return ADMIN_DA_EMPRESA_GERA && !alvoSoPeloSuporte ? Resposta.PODE : Resposta.SO_PELO_SUPORTE;
	}

}
