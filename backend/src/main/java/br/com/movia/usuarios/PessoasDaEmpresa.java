package br.com.movia.usuarios;

import java.util.List;
import java.util.UUID;

import br.com.movia.empresas.Acesso;

/**
 * Quem tem acesso ativo à empresa do contexto, com o nome e o e-mail da conta (o mesmo do login), pela função
 * fechada {@code pessoas_da_empresa} (ADR-029, ampliada na 020 para o resumo diário). A tabela de usuários continua
 * fechada (ADR-016). Precisa de transação com empresa; sem contexto, nada volta.
 */
public interface PessoasDaEmpresa {

	/** Vínculo ativo e conta ativa na empresa do contexto, em ordem de nome. */
	List<Pessoa> ativas();

	/** @param acesso os perfis e as permissões da pessoa na empresa (050a) */
	record Pessoa(UUID id, String nome, String email, Acesso acesso) {
	}

}
