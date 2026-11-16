/** O nome do arquivo de `attachment; filename="ponto-2026-09.xlsx"`, ou null. */
export function nomeDoAnexo(cabecalho: string | null): string | null {
  const achado = cabecalho?.match(/filename="?([^";]+)"?/i);
  return achado ? achado[1] : null;
}

/** Salva o arquivo baixado com o nome dado, por um link temporário. */
export function salvarArquivo(conteudo: Blob, nome: string): void {
  if (typeof URL.createObjectURL !== 'function') {
    return;
  }
  const url = URL.createObjectURL(conteudo);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
