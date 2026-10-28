import type { Permissao } from './permissoes';

/**
 * Só para os testes: as permissões de cada perfil padrão (demanda 050a, RN-1), as mesmas da migração do servidor
 * (`movia.criar_perfis_padrao`). O Administrador e o admin do sistema têm o catálogo inteiro.
 */
export const CATALOGO: readonly Permissao[] = [
  'acessar_onibus',
  'editar_onibus',
  'acessar_operadores',
  'editar_operadores',
  'registrar_ausencias',
  'mostrar_dados_sensiveis',
  'acessar_alertas',
  'reportar_problema',
  'tratar_avisos',
  'conferir_prazos',
  'acessar_escala',
  'alterar_escala',
  'acessar_viagens',
  'alterar_viagens',
  'excluir_viagens_realizadas',
  'acessar_ocorrencias',
  'receber_resumo_diario',
  'importar_planilhas',
  'acessar_clientes',
  'editar_contratos',
  'editar_linhas',
  'acessar_medicoes',
  'conduzir_medicoes',
  'acessar_relatorios',
  'acessar_manutencao',
  'gerar_os',
  'acessar_mapa',
  'acessar_financeiro',
  'lancar_contas',
  'acessar_rentabilidade',
  'acessar_fadiga',
  'tratar_fadiga',
  'acessar_ponto',
  'ajustar_ponto',
  'fechar_mes_do_ponto',
  'reabrir_mes_do_ponto',
];

const DO_PERFIL: Record<string, readonly Permissao[]> = {
  administrador: CATALOGO,
  diretor: [
    'acessar_onibus',
    'acessar_operadores',
    'registrar_ausencias',
    'mostrar_dados_sensiveis',
    'acessar_alertas',
    'reportar_problema',
    'tratar_avisos',
    'conferir_prazos',
    'acessar_escala',
    'alterar_escala',
    'acessar_viagens',
    'alterar_viagens',
    'excluir_viagens_realizadas',
    'acessar_ocorrencias',
    'receber_resumo_diario',
    'acessar_clientes',
    'editar_contratos',
    'editar_linhas',
    'acessar_medicoes',
    'conduzir_medicoes',
    'acessar_relatorios',
    'acessar_manutencao',
    'gerar_os',
    'acessar_mapa',
    'acessar_financeiro',
    'lancar_contas',
    'acessar_rentabilidade',
    'acessar_fadiga',
    'tratar_fadiga',
    'acessar_ponto',
  ],
  administrativo: [
    'acessar_onibus',
    'acessar_operadores',
    'mostrar_dados_sensiveis',
    'acessar_alertas',
    'reportar_problema',
    'tratar_avisos',
    'acessar_escala',
    'acessar_viagens',
    'acessar_ocorrencias',
    'receber_resumo_diario',
    'acessar_clientes',
    'editar_contratos',
    'acessar_medicoes',
    'conduzir_medicoes',
    'acessar_relatorios',
    'acessar_manutencao',
    'acessar_mapa',
    'acessar_financeiro',
    'lancar_contas',
    'acessar_rentabilidade',
    'acessar_fadiga',
    'acessar_ponto',
    'ajustar_ponto',
    'fechar_mes_do_ponto',
  ],
  trafego: [
    'acessar_onibus',
    'acessar_operadores',
    'registrar_ausencias',
    'mostrar_dados_sensiveis',
    'acessar_alertas',
    'reportar_problema',
    'tratar_avisos',
    'acessar_escala',
    'alterar_escala',
    'acessar_viagens',
    'alterar_viagens',
    'acessar_ocorrencias',
    'receber_resumo_diario',
    'acessar_clientes',
    'editar_linhas',
    'acessar_relatorios',
    'acessar_manutencao',
    'acessar_mapa',
    'acessar_fadiga',
    'tratar_fadiga',
  ],
  manutencao: [
    'acessar_onibus',
    'mostrar_dados_sensiveis',
    'acessar_alertas',
    'reportar_problema',
    'tratar_avisos',
    'acessar_ocorrencias',
    'receber_resumo_diario',
    'acessar_manutencao',
    'gerar_os',
  ],
  motorista: [],
  cliente: [],
};

/** As permissões de quem tem só este perfil padrão. */
export function permissoesDoPerfil(perfil: string | undefined): Permissao[] {
  return [...(DO_PERFIL[perfil ?? ''] ?? [])];
}

/**
 * O que a sessão de teste traz além do perfil: as permissões e se é Administrador (050a, RN-9). Com
 * `adminDoSistema`, o catálogo inteiro (RN-7).
 */
export function acessoDeTeste(
  perfil: string | undefined,
  adminDoSistema = false,
): { permissoes: Permissao[]; administrador: boolean } {
  return {
    permissoes: adminDoSistema ? [...CATALOGO] : permissoesDoPerfil(perfil),
    administrador: adminDoSistema || perfil === 'administrador',
  };
}

/** O acesso que decide o menu (`menuDoAcesso`) para quem tem só este perfil padrão. */
export function acessoDoMenu(
  perfil: string | undefined,
  adminDoSistema = false,
): { permissoes: Permissao[]; administrador: boolean; adminDoSistema: boolean } {
  return { ...acessoDeTeste(perfil, adminDoSistema), adminDoSistema };
}
