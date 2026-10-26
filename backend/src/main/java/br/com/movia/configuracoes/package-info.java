/**
 * Configurações da empresa (demanda 035): a tela do administrador com os prazos dos documentos e os limites da
 * preventiva "próxima", as regras de jornada dos motoristas (047a) e o histórico dessas mudanças. Os dados da empresa (nome, sigla, telefone e logo) foram
 * para o cadastro do cliente na demanda 046; daqui sai só o logo atual, para o menu. O módulo não guarda nada:
 * cada configuração tem dono e é gravada pela API pública dele
 * ({@link br.com.movia.empresas.DadosDaEmpresa}, {@link br.com.movia.documentos.FaixasDosPrazos},
 * {@link br.com.movia.documentos.ArquivosDaEmpresa} e {@link br.com.movia.manutencao.LimitesDaPreventiva} e,
 * na 047a, {@link br.com.movia.ponto.RegrasDaJornada}).
 * Nenhum módulo depende deste.
 */
package br.com.movia.configuracoes;
