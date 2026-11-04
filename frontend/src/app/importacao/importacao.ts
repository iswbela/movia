import { HttpClient, HttpResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

/**
 * Importar planilha (demanda 012): os tipos da API `/api/importacoes/{oQue}` e as chamadas. O arquivo
 * vai em cada chamada e não fica guardado (RN-7). Genérico: a 012b (motoristas) usa o mesmo modal
 * com os textos dela.
 */

export interface CampoDoSistema {
  chave: string;
  rotulo: string;
  grupo: string;
  obrigatorio: boolean;
}

export interface OpcaoDoPadrao {
  valor: string;
  rotulo: string;
}

export interface Padrao {
  campo: string;
  rotulo: string;
  opcoes: OpcaoDoPadrao[];
  valor: string;
}

export interface ColunaDaPlanilha {
  indice: number;
  titulo: string;
  exemplos: string[];
  sugestao: string | null;
}

export interface Leitura {
  arquivo: string;
  abas: string[];
  aba: string | null;
  linhas: number;
  colunas: ColunaDaPlanilha[];
  campos: CampoDoSistema[];
  padroes: Padrao[];
}

export type SituacaoDaLinha = 'NOVO' | 'JA_CADASTRADO' | 'COM_ERRO';

export interface LinhaConferida {
  linha: number;
  identificacao: string[];
  situacao: SituacaoDaLinha;
  mensagens: string[];
  marcas: string[];
}

export interface Conferencia {
  arquivo: string;
  aba: string | null;
  linhasLidas: number;
  novos: number;
  jaCadastrados: number;
  comErro: number;
  marcas: Record<string, number>;
  identificacao: string[];
  linhas: LinhaConferida[];
  assinatura: string;
}

export interface Ligacao {
  aba: string | null;
  /** O campo escolhido para cada coluna, na ordem das colunas; `null` é "Não importar". */
  colunas: (string | null)[];
  padroes: Record<string, string>;
  assinatura?: string;
}

export interface Importada {
  id: string;
  arquivo: string;
  cadastrados: number;
  jaCadastrados: number;
  comErro: number;
}

export interface ResumoDaImportacao {
  id: string;
  importadoEm: string;
  autorNome: string;
  arquivo: string;
  aba: string | null;
  linhasLidas: number;
  cadastrados: number;
  jaCadastrados: number;
  comErro: number;
}

export interface DetalheDaImportacao {
  resumo: ResumoDaImportacao;
  cadastrados: { id: string; rotulo: string }[];
  linhasComErro: { linha: number; identificacao: string[]; mensagens: string[] }[];
}

/** Textos que mudam com o que se importa (ônibus na 012, motoristas na 012b). */
export interface TextosDaImportacao {
  /** "Importar planilha da frota" (037c, RN-14); sem ele, "Importar planilha". */
  titulo?: string;
  /** "Você não precisa digitar tudo: o sistema lê a planilha que você já usa." */
  apresentacao: string;
  /** Mensagem da planilha acima de 5 MB (a mesma da API). */
  grandeDemais: string;
  /** "3 ônibus novos". */
  novos: (n: number) => string;
  /** "3 ônibus cadastrados" (Últimas importações e o aviso de sucesso). */
  cadastrados: (n: number) => string;
  /** "Importar 3 ônibus". */
  botao: (n: number) => string;
  /** "Nenhum ônibus novo para importar." */
  nenhumNovo: string;
  /**
   * Os avisos do resumo, pela marca da API (ex.: `sem_data`, `parado`). Na faixa do passo de conferir
   * (037c, RN-17), o número vem grande e o `rotulo` em negrito, com o `detalhe` depois do "·"; sem
   * `rotulo`, vale o `texto` sem o número.
   */
  marcas: Record<
    string,
    { texto: (n: number) => string; atencao: boolean; rotulo?: (n: number) => string; detalhe?: string }
  >;
  /** Rota da ficha de um cadastro, para o link no detalhe da importação. */
  rotaDaFicha: (id: string) => string[];
}

/** Para chamar a importação de um tipo: `oQue` é a chave das rotas (ex.: `onibus`). */
export interface ConfiguracaoDaImportacao {
  oQue: string;
  textos: TextosDaImportacao;
  /** Abre o modal com esta importação aberta em "Últimas importações" ("Ver importação"). */
  abrirImportacao?: string;
}

export const LIMITE_DE_BYTES = 5 * 1024 * 1024;
export const FORMATO_NAO_ACEITO =
  'Envie uma planilha do Excel (.xlsx) ou um arquivo CSV. Se a sua é .xls, abra no Excel e use “Salvar como” › Pasta de Trabalho do Excel (.xlsx).';
export const FALHA_AO_BAIXAR_O_MODELO = 'Não foi possível baixar o modelo agora. Tente de novo.';
export const FALHA_AO_IMPORTAR =
  'Não foi possível importar agora. Verifique sua conexão e tente de novo.';

@Injectable({ providedIn: 'root' })
export class ImportacaoService {
  private readonly http = inject(HttpClient);

  ler(oQue: string, arquivo: File, aba: string | null): Observable<Leitura> {
    const corpo = new FormData();
    corpo.set('arquivo', arquivo, arquivo.name);
    if (aba) {
      corpo.set('aba', aba);
    }
    return this.http.post<Leitura>(`/api/importacoes/${oQue}/leitura`, corpo);
  }

  conferir(oQue: string, arquivo: File, ligacao: Ligacao): Observable<Conferencia> {
    return this.http.post<Conferencia>(`/api/importacoes/${oQue}/conferencia`, envio(arquivo, ligacao));
  }

  importar(oQue: string, arquivo: File, ligacao: Ligacao): Observable<Importada> {
    return this.http.post<Importada>(`/api/importacoes/${oQue}`, envio(arquivo, ligacao));
  }

  /** O modelo da planilha (060a): `modelo-onibus.xlsx`, com as abas Dados e Instruções. */
  modelo(oQue: string): Observable<HttpResponse<Blob>> {
    return this.http.get(`/api/importacoes/${oQue}/modelo`, { observe: 'response', responseType: 'blob' });
  }

  ultimas(oQue: string): Observable<ResumoDaImportacao[]> {
    return this.http.get<ResumoDaImportacao[]>(`/api/importacoes/${oQue}`);
  }

  detalhe(oQue: string, id: string): Observable<DetalheDaImportacao> {
    return this.http.get<DetalheDaImportacao>(`/api/importacoes/${oQue}/${id}`);
  }
}

function envio(arquivo: File, ligacao: Ligacao): FormData {
  const corpo = new FormData();
  corpo.set('arquivo', arquivo, arquivo.name);
  corpo.set('ligacao', new Blob([JSON.stringify(ligacao)], { type: 'application/json' }));
  return corpo;
}

/** A extensão aceita, conferida antes de enviar; a API confere o conteúdo de novo (RN-5). */
export function recusaAntesDeEnviar(arquivo: File, textos: TextosDaImportacao): string | null {
  const nome = arquivo.name.toLowerCase();
  if (!nome.endsWith('.xlsx') && !nome.endsWith('.csv')) {
    return FORMATO_NAO_ACEITO;
  }
  if (arquivo.size > LIMITE_DE_BYTES) {
    return textos.grandeDemais;
  }
  return null;
}

/** "a, b e c". */
export function emLista(itens: string[]): string {
  return itens.length <= 1 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`;
}

export function linhasComErro(n: number): string {
  return `${n} ${n === 1 ? 'linha com erro' : 'linhas com erro'}`;
}

/** Uma faixa do resumo do passo de conferir (037c, RN-17): o número grande, o rótulo e o detalhe. */
export interface FaixaDaConferencia {
  /** O filtro da lista ao clicar: a situação da linha ou `marca:<marca>`. */
  filtro: string;
  numero: number;
  rotulo: string;
  detalhe: string | null;
  tom: 'novo' | 'ja' | 'erros' | 'marca';
}

/** "1019, 1020 e 1021": a identificação dos novos (a 1ª coluna), até 5, depois "e mais N". */
export function novosNaFaixa(c: Conferencia): string | null {
  const ids = c.linhas.filter((l) => l.situacao === 'NOVO').map((l) => l.identificacao[0]).filter((x) => !!x);
  if (!ids.length) {
    return null;
  }
  return ids.length <= 5 ? emLista(ids) : `${ids.slice(0, 5).join(', ')} e mais ${ids.length - 5}`;
}

/** Tira o número do começo: "3 ônibus novos" vira "ônibus novos". */
function semONumero(texto: string, n: number): string {
  return texto.startsWith(`${n} `) ? texto.slice(String(n).length + 1) : texto;
}

/** As faixas do passo de conferir (037c, RN-17); as com zero não aparecem, menos a dos novos. */
export function faixasDaConferencia(c: Conferencia, textos: TextosDaImportacao): FaixaDaConferencia[] {
  const faixas: FaixaDaConferencia[] = [
    { filtro: 'NOVO', numero: c.novos, rotulo: semONumero(textos.novos(c.novos), c.novos), detalhe: novosNaFaixa(c), tom: 'novo' },
  ];
  if (c.jaCadastrados > 0) {
    faixas.push({
      filtro: 'JA_CADASTRADO',
      numero: c.jaCadastrados,
      rotulo: semONumero(jaCadastrados(c.jaCadastrados), c.jaCadastrados),
      detalhe: 'sem mudança',
      tom: 'ja',
    });
  }
  if (c.comErro > 0) {
    faixas.push({
      filtro: 'COM_ERRO',
      numero: c.comErro,
      rotulo: semONumero(linhasComErro(c.comErro), c.comErro),
      detalhe: c.comErro === 1 ? 'fica de fora' : 'ficam de fora',
      tom: 'erros',
    });
  }
  for (const [marca, t] of Object.entries(textos.marcas)) {
    const n = c.marcas[marca] ?? 0;
    if (n > 0) {
      faixas.push({
        filtro: `marca:${marca}`,
        numero: n,
        rotulo: t.rotulo ? t.rotulo(n) : semONumero(t.texto(n), n),
        detalhe: t.detalhe ?? null,
        tom: 'marca',
      });
    }
  }
  return faixas;
}

export function jaCadastrados(n: number): string {
  return `${n} ${n === 1 ? 'já cadastrado' : 'já cadastrados'}`;
}

const DATA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "06/10/2026, 06:40" no fuso de São Paulo. */
export function quando(instante: string): string {
  const d = new Date(instante);
  return `${DATA.format(d)}, ${HORA.format(d)}`;
}
