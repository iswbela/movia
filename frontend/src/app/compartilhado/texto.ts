/** Minúsculas e sem acentos, para buscas: "Ipê" e "ipe" ficam iguais. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
