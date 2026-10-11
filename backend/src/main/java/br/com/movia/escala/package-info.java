/**
 * Escala do dia (demandas 015a, 015b e 015c): quem dirige o quê hoje, os conflitos calculados na leitura
 * com a sugestão do sistema, quem está livre agora, a troca de veículo ou motorista, o afastamento após a
 * chegada e o envio das alterações aos motoristas (prévia da mensagem, link do WhatsApp e desfazer). A
 * troca grava pelo caminho das viagens ({@link br.com.movia.viagens.GravacaoDeViagens}) e fica
 * registrada como alteração ainda não enviada aos motoristas. Quem sabe que um veículo não pode rodar
 * (documento, oficina, problema avisado) se apresenta pela interface pública
 * {@link br.com.movia.escala.VeiculosIndisponiveis}; o motorista com problema avisado que não vai dirigir vem
 * da API pública das pendências ({@link br.com.movia.pendencias.ProblemasQueImpedemRodar}, 016b);
 * as folgas, férias e afastamentos vêm da API pública dos motoristas
 * ({@link br.com.movia.motoristas.AusenciasDosMotoristas}, 034);
 * a lista de quem pode substituir e a troca ficam abertas a outros módulos em
 * {@link br.com.movia.escala.TrocasNaEscala}. Quem está livre para a viagem nova ou editada (018d) sai pela
 * implementação de {@link br.com.movia.viagens.DisponibilidadeParaViagens}. A "Solução sugerida" de um aviso de
 * problema e o "Resolver agora" (016c) ficam aqui, porque o módulo já conhece as pendências e a manutenção:
 * eles juntam, numa transação, o aviso ({@link br.com.movia.pendencias.AvisosDeProblema}), a troca, o envio e
 * a abertura de OS ({@link br.com.movia.manutencao.AberturaDeOs}).
 */
package br.com.movia.escala;
