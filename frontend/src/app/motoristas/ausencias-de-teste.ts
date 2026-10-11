import { Ausencia } from './ausencia';

/** As ausências da massa (015a, RN-7) e a folga do CA-2 da 034, como a API devolve. Só para testes. */
export const FERIAS_DO_RAFAEL: Ausencia = {
  id: 'a-rafael',
  tipo: 'ferias',
  rotulo: 'Férias',
  inicio: '2026-09-21',
  fim: '2026-10-20',
  dias: 30,
  observacao: 'Férias de 21/09 a 20/10/2026',
  situacao: 'EM_CURSO',
  registradaPor: 'Sistema',
  registradaEm: '2026-09-21',
  cancelamento: null,
  versao: 0,
};

export const FOLGA_DO_THIAGO: Ausencia = {
  id: 'a-thiago',
  tipo: 'folga',
  rotulo: 'Folga',
  inicio: '2026-10-06',
  fim: '2026-10-06',
  dias: 1,
  observacao: null,
  situacao: 'EM_CURSO',
  registradaPor: 'Júlio Ramos',
  registradaEm: '2026-10-06',
  cancelamento: null,
  versao: 0,
};

export const FOLGA_CANCELADA: Ausencia = {
  ...FOLGA_DO_THIAGO,
  id: 'a-cancelada',
  situacao: 'CANCELADA',
  cancelamento: { por: 'Júlio Ramos', em: '2026-10-06', motivo: 'Trocou com Luiz Batista' },
  versao: 1,
};

export const FOLGA_ENCERRADA: Ausencia = {
  ...FOLGA_DO_THIAGO,
  id: 'a-encerrada',
  inicio: '2026-10-01',
  fim: '2026-10-01',
  situacao: 'ENCERRADA',
};
