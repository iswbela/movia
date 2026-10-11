/**
 * Importar planilha (demanda 012, ADR-031): leitura do arquivo (.xlsx ou CSV) com os limites e a
 * proteção contra arquivo malicioso, sugestão e ligação das colunas, conferência linha a linha,
 * gravação em bloco e o registro da importação. O arquivo nunca é guardado.
 * <p>
 * Este módulo não conhece frota nem motoristas: quem conhece o cadastro implementa
 * {@link br.com.movia.importacao.ImportadorDePlanilha} (a frota na 012; os motoristas na 012b), e as
 * rotas {@code /api/importacoes/{oQue}} recebem a lista de implementações por injeção, como o
 * {@code ContribuicaoDoInicio} da ADR-027.
 */
package br.com.movia.importacao;
