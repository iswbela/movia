/**
 * Financeiro numa tela só (demanda 030a): a leitura que alimenta "Como está o dinheiro", com as contas da
 * {@link br.com.movia.contas.ContasDaEmpresa}, as medições da {@link br.com.movia.medicoes.MedicoesDaEmpresa} e
 * os clientes e contratos da {@link br.com.movia.contratos.ContratosDaEmpresa}. Só leitura, sem tabela própria.
 * Fica num módulo à parte porque {@code medicoes} já depende de {@code contas} (a medição faturada lança a sua
 * conta a receber, 026c).
 */
package br.com.movia.financeiro;
