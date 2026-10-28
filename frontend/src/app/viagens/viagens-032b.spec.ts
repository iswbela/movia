import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { ResumoDaOcorrencia } from '../ocorrencias/ocorrencia';
import { AcoesDasViagens } from './acoes-da-viagem';
import {
  atrasoCalculado,
  descricaoDaLinha,
  descricaoDoCartaoDeMotorista,
  descricaoDoCartaoDeOnibus,
  destinoDaNova,
  dicaDaData,
  dicaDoQueFalta,
  nomeDoMes,
  rotuloDoCartaoDeOnibus,
  rotulosDosClientes,
  textoDaChegada,
  textoDoAtrasoCalculado,
} from './formulario-no-design';
import { ListaDeViagens } from './lista-de-viagens';
import { DadosDoModal, ModalDaViagem } from './modal-da-viagem';
import { PainelDaViagem } from './painel-da-viagem';
import { PainelDeCorrecao } from './painel-de-correcao';
import { DadosDoPainelDeEdicao, FALHA_AO_SALVAR, PainelDeEdicao } from './painel-de-edicao';
import {
  cartoesDaViagem,
  etapasDaViagem,
  fatosDaViagem,
  linhaDoCabecalho,
  pilulaDoAtraso,
  problemasDaViagem,
  rotuloDoDia,
  situacaoDoPainel,
} from './painel-no-design';
import { ContratoDaNova, OpcaoDeEscolha, ResumoDaViagem, Viagem } from './viagem';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** A rota da lista, sem a tela, para conferir o endereço depois de criar. */
@Component({ template: '' })
class Vazio {}

/** O relógio da demo: terça, 06/10/2026, 06:40 em Brasília. */
const RELOGIO_DA_DEMO = { agora: () => new Date('2026-10-06T09:40:00Z') };
const HOJE = '2026-10-06';
const AMANHA = '2026-10-07';
const ONTEM = '2026-10-05';

function resumo(
  numero: string,
  data: string,
  status: ResumoDaViagem['status'],
  extra: Partial<ResumoDaViagem> = {},
): ResumoDaViagem {
  return {
    id: `v${data}-${numero}`,
    numero,
    codigo: `V-${data.replaceAll('-', '')}-${numero}`,
    data,
    saidaPrevista: '18:05',
    saidaReal: null,
    contratoId: 'ct9',
    contrato: 'CT-2025-009',
    clienteId: 'c9',
    cliente: 'Atlas Log — Centro de Distribuição',
    linhaId: 'l402',
    linha: '402',
    turno: 'ADM',
    sentido: 'volta',
    tipo: 'regular',
    veiculoId: 'o1016',
    veiculo: '1016',
    motoristaId: 'mPaulo',
    motorista: 'Paulo Barbosa',
    passageirosEmbarcados: null,
    passageirosPrevistos: 13,
    status,
    atrasoMin: 0,
    acimaDaTolerancia: false,
    motivo: null,
    ...extra,
  };
}

const PONTOS_402 = [
  { ordem: 1, nome: 'Contagem (Centro)', minutosAntesDaChegada: 25 },
  { ordem: 2, nome: 'Av. João César, 100', minutosAntesDaChegada: 12 },
  { ordem: 3, nome: 'CD Atlas', minutosAntesDaChegada: 0 },
];

function detalhe(r: ResumoDaViagem, extra: Partial<Viagem> = {}): Viagem {
  return {
    resumo: r,
    linhaNome: 'Contagem (Centro) → CD Atlas',
    toleranciaAtrasoMin: 10,
    chegadaPrevista: '18:30',
    chegadaReal: null,
    kmPrevisto: 11,
    kmInicial: null,
    kmFinal: null,
    kmRodado: null,
    observacao: null,
    trechos: [],
    pontos: PONTOS_402,
    exclusao: null,
    turnoId: 'tADM',
    versao: 3,
    complemento: {
      contatoDoCliente: 'Diego Furtado',
      onibus: [{ id: 'o1016', prefixo: '1016', tipo: 'van', lugares: 16, ano: 2023 }],
      motorista: { id: 'mPaulo', cnh: 'D', situacao: 'documentos em dia' },
      avulsa: false,
    },
    ...extra,
  };
}

const V007: ResumoDaViagem = resumo('007', HOJE, 'concluida', {
  saidaPrevista: '05:10',
  saidaReal: '05:10',
  cliente: 'Metalúrgica Ferrovale',
  contrato: 'CT-2023-011',
  linhaId: 'l302',
  linha: '302',
  turno: '1º',
  sentido: 'ida',
  veiculoId: 'o1007',
  veiculo: '1007',
  motoristaId: 'mVinicius',
  motorista: 'Vinícius Lima',
  passageirosEmbarcados: 32,
  passageirosPrevistos: 36,
  atrasoMin: 41,
  acimaDaTolerancia: true,
});

const DETALHE_007: Viagem = {
  resumo: V007,
  linhaNome: 'Contagem (Cidade Industrial) → Ferrovale',
  toleranciaAtrasoMin: 10,
  chegadaPrevista: '05:50',
  chegadaReal: '06:31',
  kmPrevisto: 22,
  kmInicial: null,
  kmFinal: null,
  kmRodado: 23,
  observacao: 'O 1009 quebrou no ponto 2 (Av. Babita Camargos, 800) às 05:28.',
  trechos: [
    {
      ordem: 1,
      veiculoId: 'o1009',
      veiculo: '1009',
      inicio: '05:10',
      fim: '05:28',
      kmInicial: 778303,
      kmFinal: 778310,
      observacao: 'Quebrou no ponto 2',
    },
    {
      ordem: 2,
      veiculoId: 'o1007',
      veiculo: '1007',
      inicio: '06:05',
      fim: '06:31',
      kmInicial: 270361,
      kmFinal: 270377,
      observacao: null,
    },
  ],
  pontos: [
    { ordem: 1, nome: 'Praça da CEMIG', minutosAntesDaChegada: 40 },
    { ordem: 2, nome: 'Av. Babita Camargos, 800', minutosAntesDaChegada: 35 },
    { ordem: 3, nome: 'Bairro Jardim Riacho', minutosAntesDaChegada: 29 },
    { ordem: 4, nome: 'Trevo de Betim', minutosAntesDaChegada: 24 },
    { ordem: 5, nome: 'Portaria — Metalúrgica Ferrovale', minutosAntesDaChegada: 0 },
  ],
  exclusao: null,
  turnoId: 't1',
  versao: 1,
  complemento: {
    contatoDoCliente: 'Sílvia Rangel',
    onibus: [
      { id: 'o1007', prefixo: '1007', tipo: 'onibus', lugares: 46, ano: 2018 },
      { id: 'o1009', prefixo: '1009', tipo: 'onibus', lugares: 46, ano: 2017 },
    ],
    motorista: { id: 'mVinicius', cnh: 'D', situacao: 'documentos em dia' },
    avulsa: false,
  },
};

const OC_0405: ResumoDaOcorrencia = {
  id: 'oc5',
  numero: 'OC-0405',
  data: HOJE,
  hora: '05:28',
  tipo: 'quebra',
  gravidade: 'alta',
  status: 'em_tratamento',
  veiculoId: 'o1009',
  veiculo: '1009',
  linha: '302',
  viagemId: V007.id,
  viagem: '007',
  responsavel: 'Júlio Ramos (tráfego)',
};

const V037 = resumo('037', AMANHA, 'programada');
const DETALHE_037 = detalhe(V037);

const CONTRATO_ATLAS: ContratoDaNova = {
  id: 'ct9',
  numero: 'CT-2025-009',
  cliente: 'Atlas Log — Centro de Distribuição',
  vigenciaInicio: '2025-01-01',
  vigenciaFim: '2027-12-31',
  turnos: [
    { id: 'tADM', codigo: 'ADM', inicio: '07:30', fim: '17:30' },
    { id: 'tNoite', codigo: 'Noite', inicio: '18:00', fim: '23:00' },
  ],
  linhas: [
    { id: 'l401', codigo: '401', nome: 'Betim → CD Atlas', duracaoMin: 40, km: 20 },
    { id: 'l402', codigo: '402', nome: 'Contagem (Centro) → CD Atlas', duracaoMin: 25, km: 11 },
  ],
};
const CONTRATO_FERROVALE: ContratoDaNova = {
  ...CONTRATO_ATLAS,
  id: 'ct3',
  numero: 'CT-2023-011',
  cliente: 'Metalúrgica Ferrovale',
  turnos: [{ id: 't1', codigo: '1º', inicio: '05:00', fim: '14:00' }],
  linhas: [{ id: 'l302', codigo: '302', nome: 'Contagem → Ferrovale', duracaoMin: 40, km: 22 }],
};

const opcao = (
  id: string,
  rotulo: string,
  grupo: OpcaoDeEscolha['grupo'],
  extra: Partial<OpcaoDeEscolha> = {},
): OpcaoDeEscolha => ({ id, rotulo, grupo, motivo: null, descricao: null, ...extra });

const VEICULOS: OpcaoDeEscolha[] = [
  opcao('o1018', '1018', 'SUGERIDO', { tipo: 'van', lugares: 16, ano: 2024 }),
  opcao('o1020', '1020', 'SUGERIDO', { tipo: 'micro', lugares: 28, ano: 2022 }),
  opcao('o1012', '1012', 'OUTRO', {
    tipo: 'van',
    lugares: 10,
    ano: 2020,
    motivo: 'O 1012 tem 10 lugares para 12 passageiros previstos.',
  }),
  opcao('o1016', '1016', 'INDISPONIVEL', {
    tipo: 'van',
    lugares: 16,
    ano: 2023,
    motivo: 'já está na volta das 18:05',
    recusa: 'O ônibus 1016 já está na volta das 18:05 — escolha outro.',
  }),
  opcao('o1009', '1009', 'INDISPONIVEL', {
    tipo: 'onibus',
    lugares: 46,
    ano: 2017,
    motivo: 'na oficina',
  }),
];
/** Na edição da 037, a 1016 dela não conta como ocupada. */
const VEICULOS_NA_EDICAO: OpcaoDeEscolha[] = [
  opcao('o1016', '1016', 'SUGERIDO', { tipo: 'van', lugares: 16, ano: 2023 }),
  ...VEICULOS.filter((v) => v.id !== 'o1016'),
];
const MOTORISTAS: OpcaoDeEscolha[] = [
  opcao('mAnderson', 'Anderson Rodrigues', 'SUGERIDO', { cnh: 'D' }),
  opcao('mBeatriz', 'Beatriz Souza', 'SUGERIDO', { cnh: 'E' }),
  opcao('mPaulo', 'Paulo Barbosa', 'INDISPONIVEL', {
    cnh: 'D',
    motivo: 'já está na volta das 18:05',
    recusa: 'Paulo Barbosa já está na volta das 18:05 — escolha outro.',
  }),
  opcao('mRogerio', 'Rogério Campos', 'INDISPONIVEL', {
    cnh: 'D',
    motivo: 'exame toxicológico vencido',
  }),
];

const texto = (el: Element | null | undefined) =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function sessao(codigo: string, nome = 'Sr. Lessa') {
  return {
    usuario: { nome },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

describe('Painel da viagem no design: contas (demanda 032b)', () => {
  it('CA-1: cabeçalho, linha do tempo, cartões, fatos e problemas da 007 com trechos', () => {
    expect(rotuloDoDia(HOJE)).toBe('Ter 06/10/2026');
    expect(situacaoDoPainel(DETALHE_007)).toMatchObject({ rotulo: 'atrasada', icone: '!' });
    expect(pilulaDoAtraso(DETALHE_007)).toBe('41 min de atraso');
    expect(linhaDoCabecalho(DETALHE_007)).toBe(
      'Linha 302 · Contagem (Cidade Industrial) → Ferrovale · Metalúrgica Ferrovale · turno 1º · ida',
    );

    const etapas = etapasDaViagem(DETALHE_007, HOJE, '06:40');
    expect(etapas.map((e) => `${e.hora} ${e.titulo} | ${e.descricao} | ${e.cor}`)).toEqual([
      '05:10 Saída | Praça da CEMIG · prevista 05:10, real 05:10 | feito',
      '05:15 Embarque | Av. Babita Camargos, 800 | feito',
      '05:21 Embarque | Bairro Jardim Riacho | feito',
      '05:26 Embarque | Trevo de Betim | feito',
      '05:28 Ônibus 1009 deixou a viagem | Quebrou no ponto 2 | problema',
      '06:05 Ônibus 1007 assume |  | feito',
      '06:31 Chegada | Portaria — Metalúrgica Ferrovale · prevista 05:50, real 06:31 (+41 min) | problema',
    ]);

    expect(cartoesDaViagem(DETALHE_007).map((c) => ({ ...c, link: undefined }))).toEqual([
      {
        rotulo: 'Ônibus',
        rotuloLigado: { texto: '1009', link: ['/onibus', 'o1009'] },
        valor: '05:10 → 05:28',
        link: undefined,
        complemento: 'Quebrou no ponto 2',
      },
      {
        rotulo: 'Ônibus',
        rotuloLigado: { texto: '1007', link: ['/onibus', 'o1007'] },
        valor: '06:05 → 06:31',
        link: undefined,
        complemento: null,
      },
      {
        rotulo: 'Motorista',
        rotuloLigado: null,
        valor: 'Vinícius Lima',
        link: undefined,
        complemento: 'CNH D · documentos em dia',
      },
    ]);
    expect(fatosDaViagem(DETALHE_007)).toEqual([
      { rotulo: 'Passageiros', valor: '32 de 36 embarcados' },
      { rotulo: 'Km rodado', valor: '23 km (7 no 1009 e 16 no 1007)' },
      { rotulo: 'Tipo', valor: 'Regular, da escala' },
      { rotulo: 'Contato do cliente', valor: 'Sílvia Rangel · Metalúrgica Ferrovale' },
      {
        rotulo: 'Observação',
        valor: 'O 1009 quebrou no ponto 2 (Av. Babita Camargos, 800) às 05:28.',
      },
    ]);
    expect(problemasDaViagem(DETALHE_007)).toEqual(['Atraso de 41 min']);
    expect(
      problemasDaViagem({ ...DETALHE_007, resumo: { ...V007, motivo: 'Trânsito intenso' } }),
    ).toEqual(['Atraso de 41 min — Trânsito intenso']);
  });

  it('CA-2: a 037 programada de D+1, com a volta ao contrário, o ônibus do cadastro e os km previstos', () => {
    expect(rotuloDoDia(AMANHA)).toBe('Qua 07/10/2026');
    expect(situacaoDoPainel(DETALHE_037)).toMatchObject({ rotulo: 'programada', icone: '○' });
    expect(pilulaDoAtraso(DETALHE_037)).toBeNull();
    expect(linhaDoCabecalho(DETALHE_037)).toBe(
      'Linha 402 · Contagem (Centro) → CD Atlas · Atlas Log — Centro de Distribuição · turno ADM · volta',
    );
    const etapas = etapasDaViagem(DETALHE_037, HOJE, '06:40');
    expect(etapas.map((e) => `${e.hora} ${e.titulo} | ${e.descricao}`)).toEqual([
      '18:05 Saída | CD Atlas · prevista 18:05',
      '18:17 Embarque | Av. João César, 100',
      '18:30 Chegada | Contagem (Centro) · prevista 18:30',
    ]);
    expect(etapas.every((e) => e.cor === 'pendente')).toBe(true);
    expect(cartoesDaViagem(DETALHE_037).map((c) => `${c.valor} · ${c.complemento}`)).toEqual([
      '1016 · van · 16 lugares · 2023',
      'Paulo Barbosa · CNH D · documentos em dia',
    ]);
    expect(fatosDaViagem(DETALHE_037)).toEqual([
      { rotulo: 'Passageiros', valor: '13 previstos' },
      { rotulo: 'Km rodado', valor: '11 km previstos' },
      { rotulo: 'Tipo', valor: 'Regular, da escala' },
      {
        rotulo: 'Contato do cliente',
        valor: 'Diego Furtado · Atlas Log — Centro de Distribuição',
      },
    ]);
    expect(problemasDaViagem(DETALHE_037)).toEqual([]);

    // RN-4 e RN-5: sem ônibus nem motorista, "A definir"; sem contato, o fato não aparece; avulsa e extra.
    const semNada = detalhe(
      { ...V037, veiculoId: null, veiculo: null, motoristaId: null, motorista: null },
      { complemento: { contatoDoCliente: null, onibus: [], motorista: null, avulsa: true } },
    );
    expect(cartoesDaViagem(semNada).map((c) => `${c.valor} · ${c.complemento}`)).toEqual([
      'A definir · escolha em Editar',
      'A definir · escolha em Editar',
    ]);
    expect(fatosDaViagem(semNada).map((f) => f.rotulo)).not.toContain('Contato do cliente');
    expect(fatosDaViagem(semNada)[2].valor).toBe('Regular avulsa');
    expect(fatosDaViagem(detalhe({ ...V037, tipo: 'extra' }))[2].valor).toBe('Viagem extra');
    // O motivo de não poder dirigir entra no lugar de "documentos em dia" (011b).
    const vencido = detalhe(V037, {
      complemento: {
        ...DETALHE_037.complemento!,
        motorista: { id: 'mPaulo', cnh: 'D', situacao: 'exame toxicológico vencido' },
      },
    });
    expect(cartoesDaViagem(vencido)[1].complemento).toBe('CNH D · exame toxicológico vencido');
  });

  it('CA-3: cancelada, excluída e não realizada; na em andamento, a primeira etapa pendente fica azul', () => {
    const cancelada = detalhe({ ...V037, status: 'cancelada', motivo: 'Cliente cancelou' });
    expect(situacaoDoPainel(cancelada)).toMatchObject({ rotulo: 'cancelada', riscado: true });
    expect(etapasDaViagem(cancelada, HOJE, '06:40')).toEqual([
      { hora: '18:05', titulo: 'Saída prevista', descricao: 'CD Atlas', cor: 'pendente' },
      { hora: '—', titulo: 'Viagem cancelada', descricao: 'Cliente cancelou', cor: 'problema' },
    ]);
    expect(fatosDaViagem(cancelada)[1].valor).toBe('0 km');

    const excluida = detalhe(resumo('003', ONTEM, 'concluida'), {
      exclusao: { em: '2026-10-06T09:45:00Z', por: 'Sr. Lessa', motivo: 'Lançada em duplicidade' },
    });
    expect(situacaoDoPainel(excluida)).toMatchObject({ rotulo: 'excluída', icone: '–' });
    expect(etapasDaViagem(excluida, HOJE, '06:40')[1]).toEqual({
      hora: '—',
      titulo: 'Viagem excluída',
      descricao: 'Excluída por Sr. Lessa em 06/10/2026, 06:45 — Lançada em duplicidade.',
      cor: 'problema',
    });
    expect(fatosDaViagem(excluida)[1].valor).toBe('0 km');

    const naoRealizada = detalhe(
      resumo('010', '2026-09-08', 'nao_realizada', {
        motivo: 'Quebra do veículo sem reserva disponível a tempo',
      }),
    );
    expect(situacaoDoPainel(naoRealizada)).toMatchObject({ rotulo: 'não realizada', icone: '×' });
    expect(etapasDaViagem(naoRealizada, HOJE, '06:40')).toEqual([
      {
        hora: '18:05',
        titulo: 'Não saiu',
        descricao: 'Quebra do veículo sem reserva disponível a tempo',
        cor: 'problema',
      },
    ]);
    expect(problemasDaViagem(naoRealizada)).toEqual([
      'Quebra do veículo sem reserva disponível a tempo',
    ]);

    const andamento = detalhe(
      resumo('012', HOJE, 'em_andamento', { saidaPrevista: '06:20', saidaReal: '06:21' }),
      { chegadaPrevista: '06:45' },
    );
    expect(etapasDaViagem(andamento, HOJE, '06:40').map((e) => `${e.hora} ${e.cor}`)).toEqual([
      '06:21 feito',
      '06:32 feito',
      '06:45 agora',
    ]);
  });
});

describe('Formulários e modais no design: contas (demanda 032b)', () => {
  it('CA-4 e CA-6: as dicas, a linha, a chegada, os cartões e as pílulas de cliente', () => {
    expect(dicaDoQueFalta({ contratoId: '', linhaId: '', data: '', saida: '' })).toBe(
      'Falta o cliente, a linha, a data e o horário.',
    );
    expect(dicaDoQueFalta({ contratoId: 'ct9', linhaId: '', data: '', saida: '17:50' })).toBe(
      'Falta a linha e a data.',
    );
    expect(dicaDoQueFalta({ contratoId: 'ct9', linhaId: 'l', data: AMANHA, saida: '17:50' })).toBe(
      null,
    );
    expect(dicaDaData(ONTEM, '17:50', HOJE, '06:40')).toBe('A data já passou.');
    expect(dicaDaData(HOJE, '06:40', HOJE, '06:40')).toBe(
      'Para hoje, a saída precisa ser depois das 06:40.',
    );
    expect(dicaDaData(HOJE, '06:41', HOJE, '06:40')).toBeNull();
    expect(descricaoDaLinha(CONTRATO_ATLAS.linhas[1])).toBe(
      'Contagem (Centro) → CD Atlas · 11 km · 25 min',
    );
    expect(descricaoDaLinha(null)).toBe('Escolha a linha do contrato.');
    expect(textoDaChegada('18:15', CONTRATO_ATLAS.linhas[1], AMANHA)).toBe(
      'Chega às 18:15 · a linha 402 leva 25 min · qua 07/10',
    );
    expect(rotuloDoCartaoDeOnibus(VEICULOS[0])).toBe('Van 1018');
    expect(descricaoDoCartaoDeOnibus(VEICULOS[0])).toBe('16 lug. · 2024 · livre, docs em dia');
    expect(descricaoDoCartaoDeMotorista(MOTORISTAS[0])).toBe('CNH D · livre neste horário');
    expect(
      Array.from(
        rotulosDosClientes([
          CONTRATO_ATLAS,
          { ...CONTRATO_ATLAS, id: 'ct10', numero: 'CT-2026-002' },
          CONTRATO_FERROVALE,
        ]).values(),
      ),
    ).toEqual([
      'Atlas Log — Centro de Distribuição · CT-2025-009',
      'Atlas Log — Centro de Distribuição · CT-2026-002',
      'Metalúrgica Ferrovale',
    ]);
  });

  it('CA-9: o atraso calculado como no servidor; RN-12: a aba e o período da nova; os meses', () => {
    expect(atrasoCalculado('04:45', '05:50', '04:47', '06:04')).toBe(14);
    expect(atrasoCalculado('04:45', '05:50', '04:47', '05:58')).toBe(8);
    expect(atrasoCalculado('04:45', '05:50', null, '05:40')).toBe(0);
    expect(atrasoCalculado('23:30', '00:10', '23:35', '00:20')).toBe(10);
    expect(textoDoAtrasoCalculado(14, 10)).toBe(
      'Atraso calculado: 14 min (acima da tolerância de 10 min)',
    );
    expect(textoDoAtrasoCalculado(8, 10)).toBe('Atraso calculado: 8 min (dentro da tolerância)');
    expect(textoDoAtrasoCalculado(0, 10)).toBe('Chegou no horário');

    expect(destinoDaNova(HOJE, HOJE)).toEqual({ aba: 'hoje', periodo: null, de: null, ate: null });
    expect(destinoDaNova(AMANHA, HOJE).periodo).toBe('amanha');
    expect(destinoDaNova('2026-10-13', HOJE).periodo).toBe('proximos-7');
    expect(destinoDaNova('2026-11-05', HOJE).periodo).toBe('proximos-30');
    expect(destinoDaNova('2026-12-01', HOJE)).toEqual({
      aba: 'marcadas',
      periodo: 'personalizado',
      de: '2026-12-01',
      ate: '2026-12-01',
    });
    expect(nomeDoMes('2026-09-29')).toBe('setembro');
    expect(nomeDoMes(ONTEM)).toBe('outubro');
  });
});

describe('Painel da viagem no design, na tela (demanda 032b)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil = 'diretor') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useValue: RELOGIO_DA_DEMO },
        provideRouter([
          {
            path: 'viagens',
            component: ListaDeViagens,
            children: [{ path: ':id', component: PainelDaViagem }],
          },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    tela = harness.routeNativeElement as HTMLElement;
  }

  async function atualizar() {
    for (let i = 0; i < 3; i++) {
      harness.detectChanges();
      await harness.fixture.whenStable();
      await Promise.resolve();
    }
    harness.detectChanges();
  }

  afterEach(() => http.verify());

  const painel = () => tela.querySelector('.painel')!;
  const rodape = () => Array.from(painel().querySelectorAll('.rodape button')).map(texto);

  async function abrirA007(perfil = 'diretor', ocorrencias: 'ok' | 'erro' = 'ok') {
    await abrir(`/viagens/${V007.id}?aba=hoje`, perfil);
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush([V007]);
    http.expectOne(`/api/viagens/${V007.id}`).flush(DETALHE_007);
    http.expectOne(`/api/viagens/${V007.id}/historico`).flush([]);
    const oc = http.expectOne(`/api/ocorrencias?viagem=${V007.id}`);
    if (ocorrencias === 'ok') {
      oc.flush([OC_0405]);
    } else {
      oc.flush({}, { status: 500, statusText: 'erro' });
    }
    await atualizar();
  }

  it('CA-1: o painel da 007 com a linha do tempo, os cartões, os fatos, os problemas e o rodapé', async () => {
    await abrirA007();
    expect(texto(painel().querySelector('.dia'))).toBe('Ter 06/10/2026');
    expect(texto(painel().querySelector('h2'))).toBe('Viagem 007');
    expect(Array.from(painel().querySelectorAll('.titulo .pilula')).map(texto)).toEqual([
      '!atrasada',
      '41 min de atraso',
    ]);
    expect(texto(painel().querySelector('.linha-da-viagem'))).toBe(
      'Linha 302 · Contagem (Cidade Industrial) → Ferrovale · Metalúrgica Ferrovale · turno 1º · ida',
    );
    const etapas = Array.from(painel().querySelectorAll('.etapa'));
    expect(etapas.map((e) => texto(e.querySelector('.hora')))).toEqual([
      '05:10',
      '05:15',
      '05:21',
      '05:26',
      '05:28',
      '06:05',
      '06:31',
    ]);
    expect(texto(etapas[4])).toContain('Ônibus 1009 deixou a viagem');
    expect(etapas[6].classList).toContain('problema');
    expect(etapas[6].classList).toContain('ultima');
    expect(painel().querySelector('a.ver-no-mapa')!.getAttribute('href')).toBe('/mapa?linha=302');

    expect(
      Array.from(painel().querySelectorAll('.cartao')).map(
        (c) =>
          `${texto(c.querySelector('.rotulo'))} | ${texto(c.querySelector('.valor'))}${texto(c.querySelector('.complemento'))}`,
      ),
    ).toEqual([
      'Ônibus 1009 | 05:10 → 05:28· Quebrou no ponto 2',
      'Ônibus 1007 | 06:05 → 06:31',
      'Motorista | Vinícius Lima· CNH D · documentos em dia',
    ]);
    expect(painel().querySelector('a[href="/onibus/o1009"]')).not.toBeNull();
    expect(painel().querySelector('a[href="/motoristas/mVinicius"]')).not.toBeNull();
    expect(Array.from(painel().querySelectorAll('.fatos dd')).map(texto)).toEqual([
      '32 de 36 embarcados',
      '23 km (7 no 1009 e 16 no 1007)',
      'Regular, da escala',
      'Sílvia Rangel · Metalúrgica Ferrovale',
      'O 1009 quebrou no ponto 2 (Av. Babita Camargos, 800) às 05:28.',
    ]);
    expect(Array.from(painel().querySelectorAll('.caixa-de-problema')).map(texto)).toEqual([
      'Atraso de 41 min',
      'OC-0405 · Quebra · Em tratamento',
    ]);
    expect(painel().querySelector('.caixa-de-problema a[href="/ocorrencias/oc5"]')).not.toBeNull();
    expect(rodape()).toEqual(['Editar', 'Marcar como não realizada', 'Excluir']);
    for (const ausente of [
      'V-20261006-007',
      'Contrato e linha',
      'Pontos de embarque',
      'Em breve',
    ]) {
      expect(texto(painel())).not.toContain(ausente);
    }
  });

  it('CA-2: a 037 programada com "Cancelar viagem" no rodapé e "Nenhum problema registrado."', async () => {
    await abrir(`/viagens/${V037.id}?aba=marcadas`);
    http.expectOne('/api/viagens?aba=marcadas&excluidas=true').flush([V037]);
    http.expectOne(`/api/viagens/${V037.id}`).flush(DETALHE_037);
    http.expectOne(`/api/viagens/${V037.id}/historico`).flush([]);
    http.expectOne(`/api/ocorrencias?viagem=${V037.id}`).flush([]);
    await atualizar();
    expect(texto(painel().querySelector('.dia'))).toBe('Qua 07/10/2026');
    expect(texto(painel().querySelector('.titulo .pilula'))).toBe('○programada');
    expect(
      Array.from(painel().querySelectorAll('.etapa')).every((e) =>
        e.classList.contains('pendente'),
      ),
    ).toBe(true);
    expect(texto(painel())).toContain('Nenhum problema registrado.');
    expect(texto(painel())).toContain('Nenhuma alteração registrada.');
    expect(rodape()).toEqual(['Editar', 'Cancelar viagem', 'Excluir']);
  });

  it('CA-3: a cancelada riscada, sem rodapé, e a excluída com a etapa e sem rodapé', async () => {
    await abrir(`/viagens/${V037.id}?aba=marcadas`);
    http.expectOne('/api/viagens?aba=marcadas&excluidas=true').flush([]);
    http
      .expectOne(`/api/viagens/${V037.id}`)
      .flush(detalhe({ ...V037, status: 'cancelada', motivo: 'Cliente cancelou' }));
    http.expectOne(`/api/viagens/${V037.id}/historico`).flush([]);
    http.expectOne(`/api/ocorrencias?viagem=${V037.id}`).flush([]);
    await atualizar();
    const pilula = painel().querySelector('.titulo .pilula')!;
    expect(texto(pilula)).toBe('⊘cancelada');
    expect(pilula.classList).toContain('riscado');
    expect(
      Array.from(painel().querySelectorAll('.etapa')).map(
        (e) =>
          `${texto(e.querySelector('.hora'))} ${texto(e.querySelector('.texto b'))} | ${texto(e.querySelector('.descricao'))}`,
      ),
    ).toEqual(['18:05 Saída prevista | CD Atlas', '— Viagem cancelada | Cliente cancelou']);
    expect(painel().querySelector('.rodape')).toBeNull();
  });

  it('CA-16: o administrativo vê o painel sem rodapé; o tráfego não tem "Excluir" na que já aconteceu', async () => {
    await abrirA007('administrativo');
    expect(texto(painel())).toContain('Linha do tempo');
    expect(painel().querySelector('.rodape')).toBeNull();

    TestBed.resetTestingModule();
    await abrirA007('trafego');
    expect(rodape()).toEqual(['Editar', 'Marcar como não realizada']);
  });

  it('CA-18: esqueleto, erro com "Tentar de novo" e as ocorrências falhando com a caixa do atraso', async () => {
    await abrir(`/viagens/${V007.id}?aba=hoje`);
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush([V007]);
    http.expectOne(`/api/viagens/${V007.id}/historico`).flush([]);
    http.expectOne(`/api/ocorrencias?viagem=${V007.id}`).flush([]);
    await atualizar();
    expect(painel().querySelector('[aria-busy="true"] .esqueleto')).not.toBeNull();
    http.expectOne(`/api/viagens/${V007.id}`).flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(painel().querySelector('[role="alert"] h2'))).toBe(
      'Não foi possível carregar a viagem.',
    );
    Array.from(painel().querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => texto(b) === 'Tentar de novo')!
      .click();
    http.expectOne(`/api/viagens/${V007.id}`).flush(DETALHE_007);
    await atualizar();
    expect(texto(painel().querySelector('h2'))).toBe('Viagem 007');

    TestBed.resetTestingModule();
    await abrirA007('diretor', 'erro');
    expect(Array.from(painel().querySelectorAll('.caixa-de-problema')).map(texto)).toEqual([
      'Atraso de 41 min',
    ]);
    expect(texto(painel().querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar as ocorrências.',
    );
    (painel().querySelector('.tentar') as HTMLElement).click();
    http.expectOne(`/api/ocorrencias?viagem=${V007.id}`).flush([OC_0405]);
    await atualizar();
    expect(painel().querySelectorAll('.caixa-de-problema')).toHaveLength(2);
  });
});

describe('Painel "Nova viagem" e "Editar" no design (demanda 032b)', () => {
  let fixture: ComponentFixture<PainelDeEdicao>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(dados: DadosDoPainelDeEdicao) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PainelDeEdicao],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useValue: RELOGIO_DA_DEMO },
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelDeEdicao);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
    http.expectOne('/api/viagens/opcoes-da-nova').flush([CONTRATO_ATLAS, CONTRATO_FERROVALE]);
    await atualizar();
  }

  async function atualizar() {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  }

  afterEach(() => http.verify());

  const grupo = (nome: string) => tela.querySelector(`[aria-labelledby="mv-rotulo-${nome}"]`)!;
  const pilulas = (nome: string) => Array.from(grupo(nome).querySelectorAll('.pilula'));
  const marcadas = (nome: string) =>
    pilulas(nome)
      .filter((p) => p.classList.contains('marcada'))
      .map(texto);
  async function clicar(el: Element | undefined) {
    (el as HTMLElement).click();
    await atualizar();
  }
  const pilula = (nome: string, rotulo: string) => pilulas(nome).find((p) => texto(p) === rotulo);
  const doCartao = (c: Element | undefined) =>
    `${texto(c?.querySelector('b'))} | ${texto(c?.querySelector('span'))}`;
  const cartao = (nome: string, rotulo: string) =>
    Array.from(grupo(nome).querySelectorAll('.cartao')).find((c) =>
      texto(c.querySelector('b')).startsWith(rotulo),
    );
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;
  const dica = () => texto(tela.querySelector('.rodape .dica'));
  const confirmacao = () => tela.querySelector('.confirmacao');

  async function digitar(controle: string, valor: string) {
    const el = tela.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      `[formcontrolname="${controle}"]`,
    )!;
    el.value = valor;
    el.dispatchEvent(new Event('input'));
    await atualizar();
  }

  const sugestoes = () =>
    http.match((r) => r.url === '/api/viagens/sugestoes').filter((t) => !t.cancelled);
  function responderAsListas(veiculos = VEICULOS, motoristas = MOTORISTAS) {
    const pedidos = sugestoes();
    pedidos.find((r) => r.request.params.get('campo') === 'veiculo')!.flush(veiculos);
    pedidos.find((r) => r.request.params.get('campo') === 'motorista')!.flush(motoristas);
  }

  /** CA-4: Atlas Log, 402, 07/10/2026, 17:50, Volta, ADM e 12 passageiros. */
  async function preencherANova() {
    await montar({ modo: 'nova' });
    await clicar(pilula('cliente', 'Atlas Log — Centro de Distribuição'));
    await clicar(pilula('linha', '402'));
    await digitar('data', AMANHA);
    await digitar('saida', '17:50');
    await clicar(pilula('sentido', 'Volta'));
    await digitar('passageiros', '12');
    responderAsListas();
    await atualizar();
  }

  it('CA-4: "Nova viagem" começa com "Extra" e a dica do que falta; preenchida, a linha, a chegada e os cartões', async () => {
    await montar({ modo: 'nova' });
    expect(texto(tela.querySelector('h2'))).toBe('Nova viagem');
    expect(texto(tela.querySelector('.apoio'))).toBe(
      'Os ônibus e motoristas sugeridos já estão livres no horário escolhido.',
    );
    expect(marcadas('tipo')).toEqual(['Extra']);
    expect(pilulas('cliente').map(texto)).toEqual([
      'Atlas Log — Centro de Distribuição',
      'Metalúrgica Ferrovale',
    ]);
    expect(dica()).toBe('Falta o cliente, a linha, a data e o horário.');
    expect(botao('Salvar viagem').disabled).toBe(true);
    expect(texto(grupo('onibus'))).toContain('Preencha a data e a saída');

    await clicar(pilula('cliente', 'Atlas Log — Centro de Distribuição'));
    // RN-10: escolher o cliente marca o primeiro turno e mostra as linhas.
    expect(marcadas('turno')).toEqual(['ADM']);
    expect(texto(tela.querySelector('[aria-labelledby="mv-rotulo-linha"] .nota'))).toBe(
      'Escolha a linha do contrato.',
    );
    TestBed.resetTestingModule();
    await preencherANova();

    expect(texto(tela.querySelector('[aria-labelledby="mv-rotulo-linha"] .nota'))).toBe(
      'Contagem (Centro) → CD Atlas · 11 km · 25 min',
    );
    expect(texto(tela.querySelector('.chegada'))).toBe(
      'Chega às 18:15 · a linha 402 leva 25 min · qua 07/10',
    );
    expect(doCartao(cartao('onibus', 'Van 1018'))).toBe(
      'Van 1018 | 16 lug. · 2024 · livre, docs em dia',
    );
    expect(Array.from(grupo('onibus').querySelectorAll('.indisponiveis span')).map(texto)).toEqual([
      '1016 — já está na volta das 18:05',
      '1009 — na oficina',
    ]);
    expect(doCartao(cartao('motorista', 'Anderson Rodrigues'))).toBe(
      'Anderson Rodrigues | CNH D · livre neste horário',
    );
    expect(
      Array.from(grupo('motorista').querySelectorAll('.indisponiveis span')).map(texto),
    ).toEqual([
      'Paulo Barbosa — já está na volta das 18:05',
      'Rogério Campos — exame toxicológico vencido',
    ]);
    expect(dica()).toBe('');
    expect(botao('Salvar viagem').disabled).toBe(false);

    // RN-11: "Ver todos os ônibus" mostra os que podem ser escolhidos; o de menos lugares em laranja.
    await clicar(botao('Ver todos os ônibus'));
    const todos = Array.from(grupo('onibus').querySelectorAll('.todos .pilula'));
    expect(todos.map(texto)).toEqual(['1012', '1018', '1020']);
    expect(todos[0].classList).toContain('menos-lugares');
    expect(todos[0].getAttribute('title')).toBe(
      'O 1012 tem 10 lugares para 12 passageiros previstos.',
    );
    expect(botao('Ocultar a lista completa')).toBeDefined();
  });

  it('CA-5: marca os cartões, confirma no modal "Marcar a viagem extra?" e salva; clicar de novo desmarca', async () => {
    await preencherANova();
    await clicar(cartao('onibus', 'Van 1018'));
    expect(cartao('onibus', 'Van 1018')!.classList).toContain('marcado');
    await clicar(cartao('onibus', 'Van 1018'));
    expect(cartao('onibus', 'Van 1018')!.classList).not.toContain('marcado');
    await clicar(cartao('onibus', 'Van 1018'));
    await clicar(cartao('motorista', 'Anderson Rodrigues'));

    await clicar(botao('Salvar viagem'));
    expect(texto(confirmacao()!.querySelector('h3'))).toBe('Marcar a viagem extra?');
    expect(Array.from(confirmacao()!.querySelectorAll('.linha')).map(texto)).toEqual([
      'Atlas Log — Centro de Distribuição · linha 402 · Contagem (Centro) → CD Atlas · qua 07/10, 17:50 → 18:15 · 1018 · Anderson Rodrigues',
      'Ela entra em Marcadas com o selo "nova".',
    ]);
    await clicar(botao('Confirmar e salvar'));
    const pedido = http.expectOne({ method: 'POST', url: '/api/viagens' });
    expect(pedido.request.body).toEqual({
      tipo: 'extra',
      contratoId: 'ct9',
      linhaId: 'l402',
      turnoId: 'tADM',
      sentido: 'volta',
      data: AMANHA,
      saidaPrevista: '17:50',
      chegadaPrevista: '18:15',
      passageirosPrevistos: 12,
      veiculoId: 'o1018',
      motoristaId: 'mAnderson',
      observacao: null,
    });
    pedido.flush({ id: 'v-nova', numero: '053', data: AMANHA });
    expect(fechar).toHaveBeenCalledWith({
      tipo: 'criada',
      id: 'v-nova',
      numero: '053',
      data: AMANHA,
    });
  });

  it('CA-6: a data passada e a saída de hoje antes da hora atual viram dica; a avulsa pergunta "Marcar a viagem avulsa?"', async () => {
    await preencherANova();
    await digitar('data', ONTEM);
    expect(dica()).toBe('A data já passou.');
    expect(botao('Salvar viagem').disabled).toBe(true);
    await digitar('data', HOJE);
    await digitar('saida', '06:30');
    expect(dica()).toBe('Para hoje, a saída precisa ser depois das 06:40.');
    await digitar('saida', '07:30');
    responderAsListas();
    await atualizar();
    expect(dica()).toBe('');
    await clicar(pilula('tipo', 'Regular avulsa'));
    await clicar(botao('Salvar viagem'));
    expect(texto(confirmacao()!.querySelector('h3'))).toBe('Marcar a viagem avulsa?');
    expect(texto(confirmacao()!.querySelectorAll('.linha')[0])).toContain(
      'ter 06/10, 07:30 → 07:55 · ônibus a definir · motorista a definir',
    );
    expect(texto(confirmacao()!.querySelectorAll('.linha')[1])).toBe(
      'Ela entra em Marcadas com o selo "nova" e já aparece na Escala de hoje.',
    );
    await clicar(botao('Voltar'));
    expect(confirmacao()).toBeNull();
  });

  it('CA-7: editar a 037 sem "Tipo", com só a Atlas Log marcada; "Nada foi alterado." até trocar o motorista', async () => {
    await montar({ modo: 'editar', viagem: DETALHE_037 });
    responderAsListas(VEICULOS_NA_EDICAO, [
      opcao('mPaulo', 'Paulo Barbosa', 'SUGERIDO', { cnh: 'D' }),
      ...MOTORISTAS.filter((m) => m.id !== 'mPaulo'),
    ]);
    await atualizar();
    expect(texto(tela.querySelector('h2'))).toBe('Editar a viagem 037');
    expect(texto(tela.querySelector('.apoio'))).toBe(
      'Viagem marcada: tipo e cliente não mudam. Toda mudança entra no histórico.',
    );
    expect(tela.querySelector('[aria-labelledby="mv-rotulo-tipo"]')).toBeNull();
    expect(pilulas('cliente').map(texto)).toEqual(['Atlas Log — Centro de Distribuição']);
    expect(pilulas('cliente')[0].classList).toContain('marcada');
    expect(pilulas('cliente')[0].getAttribute('aria-disabled')).toBe('true');
    expect(dica()).toBe('Nada foi alterado.');
    expect(botao('Salvar alterações').disabled).toBe(true);

    await clicar(cartao('motorista', 'Anderson Rodrigues'));
    expect(dica()).toBe('');
    await clicar(botao('Salvar alterações'));
    expect(texto(confirmacao()!.querySelector('h3'))).toBe('Salvar as alterações da viagem 037?');
    expect(Array.from(confirmacao()!.querySelectorAll('.linha')).map(texto)).toEqual([
      'Motorista: Paulo Barbosa → Anderson Rodrigues',
    ]);
    const botoes = Array.from(confirmacao()!.querySelectorAll('button')).map(texto);
    expect(botoes).toEqual(['Voltar', 'Salvar alterações']);
    (confirmacao()!.querySelectorAll('button')[1] as HTMLElement).click();
    await atualizar();
    const pedido = http.expectOne({ method: 'POST', url: `/api/viagens/${V037.id}/editar` });
    expect(pedido.request.body).toMatchObject({ versao: 3, motoristaId: 'mAnderson' });
    pedido.flush({ mudou: true, numero: '037', data: AMANHA });
    expect(fechar).toHaveBeenCalledWith({
      tipo: 'editada',
      mudou: true,
      numero: '037',
      data: AMANHA,
      mudancas: 1,
    });
  });

  it('CA-8: a recusa da API vira a caixa do conflito com "Usar ..." e as listas de novo; nada é gravado', async () => {
    await montar({ modo: 'editar', viagem: DETALHE_037 });
    responderAsListas(VEICULOS_NA_EDICAO, [
      opcao('mPaulo', 'Paulo Barbosa', 'SUGERIDO', { cnh: 'D' }),
      ...MOTORISTAS.filter((m) => m.id !== 'mPaulo'),
    ]);
    await atualizar();
    await clicar(cartao('motorista', 'Anderson Rodrigues'));
    await clicar(botao('Salvar alterações'));
    (confirmacao()!.querySelectorAll('button')[1] as HTMLElement).click();
    await atualizar();
    http.expectOne(`/api/viagens/${V037.id}/editar`).flush(
      {
        title: 'Anderson Rodrigues já está na extra das 18:00 — escolha outro.',
        campo: 'motorista',
      },
      { status: 422, statusText: 'Unprocessable' },
    );
    await atualizar();
    expect(confirmacao()).toBeNull();
    expect(fechar).not.toHaveBeenCalled();
    const conflito = grupo('motorista').querySelector('.conflito')!;
    expect(texto(conflito.querySelector('b'))).toBe(
      'Anderson Rodrigues já está na extra das 18:00 — escolha outro.',
    );
    expect(texto(conflito.querySelector('button'))).toBe('Usar Paulo Barbosa');
    expect(dica()).toBe('Resolva o conflito de ônibus ou motorista.');
    // As listas são pedidas de novo, para mostrar quem está livre agora.
    responderAsListas(VEICULOS_NA_EDICAO);
    await atualizar();
  });

  it('CA-18: a falha ao salvar deixa o modal aberto com a mensagem; as sugestões com erro têm "Tentar de novo"', async () => {
    await preencherANova();
    await clicar(botao('Salvar viagem'));
    await clicar(botao('Confirmar e salvar'));
    http.expectOne('/api/viagens').flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(confirmacao()!.querySelector('[role="alert"]'))).toBe(FALHA_AO_SALVAR);
    expect(fechar).not.toHaveBeenCalled();
    await clicar(botao('Voltar'));
    expect(marcadas('linha')).toEqual(['402']);

    await digitar('saida', '18:10');
    const pedidos = sugestoes();
    for (const p of pedidos) {
      p.flush({}, { status: 500, statusText: 'erro' });
    }
    await atualizar();
    expect(texto(grupo('onibus').querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar as sugestões.',
    );
    await clicar(grupo('onibus').querySelector('.link')!);
    responderAsListas();
    await atualizar();
    expect(cartao('onibus', 'Van 1018')).toBeDefined();
  });
});

describe('Painel "Corrigir" no design (demanda 032b)', () => {
  let fixture: ComponentFixture<PainelDeCorrecao>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  const V004 = resumo('004', HOJE, 'concluida', {
    saidaPrevista: '04:45',
    saidaReal: '04:47',
    cliente: 'Mineração Pedra Alta',
    linhaId: 'l102',
    linha: '102',
    passageirosEmbarcados: 30,
    passageirosPrevistos: 35,
    atrasoMin: 14,
    acimaDaTolerancia: true,
  });
  const DETALHE_004 = detalhe(V004, {
    linhaNome: 'BH (Barreiro) → Mina Pedra Alta',
    chegadaPrevista: '05:50',
    chegadaReal: '06:04',
  });

  async function montar(viagem: Viagem, aviso: string | null = null) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PainelDeCorrecao],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIALOG_DATA, useValue: viagem },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelDeCorrecao);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
    http.expectOne(`/api/viagens/${viagem.resumo.id}/aviso-de-medicao`).flush({ texto: aviso });
    for (const p of http.match((r) => r.url === '/api/viagens/sugestoes')) {
      p.flush(p.request.params.get('campo') === 'veiculo' ? VEICULOS : MOTORISTAS);
    }
    await atualizar();
  }

  async function atualizar() {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      await fixture.whenStable();
    }
    fixture.detectChanges();
  }

  async function digitar(controle: string, valor: string) {
    const el = tela.querySelector<HTMLInputElement | HTMLTextAreaElement>(
      `[formcontrolname="${controle}"]`,
    )!;
    el.value = valor;
    el.dispatchEvent(new Event('input'));
    await atualizar();
  }

  const salvar = () =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === 'Salvar correção',
    )!;
  const dica = () => texto(tela.querySelector('.rodape .dica'));

  afterEach(() => http.verify());

  it('CA-9: "Corrigir a viagem 004 · ter 06/10", o atraso recalculado enquanto se digita e o motivo obrigatório', async () => {
    await montar(DETALHE_004);
    expect(texto(tela.querySelector('h2'))).toBe('Corrigir a viagem 004 · ter 06/10');
    expect(texto(tela.querySelector('.apoio'))).toBe(
      'Esta viagem já aconteceu: só dá para corrigir o que realmente aconteceu. Toda correção entra no histórico.',
    );
    expect(texto(tela.querySelector('.resumo'))).toBe(
      'Linha 102 · BH (Barreiro) → Mina Pedra Alta · prevista 04:45 → 05:50 · 35 passageiros previstos',
    );
    expect(texto(tela.querySelector('.atraso-calculado'))).toBe(
      'Atraso calculado: 14 min (acima da tolerância de 10 min)',
    );
    expect(dica()).toBe('Nada foi alterado.');
    expect(salvar().disabled).toBe(true);

    await digitar('chegadaReal', '05:58');
    expect(texto(tela.querySelector('.atraso-calculado'))).toBe(
      'Atraso calculado: 8 min (dentro da tolerância)',
    );
    expect(dica()).toBe('O motivo da correção é obrigatório.');
    await digitar('motivo', 'Horário anotado errado pelo motorista');
    expect(dica()).toBe('');
    salvar().click();
    const pedido = http.expectOne(`/api/viagens/${V004.id}/corrigir`);
    expect(pedido.request.body).toMatchObject({
      versao: 3,
      saidaReal: '04:47',
      chegadaReal: '05:58',
      motivo: 'Horário anotado errado pelo motorista',
      cienteDaMedicao: false,
    });
    pedido.flush({ mudou: true, atrasoMin: 8 });
    expect(fechar).toHaveBeenCalledWith({ mudou: true });
  });

  it('CA-10: com a medição enviada, a faixa e "Estou ciente"; "Salvar correção" só habilita com a caixa', async () => {
    const aviso = 'Isso altera a medição de setembro/2026, já enviada à Metalúrgica Ferrovale.';
    await montar(
      detalhe(resumo('002', '2026-09-29', 'concluida'), { chegadaReal: '18:40' }),
      aviso,
    );
    expect(texto(tela.querySelector('.aviso-de-medicao b'))).toBe(aviso);
    await digitar('chegadaReal', '18:35');
    await digitar('motivo', 'Horário corrigido pelo tacógrafo');
    expect(dica()).toBe('Marque "Estou ciente" para salvar.');
    expect(salvar().disabled).toBe(true);
    tela.querySelector<HTMLInputElement>('.aviso-de-medicao input')!.click();
    await atualizar();
    expect(salvar().disabled).toBe(false);
  });

  it('CA-18: a falha ao salvar mantém o painel com o que foi preenchido', async () => {
    await montar(DETALHE_004);
    await digitar('chegadaReal', '05:58');
    await digitar('motivo', 'Horário anotado errado');
    salvar().click();
    http
      .expectOne(`/api/viagens/${V004.id}/corrigir`)
      .flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(dica()).toBe(FALHA_AO_SALVAR);
    expect(tela.querySelector<HTMLInputElement>('[formcontrolname="chegadaReal"]')!.value).toBe(
      '05:58',
    );
    expect(fechar).not.toHaveBeenCalled();
  });
});

describe('Modais de cancelar, excluir e não realizada no design (demanda 032b)', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<ModalDaViagem>;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(dados: DadosDoModal) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalDaViagem],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao('diretor'));
    fixture = TestBed.createComponent(ModalDaViagem);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;
  const linhas = () => Array.from(tela.querySelectorAll('.linha')).map(texto);
  async function clicar(rotulo: string) {
    botao(rotulo).click();
    await atualizar();
  }

  afterEach(() => http.verify());

  const V053 = resumo('053', HOJE, 'programada', { tipo: 'extra' });
  const V003 = resumo('003', ONTEM, 'concluida', {
    saidaPrevista: '04:35',
    linha: '101',
    motorista: 'Ademir Pereira',
  });

  it('CA-11: "Cancelar a viagem 053 de 06/10?", "Cliente cancelou" marcado e "Outro" sem texto desabilita', async () => {
    await montar({ acao: 'cancelar', viagem: V053, aviso: null });
    expect(texto(tela.querySelector('h2'))).toBe('Cancelar a viagem 053 de 06/10?');
    expect(linhas()).toEqual([
      'A viagem continua na lista como "cancelada" e sai da escala. Dá para desfazer logo depois.',
      'Motivo:',
    ]);
    expect(botao('Cliente cancelou').getAttribute('aria-pressed')).toBe('true');
    expect(tela.querySelector('.resumo')).toBeNull();
    expect(botao('Cancelar viagem').classList).toContain('destrutivo');
    await clicar('Outro');
    expect(tela.querySelector('input.outro')!.getAttribute('placeholder')).toBe('Escreva o motivo');
    expect(botao('Cancelar viagem').disabled).toBe(true);
    await clicar('Cliente cancelou');
    expect(botao('Cancelar viagem').disabled).toBe(false);
    await clicar('Cancelar viagem');
    http.expectOne(`/api/viagens/${V053.id}/cancelar`).flush(null);
    expect(fechar).toHaveBeenCalledWith({ tipo: 'feito', motivo: 'Cliente cancelou' });
  });

  it('CA-12: "Excluir a viagem 001 de 07/10?" com as duas linhas e o botão "Excluir"', async () => {
    const v = resumo('001', AMANHA, 'programada');
    await montar({ acao: 'excluir-marcada', viagem: v, aviso: null });
    expect(texto(tela.querySelector('h2'))).toBe('Excluir a viagem 001 de 07/10?');
    expect(linhas()).toEqual([
      'Use só para viagem criada por engano. Ela sai da lista e da escala.',
      'Se o cliente desistiu, prefira "Cancelar viagem": ela continua registrada.',
    ]);
    await clicar('Excluir');
    expect(http.expectOne(`/api/viagens/${v.id}/excluir`).request.body).toEqual({
      motivo: null,
      cienteDaMedicao: false,
    });
  });

  it('CA-13: a exclusão da 003 de D−1 em 2 passos, com "Voltar" que guarda o motivo', async () => {
    await montar({ acao: 'excluir', viagem: V003, aviso: null, podeMarcarNaoRealizada: true });
    expect(texto(tela.querySelector('h2'))).toBe('Excluir a viagem 003 de 05/10?');
    expect(linhas()).toEqual([
      'Linha 101 · 04:35 · Ademir Pereira · no horário. Ela já aconteceu, então a exclusão fica registrada no histórico.',
      'Motivo (obrigatório):',
    ]);
    expect(Array.from(tela.querySelectorAll('.opcao')).map(texto)).toEqual([
      'Lançada em duplicidade',
      'Lançada na data errada',
      'Outro',
    ]);
    expect(tela.querySelector('.opcao.marcada')).toBeNull();
    expect(texto(tela.querySelector('.alternativa b'))).toBe('Prefere marcar como não realizada?');
    expect(botao('Continuar').disabled).toBe(true);

    await clicar('Lançada na data errada');
    await clicar('Continuar');
    expect(texto(tela.querySelector('h2'))).toBe('Tem certeza?');
    expect(linhas()).toEqual([
      'A viagem 003 sai da medição de outubro e dos relatórios do cliente.',
      'Fica registrado: excluída por Sr. Lessa — lançada na data errada.',
    ]);
    await clicar('Voltar');
    expect(botao('Lançada na data errada').getAttribute('aria-pressed')).toBe('true');
    await clicar('Continuar');
    await clicar('Sim, excluir definitivamente');
    expect(http.expectOne(`/api/viagens/${V003.id}/excluir`).request.body).toEqual({
      motivo: 'Lançada na data errada',
      cienteDaMedicao: false,
    });
  });

  it('CA-14: o quadro troca para a não realizada; no passo 2, a medição de setembro e "Estou ciente"', async () => {
    await montar({ acao: 'excluir', viagem: V003, aviso: null, podeMarcarNaoRealizada: true });
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.alternativa button'))[0].click();
    expect(fechar).toHaveBeenCalledWith({ tipo: 'trocar' });

    TestBed.resetTestingModule();
    const aviso = 'Isso altera a medição de setembro/2026, já enviada à Laticínios Vertente.';
    const v001 = resumo('001', '2026-09-29', 'concluida', { cliente: 'Laticínios Vertente' });
    await montar({ acao: 'excluir', viagem: v001, aviso, podeMarcarNaoRealizada: false });
    expect(tela.querySelector('.alternativa')).toBeNull();
    expect(tela.querySelector('.aviso-medicao')).toBeNull();
    await clicar('Lançada em duplicidade');
    await clicar('Continuar');
    expect(linhas()[0]).toBe(
      'A viagem 001 sai da medição de setembro, já enviada à Laticínios Vertente, e dos relatórios do cliente.',
    );
    expect(texto(tela.querySelector('.aviso-medicao b'))).toBe(aviso);
    expect(botao('Sim, excluir definitivamente').disabled).toBe(true);
    tela.querySelector<HTMLInputElement>('.aviso-medicao input')!.click();
    await atualizar();
    expect(botao('Sim, excluir definitivamente').disabled).toBe(false);
  });

  it('CA-15 e CA-18: a não realizada com o motivo da 018b e o botão grafite; a falha mantém o modal', async () => {
    await montar({ acao: 'nao-realizada', viagem: resumo('015', HOJE, 'programada'), aviso: null });
    expect(texto(tela.querySelector('h2'))).toBe('Marcar a viagem 015 como não realizada?');
    expect(botao('Marcar como não realizada').classList).not.toContain('destrutivo');
    const campo = tela.querySelector<HTMLTextAreaElement>('textarea')!;
    campo.value = 'Motorista faltou sem aviso';
    campo.dispatchEvent(new Event('input'));
    await atualizar();
    await clicar('Marcar como não realizada');
    http
      .expectOne('/api/viagens/v2026-10-06-015/nao-realizada')
      .flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toBe(FALHA_AO_SALVAR);
    expect(tela.querySelector<HTMLTextAreaElement>('textarea')!.value).toBe(
      'Motorista faltou sem aviso',
    );
    expect(fechar).not.toHaveBeenCalled();
  });
});

describe('Avisos de rodapé e a lista depois de criar (demanda 032b)', () => {
  let http: HttpTestingController;
  let resultado: unknown;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'viagens', component: Vazio }]),
        { provide: Relogio, useValue: RELOGIO_DA_DEMO },
        { provide: Dialog, useValue: { open: () => ({ closed: of(resultado) }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    TestBed.inject(AvisosService).fechar();
  });

  it('CA-5 e RN-12: a nova de D+1 leva a Marcadas em "Amanhã", sem filtros, destacada, com "Desfazer"', async () => {
    resultado = { tipo: 'criada', id: 'v-nova', numero: '053', data: AMANHA };
    const acoes = TestBed.inject(AcoesDasViagens);
    const avisos = TestBed.inject(AvisosService);
    const router = TestBed.inject(Router);
    await router.navigateByUrl('/viagens?aba=hoje&q=1009&cliente=Atlas');
    expect(await acoes.nova()).toBe(true);
    expect(router.url).toBe('/viagens?aba=marcadas&periodo=amanha');
    expect(acoes.destaque()).toBe('v-nova');
    const aviso = avisos.atual()!;
    expect(aviso.texto).toBe('✓ Viagem 053 marcada para qua 07/10');
    expect(aviso.acao).toMatchObject({ rotulo: 'Desfazer', forte: true });
    expect(aviso.outraAcao).toBeUndefined();

    aviso.acao!.executar!();
    http.expectOne('/api/viagens/v-nova/excluir').flush(null);
    expect(avisos.atual()?.texto).toBe('Desfeito.');
  });

  it('RN-12: a nova de hoje vai para a aba Hoje, com " · já aparece na Escala"', async () => {
    resultado = { tipo: 'criada', id: 'v-hoje', numero: '054', data: HOJE };
    const acoes = TestBed.inject(AcoesDasViagens);
    await acoes.nova();
    expect(TestBed.inject(Router).url).toBe('/viagens?aba=hoje');
    expect(TestBed.inject(AvisosService).atual()!.texto).toBe(
      '✓ Viagem 054 marcada para ter 06/10 · já aparece na Escala',
    );
  });

  it('CA-7 e CA-9: "✓ Viagem 037 alterada · 1 mudança · entra no histórico" e a correção', async () => {
    const acoes = TestBed.inject(AcoesDasViagens);
    const avisos = TestBed.inject(AvisosService);
    resultado = { tipo: 'editada', mudou: true, numero: '037', data: AMANHA, mudancas: 1 };
    expect(await acoes.editar(DETALHE_037)).toBe(true);
    expect(avisos.atual()!.texto).toBe('✓ Viagem 037 alterada · 1 mudança · entra no histórico');
    resultado = { tipo: 'editada', mudou: true, numero: '037', data: AMANHA, mudancas: 2 };
    await acoes.editar(DETALHE_037);
    expect(avisos.atual()!.texto).toBe('✓ Viagem 037 alterada · 2 mudanças · entra no histórico');
    resultado = { mudou: true };
    expect(await acoes.corrigir(DETALHE_007)).toBe(true);
    expect(avisos.atual()!.texto).toBe('✓ Correção salva na viagem 007 · entra no histórico');
  });

  it('CA-11: o cancelamento com "Desfazer" e o "Desfeito." por 3 segundos; CA-12, CA-13 e CA-15: os avisos', async () => {
    vi.useFakeTimers();
    try {
      const acoes = TestBed.inject(AcoesDasViagens);
      const avisos = TestBed.inject(AvisosService);
      const v053 = resumo('053', HOJE, 'programada');
      resultado = { tipo: 'feito', motivo: 'Cliente cancelou' };
      await acoes.cancelar(v053);
      expect(avisos.atual()!.texto).toBe(
        'Viagem 053 cancelada · cliente cancelou · continua na lista',
      );
      avisos.atual()!.acao!.executar!();
      http.expectOne(`/api/viagens/${v053.id}/desfazer-cancelamento`).flush(null);
      expect(avisos.atual()!.texto).toBe('Desfeito.');
      vi.advanceTimersByTime(3_000);
      expect(avisos.atual()).toBeNull();

      resultado = { tipo: 'feito', motivo: null };
      const v001 = resumo('001', AMANHA, 'programada');
      const promessa = acoes.excluir(v001, {
        cancelar: true,
        naoRealizada: false,
        excluir: 'marcada',
      });
      http.expectOne(`/api/viagens/${v001.id}/aviso-de-medicao`).flush({ texto: null });
      await promessa;
      expect(avisos.atual()!.texto).toBe('Viagem 001 de 07/10 excluída');

      const v003 = resumo('003', ONTEM, 'concluida');
      resultado = { tipo: 'feito', motivo: 'Lançada na data errada' };
      const outra = acoes.excluir(v003, {
        cancelar: false,
        naoRealizada: true,
        excluir: 'aconteceu',
      });
      http.expectOne(`/api/viagens/${v003.id}/aviso-de-medicao`).flush({ texto: null });
      await outra;
      expect(avisos.atual()!.texto).toBe('Viagem 003 de 05/10 excluída · registrada no histórico');
      expect(avisos.atual()!.acao).toBeUndefined();

      const v015 = resumo('015', HOJE, 'programada');
      resultado = { tipo: 'feito', motivo: 'Motorista faltou sem aviso' };
      const nr = acoes.naoRealizada(v015);
      http.expectOne(`/api/viagens/${v015.id}/aviso-de-medicao`).flush({ texto: null });
      await nr;
      expect(avisos.atual()!.texto).toBe(
        'Viagem 015 marcada como não realizada · continua na medição como falta',
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
