/**
 * Catálogo de permissões do Movia (demanda 050a, RN-1): o mesmo do servidor (`br.com.movia.empresas.Permissao`).
 * A sessão traz as permissões efetivas da pessoa na empresa; menu, botões e ações seguem elas. O servidor recusa
 * com 403 o que a permissão não libera, mesmo que a tela seja contornada.
 */
export type Permissao =
  | 'acessar_onibus'
  | 'editar_onibus'
  | 'acessar_operadores'
  | 'editar_operadores'
  | 'registrar_ausencias'
  | 'mostrar_dados_sensiveis'
  | 'acessar_alertas'
  | 'reportar_problema'
  | 'tratar_avisos'
  | 'conferir_prazos'
  | 'acessar_escala'
  | 'alterar_escala'
  | 'acessar_viagens'
  | 'alterar_viagens'
  | 'excluir_viagens_realizadas'
  | 'acessar_ocorrencias'
  | 'receber_resumo_diario'
  | 'importar_planilhas'
  | 'acessar_clientes'
  | 'editar_contratos'
  | 'editar_linhas'
  | 'acessar_medicoes'
  | 'conduzir_medicoes'
  | 'acessar_relatorios'
  | 'acessar_manutencao'
  | 'gerar_os'
  | 'acessar_mapa'
  | 'acessar_financeiro'
  | 'lancar_contas'
  | 'acessar_rentabilidade'
  | 'acessar_fadiga'
  | 'tratar_fadiga'
  | 'acessar_ponto'
  | 'ajustar_ponto'
  | 'fechar_mes_do_ponto'
  | 'reabrir_mes_do_ponto';

/** As permissões efetivas da sessão, como chegam da API (ou nada, antes da sessão). */
export type Permissoes = readonly string[] | null | undefined;

/** Se a sessão tem a permissão. */
export function tem(permissoes: Permissoes, permissao: Permissao): boolean {
  return !!permissoes && permissoes.includes(permissao);
}
