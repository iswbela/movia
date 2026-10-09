import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type Situacao = 'VIGENTE' | 'A_INICIAR' | 'ENCERRADO';
export type ModeloDeCobranca = 'fixo_mensal_por_veiculo' | 'por_viagem' | 'por_km';

/** Horários em "HH:mm"; o fim pode ser no dia seguinte (ex.: C 22:00–06:00). */
export interface Turno {
  codigo: string;
  inicio: string;
  fim: string;
}

/** Linha da lista (GET /api/contratos), uma por contrato (demanda 014a). */
export interface ResumoDoContrato {
  id: string;
  numero: string;
  clienteId: string;
  cliente: string;
  cidade: string | null;
  turnos: Turno[];
  diasDeOperacao: string;
  cobrancaModelo: ModeloDeCobranca;
  /** aaaa-mm-dd */
  vigenciaInicio: string;
  vigenciaFim: string;
  situacao: Situacao;
}

export interface Cobranca {
  modelo: ModeloDeCobranca;
  valorMensalPorVeiculo: number | null;
  valorMensalMicro: number | null;
  valorMensalVan: number | null;
  valorPorViagem: number | null;
  valorPorKm: number | null;
  minimoMensal: number | null;
  valorViagemExtra: number | null;
  glosaViagemNaoRealizada: number | null;
  glosaAtraso: number | null;
}

/** Ficha (GET /api/contratos/{id}). Para o tráfego, cobrança e reajuste vêm nulos (RN-3). */
export interface Contrato {
  id: string;
  numero: string;
  objeto: string | null;
  cliente: {
    id: string;
    nome: string;
    cnpj: string | null;
    cidade: string | null;
    contatoNome: string | null;
    contatoCargo: string | null;
    contatoTelefone: string | null;
    contatoEmail: string | null;
  };
  vigenciaInicio: string;
  vigenciaFim: string;
  situacao: Situacao;
  diasDeOperacao: string;
  toleranciaAtrasoMin: number;
  turnos: Turno[];
  cobranca: Cobranca | null;
  reajuste: { indice: string | null; dataBase: string | null; proximo: string | null } | null;
  exigencias: {
    idadeMaximaVeiculoAnos: number | null;
    tipoVeiculo: string | null;
    arCondicionado: boolean;
    outras: string[];
  };
}

/** Veem Clientes e linhas (014a, RN-3). Manutenção, motorista e cliente não. */
const VEEM_CONTRATOS = ['administrador', 'diretor', 'administrativo', 'trafego'];

export function podeVerContratos(perfil: string | undefined): boolean {
  return !!perfil && VEEM_CONTRATOS.includes(perfil);
}

@Injectable({ providedIn: 'root' })
export class ContratosService {
  private readonly http = inject(HttpClient);

  listar(): Observable<ResumoDoContrato[]> {
    return this.http.get<ResumoDoContrato[]>('/api/contratos');
  }

  buscar(id: string): Observable<Contrato> {
    return this.http.get<Contrato>(`/api/contratos/${id}`);
  }
}

export const ROTULO_DA_SITUACAO: Record<Situacao, string> = {
  VIGENTE: 'Vigente',
  A_INICIAR: 'A iniciar',
  ENCERRADO: 'Encerrado',
};

/** O modelo de cobrança por extenso (RN-4). */
export const ROTULO_DO_MODELO: Record<ModeloDeCobranca, string> = {
  fixo_mensal_por_veiculo: 'Fixo mensal por veículo',
  por_viagem: 'Por viagem',
  por_km: 'Por km, com mínimo mensal',
};

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 58500 vira "R$ 58.500,00". */
export function reais(valor: number): string {
  return REAIS.format(valor).replace(/\u00a0/g, ' ');
}

/** "2024-03-01" vira "01/03/2024". */
export function dataBr(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** "A 06:00–14:00, B 14:00–22:00". */
export function textoDosTurnos(turnos: Turno[]): string {
  return turnos.map((t) => `${t.codigo} ${t.inicio}–${t.fim}`).join(', ');
}

/** Os valores que valem para o modelo, na ordem em que aparecem no contrato (RN-4). */
export function linhasDaCobranca(c: Cobranca): { rotulo: string; valor: string }[] {
  const linhas: { rotulo: string; valor: string }[] = [];
  const add = (rotulo: string, valor: number | null) => {
    if (valor != null) {
      linhas.push({ rotulo, valor: reais(valor) });
    }
  };
  add('Valor mensal por veículo', c.valorMensalPorVeiculo);
  add('Valor mensal por micro', c.valorMensalMicro);
  add('Valor mensal por van', c.valorMensalVan);
  add('Valor por viagem', c.valorPorViagem);
  add('Valor por km', c.valorPorKm);
  add('Mínimo mensal', c.minimoMensal);
  add('Viagem extra', c.valorViagemExtra);
  add('Glosa por viagem não realizada', c.glosaViagemNaoRealizada);
  add('Glosa por atraso', c.glosaAtraso);
  return linhas;
}

/** Dias entre hoje e a data (aaaa-mm-dd), no calendário. */
export function diasAte(iso: string, hoje: string): number {
  return Math.round(
    (Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86_400_000,
  );
}
