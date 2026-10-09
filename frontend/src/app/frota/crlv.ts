/**
 * RENAVAM e chassi do ônibus (011c, RN-2): as mesmas regras e mensagens do servidor, que confere
 * tudo de novo. Repetidos só aparecem depois de salvar, porque a tela não conhece os números completos.
 */
export const RENAVAM_INVALIDO = 'RENAVAM inválido. Confira os números.';
export const CHASSI_INVALIDO = 'O chassi tem 17 letras e números, sem I, O e Q.';

const PESOS = [3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

/** Só os dígitos, com zeros à esquerda até 11, ou null se não for um RENAVAM válido. */
export function renavamNormalizado(digitado: string): string | null {
  const limpo = digitado.replace(/[\s.-]/g, '');
  if (!/^\d{9,11}$/.test(limpo)) {
    return null;
  }
  const onze = limpo.padStart(11, '0');
  if (/^(\d)\1{10}$/.test(onze)) {
    return null;
  }
  const soma = PESOS.reduce((t, p, i) => t + Number(onze[i]) * p, 0);
  const resto = (soma * 10) % 11;
  return Number(onze[10]) === (resto === 10 ? 0 : resto) ? onze : null;
}

/** Maiúsculas, sem espaços, ou null se não tiver 17 letras e números sem I, O e Q. */
export function chassiNormalizado(digitado: string): string | null {
  const limpo = digitado.replace(/\s/g, '').toUpperCase();
  return /^[A-HJ-NPR-Z0-9]{17}$/.test(limpo) ? limpo : null;
}
