package br.com.movia.empresas;

import java.util.UUID;

/**
 * Cadastro de uma empresa cliente do Movia pelo admin do sistema (demanda 046), pela função privilegiada
 * {@code movia.criar_empresa} (V64): a empresa nasce ativa, com o catálogo padrão de documentos. Precisa de
 * transação com a empresa nova no contexto, para os dados e o logo entrarem nela na mesma transação.
 */
public interface CadastroDeEmpresas {

	/**
	 * @param codigo a sigla, três letras maiúsculas
	 * @param autor quem cadastra: o banco confere de novo que é um admin do sistema ativo
	 * @throws SiglaEmUso se outra empresa já tem a sigla
	 */
	void criar(UUID id, String codigo, String nome, UUID autor);

	/** A sigla já é de outra empresa. */
	class SiglaEmUso extends RuntimeException {

		public SiglaEmUso(Throwable causa) {
			super("Sigla já usada por outra empresa", causa);
		}

	}

}
