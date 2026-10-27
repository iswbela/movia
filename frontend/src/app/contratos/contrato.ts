import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

export type Situacao = 'VIGENTE' | 'A_INICIAR' | 'ENCERRADO';
export type ModeloDeCobranca = 'fixo_mensal_por_veiculo' | 'por_viagem' | 'por_km';
export type TipoDeVeiculo = 'onibus' | 'micro' | 'van';

/** Horários em "HH:mm"; o fim pode ser no dia seguinte (ex.: C 22:00–06:00). */
export interface Turno {
  /** O turno, para a edição (014c RN-25); ausente nos dados antigos de teste. */
  id?: string;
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
  /** A data de encerramento marcada (014c RN-15), ou nula. */
  encerramento?: string | null;
  fimEfetivo?: string;
  /** O cliente não foi desativado (014c RN-6). */
  clienteAtivo?: boolean;
}

/** Cliente (GET /api/contratos/clientes), com ou sem contrato (014c RN-1). */
export interface Cliente {
  id: string;
  nome: string;
  cnpj: string | null;
  cidade: string | null;
  contatoNome: string | null;
  contatoCargo: string | null;
  contatoTelefone: string | null;
  contatoEmail: string | null;
  ativo?: boolean;
  versao?: number;
}

/** Um tipo de veículo do fixo mensal: quantos o contrato cobra e o valor de cada (014c RN-12). */
export interface VeiculoContratado {
  tipo: TipoDeVeiculo;
  quantidade: number;
  valorMensal: number;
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
  veiculos?: VeiculoContratado[];
}

/** Ficha (GET /api/contratos/{id}). Para o tráfego, cobrança e reajuste vêm nulos (RN-3). */
export interface Contrato {
  id: string;
  numero: string;
  objeto: string | null;
  cliente: Cliente;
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
    tiposAceitos?: TipoDeVeiculo[];
  };
  /** 014c RN-21 e RN-25. */
  versao?: number;
  /** 1 = segunda ... 7 = domingo. */
  diasDaSemana?: number[];
  encerramento?: string | null;
  motivoDoEncerramento?: string | null;
  fimEfetivo?: string;
}

/** O que os painéis "Novo cliente" / "Editar cliente" enviam (014c RN-4). */
export interface DadosDoCliente {
  versao?: number;
  nome: string;
  cnpj: string | null;
  cidade: string | null;
  contatoNome: string | null;
  contatoCargo: string | null;
  contatoTelefone: string | null;
  contatoEmail: string | null;
}

/** O que o painel do contrato envia (014c RN-9 a RN-14). */
export interface PedidoDoContrato {
  versao?: number;
  motivo?: string | null;
  cliente: string | null;
  numero: string;
  objeto: string | null;
  vigenciaInicio: string | null;
  vigenciaFim: string | null;
  diasDaSemana: number[];
  turnos: Turno[];
  cobrancaModelo: ModeloDeCobranca | null;
  veiculos: { tipo: TipoDeVeiculo | null; quantidade: number | null; valorMensal: number | null }[];
  valorPorViagem: number | null;
  valorPorKm: number | null;
  minimoMensal: number | null;
  valorViagemExtra: number | null;
  glosaViagemNaoRealizada: number | null;
  glosaAtraso: number | null;
  toleranciaAtrasoMin: number | null;
  idadeMaximaVeiculoAnos: number | null;
  tiposAceitos: TipoDeVeiculo[];
  arCondicionado: boolean;
  outrasExigencias: string[];
  reajusteIndice: string | null;
  reajusteDataBase: string | null;
}

export interface AlteracaoDoHistorico {
  campo: string;
  antes: string | null;
  depois: string | null;
}

/** Entrada do histórico do contrato e do cliente dele (014c RN-24). */
export interface EntradaDoHistorico {
  ocorridoEm: string;
  autorNome: string;
  entidade: 'contrato' | 'cliente';
  operacao: string;
  alteracoes: AlteracaoDoHistorico[];
  detalhe: Record<string, string> | null;
  motivo: string | null;
}

export interface PaginaDoHistorico {
  itens: EntradaDoHistorico[];
  pagina: number;
  total: number;
  temMais: boolean;
}

/** Veem Clientes e linhas (014a, RN-3). Manutenção, motorista e cliente não. */
const VEEM_CONTRATOS = ['administrador', 'diretor', 'administrativo', 'trafego'];
/** Cadastram, editam, encerram, desativam e veem o histórico (014c RN-20). */
const ALTERAM_CONTRATOS = ['administrador', 'diretor', 'administrativo'];

export function podeVerContratos(perfil: string | undefined): boolean {
  return !!perfil && VEEM_CONTRATOS.includes(perfil);
}

export function podeAlterarContratos(perfil: string | undefined): boolean {
  return !!perfil && ALTERAM_CONTRATOS.includes(perfil);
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

  clientes(): Observable<Cliente[]> {
    return this.http.get<Cliente[]>('/api/contratos/clientes');
  }

  cadastrarCliente(dados: DadosDoCliente): Observable<Cliente> {
    return this.http.post<Cliente>('/api/contratos/clientes', dados);
  }

  editarCliente(id: string, dados: DadosDoCliente): Observable<{ cliente: Cliente; mudancas: number }> {
    return this.http.put<{ cliente: Cliente; mudancas: number }>(`/api/contratos/clientes/${id}`, dados);
  }

  desativarCliente(id: string, versao: number | undefined, motivo: string): Observable<Cliente> {
    return this.http.post<Cliente>(`/api/contratos/clientes/${id}/desativar`, { versao, motivo });
  }

  reativarCliente(id: string): Observable<Cliente> {
    return this.http.post<Cliente>(`/api/contratos/clientes/${id}/reativar`, {});
  }

  cadastrar(pedido: PedidoDoContrato): Observable<Contrato> {
    return this.http.post<Contrato>('/api/contratos', pedido);
  }

  editar(id: string, pedido: PedidoDoContrato): Observable<{ contrato: Contrato; mudancas: number }> {
    return this.http.put<{ contrato: Contrato; mudancas: number }>(`/api/contratos/${id}`, pedido);
  }

  encerrar(id: string, versao: number | undefined, data: string, motivo: string): Observable<Contrato> {
    return this.http.post<Contrato>(`/api/contratos/${id}/termino`, { versao, data, motivo });
  }

  cancelarEncerramento(id: string, versao: number | undefined, motivo: string): Observable<Contrato> {
    return this.http.post<Contrato>(`/api/contratos/${id}/termino/cancelar`, { versao, motivo });
  }

  turnosEmUso(id: string): Observable<string[]> {
    return this.http.get<string[]>(`/api/contratos/${id}/turnos-em-uso`);
  }

  historico(id: string, pagina: number): Observable<PaginaDoHistorico> {
    return this.http.get<PaginaDoHistorico>(`/api/contratos/${id}/historico`, {
      params: { pagina },
    });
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

/** O tipo no meio da frase: "4 ônibus", "1 micro". */
export const NOME_DO_TIPO: Record<TipoDeVeiculo, string> = {
  onibus: 'ônibus',
  micro: 'micro',
  van: 'van',
};

const REAIS = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const VALOR = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 58500 vira "R$ 58.500,00". */
export function reais(valor: number): string {
  return REAIS.format(valor).replaceAll(String.fromCharCode(160), ' ');
}

/** 58500 vira "58.500,00", para o campo de valor. */
export function valorNoCampo(valor: number | null | undefined): string {
  return valor == null ? '' : VALOR.format(valor);
}

/**
 * O valor digitado em reais (014c CA-22): "58500", "58.500" e "58.500,00" valem 58500; "13,60" e "13.60"
 * valem 13,6. Vazio é nulo; texto que não é número é NaN.
 */
export function lerReais(texto: string): number | null {
  let t = texto.replace(/R\$/g, '').replace(/\s/g, '');
  if (!t) {
    return null;
  }
  if (t.includes(',')) {
    t = t.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(t)) {
    t = t.replace(/\./g, '');
  }
  if (!/^\d+(\.\d+)?$/.test(t)) {
    return Number.NaN;
  }
  return Math.round(Number(t) * 100) / 100;
}

/** "2024-03-01" vira "01/03/2024". */
export function dataBr(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** "01/03/2024" vira "2024-03-01"; data que não existe vira nulo. */
export function dataIso(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) {
    return null;
  }
  const [, dia, mes, ano] = m;
  const d = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  if (d.getUTCDate() !== Number(dia) || d.getUTCMonth() !== Number(mes) - 1) {
    return null;
  }
  return `${ano}-${mes}-${dia}`;
}

/** "A 06:00–14:00, B 14:00–22:00". */
export function textoDosTurnos(turnos: Turno[]): string {
  return turnos.map((t) => `${t.codigo} ${t.inicio}–${t.fim}`).join(', ');
}

/** O turno termina no dia seguinte quando o fim é menor ou igual ao início (014c RN-10). */
export function terminaNoDiaSeguinte(t: { inicio: string; fim: string }): boolean {
  return /^\d{2}:\d{2}$/.test(t.inicio) && /^\d{2}:\d{2}$/.test(t.fim) && t.fim <= t.inicio;
}

const NOMES_DOS_DIAS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

/** Os dias por extenso, como na 014a (014c RN-10). */
export function diasPorExtenso(dias: number[]): string {
  const ordem = [...new Set(dias)].sort((a, b) => a - b);
  const chave = ordem.join('');
  if (chave === '1234567') {
    return 'todos os dias';
  }
  if (chave === '12345') {
    return 'segunda a sexta';
  }
  if (chave === '123456') {
    return 'segunda a sábado';
  }
  const nomes = ordem.map((d) => NOMES_DOS_DIAS[d - 1]);
  return nomes.length <= 1 ? (nomes[0] ?? '') : `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}`;
}

/** "todos os dias" vira "Todos os dias". */
export function maiuscula(texto: string): string {
  return texto ? texto[0].toUpperCase() + texto.slice(1) : texto;
}

/** Os valores que valem para o modelo, na ordem em que aparecem no contrato (RN-4). */
export function linhasDaCobranca(c: Cobranca): { rotulo: string; valor: string }[] {
  const linhas: { rotulo: string; valor: string }[] = [];
  const add = (rotulo: string, valor: number | null) => {
    if (valor != null) {
      linhas.push({ rotulo, valor: reais(valor) });
    }
  };
  if (c.veiculos && c.veiculos.length > 0) {
    linhas.push({ rotulo: 'Veículos contratados', valor: textoDosVeiculos(c.veiculos) });
  } else {
    add('Valor mensal por veículo', c.valorMensalPorVeiculo);
    add('Valor mensal por micro', c.valorMensalMicro);
    add('Valor mensal por van', c.valorMensalVan);
  }
  add('Valor por viagem', c.valorPorViagem);
  add('Valor por km', c.valorPorKm);
  add('Mínimo mensal', c.minimoMensal);
  add('Viagem extra', c.valorViagemExtra);
  add('Glosa por viagem não realizada', c.glosaViagemNaoRealizada);
  if (c.glosaAtraso != null) {
    add('Glosa por atraso', c.glosaAtraso);
  } else {
    linhas.push({ rotulo: 'Glosa por atraso', valor: 'sem glosa' });
  }
  return linhas;
}

/** "4 ônibus × R$ 58.500,00" ou "1 micro × R$ 13.800,00 · 1 van × R$ 10.400,00" (014c CA-1). */
export function textoDosVeiculos(veiculos: VeiculoContratado[]): string {
  return veiculos
    .map((v) => `${v.quantidade} ${NOME_DO_TIPO[v.tipo]} × ${reais(v.valorMensal)}`)
    .join(' · ');
}

/** Dias entre hoje e a data (aaaa-mm-dd), no calendário. */
export function diasAte(iso: string, hoje: string): number {
  return Math.round(
    (Date.parse(`${iso}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86_400_000,
  );
}

/**
 * A situação como a lista e a ficha mostram (014c RN-1): "Vigente · encerra em 30/11/2026" com encerramento
 * marcado, e o tom da etiqueta (cor + ícone + texto).
 */
export function situacaoNaTela(c: {
  situacao: Situacao;
  encerramento?: string | null;
}): { texto: string; tom: string } {
  if (c.situacao === 'VIGENTE' && c.encerramento) {
    return { texto: `Vigente · encerra em ${dataBr(c.encerramento)}`, tom: 'vigente encerra' };
  }
  return { texto: ROTULO_DA_SITUACAO[c.situacao], tom: c.situacao.toLowerCase() };
}

/** Os 14 dígitos do CNPJ com os verificadores certos (014c RN-4). */
export function cnpjValido(texto: string): boolean {
  const d = texto.replace(/\D/g, '');
  if (d.length !== 14 || /^(\d)\1+$/.test(d)) {
    return false;
  }
  const verificador = (ate: number) => {
    let soma = 0;
    let peso = ate - 7;
    for (let i = 0; i < ate; i++) {
      soma += Number(d[i]) * peso;
      peso = peso === 2 ? 9 : peso - 1;
    }
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return verificador(12) === Number(d[12]) && verificador(13) === Number(d[13]);
}

/** "11222333000181" vira "11.222.333/0001-81"; outro tamanho fica como está. */
export function formatarCnpj(texto: string): string {
  const d = texto.replace(/\D/g, '');
  if (d.length !== 14) {
    return texto.trim();
  }
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

/** DDD + 8 ou 9 dígitos vira "(31) 90000-0101"; fora disso, nulo. */
export function formatarTelefone(texto: string): string | null {
  const d = texto.replace(/\D/g, '');
  if ((d.length !== 10 && d.length !== 11) || d[0] === '0') {
    return null;
  }
  const numero = d.slice(2);
  const meio = numero.length - 4;
  return `(${d.slice(0, 2)}) ${numero.slice(0, meio)}-${numero.slice(meio)}`;
}

/** A data-base "dd/mm" que existe em todos os anos (29/02 não). */
export function dataBaseValida(texto: string): boolean {
  const m = /^(\d{2})\/(\d{2})$/.exec(texto.trim());
  if (!m) {
    return false;
  }
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const maximo = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1];
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= maximo;
}

/**
 * As linhas de uma entrada do histórico como a ficha mostra (014c RN-22): "Turno A: 06:00–14:00 →
 * 05:30–14:00", "Incluiu o turno 3º 00:00–06:00", "Encerrou o contrato em 30/11/2026".
 */
export function linhasDaEntrada(e: EntradaDoHistorico): string[] {
  const motivo = e.motivo ? ` · ${e.motivo}` : '';
  const acao = e.detalhe?.['acao'];
  if (acao === 'encerramento') {
    const data = e.alteracoes[0]?.depois ?? '';
    return [`Encerrou o contrato em ${data}${motivo}`];
  }
  if (acao === 'cancelamento_do_encerramento') {
    return [`Cancelou o encerramento${motivo}`];
  }
  const quem = e.entidade === 'cliente' ? 'o cliente' : 'o contrato';
  switch (e.operacao) {
    case 'criacao':
      return [`Cadastrou ${quem}`, ...e.alteracoes.map((a) => textoDoCampo(a, true))];
    case 'desativacao':
      return [`Desativou o cliente${motivo}`];
    case 'reativacao':
      return ['Reativou o cliente'];
    default: {
      const linhas = e.alteracoes.map((a) => textoDoCampo(a, false));
      if (motivo && linhas.length > 0) {
        linhas[linhas.length - 1] += motivo;
      }
      return linhas;
    }
  }
}

function textoDoCampo(a: AlteracaoDoHistorico, criacao: boolean): string {
  const turno = /^Turno (.+)$/.exec(a.campo);
  if (turno && a.antes == null) {
    return `Incluiu o turno ${turno[1]} ${a.depois}`;
  }
  if (turno && a.depois == null) {
    return `Removeu o turno ${turno[1]}`;
  }
  if (criacao) {
    return `${a.campo}: ${a.depois}`;
  }
  return `${a.campo}: ${a.antes ?? 'vazio'} → ${a.depois ?? 'vazio'}`;
}
