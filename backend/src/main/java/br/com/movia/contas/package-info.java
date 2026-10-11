/**
 * Contas (demanda 027): as contas a receber e a pagar dos próximos 30 dias, separando o que está em atraso
 * do que está a vencer, com o saldo de hoje e o saldo previsto, e o cartão "Próximos 30 dias" do Início.
 * Baixar, cancelar e informar o saldo vêm na 027b. O cliente de cada conta a receber vem da API pública
 * {@link br.com.movia.contratos.ContratosDaEmpresa}. A medição faturada (026c) lança a sua conta a receber
 * pela API pública {@link br.com.movia.contas.ContasAReceber}. O Financeiro (030a) lê todas as contas pela
 * {@link br.com.movia.contas.ContasDaEmpresa}.
 */
package br.com.movia.contas;
