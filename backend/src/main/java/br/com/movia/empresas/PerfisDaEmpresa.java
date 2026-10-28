package br.com.movia.empresas;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Os perfis da empresa do contexto e as permissões de cada um (demandas 050a e 050b). Lê e grava só na empresa do
 * contexto (RLS), na transação de quem chama; o conjunto igual em todos os clientes (050b, RN-2) é aplicado por quem
 * chama, cliente por cliente.
 */
public interface PerfisDaEmpresa {

	/**
	 * Um perfil da empresa.
	 *
	 * @param padrao entregue com o sistema (050a, RN-4)
	 * @param administrador todas as permissões, sem lista própria (050a, RN-6)
	 * @param acessaGestao Motorista e Cliente (fase 2) não entram na gestão
	 * @param permissoes os códigos que o perfil guarda (vazio no Administrador)
	 */
	record PerfilDaEmpresa(UUID id, String codigo, String nome, String descricao, int ordem, boolean padrao,
			boolean administrador, boolean acessaGestao, int versao, List<String> permissoes) {
	}

	/** Quantos vínculos têm o perfil, somando todos os clientes: os ativos e todos (ativos e desativados). */
	record Uso(long ativos, long todos) {
	}

	/** Os perfis, na ordem da lista: o Administrador, os padrão e os criados, por nome (050b, RN-3). */
	List<PerfilDaEmpresa> listar();

	Optional<PerfilDaEmpresa> doCodigo(String codigo);

	/** Cria o perfil com as permissões dadas e devolve o id. */
	UUID criar(String codigo, String nome, String descricao, int ordem, Collection<String> permissoes);

	/** Troca o nome, a descrição e as permissões do perfil, e sobe a versão. */
	void alterar(String codigo, String nome, String descricao, Collection<String> permissoes);

	/** Apaga o perfil (só quem chama confere que ninguém o tem). */
	void excluir(String codigo);

	/** O uso de cada perfil, pelo código, somando todos os clientes (050b, RN-3 e RN-6). */
	Map<String, Uso> uso();

}
