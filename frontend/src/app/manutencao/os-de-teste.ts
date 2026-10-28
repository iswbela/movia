import { ItemDoPlano, OrdemDeServico, StatusDaOs } from './manutencao';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/**
 * As 9 OS e o plano preventivo no molde da massa (024 e 024b), como a API devolve: 06/10/2026, 06:40
 * é "agora". Só para testes.
 */
export function os(
  numero: string,
  veiculo: string,
  status: StatusDaOs,
  parcial: Partial<OrdemDeServico> = {},
): OrdemDeServico {
  return {
    id: numero.toLowerCase(),
    numero,
    veiculoId: `o${veiculo}`,
    veiculo,
    tipo: 'corretiva',
    status,
    origem: 'tráfego',
    descricao: `Descrição da ${numero}`,
    oficina: 'Própria',
    responsavel: 'Edson Pires',
    abertura: '2026-10-05T12:00:00Z',
    previsao: '2026-10-09T21:00:00Z',
    conclusao: null,
    impedeRodar: false,
    retrabalho: false,
    observacao: null,
    motivoCancelamento: null,
    deixaNaOficina: false,
    paradoHoras: null,
    custoPecas: null,
    custoMaoObra: null,
    kmConclusao: null,
    reabertaEm: null,
    kmAtual: 500000,
    versao: 0,
    itensDoPlano: null,
    oficinaTipo: 'propria',
    oficinaNome: null,
    ...parcial,
  };
}

export function item(
  veiculo: string,
  nome: string,
  parcial: Partial<ItemDoPlano> = {},
): ItemDoPlano {
  return {
    id: `${veiculo}:${nome}`,
    veiculoId: `o${veiculo}`,
    veiculo,
    item: nome,
    intervaloKm: 20000,
    intervaloDias: null,
    ultimoKm: 100000,
    ultimaData: null,
    proximoKm: 120000,
    proximaData: null,
    faltamKm: 10000,
    faltamDias: null,
    situacao: 'em_dia',
    medida: 'km',
    progresso: 50,
    osAberta: null,
    ...parcial,
  };
}

export const OS_0241 = os('OS-0241', '1009', 'em_diagnostico', {
  origem: 'ocorrência OC-0405 (quebra em viagem)',
  abertura: '2026-10-06T08:40:00Z',
  previsao: '2026-10-07T15:00:00Z',
  impedeRodar: true,
  deixaNaOficina: true,
  paradoHoras: 1,
});
export const OS_0230 = os('OS-0230', '1012', 'cancelada', {
  tipo: 'preventiva',
  previsao: null,
  motivoCancelamento: 'Duplicada (feita junto com a OS-0228).',
});
export const OS_0231 = os('OS-0231', '1008', 'concluida', {
  retrabalho: true,
  impedeRodar: true,
  conclusao: '2026-09-30T19:00:00Z',
  custoPecas: 950,
  custoMaoObra: 600,
});
export const OS_0240 = os('OS-0240', '1005', 'aberta', { tipo: 'preventiva', kmAtual: 501869 });
export const OS_0238 = os('OS-0238', '1015', 'em_execucao', {
  tipo: 'preventiva',
  impedeRodar: true,
  deixaNaOficina: true,
  paradoHoras: 22,
  custoPecas: 1840,
  kmAtual: 333629,
});
export const OS_0235 = os('OS-0235', '1006', 'concluida', {
  conclusao: '2026-10-04T13:30:00Z',
  custoPecas: 680,
  custoMaoObra: 120,
  kmAtual: 689096,
});
export const KANBAN: OrdemDeServico[] = [
  OS_0241,
  os('OS-0239', '1017', 'aberta', {
    oficina: 'Terceirizada — Refrigeração Frio Bom (fictícia)',
    oficinaTipo: 'terceirizada',
    oficinaNome: 'Refrigeração Frio Bom (fictícia)',
  }),
  OS_0240,
  OS_0238,
  os('OS-0236', '1008', 'aguardando_peca', { custoPecas: 1290 }),
  OS_0235,
  os('OS-0233', '1003', 'concluida', { custoPecas: 4600, custoMaoObra: 150 }),
  OS_0231,
  OS_0230,
];

/** Os itens do plano ligados à OS-0238 (024b RN-18). */
export const ITENS_DA_0238: ItemDoPlano[] = [
  item('1015', 'Revisão de freios', {
    intervaloKm: 30000,
    ultimoKm: 303479,
    proximoKm: 333479,
    faltamKm: -150,
    situacao: 'vencida',
    progresso: 100,
  }),
  item('1015', 'Lubrificação geral', { intervaloKm: 10000, faltamKm: 6000, progresso: 40 }),
];

export const ITENS = [
  'Alinhamento e balanceamento',
  'Lubrificação geral',
  'Revisão de freios',
  'Revisão do ar-condicionado',
  'Troca de óleo do motor e filtros',
];
export const PLANO: ItemDoPlano[] = [
  item('1003', 'Alinhamento e balanceamento', {
    faltamKm: -1200,
    situacao: 'vencida',
    progresso: 100,
  }),
  item('1015', 'Revisão de freios', { faltamKm: -150, situacao: 'vencida', progresso: 100 }),
  item('1005', 'Troca de óleo do motor e filtros', {
    faltamKm: 420,
    situacao: 'proxima',
    progresso: 97,
    osAberta: { id: 'os-0240', numero: 'OS-0240' },
  }),
  ...Array.from({ length: 85 }, (_, i) => item(String(1001 + (i % 18)), `${ITENS[i % 5]} ${i}`)),
];

export function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

export const SEM_HISTORICO = { itens: [], pagina: 0, total: 0, temMais: false };
