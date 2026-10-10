/**
 * Manutenção (demanda 024): ordens de serviço e plano preventivo, só para ver. As ações (transições,
 * concluir, criar OS, custos e peças) vêm na 024b. A frota usa a API pública
 * {@link br.com.movia.manutencao.OnibusNaOficina} para a situação "Na oficina" da lista, da ficha e do
 * Início, e {@link br.com.movia.manutencao.ProximaPreventiva} para a coluna "Próxima preventiva" da lista.
 * O módulo lê o prefixo, o km atual e o ativo do ônibus por junção no banco, sem depender da frota.
 */
package br.com.movia.manutencao;
