package br.com.movia.empresas;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Planos e funcionalidades do Movia (demanda 050e). As tabelas são da plataforma, sem empresa: a aplicação só as lê, e
 * gravar passa pelas funções privilegiadas da V80, que conferem de novo que o autor é um admin do sistema ativo e
 * registram quem, quando e antes → depois. O plano de cada cliente fica na própria empresa, isolada pelo RLS: lido e
 * mudado no contexto dela.
 */
public interface PlanosDoMovia {

	/** Uma funcionalidade do catálogo, com o nome exibido e a descrição de hoje (RN-1). */
	record FuncionalidadeDoCatalogo(String codigo, String nome, String descricao, int ordem, int versao) {
	}

	/**
	 * Um plano (RN-5).
	 *
	 * @param precoPorOnibus nulo = "Sob consulta"
	 * @param minimoDeOnibus nulo = sem mínimo
	 * @param funcionalidades os códigos, na ordem do catálogo; sempre com o Início
	 */
	record Plano(UUID id, String nome, BigDecimal precoPorOnibus, Integer minimoDeOnibus, boolean principal,
			boolean ativo, String observacoes, List<String> funcionalidades, int versao) {
	}

	/** Um campo mudado, para o registro da plataforma (RN-17). */
	record Mudanca(String campo, String antes, String depois) {
	}

	/** O catálogo, na ordem da tela. */
	List<FuncionalidadeDoCatalogo> funcionalidades();

	/** Todos os planos, ativos e inativos: por preço (sob consulta por último) e nome. */
	List<Plano> planos();

	/** Quantos clientes, ativos e inativos, estão em cada plano (RN-4). */
	Map<UUID, Long> clientesPorPlano();

	/**
	 * Cria ({@code criar}) ou altera o plano; marcar o principal desmarca o outro (RN-5).
	 *
	 * @return false se a versão mudou: nada é gravado (RN-7)
	 */
	boolean gravarPlano(Plano plano, boolean criar, UUID autor, List<Mudanca> mudancas);

	/**
	 * Muda o nome exibido e a descrição de uma funcionalidade (RN-1).
	 *
	 * @return false se a versão mudou: nada é gravado
	 */
	boolean gravarFuncionalidade(String codigo, String nome, String descricao, int versao, UUID autor,
			List<Mudanca> mudancas);

	/** O plano da empresa do contexto. Precisa de transação com a empresa no contexto. */
	UUID planoDaEmpresa();

	/**
	 * Muda o plano da empresa do contexto (RN-12), na transação de quem chama. Perfis, vínculos e dados não mudam.
	 *
	 * @return se mudou (já estava nele: nada é gravado)
	 * @throws PlanoInativo se o plano novo está inativo
	 */
	boolean definirPlanoDaEmpresa(UUID empresa, UUID plano, UUID autor);

	/** As funcionalidades do plano da empresa do contexto (abre a própria leitura); vazio sem contexto. */
	Set<String> funcionalidadesDaEmpresa();

	/** Plano inativo não é oferecido na troca (RN-5). */
	class PlanoInativo extends RuntimeException {

		public PlanoInativo(Throwable causa) {
			super("Plano inativo", causa);
		}

	}

}
