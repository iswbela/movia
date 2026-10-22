package br.com.movia.empresas;

import java.util.UUID;

/**
 * Sigla, nome, telefone de contato e logo atual da empresa do contexto (demandas 035 e 046), lidos e gravados
 * com o isolamento (RLS): só a linha da própria empresa. A sigla e o nome ficam na tabela da empresa (só essas
 * colunas podem mudar, ADR-032); o telefone e o logo atual, numa tabela própria. O arquivo do logo fica no object
 * storage: aqui só a chave. Precisa de transação com empresa no contexto.
 */
public interface DadosDaEmpresa {

	/**
	 * @param telefone só os dígitos, com DDD; nulo sem telefone
	 * @param logo nulo sem logo
	 * @param versao versão da seção "Dados da empresa" (0 enquanto nada foi gravado)
	 */
	record Dados(String codigo, String nome, String telefone, Logo logo, int versao) {
	}

	record Logo(UUID id, String chave, String tipo) {
	}

	/** Um logo novo, já guardado no object storage. */
	record LogoNovo(String chave, String tipo, int tamanho) {
	}

	/**
	 * @param codigo a sigla de três letras maiúsculas (demanda 046); nula mantém a atual
	 * @param logoNovo nulo mantém (ou remove, com {@code removerLogo}) o logo atual
	 */
	record Mudanca(String codigo, String nome, String telefone, LogoNovo logoNovo, boolean removerLogo) {
	}

	Dados ler();

	/**
	 * Grava a mudança se a seção ainda está na versão esperada.
	 * @return {@code false} se outra pessoa gravou antes (nada muda)
	 */
	boolean gravar(int versaoEsperada, Mudanca mudanca);

}
