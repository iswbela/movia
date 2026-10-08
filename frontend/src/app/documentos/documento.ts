import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type SituacaoDoDocumento = 'VENCIDO' | 'CRITICO' | 'ATENCAO' | 'EM_DIA' | 'SEM_DATA';

/** Uma linha da aba Documentos: um tipo ativo do dono e o documento atual, se houver (011a). */
export interface LinhaDeDocumento {
  tipoId: string;
  tipo: string;
  obrigatorio: boolean;
  /** Abrir o arquivo grava uma leitura de dado sensível; o nome do arquivo não vem. */
  aberturaRegistrada: boolean;
  documentoId: string | null;
  /** aaaa-mm-dd, ou null quando "sem data". */
  validade: string | null;
  situacao: SituacaoDoDocumento;
  diasParaVencer: number | null;
  temArquivo: boolean;
  arquivoNome: string | null;
}

/** Calculada na leitura, nunca editada (RN-9 e RN-10 da 011a). */
export interface SituacaoDocumental {
  /** Algum documento obrigatório vencido: "Parado (documento)". */
  indisponivel: boolean;
  /** Obrigatórios vencidos, do mais antigo para o mais novo. */
  vencidos: { tipo: string; validade: string }[];
  /** Obrigatórios sem documento, na ordem do catálogo. */
  semData: string[];
}

export interface AbaDeDocumentos {
  linhas: LinhaDeDocumento[];
  situacao: SituacaoDocumental;
}

export interface DocumentoRegistrado {
  linha: LinhaDeDocumento;
  renovacao: boolean;
  situacao: SituacaoDocumental;
}

export const SITUACAO_VAZIA: SituacaoDocumental = {
  indisponivel: false,
  vencidos: [],
  semData: [],
};

/** Documentos do ônibus (GET, POST multipart e o arquivo), sob /api/onibus/{id}/documentos. */
@Injectable({ providedIn: 'root' })
export class DocumentosDoOnibusService {
  private readonly http = inject(HttpClient);

  listar(onibusId: string): Observable<AbaDeDocumentos> {
    return this.http.get<AbaDeDocumentos>(`/api/onibus/${onibusId}/documentos`);
  }

  /** Informa (sem documento atual) ou renova; o arquivo é opcional. */
  registrar(
    onibusId: string,
    linha: LinhaDeDocumento,
    validade: string,
    arquivo: File | null,
  ): Observable<DocumentoRegistrado> {
    const corpo = new FormData();
    corpo.set('tipoId', linha.tipoId);
    if (linha.documentoId) {
      corpo.set('documentoAtual', linha.documentoId);
    }
    corpo.set('validade', validade);
    if (arquivo) {
      corpo.set('arquivo', arquivo, arquivo.name);
    }
    return this.http.post<DocumentoRegistrado>(`/api/onibus/${onibusId}/documentos`, corpo);
  }

  urlDoArquivo(onibusId: string, documentoId: string): string {
    return `/api/onibus/${onibusId}/documentos/${documentoId}/arquivo`;
  }

  /** Arquivo protegido: busca o conteúdo (a leitura fica registrada) para abrir numa aba nova. */
  baixar(onibusId: string, documentoId: string): Observable<Blob> {
    return this.http.get(this.urlDoArquivo(onibusId, documentoId), { responseType: 'blob' });
  }
}

/** "2026-09-30" vira "30/09/2026". */
export function dataBr(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** "2026-09-30" vira "30/09". */
export function diaMesBr(iso: string): string {
  return dataBr(iso).slice(0, 5);
}

/**
 * Nome do tipo no meio da frase: minúsculo, menos siglas ("CRLV", "Seguro APP/RC" vira
 * "seguro APP/RC"). Sem concordância de gênero nos textos, porque o tipo é configurável.
 */
export function naFrase(tipo: string): string {
  const primeira = tipo.split(' ')[0];
  if (primeira.length > 1 && primeira === primeira.toUpperCase()) {
    return tipo;
  }
  return tipo.charAt(0).toLowerCase() + tipo.slice(1);
}

/** "a, b e c". */
export function emLista(itens: string[]): string {
  if (itens.length <= 1) {
    return itens.join('');
  }
  return `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

/** Texto do chip de situação de cada linha (RN-8 da 011a). */
export function textoDaSituacao(linha: LinhaDeDocumento): string {
  const dias = linha.diasParaVencer ?? 0;
  switch (linha.situacao) {
    case 'VENCIDO':
      return `vencido há ${-dias} ${-dias === 1 ? 'dia' : 'dias'}`;
    case 'CRITICO':
    case 'ATENCAO':
      if (dias === 0) {
        return 'vence hoje';
      }
      return dias === 1 ? 'vence amanhã' : `vence em ${dias} dias`;
    case 'EM_DIA':
      return 'em dia';
    case 'SEM_DATA':
      return 'sem data — completar';
  }
}

export const ICONE_DA_SITUACAO: Record<SituacaoDoDocumento, string> = {
  VENCIDO: '×',
  CRITICO: '!',
  ATENCAO: '!',
  EM_DIA: '✓',
  SEM_DATA: '○',
};

/** Quantos documentos não estão em dia, para o selo da aba (RN-13). */
export function pendentes(linhas: LinhaDeDocumento[]): { quantidade: number; vencido: boolean } {
  const fora = linhas.filter((l) => l.situacao !== 'EM_DIA');
  return { quantidade: fora.length, vencido: fora.some((l) => l.situacao === 'VENCIDO') };
}

/** Quadro de situação da ficha de um ônibus na frota (RN-11). */
export function quadroDoOnibus(s: SituacaoDocumental): {
  tom: 'parado' | 'aviso' | 'neutro';
  texto: string;
} {
  if (s.indisponivel) {
    const vencidos = s.vencidos.map((v) => `${naFrase(v.tipo)} (venceu em ${dataBr(v.validade)})`);
    return {
      tom: 'parado',
      texto: `Parado por documento vencido: ${emLista(vencidos)}. Não pode entrar na escala.`,
    };
  }
  if (s.semData.length > 0) {
    return {
      tom: 'aviso',
      texto: `Na frota. Falta informar a validade de: ${emLista(s.semData.map(naFrase))}.`,
    };
  }
  return {
    tom: 'neutro',
    texto:
      'Na frota, com os documentos obrigatórios em dia. Viagem e oficina vão aparecer aqui quando a escala e a manutenção estiverem no sistema.',
  };
}

/** Nota da linha da lista de um ônibus parado: "licença de fretamento venceu em 30/09" (RN-12). */
export function notaDoParado(s: SituacaoDocumental): string {
  if (!s.indisponivel || s.vencidos.length === 0) {
    return '';
  }
  const primeiro = s.vencidos[0];
  const resto = s.vencidos.length - 1;
  return `${naFrase(primeiro.tipo)} venceu em ${diaMesBr(primeiro.validade)}${resto > 0 ? ` e mais ${resto}` : ''}`;
}
