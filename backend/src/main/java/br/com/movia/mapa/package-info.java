/**
 * Mapa (demandas 025 e 040): onde está cada ônibus da frota, com a situação calculada na leitura (em viagem,
 * aguardando no destino, na garagem, na oficina ou parado por documento) e a posição <strong>estimada</strong>
 * pelo horário e pelos pontos, porque não há rastreador (ADR-013). A única tabela é a do local da garagem
 * (040, RN-3). Lê as APIs públicas {@link br.com.movia.linhas.LinhasDaEmpresa},
 * {@link br.com.movia.viagens.ViagensDaEmpresa}, {@link br.com.movia.manutencao.OnibusNaOficina},
 * {@link br.com.movia.pendencias.ProblemasQueImpedemRodar} e {@link br.com.movia.documentos.DocumentosDosDonos},
 * e acende o cartão "Em viagem agora" do Início.
 */
package br.com.movia.mapa;
