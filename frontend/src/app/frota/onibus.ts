import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { LinhaDeDocumento, SituacaoDocumental, linhasDoDocumento } from '../documentos/documento';
import { LinhaDoPainel } from '../documentos/passo-documentos';
import { FotosDoOnibus, PosicaoDaFoto } from './fotos-do-onibus';

export type TipoDeVeiculo = 'onibus' | 'micro' | 'van';
export type MotivoDeDesativacao = 'vendido' | 'sucata' | 'devolvido';

/** Ônibus como a API devolve (GET /api/onibus e /api/onibus/{id}). */
/** Um problema avisado que impede rodar (016b, RN-13). */
export interface ProblemaQueImpede {
  pendencia: string;
  categoria: string;
  /** "pneu furado". */
  nomeDaCategoria: string;
  avisadaEm: string;
  avisadaPor: string;
  /** "Oficina", "Tráfego · Júlio Ramos". */
  responsavel: string;
}

/**
 * "Não roda: pneu furado, avisado em 06/10/2026 às 06:42 por Sr. Lessa. Quem cuida: Oficina." (016b,
 * RN-13).
 */
export function textoDoProblema(p: ProblemaQueImpede): string {
  const [dia, hora] = dataEHora(p.avisadaEm).split(', ');
  return `Não roda: ${p.nomeDaCategoria}, avisado em ${dia} às ${hora} por ${p.avisadaPor}. Quem cuida: ${p.responsavel}.`;
}

export interface Onibus {
  id: string;
  prefixo: string;
  placa: string;
  tipo: TipoDeVeiculo;
  modelo: string;
  carroceria: string | null;
  ano: number;
  lugares: number;
  kmAtual: number | null;
  arCondicionado: boolean;
  acessibilidade: boolean;
  ativo: boolean;
  desativadoEm?: string | null;
  motivoDesativacao?: MotivoDeDesativacao | null;
  versao?: number;
  /** Calculada na leitura pelos documentos obrigatórios (demanda 011a, RN-9 e RN-10). */
  situacaoDocumental: SituacaoDocumental;
  /** Só na ficha, mascarados; nulos sem valor (011c, RN-3). */
  renavamMascarado?: string | null;
  chassiMascarado?: string | null;
  /** A OS que deixa o ônibus na oficina agora; nula fora dela (024, RN-3). */
  oficina?: {
    os: string;
    numero: string;
    status: 'aberta' | 'em_diagnostico' | 'aguardando_peca' | 'em_execucao';
    previsao: string | null;
    /** Quando a OS foi aberta: a nota "desde" da lista (037a, RN-3). */
    abertura?: string | null;
  } | null;
  /** O problema avisado que impede o ônibus de rodar agora (016b, RN-13); nulo sem. */
  problema?: ProblemaQueImpede | null;
  /** Só na lista: o item mais urgente do plano preventivo (polimento da 024); nulo sem plano. */
  proximaPreventiva?: ProximaPreventiva | null;
  /** Só na lista: a situação do dia, calculada pela API (037a, RN-2). */
  situacao?: SituacaoDoDia;
  /** Só na lista: a viagem de hoje em andamento; nula fora de viagem e para a manutenção. */
  viagemEmAndamento?: ViagemEmAndamento | null;
  /** Só na lista: a linha da escala padrão (037a, RN-11); nula na reserva e para a manutenção. */
  linhaPadrao?: LinhaPadrao | null;
  /** Só na lista: o documento que vence primeiro, ou o primeiro sem data (037a, RN-13). */
  proximoVencimento?: ProximoVencimento | null;
  /** Só na lista: o pior documento (037a, RN-8); nulo sem tipo de documento ativo. */
  documentos?: PiorDocumento | null;
  /** Só na lista: preventivas e consertos abertos (037a, RN-8). */
  manutencao?: ManutencaoDoOnibus | null;
  /** Algum problema avisado em aberto (037a, RN-7). */
  problemaEmAberto?: boolean | null;
  /** Só na ficha: próxima viagem, viagens de hoje e exigências de idade (037b, RN-13). */
  ficha?: DadosDaFicha | null;
}

/** O que só a ficha tem (037b, RN-13). */
export interface DadosDaFicha {
  /** A próxima viagem programada, de hoje até 7 dias; nula sem nenhuma e para a manutenção. */
  proximaViagem: { id: string; data: string; saida: string; linha: string } | null;
  /** Quantas viagens programadas de hoje ainda estão com o ônibus (RN-5). */
  viagensProgramadasDeHoje: number;
  /**
   * A idade máxima do contrato da linha padrão ou, na Reserva, dos contratos vigentes que a têm (RN-8);
   * nula para a manutenção.
   */
  exigencias: { cliente: string; idadeMaxima: number | null }[] | null;
  /** As fotos atuais da galeria (054, RN-6); ausente nas respostas antigas. */
  fotos?: FotosDoOnibus | null;
}

/** Uma viagem da aba Viagens da ficha (037b, RN-11). */
export interface ViagemDoOnibus {
  id: string;
  numero: string;
  data: string;
  saidaPrevista: string | null;
  cliente: string;
  linha: string;
  linhaNome: string | null;
  turno: string;
  sentido: string;
  motorista: string | null;
  status: 'programada' | 'em_andamento' | 'concluida' | 'cancelada' | 'nao_realizada';
  atrasoMin: number;
  acimaDaTolerancia: boolean;
  extra: boolean;
}

/** As últimas e as próximas viagens do ônibus (037b, RN-10). */
export interface ViagensDoOnibus {
  ultimas: ViagemDoOnibus[];
  proximas: ViagemDoOnibus[];
}

/** A situação do dia na lista (037a, RN-2), nesta precedência: desativado, parado, oficina, viagem, pronto. */
export type SituacaoDoDia = 'pronto' | 'viagem' | 'oficina' | 'parado' | 'desativado';

export interface ViagemEmAndamento {
  id: string;
  numero: string;
  codigo: string;
  linha: string;
  sentido: string;
  saidaPrevista: string;
  motorista: string | null;
}

export interface LinhaPadrao {
  codigo: string;
  clienteId: string;
  cliente: string;
  /** Os códigos das linhas do cliente, para a opção "Mineração Pedra Alta (101–104)". */
  menorLinhaDoCliente: string;
  maiorLinhaDoCliente: string;
  /** A idade máxima do veículo no contrato da linha (014a); nula sem exigência. */
  idadeMaxima: number | null;
  /** Quantas outras linhas o ônibus tem na escala padrão. */
  maisLinhas: number;
  /** O nome da linha, "Contagem (Cidade Industrial) → Ferrovale" (037b, RN-7). */
  nome?: string;
  contratoId?: string;
}

export interface ProximoVencimento {
  tipo: string;
  validade: string | null;
  situacao: 'VENCIDO' | 'CRITICO' | 'ATENCAO' | 'EM_DIA' | 'SEM_DATA';
  dias: number | null;
}

export type PiorDocumento = 'vencido' | 'sem_data' | 'vencendo' | 'em_dia';

export interface ManutencaoDoOnibus {
  preventivaVencida: boolean;
  preventivaProxima: boolean;
  consertosAbertos: number;
  /** Itens do plano vencidos ou próximos: com os consertos, o selo da aba Manutenção (037b, RN-3). */
  preventivasVencidasOuProximas?: number;
}

/** A lista com a faixa de atenção da empresa (o "30" de "Vence em até 30 dias", 037a). */
export interface ListaDaFrota {
  onibus: Onibus[];
  atencaoDias: number;
}

/** Faixa de atenção padrão (011a, RN-5), se a resposta não trouxer a da empresa. */
const ATENCAO_PADRAO = 30;

/** O item do plano preventivo de pior situação e, nela, o que já percorreu mais do intervalo. */
export interface ProximaPreventiva {
  item: string;
  situacao: 'vencida' | 'proxima' | 'em_dia';
  medida: 'km' | 'dias' | null;
  faltamKm: number | null;
  faltamDias: number | null;
  progresso: number;
}

/** RENAVAM e chassi do painel (011c); nulo mantém o atual. */
export interface CrlvDoPainel {
  renavam: string | null;
  chassi: string | null;
}

/** Dados do painel "Novo ônibus" / "Editar". */
export interface DadosDoOnibus {
  prefixo: string;
  placa: string;
  tipo: TipoDeVeiculo;
  modelo: string;
  carroceria: string | null;
  ano: number | null;
  lugares: number | null;
  kmAtual: number | null;
  arCondicionado: boolean;
  acessibilidade: boolean;
}

export interface AlteracaoDoHistorico {
  campo: string;
  antes: string | null;
  depois: string | null;
  sensivel: boolean;
}

export interface EntradaDoHistorico {
  ocorridoEm: string;
  autorNome: string;
  /** Feita por um admin do sistema (demanda 007, RN-12). Gravado, mas não exibido (P-2 da 007). */
  autorAdminDoSistema: boolean;
  operacao: string;
  alteracoes: AlteracaoDoHistorico[];
  motivo: string | null;
  /** Entradas de documento (011a, RN-29): o nome do tipo em "documento". */
  detalhe?: Record<string, string> | null;
}

export interface PaginaDoHistorico {
  itens: EntradaDoHistorico[];
  pagina: number;
  total: number;
  temMais: boolean;
}

export const ROTULO_DO_TIPO: Record<TipoDeVeiculo, string> = {
  onibus: 'Ônibus',
  micro: 'Micro',
  van: 'Van',
};

/** "ônibus", "micro", "van" no meio da frase ("micro 1014", 016b RN-17). */
export const ROTULO_DO_TIPO_NA_FRASE: Record<TipoDeVeiculo, string> = {
  onibus: 'ônibus',
  micro: 'micro',
  van: 'van',
};

export const ROTULO_DO_MOTIVO: Record<MotivoDeDesativacao, string> = {
  vendido: 'Vendido',
  sucata: 'Sucata',
  devolvido: 'Devolvido',
};

@Injectable({ providedIn: 'root' })
export class OnibusService {
  private readonly http = inject(HttpClient);

  listar(): Observable<Onibus[]> {
    return this.http.get<Onibus[]>('/api/onibus');
  }

  /** A lista com a faixa de atenção da empresa, que vem no cabeçalho X-Faixa-Atencao-Dias (037a). */
  listarComFaixa(): Observable<ListaDaFrota> {
    return this.http.get<Onibus[]>('/api/onibus', { observe: 'response' }).pipe(
      map((r) => {
        const faixa = Number(r.headers.get('X-Faixa-Atencao-Dias'));
        return { onibus: r.body ?? [], atencaoDias: faixa > 0 ? faixa : ATENCAO_PADRAO };
      }),
    );
  }

  buscar(id: string): Observable<Onibus> {
    return this.http.get<Onibus>(`/api/onibus/${id}`);
  }

  cadastrar(dados: DadosDoOnibus): Observable<Onibus> {
    return this.http.post<Onibus>('/api/onibus', dados);
  }

  editar(id: string, versao: number, dados: DadosDoOnibus): Observable<{ mudancas: number; onibus: Onibus }> {
    return this.http.put<{ mudancas: number; onibus: Onibus }>(`/api/onibus/${id}`, { ...dados, versao });
  }

  desativar(id: string, motivo: MotivoDeDesativacao): Observable<{ motivo: string }> {
    return this.http.post<{ motivo: string }>(`/api/onibus/${id}/desativar`, { motivo });
  }

  reativar(id: string): Observable<void> {
    return this.http.post<void>(`/api/onibus/${id}/reativar`, {});
  }

  /** Linhas do passo Documentos do painel "Novo ônibus" (011c): os tipos ativos, sem documento. */
  tiposDeDocumento(): Observable<LinhaDeDocumento[]> {
    return this.http.get<LinhaDeDocumento[]>('/api/onibus/tipos-de-documento');
  }

  /** Painel com o passo Documentos (011c): tudo vai junto, num envio só, e é gravado ou nada. */
  cadastrarComDocumentos(
    dados: DadosDoOnibus,
    crlv: CrlvDoPainel,
    documentos: LinhaDoPainel[],
    arquivos: [string, File][],
  ): Observable<Onibus> {
    return this.http.post<Onibus>('/api/onibus/cadastro', envio({ ...dados, ...crlv, documentos }, arquivos));
  }

  editarComDocumentos(
    id: string,
    versao: number,
    dados: DadosDoOnibus,
    crlv: CrlvDoPainel,
    documentos: LinhaDoPainel[],
    arquivos: [string, File][],
    fotos: FotosParaEnviar = { arquivos: [], excluidas: [] },
  ): Observable<{ mudancas: number; onibus: Onibus }> {
    const corpo = envio({ ...dados, ...crlv, versao, documentos, fotosExcluidas: fotos.excluidas }, arquivos);
    for (const [posicao, foto] of fotos.arquivos) {
      corpo.set(`foto.${posicao}`, foto, foto.name);
    }
    return this.http.post<{ mudancas: number; onibus: Onibus }>(`/api/onibus/${id}/cadastro`, corpo);
  }

  /** Cada chamada é uma leitura nova, registrada (011c, RN-4). */
  mostrar(id: string, campo: 'renavam' | 'chassi'): Observable<string | null> {
    return this.http
      .post<{ valor: string | null }>(`/api/onibus/${id}/mostrar/${campo}`, {})
      .pipe(map((r) => r.valor));
  }

  /** A aba Viagens da ficha (037b, RN-10). */
  viagens(id: string): Observable<ViagensDoOnibus> {
    return this.http.get<ViagensDoOnibus>(`/api/onibus/${id}/viagens`);
  }

  historico(id: string, pagina: number): Observable<PaginaDoHistorico> {
    return this.http.get<PaginaDoHistorico>(`/api/onibus/${id}/historico`, {
      params: new HttpParams().set('pagina', pagina).set('tamanho', 10),
    });
  }
}

/** Envio multipart do painel: a parte "dados" em JSON e cada arquivo em "arquivo.<tipoId>". */
/** As fotos do passo Fotos (054, RN-4): as novas, na parte `foto.<posição>`, e as posições a excluir. */
export interface FotosParaEnviar {
  arquivos: [PosicaoDaFoto, File][];
  excluidas: PosicaoDaFoto[];
}

export function envio(dados: object, arquivos: [string, File][]): FormData {
  const corpo = new FormData();
  corpo.set('dados', new Blob([JSON.stringify(dados)], { type: 'application/json' }));
  for (const [tipoId, arquivo] of arquivos) {
    corpo.set(`arquivo.${tipoId}`, arquivo, arquivo.name);
  }
  return corpo;
}

/** Idade em anos a partir do ano corrente, nunca menor que zero (RN-4 da demanda 005). */
export function idade(ano: number, anoAtual: number): number {
  return Math.max(0, anoAtual - ano);
}

export function textoDaIdade(anos: number): string {
  if (anos === 0) {
    return 'menos de 1 ano';
  }
  return anos === 1 ? '1 ano' : `${anos} anos`;
}

const MILHAR = new Intl.NumberFormat('pt-BR');

export function textoDoKm(km: number | null): string {
  return km == null ? '—' : MILHAR.format(km);
}

const DIA_MES = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
});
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

/** "07/10" no fuso de São Paulo. */
export function diaEMes(instante: string): string {
  return DIA_MES.format(new Date(instante));
}

/** "07/10/2026" no fuso de São Paulo. */
export function data(instante: string): string {
  return DATA.format(new Date(instante));
}

/** "07/10/2026, 14:32" no fuso de São Paulo. */
export function dataEHora(instante: string): string {
  const quando = new Date(instante);
  return `${DATA.format(quando)}, ${HORA.format(quando)}`;
}

const FOTO_NO_HISTORICO: Record<string, string> = {
  frente: 'Foto da frente',
  lateral: 'Foto da lateral',
  interior: 'Foto do interior',
};
const ACAO_DA_FOTO: Record<string, string> = { enviada: 'enviada', trocada: 'trocada', excluida: 'excluída' };

function linhaDaFoto(posicao: string, acao: string): string {
  return `${FOTO_NO_HISTORICO[posicao] ?? 'Foto'} ${ACAO_DA_FOTO[acao] ?? acao}`;
}

/** Rótulos e valores dos campos do ônibus no histórico (RN-13 da demanda 006). */
const CAMPOS: Record<string, { rotulo: string; valor: (v: string) => string }> = {
  placa: { rotulo: 'Placa', valor: (v) => v },
  tipo: { rotulo: 'Tipo', valor: (v) => ROTULO_DO_TIPO[v as TipoDeVeiculo] ?? v },
  modelo: { rotulo: 'Modelo', valor: (v) => v },
  carroceria: { rotulo: 'Carroceria', valor: (v) => v },
  ano: { rotulo: 'Ano', valor: (v) => v },
  lugares: { rotulo: 'Lugares', valor: (v) => v },
  kmAtual: { rotulo: 'Km atual', valor: (v) => MILHAR.format(Number(v)) },
  arCondicionado: { rotulo: 'Ar-condicionado', valor: (v) => (v === 'true' ? 'com' : 'sem') },
  acessibilidade: {
    rotulo: 'Acessibilidade',
    valor: (v) => (v === 'true' ? 'com elevador' : 'sem elevador'),
  },
  renavam: { rotulo: 'RENAVAM', valor: (v) => v },
  chassi: { rotulo: 'Chassi', valor: (v) => v },
};

/** O que aparece em cada entrada do "Histórico de alterações". */
export function linhasDaEntrada(entrada: EntradaDoHistorico): string[] {
  // 054, RN-9: "Foto da frente enviada", "Foto da lateral trocada", "Foto do interior excluída".
  const foto = entrada.detalhe?.['foto'];
  if (foto) {
    return [linhaDaFoto(foto, entrada.detalhe?.['acao'] ?? '')];
  }
  const documento = entrada.detalhe?.['documento'];
  if (documento) {
    return linhasDoDocumento(documento, entrada.alteracoes, entrada.detalhe);
  }
  switch (entrada.operacao) {
    case 'criacao': {
      // Cadastrado pela importação da planilha (demanda 012, RN-22).
      const planilha = entrada.detalhe?.['planilha'];
      return [planilha ? `Cadastrou o ônibus pela importação da planilha ${planilha}` : 'Cadastrou o ônibus'];
    }
    case 'desativacao':
      return [`Desativou o ônibus (${(entrada.motivo ?? '').toLowerCase()})`];
    case 'reativacao':
      return ['Reativou o ônibus'];
    default: {
      const linhas = entrada.alteracoes
        .filter((a) => CAMPOS[a.campo])
        .map((a) => {
          const campo = CAMPOS[a.campo];
          if (a.sensivel) {
            // RENAVAM e chassi: sem valores no histórico (011c, RN-6).
            return `${campo.rotulo}: valor alterado`;
          }
          const valor = (v: string | null) => (v == null || v === '' ? '—' : campo.valor(v));
          return `${campo.rotulo}: ${valor(a.antes)} → ${valor(a.depois)}`;
        });
      // Ex.: o km atualizado pela conclusão de uma OS, "Motivo: Conclusão da OS-0238" (024b RN-17).
      return entrada.motivo ? [...linhas, `Motivo: ${entrada.motivo}`] : linhas;
    }
  }
}
