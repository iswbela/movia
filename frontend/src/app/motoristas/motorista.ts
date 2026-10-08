import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

export type CategoriaDaCnh = 'D' | 'E';

/** Linha da lista como a API devolve (GET /api/motoristas): sem CPF nem CNH (RN-6 da 013a). */
export interface MotoristaDaLista {
  id: string;
  nome: string;
  /** Só os dígitos, com DDD. */
  telefone: string;
  cnhCategoria: CategoriaDaCnh;
  /** aaaa-mm-dd, ou null quando não informada. */
  admissao: string | null;
}

/** Ficha como a API devolve (GET /api/motoristas/{id}): CPF e CNH só mascarados (RN-5). */
export interface DadosDaFicha {
  id: string;
  nome: string;
  cpfMascarado: string;
  telefone: string;
  cnhNumeroMascarado: string;
  cnhCategoria: CategoriaDaCnh;
  admissao: string | null;
}

/** Campos que o "Mostrar" revela, com a leitura registrada no servidor (RN-8 e RN-9). */
export type CampoSensivel = 'cpf' | 'cnh';

/** Veem a lista e a ficha (RN-11 da 013a). Manutenção, motorista e cliente não. */
const VEEM_MOTORISTAS = ['administrador', 'diretor', 'administrativo', 'trafego'];
/** Podem "mostrar" CPF e número da CNH (RN-11). Tráfego vê, mas não mostra. */
const MOSTRAM_DADOS_SENSIVEIS = ['administrador', 'diretor', 'administrativo'];

export function podeVerMotoristas(perfil: string | undefined): boolean {
  return !!perfil && VEEM_MOTORISTAS.includes(perfil);
}

export function podeMostrarDadosSensiveis(perfil: string | undefined): boolean {
  return !!perfil && MOSTRAM_DADOS_SENSIVEIS.includes(perfil);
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
