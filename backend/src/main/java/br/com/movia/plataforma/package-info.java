/**
 * Plataforma Movia (demanda 046): o admin do sistema cadastra as empresas clientes do Movia (nome, sigla,
 * telefone para dúvidas e logo). O módulo não guarda nada: a empresa é criada e gravada pela API pública do
 * dono ({@link br.com.movia.empresas.CadastroDeEmpresas} e {@link br.com.movia.empresas.DadosDaEmpresa}), o logo
 * vai para {@link br.com.movia.documentos.ArquivosDaEmpresa}, e cada gravação roda no contexto da empresa
 * cadastrada, com o isolamento (RLS) valendo. Os usuários de cada cliente e os admins do sistema ficam no
 * módulo de usuários. Nenhum módulo depende deste.
 */
package br.com.movia.plataforma;
