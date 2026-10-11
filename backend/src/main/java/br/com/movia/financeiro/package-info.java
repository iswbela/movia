/**
 * Financeiro numa tela só (demanda 030a): a leitura que alimenta "Como está o dinheiro", com as contas da
 * {@link br.com.movia.contas.ContasDaEmpresa}, as medições da {@link br.com.movia.medicoes.MedicoesDaEmpresa} e
 * os clientes e contratos da {@link br.com.movia.contratos.ContratosDaEmpresa}, e o caixa projetado dos próximos
 * 30 dias (030b), com o saldo informado e os feriados nacionais. A gaveta da conta (030d) lê também o primeiro
 * dia com viagens, pela {@link br.com.movia.viagens.ViagensDaEmpresa}. A única tabela própria é a das cobranças
 * pelo WhatsApp (030d), que só recebe inserções.
 * Fica num módulo à parte porque {@code medicoes} já depende de {@code contas} (a medição faturada lança a sua
 * conta a receber, 026c).
 */
package br.com.movia.financeiro;
