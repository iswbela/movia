package br.com.movia.empresas;

/**
 * Código e nome da empresa do contexto, lidos do banco com o isolamento (RLS): prova de ponta a
 * ponta de que a requisição roda na empresa escolhida na sessão, qualquer que seja o id enviado
 * pelo cliente (RN-24 da 002). Precisa de uma empresa no contexto.
 */
public interface EmpresaAtual {

	record Identificacao(String codigo, String nome) {
	}

	Identificacao identificacao();

}
