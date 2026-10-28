package br.com.movia.empresas;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Evento de acesso de um usuário a uma empresa, publicado pelo login e pelo fim da sessão.
 * A auditoria o grava no histórico da empresa (RN-9 da demanda 003).
 *
 * @param perfis códigos dos perfis na empresa (050a); vazio quando não se sabe (sessão expirada)
 * @param adminDoSistema o usuário tem a marca de admin do sistema (demanda 007, RN-11)
 */
public record AcessoNaEmpresa(Tipo tipo, UUID empresaId, UUID usuarioId, String nomeDoUsuario, List<String> perfis,
		boolean adminDoSistema, Instant ocorridoEm) {

	public AcessoNaEmpresa {
		perfis = perfis == null ? List.of() : List.copyOf(perfis);
	}

	public enum Tipo {

		/** Entrou direto na única empresa. */
		ENTRADA,
		/** Escolheu a empresa no modal depois de entrar. */
		ESCOLHA_DE_EMPRESA,
		SAIDA,
		SESSAO_EXPIRADA

	}

}
