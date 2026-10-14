/**
 * Configurações da empresa (demanda 035): a tela do administrador com os dados da empresa (nome, telefone e
 * logo), os prazos dos documentos e os limites da preventiva "próxima", e o histórico dessas mudanças. O
 * módulo não guarda nada: cada configuração tem dono e é gravada pela API pública dele
 * ({@link br.com.movia.empresas.DadosDaEmpresa}, {@link br.com.movia.documentos.FaixasDosPrazos},
 * {@link br.com.movia.documentos.ArquivosDaEmpresa} e {@link br.com.movia.manutencao.LimitesDaPreventiva}).
 * Nenhum módulo depende deste.
 */
package br.com.movia.configuracoes;
