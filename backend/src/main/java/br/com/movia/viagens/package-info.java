/**
 * Viagens (demandas 018a e 018b): o que rodou, o que roda hoje e o que está marcado, com os trechos quando
 * o veículo é trocado no meio da viagem. Escala (015a), Ocorrências (023), Mapa (025), Medições (026) e
 * Relatórios (029) leem pela API pública {@link br.com.movia.viagens.ViagensDaEmpresa}; toda gravação
 * passa por {@link br.com.movia.viagens.GravacaoDeViagens}, com o histórico explícito. O aviso de medição
 * já enviada vem de {@link br.com.movia.viagens.MedicoesDasViagens}, que o módulo {@code medicoes}
 * implementa. Criar, editar e corrigir (018d) ficam em {@link br.com.movia.viagens.EdicaoDeViagens}; quem
 * está livre vem de {@link br.com.movia.viagens.DisponibilidadeParaViagens}, que o módulo {@code escala}
 * implementa.
 */
package br.com.movia.viagens;
