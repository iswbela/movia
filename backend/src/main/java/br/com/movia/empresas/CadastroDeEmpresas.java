package br.com.movia.empresas;

import java.time.Instant;
import java.util.UUID;

/**
 * Cadastro de uma empresa cliente do Movia pelo admin do sistema (demanda 046), pela função privilegiada
 * {@code movia.criar_empresa} (V64): a empresa nasce ativa, com o catálogo padrão de documentos. Precisa de
 * transação com a empresa nova no contexto, para os dados e o logo entrarem nela na mesma transação. Inativar e
 * reativar (demanda 050d) passam pela função {@code movia.definir_situacao_da_empresa} (V78).
 */
public interface CadastroDeEmpresas {

	/**
	 * @param codigo a sigla, três letras maiúsculas
	 * @param autor quem cadastra: o banco confere de novo que é um admin do sistema ativo
	 * @throws SiglaEmUso se outra empresa já tem a sigla
	 */
	void criar(UUID id, String codigo, String nome, UUID autor);

	/**
	 * Situação da empresa do contexto (demanda 050d): ativa, ou inativa desde quando, por quem e por quê. Precisa de
	 * transação com a empresa no contexto.
	 */
	Situacao situacao();

	/**
	 * Inativa a empresa do contexto (050d, RN-4 e RN-6), na transação de quem chama: só muda a situação; vínculos,
	 * perfis e dados ficam como estão.
	 *
	 * @param autor quem inativa: o banco confere de novo que é um admin do sistema ativo
	 * @return se mudou (já inativa: nada é gravado)
	 * @throws UltimaAtiva se as outras empresas estão todas inativas
	 */
	boolean inativar(UUID id, UUID autor, String motivo);

	/**
	 * Reativa a empresa do contexto (050d, RN-8), como estava.
	 *
	 * @return se mudou (já ativa: nada é gravado)
	 */
	boolean reativar(UUID id, UUID autor);

	/**
	 * @param inativaDesde nulo na empresa ativa
	 * @param inativadaPor nome de quem inativou; nulo na ativa
	 * @param motivo nulo na ativa
	 */
	record Situacao(boolean ativa, Instant inativaDesde, String inativadaPor, String motivo) {
	}

	/** O Movia precisa de pelo menos uma empresa ativa (050d, RN-5). */
	class UltimaAtiva extends RuntimeException {

		public UltimaAtiva(Throwable causa) {
			super("Última empresa ativa", causa);
		}

	}

	/** A sigla já é de outra empresa. */
	class SiglaEmUso extends RuntimeException {

		public SiglaEmUso(Throwable causa) {
			super("Sigla já usada por outra empresa", causa);
		}

	}

}
