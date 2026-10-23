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
  | 'configuracoes'
  | 'plataforma';

export interface ItemDoMenu {
  rotulo: string;
  icone?: Icone;
  /** Rota da tela. Sem rota, o item aparece indisponível ("Em breve"). */
  rota?: string;
  /** Perfis que veem o item. Sem lista, todos os perfis da gestão veem. */
  perfis?: readonly string[];
  /** Só quem tem a marca de admin do sistema vê o item, em qualquer empresa (046). */
  soAdminDoSistema?: boolean;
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
      // Fadiga (045): os perfis da Escala.
      {
        rotulo: 'Fadiga',
        rota: '/fadiga',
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
      // Só os administradores (008, RN-1): a resposta da Isabela à P-3 da 007 tirou Usuários de
      // Configurações.
      { rotulo: 'Usuários', rota: '/cadastros/usuarios', perfis: ['administrador'] },
    ],
  },
  // Financeiro numa tela só, sem submenu (030a, RN-1). Medições, Contas e Rentabilidade saem do menu e
  // continuam abertas por links; com elas abertas, o item fica marcado (mesmo começo de rota).
  {
    rotulo: 'Financeiro',
    icone: 'financeiro',
    rota: '/financeiro',
    perfis: ['administrador', 'diretor', 'administrativo'],
  },
  // Relatório do mês por cliente (029): operação, sem valores; a manutenção não vê (RN-4).
  {
    rotulo: 'Relatórios',
    icone: 'relatorios',
    rota: '/relatorios',
    perfis: ['administrador', 'diretor', 'administrativo', 'trafego'],
    separadorAntes: true,
  },
  // Só os administradores (035, RN-1): prazos dos documentos e da preventiva. Os dados da empresa foram para o
  // cadastro do cliente (046).
  {
    rotulo: 'Configurações',
    icone: 'configuracoes',
    rota: '/configuracoes',
    perfis: ['administrador'],
  },
  // Só o admin do sistema (046): os clientes do Movia e quem mais tem a marca.
  {
    rotulo: 'Plataforma',
    icone: 'plataforma',
    soAdminDoSistema: true,
    separadorAntes: true,
    filhos: [
      { rotulo: 'Clientes', rota: '/plataforma/clientes' },
      { rotulo: 'Admins do sistema', rota: '/plataforma/admins' },
    ],
  },
];

/**
 * Itens que o perfil pode ver: o que ele não pode usar não aparece (RN-4). Se o item escondido tinha o
 * separador antes dele, o separador passa para o próximo item visível (ex.: Relatórios para a manutenção).
 */
export function menuDoPerfil(
  perfil: string,
  menu: readonly ItemDoMenu[] = MENU,
  adminDoSistema = false,
): ItemDoMenu[] {
  const visiveis: ItemDoMenu[] = [];
  let separadorPendente = false;
  for (const item of menu) {
    if ((item.perfis && !item.perfis.includes(perfil)) || (item.soAdminDoSistema && !adminDoSistema)) {
      separadorPendente = separadorPendente || !!item.separadorAntes;
      continue;
    }
    const visivel = item.filhos
      ? { ...item, filhos: menuDoPerfil(perfil, item.filhos, adminDoSistema) }
      : item;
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

/**
 * Barra inferior do celular (PROMPT-DESIGN §6; demanda 004, P-2): Início · Escala · Alertas · Viagens,
 * e "Mais" com o resto do menu. Cada item só aparece se o perfil vê a tela no menu lateral.
 */
export const BARRA_INFERIOR: readonly ItemDoMenu[] = [
  { rotulo: 'Início', icone: 'inicio', rota: '/inicio' },
  { rotulo: 'Escala', icone: 'operacao', rota: '/escala' },
  { rotulo: 'Alertas', icone: 'alertas', rota: '/alertas' },
  { rotulo: 'Viagens', icone: 'viagens', rota: '/viagens' },
];

function rotasDoMenu(menu: readonly ItemDoMenu[]): Set<string> {
  const rotas = new Set<string>();
  for (const item of menu) {
    if (item.rota) {
      rotas.add(item.rota);
    }
    for (const rota of rotasDoMenu(item.filhos ?? [])) {
      rotas.add(rota);
    }
  }
  return rotas;
}

/** Itens da barra inferior que o perfil vê (RN-4: o que ele não pode usar não aparece). */
export function barraDoPerfil(
  perfil: string,
  menu: readonly ItemDoMenu[] = MENU,
  adminDoSistema = false,
): ItemDoMenu[] {
  const rotas = rotasDoMenu(menuDoPerfil(perfil, menu, adminDoSistema));
  return BARRA_INFERIOR.filter((item) => item.rota && rotas.has(item.rota));
}

/** O que vai em "Mais": o menu do perfil sem as telas da barra; grupos vazios somem. */
export function maisDoPerfil(
  perfil: string,
  menu: readonly ItemDoMenu[] = MENU,
  adminDoSistema = false,
): ItemDoMenu[] {
  const naBarra = new Set(barraDoPerfil(perfil, menu, adminDoSistema).map((item) => item.rota));
  const resto: ItemDoMenu[] = [];
  for (const item of menuDoPerfil(perfil, menu, adminDoSistema)) {
    if (item.filhos) {
      const filhos = item.filhos.filter((f) => !f.rota || !naBarra.has(f.rota));
      if (filhos.length > 0) {
        resto.push({ ...item, filhos });
      }
    } else if (!item.rota || !naBarra.has(item.rota)) {
      resto.push(item);
    }
  }
  return resto;
}
