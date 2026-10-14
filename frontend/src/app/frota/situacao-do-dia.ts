import { textoDoFaltam } from '../manutencao/manutencao';
import { ProximaPreventiva, ProximoVencimento, SituacaoDoDia } from './onibus';

/**
 * O que a lista (037a) e a ficha do ônibus (037b) mostram igual: o chip da situação do dia, o próximo
 * vencimento e a próxima preventiva.
 */

/** Chip, ícone e ordem de cada situação do dia (037a, RN-2 e RN-15). */
export const SITUACOES_DO_DIA: Record<SituacaoDoDia, { rotulo: string; icone: string; ordem: number }> = {
  parado: { rotulo: 'Parado (documento)', icone: '■', ordem: 0 },
  oficina: { rotulo: 'Na oficina', icone: '◔', ordem: 1 },
  viagem: { rotulo: 'Em viagem', icone: '▶', ordem: 2 },
  pronto: { rotulo: 'Pronto para rodar', icone: '✓', ordem: 3 },
  desativado: { rotulo: 'Desativado', icone: '–', ordem: 4 },
};

/** Um texto de duas linhas: o rótulo em cinza e o valor com a cor da situação. */
export interface Celula {
  rotulo: string;
  texto: string;
  tom: 'vencido' | 'alerta' | 'normal' | 'vazio';
}

/** "Próximo vencimento" (037a, RN-13). */
export function celulaDoVencimento(v: ProximoVencimento | null | undefined): Celula {
  if (!v) {
    return { rotulo: '', texto: '—', tom: 'vazio' };
  }
  switch (v.situacao) {
    case 'SEM_DATA':
      return { rotulo: v.tipo, texto: 'sem data — completar', tom: 'alerta' };
    case 'VENCIDO':
      return { rotulo: v.tipo, texto: `venceu ${diaMes(v.validade!)}`, tom: 'vencido' };
    case 'CRITICO':
    case 'ATENCAO':
      return {
        rotulo: v.tipo,
        texto:
          v.dias === 0
            ? 'vence hoje'
            : `vence ${diaMes(v.validade!)} · em ${v.dias} ${v.dias === 1 ? 'dia' : 'dias'}`,
        tom: 'alerta',
      };
    default:
      return { rotulo: v.tipo, texto: diaMesAno(v.validade!), tom: 'normal' };
  }
}

/** "Próxima preventiva" sem o "Próxima ·" (037a, RN-14); "—" no desativado ou sem plano. */
export function celulaDaPreventiva(p: ProximaPreventiva | null | undefined, ativo: boolean): Celula {
  if (!p || !ativo) {
    return { rotulo: '', texto: '—', tom: 'vazio' };
  }
  return {
    rotulo: p.item,
    texto: textoDoFaltam(p),
    tom: p.situacao === 'vencida' ? 'vencido' : p.situacao === 'proxima' ? 'alerta' : 'normal',
  };
}

/** "2026-10-15" vira "15/10". */
export function diaMes(iso: string): string {
  const [, mes, dia] = iso.split('-');
  return `${dia}/${mes}`;
}

/** "2027-04-01" vira "01/04/27". */
function diaMesAno(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano.slice(2)}`;
}
