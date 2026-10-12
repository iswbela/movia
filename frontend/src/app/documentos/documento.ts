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
  /** Versão do documento atual, para o painel saber se outra pessoa o mudou (011c). */
  versao?: number | null;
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

/**
 * Quem tem os documentos (ônibus na 011a, motorista na 011b) e os textos que mudam com ele. A aba,
 * o modal e os avisos são os mesmos para os dois.
 */
export interface DonoDosDocumentos {
  /** Base da API do dono, ex.: "/api/onibus/<id>". */
  api: string;
  /** Depois do nome do tipo no subtítulo do modal: "do 1011", "de Rogério Campos". */
  doDono: string;
  /** Informar com data já passada num tipo obrigatório. */
  avisoDeDataPassada: string;
  /** Depois de salvar, quando o dono deixou de estar indisponível. */
  liberado: string;
  /** Depois de salvar, quando o dono passou a estar indisponível. */
  bloqueado: string;
  /** Nota abaixo da tabela. */
  nota: string;
  /** Empresa sem tipos ativos para esse dono. */
  semTipos: string;
}

/** Textos do ônibus (011a, RN-14, RN-16, RN-20 e RN-22). */
export function donoOnibus(id: string, prefixo: string): DonoDosDocumentos {
  return {
    api: `/api/onibus/${id}`,
    doDono: `do ${prefixo}`,
    avisoDeDataPassada: `Essa validade já passou: o ${prefixo} vai ficar parado por documento.`,
    liberado: `O ${prefixo} não está mais parado por documento.`,
    bloqueado: `O ${prefixo} está parado por documento.`,
    nota: 'Anexar o documento renovado atualiza a validade. Documento obrigatório vencido tira o ônibus da escala.',
    semTipos: 'Nenhum tipo de documento configurado para ônibus nesta empresa.',
  };
}

/** Textos do motorista, sem concordância de gênero (011b, RN-5 e RN-6). */
export function donoMotorista(id: string, nome: string): DonoDosDocumentos {
  return {
    api: `/api/motoristas/${id}`,
    doDono: `de ${nome}`,
    avisoDeDataPassada: `Essa validade já passou: o cadastro de ${nome} vai ficar como “Não pode dirigir”.`,
    liberado: `${nome} pode dirigir.`,
    bloqueado: `O cadastro de ${nome} está como “Não pode dirigir”.`,
    nota: 'Anexar o documento renovado atualiza a validade. Documento obrigatório vencido tira o motorista da escala.',
    semTipos: 'Nenhum tipo de documento configurado para motoristas nesta empresa.',
  };
}

/** Documentos de um dono (GET, POST multipart e o arquivo), sob `<api do dono>/documentos`. */
@Injectable({ providedIn: 'root' })
export class DocumentosService {
  private readonly http = inject(HttpClient);

  listar(dono: DonoDosDocumentos): Observable<AbaDeDocumentos> {
    return this.http.get<AbaDeDocumentos>(`${dono.api}/documentos`);
  }

  /** Informa (sem documento atual) ou renova; o arquivo é opcional. */
  registrar(
    dono: DonoDosDocumentos,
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
    return this.http.post<DocumentoRegistrado>(`${dono.api}/documentos`, corpo);
  }

  urlDoArquivo(dono: DonoDosDocumentos, documentoId: string): string {
    return `${dono.api}/documentos/${documentoId}/arquivo`;
  }

  /** Busca o conteúdo pela API, com a sessão (no tipo protegido, a leitura fica registrada). */
  baixar(dono: DonoDosDocumentos, documentoId: string): Observable<Blob> {
    return this.http.get(this.urlDoArquivo(dono, documentoId), { responseType: 'blob' });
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

/**
 * Quadro de situação da ficha de um ônibus na frota (RN-11 da 011a). Com {@link oficina} (o texto
 * "Na oficina pela OS-…" da 024, RN-3), o ônibus não pode entrar na escala; parado por documento e
 * na oficina, o quadro cita os dois.
 */
export function quadroDoOnibus(
  s: SituacaoDocumental,
  oficina: string | null = null,
): {
  tom: 'parado' | 'aviso' | 'neutro';
  texto: string;
} {
  if (s.indisponivel) {
    const vencidos = s.vencidos.map((v) => `${naFrase(v.tipo)} (venceu em ${dataBr(v.validade)})`);
    return {
      tom: 'parado',
      texto: `Parado por documento vencido: ${emLista(vencidos)}.${oficina ? ' ' + oficina : ''} Não pode entrar na escala.`,
    };
  }
  if (oficina) {
    return { tom: 'parado', texto: `${oficina} Não pode entrar na escala.` };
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
      'Na frota, com os documentos obrigatórios em dia e fora da oficina.',
  };
}

/** Quadro de estado da ficha de um motorista ativo (011b, RN-3). */
export function quadroDoMotorista(s: SituacaoDocumental): {
  tom: 'parado' | 'aviso' | 'neutro';
  texto: string;
} {
  if (s.indisponivel) {
    const vencidos = s.vencidos.map((v) => `${naFrase(v.tipo)} (venceu em ${dataBr(v.validade)})`);
    return {
      tom: 'parado',
      texto: `Não pode dirigir por documento vencido: ${emLista(vencidos)}.`,
    };
  }
  if (s.semData.length > 0) {
    return {
      tom: 'aviso',
      texto: `Pode dirigir, mas falta informar a validade de: ${emLista(s.semData.map(naFrase))}.`,
    };
  }
  return { tom: 'neutro', texto: 'Pode dirigir: documentos obrigatórios em dia.' };
}

/**
 * Linhas de uma entrada de documento no histórico do dono (011a, 011b e 011c, RN-14): validade
 * informada, renovada ou corrigida no painel, e arquivo anexado ou substituído. O nome do arquivo
 * nunca aparece.
 */
export function linhasDoDocumento(
  tipo: string,
  alteracoes: { campo: string; antes: string | null; depois: string | null }[],
  detalhe?: Record<string, string> | null,
): string[] {
  const linhas: string[] = [];
  const validade = alteracoes.find((a) => a.campo === 'validade');
  if (validade?.depois) {
    if (!validade.antes) {
      linhas.push(`${tipo} — validade informada: ${dataBr(validade.depois)}`);
    } else if (detalhe?.['acao'] === 'correcao') {
      linhas.push(`${tipo} — validade: ${dataBr(validade.antes)} → ${dataBr(validade.depois)}`);
    } else {
      linhas.push(`${tipo} — renovação: validade ${dataBr(validade.antes)} → ${dataBr(validade.depois)}`);
    }
  }
  if (alteracoes.some((a) => a.campo === 'arquivo')) {
    linhas.push(`${tipo} — arquivo ${detalhe?.['arquivo'] === 'substituido' ? 'substituído' : 'anexado'}`);
  }
  return linhas;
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

/**
 * Nota da lista de ônibus parado (037a, RN-3): o vencido mais antigo, "licença de fretamento venceu
 * há 6 dias", e " e mais N" com mais de um. "venceu", e não "vencida", porque o nome do tipo é
 * configurável e não tem gênero fixo.
 * @param hoje "2026-10-06", em São Paulo
 */
export function notaDoParadoHaDias(s: SituacaoDocumental, hoje: string): string {
  if (!s.indisponivel || s.vencidos.length === 0) {
    return '';
  }
  const primeiro = s.vencidos[0];
  const dias = Math.round((Date.parse(hoje) - Date.parse(primeiro.validade)) / 86_400_000);
  const resto = s.vencidos.length - 1;
  return `${naFrase(primeiro.tipo)} venceu há ${dias} ${dias === 1 ? 'dia' : 'dias'}${resto > 0 ? ` e mais ${resto}` : ''}`;
}
