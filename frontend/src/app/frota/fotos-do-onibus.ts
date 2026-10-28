/** As posições da galeria da ficha (054 RN-1), na ordem do design (037b). */
export type PosicaoDaFoto = 'frente' | 'lateral' | 'interior';

export const POSICOES_DAS_FOTOS: readonly { posicao: PosicaoDaFoto; rotulo: string }[] = [
  { posicao: 'frente', rotulo: 'Frente' },
  { posicao: 'lateral', rotulo: 'Lateral' },
  { posicao: 'interior', rotulo: 'Interior' },
];

/** A foto atual de uma posição (054 RN-6): quem enviou e quando. */
export interface FotoDoOnibus {
  id: string;
  enviadaPor: string;
  /** Instante ISO. */
  enviadaEm: string;
}

/** As fotos atuais do ônibus; nula a posição sem foto. */
export type FotosDoOnibus = Record<PosicaoDaFoto, FotoDoOnibus | null>;

export const FOTO_RECUSADA = 'Envie uma foto (JPG ou PNG).';
export const FOTO_GRANDE = 'O arquivo passa de 10 MB. Envie um arquivo menor.';
export const LIMITE_DA_FOTO = 10 * 1024 * 1024;

/** O endereço da foto: o id da foto muda quando ela muda, e a troca aparece na hora (054 RN-8). */
export function enderecoDaFoto(onibus: string, foto: FotoDoOnibus): string {
  return `/api/onibus/${onibus}/fotos/${foto.id}`;
}

/** "Foto · Frente · ônibus 1005" (054 RN-6). */
export function tituloDaFoto(posicao: PosicaoDaFoto, prefixo: string): string {
  const rotulo = POSICOES_DAS_FOTOS.find((p) => p.posicao === posicao)!.rotulo;
  return `Foto · ${rotulo} · ônibus ${prefixo}`;
}

/**
 * A foto pelo conteúdo, e não só pela extensão (054 RN-3): JPG ou PNG, até 10 MB. Devolve a mensagem de erro, ou
 * nulo se a foto serve. O servidor confere de novo.
 */
export async function erroDaFoto(arquivo: File): Promise<string | null> {
  if (arquivo.size > LIMITE_DA_FOTO) {
    return FOTO_GRANDE;
  }
  if (arquivo.size === 0) {
    return FOTO_RECUSADA;
  }
  const inicio = new Uint8Array(await arquivo.slice(0, 8).arrayBuffer());
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.every((b, i) => inicio[i] === b)) {
    return null;
  }
  if (inicio[0] === 0xff && inicio[1] === 0xd8 && inicio[2] === 0xff) {
    return null;
  }
  return FOTO_RECUSADA;
}
