/**
 * Funcionalidades do plano do cliente (demanda 050e): a tela de cada endereço e a funcionalidade a que ela pertence.
 * Os códigos são os do servidor (`br.com.movia.empresas.Funcionalidade`). Serve para a tela "sem permissão" dizer
 * que a funcionalidade não faz parte do plano, quando é o caso (RN-14).
 */
const TELAS: readonly (readonly [string, string])[] = [
  ['/financeiro/medicoes', 'medicao'],
  ['/financeiro', 'financeiro'],
  ['/escala', 'escala'],
  ['/fadiga', 'fadiga'],
  ['/ocorrencias', 'ocorrencias'],
  ['/viagens', 'viagens'],
  ['/mapa', 'mapa'],
  ['/alertas', 'alertas_e_pendencias'],
  ['/pendencias', 'alertas_e_pendencias'],
  ['/onibus', 'onibus'],
  ['/manutencao', 'manutencao'],
  ['/operadores', 'operadores'],
  ['/motoristas', 'operadores'],
  ['/ponto', 'ponto'],
  ['/clientes', 'clientes_e_contratos'],
  ['/linhas', 'clientes_e_contratos'],
  ['/relatorios', 'relatorios'],
];

/** A funcionalidade da tela aberta (`/ponto/123?mes=` é Ponto); null fora delas (Início, Usuários, Plataforma). */
export function funcionalidadeDaTela(url: string): string | null {
  const caminho = url.split(/[?#]/)[0];
  const tela = TELAS.find(([r]) => caminho === r || caminho.startsWith(r + '/'));
  if (!tela) {
    return null;
  }
  // A Rentabilidade abre como seção do Financeiro (030c).
  return tela[1] === 'financeiro' && /[?&]ver=rentabilidade\b/.test(url) ? 'rentabilidade' : tela[1];
}

/** Os textos da tela de uma funcionalidade fora do plano do cliente (RN-14), os mesmos da API. */
export const FORA_DO_PLANO = {
  titulo: 'Esta funcionalidade não faz parte do plano do seu cliente.',
  ajuda: 'Fale com a equipe Movia para mudar de plano.',
} as const;
