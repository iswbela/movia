import { Permissao, tem } from '../nucleo/permissoes';

/** Ícones do menu lateral (design Cadastros-Onibus; os de Ônibus a Usuários, do Ficha-nova, 042). */
export type Icone =
  | 'inicio'
  | 'operacao'
  | 'viagens'
  | 'mapa'
  | 'alertas'
  | 'onibus'
  | 'manutencao'
  | 'motoristas'
  | 'ponto'
  | 'clientes'
  | 'financeiro'
  | 'relatorios'
  | 'usuarios'
  | 'configuracoes'
  | 'plataforma';

export interface ItemDoMenu {
  rotulo: string;
  icone?: Icone;
  /** Rota da tela. Sem rota, o item aparece indisponível ("Em breve"). */
  rota?: string;
  /** Outros começos de endereço que também marcam o item (042 RN-2: `/linhas` marca Clientes e linhas). */
  tambemEm?: readonly string[];
  /** A permissão que libera o item (050a). Sem permissão, toda a gestão vê (o Início). */
  permissao?: Permissao;
  /** Com esta permissão, o item some: outro item já leva à tela (050e, RN-15: Medições some com o Financeiro). */
  someCom?: Permissao;
  /** Só o perfil Administrador e o admin do sistema veem o item: Usuários e Configurações (050a, RN-3). */
  soAdministrador?: boolean;
  /** Só quem tem a marca de admin do sistema vê o item, em qualquer empresa (046). */
  soAdminDoSistema?: boolean;
  filhos?: readonly ItemDoMenu[];
  /** Linha separadora antes do item. */
  separadorAntes?: boolean;
}

/**
 * Itens do menu lateral, na ordem do design (RN-1 da demanda 004). Cada demanda de módulo
 * preenche a rota do seu item e a permissão que o libera (050a).
 */
export const MENU: readonly ItemDoMenu[] = [
  { rotulo: 'Início', icone: 'inicio', rota: '/inicio' },
  // Grupo da Operação (PROMPT-DESIGN §2): Escala do dia (015a) e Ocorrências (023).
  {
    rotulo: 'Operação',
    icone: 'operacao',
    filhos: [
      // Manutenção, motorista e cliente não abrem a Escala (015a, RN-8).
      { rotulo: 'Escala do dia', rota: '/escala', permissao: 'acessar_escala' },
      // Fadiga (045): os perfis da Escala.
      { rotulo: 'Fadiga', rota: '/fadiga', permissao: 'acessar_fadiga' },
      { rotulo: 'Ocorrências', rota: '/ocorrencias', permissao: 'acessar_ocorrencias' },
    ],
  },
  // Manutenção não vê viagens (PROMPT-DESIGN §3; demanda 018a, RN-6).
  { rotulo: 'Viagens', icone: 'viagens', rota: '/viagens', permissao: 'acessar_viagens' },
  // Manutenção não vê o Mapa: as linhas são dados de contrato (025, RN-5).
  { rotulo: 'Mapa', icone: 'mapa', rota: '/mapa', permissao: 'acessar_mapa' },
  { rotulo: 'Alertas', icone: 'alertas', rota: '/alertas', permissao: 'acessar_alertas' },
  // 042 (RN-1): sem o grupo "Cadastros"; Ônibus, Manutenção, Motoristas e Clientes e linhas no primeiro
  // nível, com endereços próprios (os antigos /cadastros/... redirecionam, RN-4 e RN-5).
  { rotulo: 'Ônibus', icone: 'onibus', rota: '/onibus', permissao: 'acessar_onibus' },
  { rotulo: 'Manutenção', icone: 'manutencao', rota: '/manutencao', permissao: 'acessar_manutencao' },
  // Manutenção não vê motoristas (PROMPT-DESIGN §3; demanda 013a, RN-11). Operadores (051a, RN-1): o mesmo
  // cadastro, com motoristas, mecânicos e outros cargos; mesmo ícone e posição.
  {
    rotulo: 'Operadores',
    icone: 'motoristas',
    rota: '/operadores',
    permissao: 'acessar_operadores',
  },
  // Ponto dos motoristas (047a, RN-8): logo abaixo de Operadores; o tráfego e a manutenção não veem.
  {
    rotulo: 'Ponto',
    icone: 'ponto',
    rota: '/ponto',
    permissao: 'acessar_ponto',
  },
  // Manutenção não vê contratos (PROMPT-DESIGN §3; demanda 014a, RN-3). As linhas marcam o item (RN-2).
  {
    rotulo: 'Clientes e linhas',
    icone: 'clientes',
    rota: '/clientes',
    tambemEm: ['/linhas'],
    permissao: 'acessar_clientes',
  },
  // Financeiro numa tela só, sem submenu (030a, RN-1). Medições, Contas e Rentabilidade saem do menu e
  // continuam abertas por links; com elas abertas, o item fica marcado (mesmo começo de rota).
  {
    rotulo: 'Financeiro',
    icone: 'financeiro',
    rota: '/financeiro',
    permissao: 'acessar_financeiro',
  },
  // Plano com medição e sem Financeiro (050e, RN-15): as medições ganham o item próprio, com o ícone do Financeiro.
  {
    rotulo: 'Medições',
    icone: 'financeiro',
    rota: '/financeiro/medicoes',
    permissao: 'acessar_medicoes',
    someCom: 'acessar_financeiro',
  },
  // Relatório do mês por cliente (029): operação, sem valores; a manutenção não vê (RN-4).
  {
    rotulo: 'Relatórios',
    icone: 'relatorios',
    rota: '/relatorios',
    permissao: 'acessar_relatorios',
    separadorAntes: true,
  },
  // Só os administradores (008, RN-1; 042, RN-1: depois do separador, com Relatórios e Configurações).
  { rotulo: 'Usuários', icone: 'usuarios', rota: '/usuarios', soAdministrador: true },
  // Só os administradores (035, RN-1): prazos dos documentos e da preventiva. Os dados da empresa foram para o
  // cadastro do cliente (046).
  {
    rotulo: 'Configurações',
    icone: 'configuracoes',
    rota: '/configuracoes',
    soAdministrador: true,
  },
  // Só o admin Movia (046): os clientes do Movia e os perfis. Os admins Movia ficam em Usuários (050c, RN-9).
  {
    rotulo: 'Plataforma',
    icone: 'plataforma',
    soAdminDoSistema: true,
    separadorAntes: true,
    filhos: [
      { rotulo: 'Clientes', rota: '/plataforma/clientes' },
      // Perfis e permissões do conjunto padrão (050b, RN-1): depois de Clientes.
      { rotulo: 'Perfis', rota: '/plataforma/perfis' },
      // Planos e funcionalidades (050e, RN-3): depois de Perfis.
      { rotulo: 'Planos', rota: '/plataforma/planos' },
    ],
  },
];

/** O que decide o menu (050a): as permissões da sessão, se é Administrador e se é admin do sistema. */
export interface AcessoDoMenu {
  permissoes: readonly string[];
  administrador?: boolean;
  adminDoSistema?: boolean;
}

function ve(item: ItemDoMenu, acesso: AcessoDoMenu): boolean {
  if (item.soAdminDoSistema && !acesso.adminDoSistema) {
    return false;
  }
  if (item.soAdministrador && !acesso.administrador) {
    return false;
  }
  if (item.someCom && tem(acesso.permissoes, item.someCom)) {
    return false;
  }
  return !item.permissao || tem(acesso.permissoes, item.permissao);
}

/**
 * Itens que a sessão pode ver: o que ela não pode usar não aparece (RN-4; 050a, pela permissão). Se o item
 * escondido tinha o separador antes dele, o separador passa para o próximo item visível (ex.: Relatórios para a
 * manutenção). Um grupo sem nenhum item visível some.
 */
export function menuDoAcesso(acesso: AcessoDoMenu, menu: readonly ItemDoMenu[] = MENU): ItemDoMenu[] {
  const visiveis: ItemDoMenu[] = [];
  let separadorPendente = false;
  for (const item of menu) {
    const filhos = item.filhos ? menuDoAcesso(acesso, item.filhos) : null;
    if (!ve(item, acesso) || (filhos && filhos.length === 0)) {
      separadorPendente = separadorPendente || !!item.separadorAntes;
      continue;
    }
    const visivel = filhos ? { ...item, filhos } : item;
    visiveis.push(separadorPendente ? { ...visivel, separadorAntes: true } : visivel);
    separadorPendente = false;
  }
  return visiveis;
}

/**
 * O endereço aberto está na tela do item (042 RN-2): `/onibus` e `/onibus/...` marcam Ônibus; `/linhas`
 * marca Clientes e linhas. Compara por trecho inteiro, sem os parâmetros (`/onibus?aba=` também conta).
 */
export function itemAtual(item: ItemDoMenu, url: string): boolean {
  const caminho = url.split(/[?#]/)[0];
  return [item.rota, ...(item.tambemEm ?? [])].some(
    (r) => !!r && (caminho === r || caminho.startsWith(r + '/')),
  );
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
 * e "Mais" com o resto do menu. Cada item só aparece se a sessão vê a tela no menu lateral.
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

/** Itens da barra inferior que a sessão vê (RN-4: o que ela não pode usar não aparece). */
export function barraDoAcesso(acesso: AcessoDoMenu, menu: readonly ItemDoMenu[] = MENU): ItemDoMenu[] {
  const rotas = rotasDoMenu(menuDoAcesso(acesso, menu));
  return BARRA_INFERIOR.filter((item) => item.rota && rotas.has(item.rota));
}

/** O que vai em "Mais": o menu da sessão sem as telas da barra; grupos vazios somem. */
export function maisDoAcesso(acesso: AcessoDoMenu, menu: readonly ItemDoMenu[] = MENU): ItemDoMenu[] {
  const naBarra = new Set(barraDoAcesso(acesso, menu).map((item) => item.rota));
  const resto: ItemDoMenu[] = [];
  for (const item of menuDoAcesso(acesso, menu)) {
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
