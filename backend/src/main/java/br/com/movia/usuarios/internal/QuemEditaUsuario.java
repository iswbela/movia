package br.com.movia.usuarios.internal;

import java.util.UUID;

import br.com.movia.empresas.UsuarioLogado;

/**
 * Quem pode mudar o quê de quem no painel "Editar" e no menu "⋯" (demanda 010, RN-6 a RN-9). É o
 * único lugar com essas regras: a lista, o painel e a API usam estes métodos, como
 * {@link QuemGeraSenhaProvisoria} na 009.
 *
 * <p>Vale a opção (a) da pergunta P-6 da 008: o admin da empresa age na própria empresa, e a equipe
 * Movia em qualquer uma. Vale a resposta "sim" à P-7 da 008: o admin da empresa não muda o nome de
 * quem também acessa outra empresa.
 */
final class QuemEditaUsuario {

	/** Dica do nome só para leitura e título do 403, sem o motivo e sem citar outra empresa (RN-8). */
	static final String NOME_SO_PELO_SUPORTE = "Para mudar o nome desta pessoa, fale com o suporte Movia.";

	/** Título do 422 da RN-9. */
	static final String PROPRIA_CONTA = "Você não pode mudar o seu próprio perfil nem desativar o seu acesso.";

	private QuemEditaUsuario() {
	}

	/**
	 * O nome é da conta e vale em todas as empresas (ADR-016): o admin da empresa só muda o de quem
	 * não tem vínculo ativo em outra empresa nem a marca de admin do sistema (RN-8; a mesma regra da
	 * 009, RN-8). O admin do sistema muda o de qualquer pessoa.
	 *
	 * @param alvoSoPeloSuporte a pessoa tem vínculo ativo em outra empresa ou a marca de admin do sistema
	 */
	static boolean mudaONome(UsuarioLogado quem, boolean alvoSoPeloSuporte) {
		return quem.adminDoSistema() || !alvoSoPeloSuporte;
	}

	/** Ninguém muda o próprio perfil nem desativa o próprio acesso (RN-9). */
	static boolean mudaOPerfilEDesativa(UsuarioLogado quem, UUID alvo) {
		return !quem.usuarioId().equals(alvo);
	}

	/** Só o admin do sistema vê e muda os acessos a outras empresas (RN-6 e RN-7). */
	static boolean veOutrasEmpresas(UsuarioLogado quem) {
		return quem.adminDoSistema();
	}

}
