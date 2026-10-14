/**
 * Pendências (demanda 016b, ADR-006): o problema avisado pela gestão ("Avisar um problema"), com o
 * alvo (um ônibus ou um motorista), quem cuida, o prazo, o status e o histórico. Nas próximas
 * demandas, a solução sugerida, resolver e cancelar, a ligação com ocorrência e OS (016c) e as
 * pendências de prazo com o agendador (017).
 *
 * <p>O módulo não conhece a frota, os motoristas nem a escala em Java: prefixo, tipo e nome do alvo e
 * as viagens de hoje vêm por junção no banco. Quem lê as pendências como uma fonte a mais (a Escala,
 * a ficha e o cartão Frota) usa a API pública {@link br.com.movia.pendencias.ProblemasQueImpedemRodar};
 * os itens de "Precisa de você agora" saem daqui pelo contrato do Início (ADR-027).
 *
 * <p>016c: dar como resolvido e cancelar; a ligação com a ocorrência e a OS (por junção no banco); os avisos
 * na tela de Alertas, como mais uma {@link br.com.movia.documentos.FonteDeAlertas}; a API pública
 * {@link br.com.movia.pendencias.AvisosDeProblema} para a "Solução sugerida" (no módulo {@code escala}) e
 * {@link br.com.movia.pendencias.AvisosDasOcorrencias} para as Ocorrências.
 *
 * <p>041: o passo 2 do modal traz a próxima saída, a linha e o cliente (por junção no banco) e, para o ônibus sem
 * viagem hoje, a situação pelas APIs públicas da Manutenção ({@link br.com.movia.manutencao.OnibusNaOficina}) e dos
 * Documentos ({@link br.com.movia.documentos.DocumentosDosDonos}).
 */
package br.com.movia.pendencias;
