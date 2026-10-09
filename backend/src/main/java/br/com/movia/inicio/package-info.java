/**
 * Início (Home) da gestão (demanda 019a, ADR-027): os 7 lugares do design A1 e o
 * {@code GET /api/inicio}. Este módulo não conhece frota, motoristas nem documentos: cada módulo
 * implementa {@link br.com.movia.inicio.ContribuicaoDoInicio} e entrega os seus blocos e os seus
 * itens de "Precisa de você agora". Lugar sem contribuição aparece "em breve", sem número.
 */
package br.com.movia.inicio;
