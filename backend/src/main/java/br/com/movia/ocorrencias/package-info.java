/**
 * Ocorrências (demanda 023): o que aconteceu nas viagens e com os ônibus (atraso, quebra, acidente,
 * passageiro, avaria, objeto esquecido), com o histórico de cada uma. Só leitura nesta demanda; as
 * ações vêm na 023b. Viagens (painel), Relatórios (029) e a ficha do ônibus usam a API pública
 * {@link br.com.movia.ocorrencias.OcorrenciasDaEmpresa}. Na 016c, a OS vem por referência e a ocorrência
 * ligada a um aviso tem o status e o responsável dele ({@link br.com.movia.pendencias.AvisosDasOcorrencias}).
 */
package br.com.movia.ocorrencias;
