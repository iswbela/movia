/**
 * Medições (demanda 026): o fechamento do mês por contrato (previstas, realizadas, falhas, itens do cálculo,
 * glosas, valor e status), com as viagens que falharam e o histórico. Os totais e os itens são gravados; a
 * 026b acrescenta as ações até "Enviada ao cliente" (iniciar a conferência, abonar a glosa com recálculo e
 * versão, conferir a prévia e marcar como enviada), e a 026c segue até "Faturada". Rentabilidade (028) e
 * Contas (027) usam a API pública {@link br.com.movia.medicoes.MedicoesDaEmpresa}.
 */
package br.com.movia.medicoes;
