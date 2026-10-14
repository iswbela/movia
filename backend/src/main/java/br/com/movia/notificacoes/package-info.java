/**
 * Notificações (PROMPT-DEV §5): o resumo diário por e-mail às 05:00 e o link público para compartilhar no WhatsApp
 * (demanda 020, ADR-034). Guarda a escolha de cada pessoa, a fotografia do Início de cada perfil e o registro de
 * cada envio. Usa o Início pela API pública {@link br.com.movia.inicio.FotografiaDoInicio}, as pessoas da empresa
 * por {@link br.com.movia.usuarios.PessoasDaEmpresa} e percorre as empresas pelo
 * {@link br.com.movia.empresas.ExecutorPorEmpresa}. Nenhum módulo depende dele.
 */
package br.com.movia.notificacoes;
