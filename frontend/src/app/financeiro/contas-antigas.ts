import { Params } from '@angular/router';

/**
 * 030b, RN-13: o endereço da tela antiga de Contas (027) no Financeiro. `aba` vira a aba; `situacao` vira o
 * Status, sempre com o período Este ano; `categoria` vira o filtro de categoria.
 */
export function deContasParaFinanceiro(q: Params): Params {
  const destino: Params = {};
  if (q['aba'] === 'receber' || q['aba'] === 'pagar') destino['aba'] = q['aba'];
  const status = (
    { em_atraso: 'vencida', a_vencer: 'aberta', quitada: 'quitada' } as Record<string, string>
  )[q['situacao']];
  if (status) {
    destino['periodo'] = 'ano';
    destino['status'] = status;
  }
  if (typeof q['categoria'] === 'string' && q['categoria']) destino['categoria'] = q['categoria'];
  return destino;
}
