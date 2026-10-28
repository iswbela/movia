import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { SituacaoDocumental, linhasDoDocumento } from '../documentos/documento';
import { LinhaDeDocumento } from '../documentos/documento';
import { LinhaDoPainel } from '../documentos/passo-documentos';
import { dataEHora, envio } from '../frota/onibus';

export type CategoriaDaCnh = 'D' | 'E';
export type MotivoDeDesativacao =
  | 'saiu_da_empresa'
  | 'mudou_de_funcao'
  | 'cadastro_por_engano'
  | 'outros';

/** Os únicos quatro motivos para desativar um motorista (013b, RN-19). */
export const ROTULO_DO_MOTIVO: Record<MotivoDeDesativacao, string> = {
  saiu_da_empresa: 'Saiu da empresa',
  mudou_de_funcao: 'Mudou de função',
  cadastro_por_engano: 'Cadastro por engano',
  outros: 'Outros',
};

/** Os cargos que todo cliente tem (051a, RN-3): não são renomeados nem excluídos. */
export type CargoPadrao = 'motorista' | 'mecanico';

/** O cargo de um operador, na lista e na ficha (051a, RN-7). */
export interface CargoDoOperador {
  id: string;
  nome: string;
  /** "motorista", "mecanico" ou null (cargo criado pelo cliente). */
  padrao: CargoPadrao | null;
}

/** Um cargo do modal "Cargos" e do seletor do painel (GET /api/motoristas/cargos, 051a RN-4). */
export interface CargoDaLista {
  id: string;
  nome: string;
  padrao: boolean;
  codigoPadrao: CargoPadrao | null;
  /** Quantos operadores ativos têm o cargo. */
  ativos: number;
}

/** Linha da lista como a API devolve (GET /api/motoristas): sem CPF nem CNH (RN-6 da 013a). */
export interface MotoristaDaLista {
  id: string;
  nome: string;
  /** Só os dígitos, com DDD. */
  telefone: string;
  /** Null para quem não é Motorista e não informou a CNH (051a, RN-6). */
  cnhCategoria: CategoriaDaCnh | null;
  /** aaaa-mm-dd, ou null quando não informada. */
  admissao: string | null;
  ativo: boolean;
  desativadoEm: string | null;
  /** Rótulo do motivo, ex.: "Saiu da empresa". */
  motivoDesativacao: string | null;
  /** Calculada na leitura: "Não pode dirigir" quando algum obrigatório venceu (011b, RN-2). */
  situacaoDocumental: SituacaoDocumental;
  cargo?: CargoDoOperador | null;
}

/** Ficha como a API devolve (GET /api/motoristas/{id}): CPF e CNH só mascarados (RN-5). */
export interface DadosDaFicha {
  id: string;
  nome: string;
  cpfMascarado: string;
  telefone: string;
  /** Null sem CNH (051a, RN-6). */
  cnhNumeroMascarado: string | null;
  cnhCategoria: CategoriaDaCnh | null;
  admissao: string | null;
  ativo: boolean;
  desativadoEm: string | null;
  motivoDesativacao: string | null;
  versao: number;
  situacaoDocumental: SituacaoDocumental;
  /** A folga, as férias ou o afastamento de hoje, para o chip do alto (034, RN-14); null sem ausência. */
  ausenciaHoje?: { tipo: string; fim: string; texto: string } | null;
  cargo?: CargoDoOperador | null;
}

/**
 * O que o painel envia. Na edição, CPF e CNH nulos mantêm os atuais: o formulário nunca recebe
 * os valores completos (013b, RN-13).
 */
export interface DadosDoMotorista {
  /** O cargo escolhido (051a, RN-5). */
  cargoId: string | null;
  nome: string;
  cpf: string | null;
  telefone: string;
  cnhNumero: string | null;
  cnhCategoria: CategoriaDaCnh | null;
  /** aaaa-mm-dd, ou null. */
  admissao: string | null;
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
  operacao: string;
  alteracoes: AlteracaoDoHistorico[];
  motivo: string | null;
  /** Entradas de documento (011b, RN-9): o nome do tipo em "documento". */
  detalhe?: Record<string, string> | null;
}

export interface PaginaDoHistorico {
  itens: EntradaDoHistorico[];
  pagina: number;
  total: number;
  temMais: boolean;
}

/** Campos que o "Mostrar" revela, com a leitura registrada no servidor (RN-8 e RN-9). */
export type CampoSensivel = 'cpf' | 'cnh';

/**
 * Veem a lista e a ficha e, por enquanto, podem "mostrar" CPF e CNH, sempre com a leitura
 * registrada (RN-11 da 013a, resposta da Isabela à P-3). Manutenção, motorista e cliente não.
 */
const VEEM_MOTORISTAS = ['administrador', 'diretor', 'administrativo', 'trafego'];

export function podeVerMotoristas(perfil: string | undefined): boolean {
  return !!perfil && VEEM_MOTORISTAS.includes(perfil);
}

/** O operador é do cargo Motorista, o único que exige a CNH (051a, RN-6). */
export function ehMotorista(operador: { cargo?: CargoDoOperador | null }): boolean {
  return !operador.cargo || operador.cargo.padrao === 'motorista';
}

/** "1 operador", "12 operadores" (051a, RN-2). */
export function quantosOperadores(n: number): string {
  return `${n} ${n === 1 ? 'operador' : 'operadores'}`;
}

@Injectable({ providedIn: 'root' })
export class MotoristasService {
  private readonly http = inject(HttpClient);

  listar(): Observable<MotoristaDaLista[]> {
    return this.http.get<MotoristaDaLista[]>('/api/motoristas');
  }

  buscar(id: string): Observable<DadosDaFicha> {
    return this.http.get<DadosDaFicha>(`/api/motoristas/${id}`);
  }

  /** Cada chamada é uma leitura nova, registrada no histórico do motorista. */
  mostrar(id: string, campo: CampoSensivel): Observable<string> {
    return this.http
      .post<{ valor: string }>(`/api/motoristas/${id}/mostrar/${campo}`, {})
      .pipe(map((r) => r.valor));
  }

  cadastrar(dados: DadosDoMotorista): Observable<DadosDaFicha> {
    return this.http.post<DadosDaFicha>('/api/motoristas', dados);
  }

  editar(
    id: string,
    versao: number,
    dados: DadosDoMotorista,
  ): Observable<{ mudancas: number; motorista: DadosDaFicha }> {
    return this.http.put<{ mudancas: number; motorista: DadosDaFicha }>(`/api/motoristas/${id}`, {
      versao,
      ...dados,
    });
  }

  /** Linhas do passo Documentos do painel "Novo motorista" (011c): os tipos ativos, sem documento. */
  tiposDeDocumento(): Observable<LinhaDeDocumento[]> {
    return this.http.get<LinhaDeDocumento[]>('/api/motoristas/tipos-de-documento');
  }

  /** Painel com o passo Documentos (011c, RN-12): tudo vai junto, num envio só, e é gravado ou nada. */
  cadastrarComDocumentos(
    dados: DadosDoMotorista,
    documentos: LinhaDoPainel[],
    arquivos: [string, File][],
  ): Observable<DadosDaFicha> {
    return this.http.post<DadosDaFicha>('/api/motoristas/cadastro', envio({ ...dados, documentos }, arquivos));
  }

  editarComDocumentos(
    id: string,
    versao: number,
    dados: DadosDoMotorista,
    documentos: LinhaDoPainel[],
    arquivos: [string, File][],
  ): Observable<{ mudancas: number; motorista: DadosDaFicha }> {
    return this.http.post<{ mudancas: number; motorista: DadosDaFicha }>(
      `/api/motoristas/${id}/cadastro`,
      envio({ ...dados, versao, documentos }, arquivos),
    );
  }

  /** Devolve o rótulo do motivo, ex.: "Saiu da empresa". */
  desativar(id: string, motivo: MotivoDeDesativacao): Observable<{ motivo: string }> {
    return this.http.post<{ motivo: string }>(`/api/motoristas/${id}/desativar`, { motivo });
  }

  reativar(id: string): Observable<void> {
    return this.http.post<void>(`/api/motoristas/${id}/reativar`, {});
  }

  /** Os cargos do cliente: os padrão primeiro, depois os do cliente em ordem alfabética (051a, RN-4). */
  cargos(): Observable<CargoDaLista[]> {
    return this.http.get<CargoDaLista[]>('/api/motoristas/cargos');
  }

  criarCargo(nome: string): Observable<CargoDaLista> {
    return this.http.post<CargoDaLista>('/api/motoristas/cargos', { nome });
  }

  renomearCargo(id: string, nome: string): Observable<void> {
    return this.http.put<void>(`/api/motoristas/cargos/${id}`, { nome });
  }

  excluirCargo(id: string): Observable<void> {
    return this.http.delete<void>(`/api/motoristas/cargos/${id}`);
  }

  historico(id: string, pagina: number): Observable<PaginaDoHistorico> {
    return this.http.get<PaginaDoHistorico>(`/api/motoristas/${id}/historico`, {
      params: { pagina, tamanho: 10 },
    });
  }
}

/** "31900001009" vira "(31) 90000-1009"; "3133334444" vira "(31) 3333-4444". */
export function textoDoTelefone(telefone: string): string {
  const d = telefone.replace(/\D/g, '');
  if (d.length === 11) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  if (d.length === 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return telefone;
}

/**
 * Máscara de digitação do telefone (013b, RN-12): formata enquanto o usuário digita ou cola,
 * com ou sem pontuação. "3198877" vira "(31) 9887-7"; com 11 dígitos, "(31) 98877-6655".
 */
export function mascararTelefone(texto: string): string {
  const d = texto.replace(/\D/g, '').slice(0, 11);
  if (d.length === 0) {
    return '';
  }
  if (d.length <= 2) {
    return `(${d}`;
  }
  if (d.length <= 6) {
    return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  }
  if (d.length <= 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}

/** "2012-09-24" vira "24/09/2012"; sem data, "—". */
export function textoDaData(data: string | null): string {
  if (!data) {
    return '—';
  }
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** "00933990731" vira "009.339.907-31". */
export function textoDoCpf(cpf: string): string {
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}

/** 11 dígitos, não todos iguais, e os dois dígitos verificadores certos (mesma regra do servidor). */
export function cpfValido(cpf: string): boolean {
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) {
    return false;
  }
  for (let tamanho = 9; tamanho <= 10; tamanho++) {
    let soma = 0;
    for (let i = 0; i < tamanho; i++) {
      soma += Number(cpf[i]) * (tamanho + 1 - i);
    }
    const resto = soma % 11;
    if (Number(cpf[tamanho]) !== (resto < 2 ? 0 : 11 - resto)) {
      return false;
    }
  }
  return true;
}

/** DDD + 8 dígitos (fixo) ou DDD + 9 e mais 8 dígitos (celular). */
export function telefoneValido(digitos: string): boolean {
  return /^[1-9]\d(9\d{8}|\d{8})$/.test(digitos);
}

/** "01/10/2026" vira "2026-10-01"; data inexistente ou fora do formato, null. */
export function dataDigitada(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) {
    return null;
  }
  const [, dia, mes, ano] = m;
  const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  if (data.getUTCDate() !== Number(dia) || data.getUTCMonth() !== Number(mes) - 1) {
    return null;
  }
  return `${ano}-${mes}-${dia}`;
}

/** Rótulos e valores dos campos do motorista no histórico (013b, RN-9). */
const CAMPOS: Record<string, { rotulo: string; valor: (v: string) => string }> = {
  // O servidor já devolve o nome do cargo, mesmo do cargo excluído (051a, RN-11).
  cargo: { rotulo: 'Cargo', valor: (v) => v },
  nome: { rotulo: 'Nome', valor: (v) => v },
  cpf: { rotulo: 'CPF', valor: (v) => v },
  telefone: { rotulo: 'Telefone', valor: (v) => textoDoTelefone(v) },
  cnhNumero: { rotulo: 'Número da CNH', valor: (v) => v },
  cnhCategoria: { rotulo: 'Categoria da CNH', valor: (v) => v },
  admissao: { rotulo: 'Admissão', valor: (v) => textoDaData(v) },
};

/** Rótulos dos campos da ausência no histórico (034, RN-16); os valores já vêm formatados. */
const CAMPOS_DA_AUSENCIA: Record<string, string> = {
  tipo: 'Tipo',
  inicio: 'Início',
  fim: 'Fim',
  observacao: 'Motivo ou observação',
};

/** "Sr. Lessa · 08/10/2026, 10:20". */
export function quemEQuando(entrada: EntradaDoHistorico): string {
  return `${entrada.autorNome} · ${dataEHora(entrada.ocorridoEm)}`;
}

/**
 * O que aparece em cada entrada do "Histórico de alterações", sem gênero (013b, RN-9). As leituras
 * de CPF e CNH não vêm nesta rota: ficam gravadas para uma tela própria de acessos (P-2).
 */
export function linhasDaEntrada(entrada: EntradaDoHistorico): string[] {
  const documento = entrada.detalhe?.['documento'];
  if (documento) {
    return linhasDoDocumento(documento, entrada.alteracoes, entrada.detalhe);
  }
  // Folgas, férias e afastamentos (034, RN-16): a frase vem pronta no detalhe, com os campos alterados.
  if (entrada.detalhe?.['acao']?.startsWith('ausencia_')) {
    const linhas = [entrada.detalhe['resumo'] ?? 'Alterou uma ausência'];
    for (const a of entrada.alteracoes) {
      linhas.push(
        `${CAMPOS_DA_AUSENCIA[a.campo] ?? a.campo}: ${a.antes || '—'} → ${a.depois || '—'}`,
      );
    }
    if (entrada.motivo) {
      linhas.push(`Motivo: ${entrada.motivo}`);
    }
    return linhas;
  }
  // Afastado após a chegada na Escala (015b, RN-8): a frase vem pronta no motivo.
  if (entrada.detalhe?.['acao'] === 'afastado_apos_a_chegada') {
    return [entrada.motivo ?? 'Afastado após a chegada'];
  }
  // Afastamento desfeito antes do envio (015c, RN-7).
  if (entrada.detalhe?.['acao'] === 'desfez_afastamento') {
    const viagem = entrada.detalhe?.['viagem'];
    const frase = viagem
      ? `Desfez o afastamento após a chegada da viagem ${viagem}`
      : 'Desfez o afastamento após a chegada';
    return [entrada.motivo ? `${frase} (${entrada.motivo})` : frase];
  }
  switch (entrada.operacao) {
    case 'criacao': {
      // Cadastrado pela importação da planilha (demanda 012b, RN-13).
      const planilha = entrada.detalhe?.['planilha'];
      return [
        planilha ? `Fez o cadastro pela importação da planilha ${planilha}` : 'Fez o cadastro',
      ];
    }
    case 'desativacao':
      return [`Desativou o cadastro (${(entrada.motivo ?? '').toLowerCase()})`];
    case 'reativacao':
      return ['Reativou o cadastro'];
    default:
      return entrada.alteracoes
        .filter((a) => CAMPOS[a.campo])
        .map((a) => {
          const campo = CAMPOS[a.campo];
          if (a.sensivel) {
            return `${campo.rotulo}: valor alterado`;
          }
          const valor = (v: string | null) => (v == null || v === '' ? '—' : campo.valor(v));
          return `${campo.rotulo}: ${valor(a.antes)} → ${valor(a.depois)}`;
        });
  }
}
