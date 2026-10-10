/** Ícones do menu lateral (design Cadastros-Onibus). */
export type Icone =
  | 'inicio'
  | 'operacao'
  | 'viagens'
  | 'mapa'
  | 'alertas'
  | 'cadastros'
  | 'financeiro'
  | 'relatorios'
  | 'configuracoes';

export interface ItemDoMenu {
  rotulo: string;
  icone?: Icone;
  /** Rota da tela. Sem rota, o item aparece indisponível ("Em breve"). */
  rota?: string;
  /** Perfis que veem o item. Sem lista, todos os perfis da gestão veem. */
  perfis?: readonly string[];
  filhos?: readonly ItemDoMenu[];
  /** Linha separadora antes do item. */
  separadorAntes?: boolean;
}

/**
 * Itens do menu lateral, na ordem do design (RN-1 da demanda 004). Cada demanda de módulo
 * preenche a rota do seu item e revê os perfis.
 */
export const MENU: readonly ItemDoMenu[] = [
  { rotulo: 'Início', icone: 'inicio', rota: '/inicio' },
  // Grupo da Operação (PROMPT-DESIGN §2): Escala do dia (015a) e Ocorrências (023).
  {
    rotulo: 'Operação',
    icone: 'operacao',
    filhos: [
      // Manutenção, motorista e cliente não abrem a Escala (015a, RN-8).
      {
        rotulo: 'Escala do dia',
        rota: '/escala',
        perfis: ['administrador', 'diretor', 'administrativo', 'trafego'],
      },
      { rotulo: 'Ocorrências', rota: '/ocorrencias' },
    ],
  },
  // Manutenção não vê viagens (PROMPT-DESIGN §3; demanda 018a, RN-6).
  {
    rotulo: 'Viagens',
    icone: 'viagens',
    rota: '/viagens',
    perfis: ['administrador', 'diretor', 'administrativo', 'trafego'],
  },
  // Manutenção não vê o Mapa: as linhas são dados de contrato (025, RN-5).
  {
    rotulo: 'Mapa',
    icone: 'mapa',
    rota: '/mapa',
    perfis: ['administrador', 'diretor', 'administrativo', 'trafego'],
  },
  { rotulo: 'Alertas', icone: 'alertas', rota: '/alertas' },
  {
    rotulo: 'Cadastros',
    icone: 'cadastros',
    filhos: [
      { rotulo: 'Ônibus', rota: '/cadastros/onibus' },
      // [HIPÓTESE] da 024 (RN-7): Manutenção logo abaixo de Ônibus (PROMPT-DESIGN §6 junta os dois).
      { rotulo: 'Manutenção', rota: '/manutencao' },
      // Manutenção não vê motoristas (PROMPT-DESIGN §3; demanda 013a, RN-11).
      {
        rotulo: 'Motoristas',
        rota: '/cadastros/motoristas',
        perfis: ['administrador', 'diretor', 'administrativo', 'trafego'],
      },
      // Manutenção não vê contratos (PROMPT-DESIGN §3; demanda 014a, RN-3).
      {
        rotulo: 'Clientes e linhas',
        rota: '/cadastros/clientes',
        perfis: ['administrador', 'diretor', 'administrativo', 'trafego'],
      },
    ],
  },
  // Financeiro na ordem do PROMPT-DESIGN §6: Medições (026) · Contas (027) · Rentabilidade (028).
  {
    rotulo: 'Financeiro',
    icone: 'financeiro',
    perfis: ['administrador', 'diretor', 'administrativo'],
    filhos: [
      { rotulo: 'Medições', rota: '/financeiro/medicoes' },
      { rotulo: 'Contas', rota: '/financeiro/contas' },
      { rotulo: 'Rentabilidade', rota: '/financeiro/rentabilidade' },
    ],
  },
  // Relatório do mês por cliente (029): operação, sem valores; a manutenção não vê (RN-4).
  {
    rotulo: 'Relatórios',
    icone: 'relatorios',
    rota: '/relatorios',
    perfis: ['administrador', 'diretor', 'administrativo', 'trafego'],
    separadorAntes: true,
  },
  { rotulo: 'Configurações', icone: 'configuracoes' },
];

/**
 * Itens que o perfil pode ver: o que ele não pode usar não aparece (RN-4). Se o item escondido tinha o
 * separador antes dele, o separador passa para o próximo item visível (ex.: Relatórios para a manutenção).
 */
export function menuDoPerfil(perfil: string, menu: readonly ItemDoMenu[] = MENU): ItemDoMenu[] {
  const visiveis: ItemDoMenu[] = [];
  let separadorPendente = false;
  for (const item of menu) {
    if (item.perfis && !item.perfis.includes(perfil)) {
      separadorPendente = separadorPendente || !!item.separadorAntes;
      continue;
    }
    const visivel = item.filhos ? { ...item, filhos: menuDoPerfil(perfil, item.filhos) } : item;
    visiveis.push(separadorPendente ? { ...visivel, separadorAntes: true } : visivel);
    separadorPendente = false;
  }
  return visiveis;
}

/** "Sr. Lessa" vira "SL"; "Equipe Movia" vira "EM". */
export function iniciais(nome: string): string {
  const palavras = nome.trim().split(/\s+/).filter(Boolean);
  if (palavras.length === 0) {
    return '';
  }
  const primeira = palavras[0][0];
  const ultima = palavras.length > 1 ? palavras[palavras.length - 1][0] : '';
  return (primeira + ultima).toUpperCase();
}
