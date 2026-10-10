import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { ResumoDaOcorrencia } from '../ocorrencias/ocorrencia';
import { ListaDeViagens } from './lista-de-viagens';
import { PainelDaViagem } from './painel-da-viagem';
import {
  ResumoDaViagem,
  Viagem,
  pontosComHorario,
  somarMinutos,
  statusNaTela,
  textoDaSaida,
  textoDosPassageiros,
} from './viagem';

/** O relógio da demo: terça, 06/10/2026, 06:40 em Brasília. */
const RELOGIO_DA_DEMO = { agora: () => new Date('2026-10-06T09:40:00Z') };

const FORA_DE_PEDRA_ALTA = new Set([7, 31, 34, 51, 53]);

/** Uma viagem de hoje no molde da massa: 001 a 009 e 013 concluídas, 010 a 012 e 014 em andamento. */
function deHoje(n: number): ResumoDaViagem {
  const numero = String(n).padStart(3, '0');
  const minutos = 240 + n * 20;
  const pedraAlta = !FORA_DE_PEDRA_ALTA.has(n) && n <= 25;
  const status = n <= 9 || n === 13 ? 'concluida' : n <= 14 ? 'em_andamento' : 'programada';
  return {
    id: `v${n}`,
    numero,
    codigo: `V-20261006-${numero}`,
    data: '2026-10-06',
    saidaPrevista: `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`,
    saidaReal: null,
    contratoId: pedraAlta ? 'ct1' : 'ct3',
    contrato: pedraAlta ? 'CT-2024-007' : 'CT-2023-011',
    clienteId: pedraAlta ? 'c1' : 'c3',
    cliente: pedraAlta ? 'Mineração Pedra Alta' : 'Metalúrgica Ferrovale',
    linhaId: pedraAlta ? 'l101' : 'l302',
    linha: pedraAlta ? '101' : '302',
    turno: pedraAlta ? 'A' : '1º',
    sentido: 'ida',
    tipo: n === 53 ? 'extra' : 'regular',
    veiculoId: `o${n}`,
    veiculo: [31, 34, 51].includes(n) ? '1009' : String(1000 + (n % 8)),
    motoristaId: `m${n}`,
    motorista: `Motorista ${n}`,
    passageirosEmbarcados: status === 'programada' ? null : 30,
    passageirosPrevistos: 35,
    status,
    atrasoMin: n === 4 ? 14 : 0,
    acimaDaTolerancia: n === 4,
    motivo: null,
  };
}

const V007: ResumoDaViagem = {
  ...deHoje(7),
  saidaPrevista: '05:10',
  saidaReal: '05:10',
  veiculoId: 'o1007',
  veiculo: '1007',
  motoristaId: 'm19',
  motorista: 'Vinícius Lima',
  passageirosEmbarcados: 32,
  passageirosPrevistos: 36,
  atrasoMin: 41,
  acimaDaTolerancia: true,
};

const OC_0405: ResumoDaOcorrencia = {
  id: 'oc5',
  numero: 'OC-0405',
  data: '2026-10-06',
  hora: '05:28',
  tipo: 'quebra',
  gravidade: 'alta',
  status: 'em_tratamento',
  veiculoId: 'o1009',
  veiculo: '1009',
  linha: '302',
  viagemId: 'v7',
  viagem: '007',
  responsavel: 'Júlio Ramos (tráfego)',
};

const HOJE: ResumoDaViagem[] = Array.from({ length: 53 }, (_, i) =>
  i === 6 ? V007 : deHoje(i + 1),
);

const PASSADAS: ResumoDaViagem[] = [
  {
    ...deHoje(28),
    id: 'p1',
    codigo: 'V-20260930-043',
    numero: '043',
    data: '2026-09-30',
    status: 'concluida',
    saidaPrevista: '21:20',
    veiculoId: null,
    veiculo: null,
    motoristaId: null,
    motorista: null,
    passageirosEmbarcados: null,
    passageirosPrevistos: null,
    atrasoMin: 26,
    acimaDaTolerancia: true,
    motivo: 'Bloqueio na via (obra) autorizado pelo cliente',
  },
  {
    ...deHoje(29),
    id: 'p2',
    codigo: 'V-20260905-006',
    numero: '006',
    data: '2026-09-05',
    status: 'nao_realizada',
    veiculoId: null,
    veiculo: null,
    motoristaId: null,
    motorista: null,
    passageirosEmbarcados: null,
    passageirosPrevistos: null,
    motivo: 'Pneu furado na saída da garagem',
  },
];

/** No molde da massa da 018c: 1.344 regulares no horário e, no fim, as 18 de setembro. */
const MASSA_PASSADA: ResumoDaViagem[] = Array.from({ length: 1362 }, (_, i) => {
  const setembro = i >= 1344;
  return {
    ...deHoje(1),
    id: `m${i + 1}`,
    numero: String(i + 1).padStart(3, '0'),
    data: setembro ? '2026-09-10' : '2026-10-05',
    status: 'concluida',
    veiculo: setembro ? null : '1009',
    motorista: setembro ? null : 'Vinícius Lima',
    atrasoMin: setembro ? 20 : 0,
    acimaDaTolerancia: setembro,
  };
});

const MASSA_MARCADA: ResumoDaViagem[] = Array.from({ length: 308 }, (_, i) => ({
  ...deHoje(15),
  id: `f${i + 1}`,
  numero: String(i + 1).padStart(3, '0'),
  data: '2026-10-07',
}));

const DETALHE_007: Viagem = {
  resumo: { ...V007, status: 'concluida' },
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
};

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true },
    empresas: [],
    contato: null,
  };
}

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Textos das viagens (demanda 018a)', () => {
  it('textos: concluída vira "No horário" ou "Atrasada"; saída e passageiros com "—"', () => {
    expect(statusNaTela({ status: 'concluida', acimaDaTolerancia: false }).texto).toBe(
      'No horário',
    );
    expect(statusNaTela({ status: 'concluida', acimaDaTolerancia: true }).texto).toBe('Atrasada');
    expect(statusNaTela({ status: 'nao_realizada', acimaDaTolerancia: false }).texto).toBe(
      'Não realizada',
    );
    expect(textoDaSaida({ saidaPrevista: '05:10', saidaReal: null })).toBe('05:10 → —');
    expect(textoDosPassageiros({ passageirosEmbarcados: null, passageirosPrevistos: null })).toBe(
      '—',
    );
    expect(textoDosPassageiros({ passageirosEmbarcados: 32, passageirosPrevistos: 36 })).toBe(
      '32/36',
    );
  });

  it('polimento: horário previsto dos pontos (ida pela chegada, volta pela saída, como o Mapa)', () => {
    expect(somarMinutos('05:50', -35)).toBe('05:15');
    expect(somarMinutos('00:10', -20)).toBe('23:50');
    expect(somarMinutos('23:50', 15)).toBe('00:05');
    // Ida: o pontos_previstos da massa da 007 (05:10, 05:15, 05:21, 05:26 e 05:50).
    expect(pontosComHorario(DETALHE_007).map((p) => `${p.horario} ${p.nome}`)).toEqual([
      '05:10 Praça da CEMIG',
      '05:15 Av. Babita Camargos, 800',
      '05:21 Bairro Jardim Riacho',
      '05:26 Trevo de Betim',
      '05:50 Portaria — Metalúrgica Ferrovale',
    ]);
    // Volta: sai da portaria e passa pelos pontos ao contrário.
    const volta = {
      ...DETALHE_007,
      resumo: { ...DETALHE_007.resumo, sentido: 'volta' as const, saidaPrevista: '17:00' },
    };
    expect(pontosComHorario(volta).map((p) => `${p.horario} ${p.nome}`)).toEqual([
      '17:00 Portaria — Metalúrgica Ferrovale',
      '17:24 Trevo de Betim',
      '17:29 Bairro Jardim Riacho',
      '17:35 Av. Babita Camargos, 800',
      '17:40 Praça da CEMIG',
    ]);
    expect(pontosComHorario({ ...DETALHE_007, chegadaPrevista: null })[0].horario).toBeNull();
  });
});

describe('Viagens (demanda 018a)', () => {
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
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  const linhas = () => Array.from(tela.querySelectorAll('tbody tr'));
  const numeros = () => linhas().map((l) => texto(l.querySelector('.numero')));
  const url = () => TestBed.inject(Router).url;
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;

  async function buscar(termo: string) {
    const campo = tela.querySelector<HTMLInputElement>('input[type="search"]')!;
    campo.value = termo;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-1: aba Hoje com 53 viagens, os indicadores e a linha da 007', async () => {
    await abrir('/viagens?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje').flush(HOJE);
    await atualizar();

    expect(texto(tela.querySelector('.aba.ativa'))).toBe('Hoje');
    expect(texto(tela.querySelector('.total'))).toBe('53 viagens');
    expect(Array.from(tela.querySelectorAll('.indicadores .contador')).map(texto)).toEqual([
      '53 viagens',
      '10 concluídas',
      '4 em andamento',
      '39 programadas',
      '2 atrasadas',
    ]);
    const v007 = linhas().find((l) => texto(l.querySelector('.numero')) === '007')!;
    expect(Array.from(v007.querySelectorAll('td')).map(texto)).toEqual([
      '007',
      '06/10/2026',
      '05:10 → 05:10',
      'Metalúrgica Ferrovale302',
      '1º · ida',
      '1007',
      'Vinícius Lima',
      '32/36',
      '!Atrasada',
      '41 min',
      '⚠',
      '⋯',
    ]);
  });

  it('CA-2: entra em Já aconteceram, com "—" e o motivo; Marcadas vazia', async () => {
    await abrir('/viagens');
    http.expectOne('/api/viagens?aba=aconteceram').flush(PASSADAS);
    await atualizar();

    expect(texto(tela.querySelector('.aba.ativa'))).toBe('Já aconteceram');
    expect(tela.querySelector('.indicadores')).toBeNull();
    const [atrasada, naoRealizada] = linhas();
    expect(texto(atrasada)).toContain('Atrasada');
    expect(Array.from(atrasada.querySelectorAll('td')).map(texto).slice(5, 8)).toEqual([
      '—',
      '—',
      '—',
    ]);
    expect(texto(naoRealizada)).toContain('Não realizada');
    expect(texto(naoRealizada)).toContain('Pneu furado na saída da garagem');
    // Polimento: começa em "Setembro/2026", com os atalhos no lugar dos dois campos de data.
    expect(Array.from(tela.querySelectorAll('mv-periodo .atalho')).map(texto)).toEqual([
      'Ontem',
      'Últimos 7 dias',
      'Setembro/2026',
      'Personalizado',
    ]);
    expect(texto(tela.querySelector('mv-periodo .atalho.marcado'))).toBe('Setembro/2026');
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Período: Setembro/2026×');
    expect(tela.querySelectorAll('input[type="date"]')).toHaveLength(0);

    botao('Marcadas').click();
    await atualizar();
    http.expectOne('/api/viagens?aba=marcadas').flush([]);
    await atualizar();
    expect(url()).toContain('aba=marcadas');
    expect(texto(tela.querySelector('.sem-resultado'))).toBe('Nenhuma viagem marcada.');
  });

  it('CA-3: cliente no endereço com chip e indicadores; só com problema; busca; sem resultado', async () => {
    await abrir('/viagens?aba=hoje&cliente=Minera%C3%A7%C3%A3o%20Pedra%20Alta');
    http.expectOne('/api/viagens?aba=hoje').flush(HOJE);
    await atualizar();

    expect(linhas()).toHaveLength(20);
    expect(texto(tela.querySelector('.total'))).toBe('24 viagens de 53');
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Cliente: Mineração Pedra Alta×');
    expect(texto(tela.querySelector('.indicadores .contador'))).toBe('24 viagens');

    (tela.querySelector('.filtro-ativo') as HTMLElement).click();
    await atualizar();
    tela.querySelector<HTMLInputElement>('.interruptor input')!.click();
    await atualizar();
    expect(url()).toContain('problema=sim');
    expect(url()).not.toContain('cliente=');
    expect(numeros()).toEqual(['004', '007']);

    botao('Limpar filtros').click();
    await atualizar();
    await buscar('1009');
    expect(numeros()).toEqual(['031', '034', '051']);
    expect(url()).toContain('q=1009');

    await buscar('9999');
    expect(texto(tela.querySelector('.sem-resultado p'))).toBe('Nenhuma viagem com esses filtros');
    botao('Limpar filtros').click();
    await atualizar();
    expect(texto(tela.querySelector('.total'))).toBe('53 viagens');
  });

  it('CA-7: o link do Início (problema=atraso) mostra só a 004 e a 007', async () => {
    await abrir('/viagens?aba=hoje&problema=atraso');
    http.expectOne('/api/viagens?aba=hoje').flush(HOJE);
    await atualizar();
    expect(numeros()).toEqual(['004', '007']);
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Atraso acima da tolerância×');
  });

  it('CA-4: o painel da 007 com status, atraso, trechos, passageiros, pontos e "Em breve"', async () => {
    await abrir('/viagens/v7?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje').flush(HOJE);
    http.expectOne('/api/viagens/v7/historico').flush([]);
    http.expectOne('/api/viagens/v7').flush(DETALHE_007);
    http.expectOne('/api/ocorrencias?viagem=v7').flush([OC_0405]);
    await atualizar();

    const painel = tela.querySelector('.painel')!;
    expect(texto(painel.querySelector('h2'))).toBe('Viagem 007');
    expect(Array.from(painel.querySelectorAll('.selos > *')).map(texto)).toEqual([
      '✓Concluída',
      'Atrasada · 41 min',
    ]);
    const trechos = Array.from(painel.querySelectorAll('.trechos li')).map(texto);
    expect(trechos[0]).toContain('Ônibus 1009');
    expect(trechos[0]).toContain('Quebrou no ponto 2');
    expect(trechos[1]).toContain('Ônibus 1007');
    expect(texto(painel)).toContain('32/36');
    expect(texto(painel)).toContain('O 1009 quebrou no ponto 2');
    expect(texto(painel)).toContain('23 km');
    expect(Array.from(painel.querySelectorAll('.pontos li')).map(texto)).toHaveLength(5);
    expect(Array.from(painel.querySelectorAll('.em-breve li')).map(texto)).toEqual([
      'Lista de passageiros Em breve',
      'Checklist Em breve',
    ]);
    // 025: "Ver no mapa" substitui o "Mapa · Em breve".
    expect(painel.querySelector('a[href="/mapa?linha=302"]')!.textContent!.trim()).toBe(
      'Ver no mapa',
    );
    expect(painel.querySelector('a[href="/cadastros/linhas/l302"]')).not.toBeNull();
    expect(painel.querySelector('a[href="/cadastros/onibus/o1007"]')).not.toBeNull();

    (painel.querySelector('.fechar') as HTMLElement).click();
    await atualizar();
    expect(url()).toBe('/viagens?aba=hoje');
  });

  it('023 CA-4: a seção Ocorrências lista a OC-0405 com o link; sem ocorrência, a frase; erro com "Tentar de novo"', async () => {
    await abrir('/viagens/v7?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje').flush(HOJE);
    http.expectOne('/api/viagens/v7/historico').flush([]);
    http.expectOne('/api/viagens/v7').flush(DETALHE_007);
    http.expectOne('/api/ocorrencias?viagem=v7').flush([OC_0405]);
    await atualizar();
    const painel = () => tela.querySelector('.painel')!;
    const itens = Array.from(painel().querySelectorAll('.ocorrencias-da-viagem li')).map(texto);
    expect(itens).toHaveLength(1);
    for (const parte of ['OC-0405', 'Quebra', 'Em tratamento']) {
      expect(itens[0]).toContain(parte);
    }
    expect(painel().querySelector('a[href="/ocorrencias/oc5"]')).not.toBeNull();

    await harness.navigateByUrl('/viagens/v1?aba=hoje');
    http.expectOne('/api/viagens/v1/historico').flush([]);
    http.expectOne('/api/viagens/v1').flush({ ...DETALHE_007, resumo: deHoje(1), trechos: [] });
    http.expectOne('/api/ocorrencias?viagem=v1').flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(painel().querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar as ocorrências.',
    );
    (painel().querySelector('.tentar') as HTMLElement).click();
    http.expectOne('/api/ocorrencias?viagem=v1').flush([]);
    await atualizar();
    expect(texto(painel())).toContain('Nenhuma ocorrência nesta viagem.');
  });

  it('CA-4: a 053 com o selo "Extra"', async () => {
    await abrir('/viagens/v53?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje').flush(HOJE);
    http.expectOne('/api/ocorrencias?viagem=v53').flush([]);
    http.expectOne('/api/viagens/v53/historico').flush([]);
    http.expectOne('/api/viagens/v53').flush({
      ...DETALHE_007,
      resumo: { ...deHoje(53) },
      trechos: [],
      observacao: 'Viagem extra solicitada pelo cliente (equipe de inventário) — e-mail de 05/10',
    });
    await atualizar();
    const painel = tela.querySelector('.painel')!;
    expect(texto(painel.querySelector('.selo-extra'))).toBe('Extra');
    expect(texto(painel)).toContain('e-mail de 05/10');
  });

  it('CA-8: esqueleto enquanto carrega; erro com "Tentar de novo"', async () => {
    await abrir('/viagens?aba=hoje');
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    http.expectOne('/api/viagens?aba=hoje').flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar as viagens.',
    );
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne('/api/viagens?aba=hoje').flush([]);
    await atualizar();
    expect(texto(tela.querySelector('.sem-resultado'))).toBe('Nenhuma viagem hoje.');
  });

  it('018c CA-8: 1.362 passadas paginadas, com filtro e busca sobre todas; 308 marcadas', async () => {
    await abrir('/viagens');
    http.expectOne('/api/viagens?aba=aconteceram').flush(MASSA_PASSADA);
    await atualizar();

    // Começa em Setembro/2026 (as 18 do fim); sem o período, todas.
    expect(texto(tela.querySelector('.total'))).toBe('18 viagens de 1.362');
    botao('Período: Setembro/2026×').click();
    await atualizar();
    expect(url()).toContain('periodo=tudo');

    const rodape = () => texto(tela.querySelector('mv-paginacao'));
    expect(texto(tela.querySelector('.total'))).toBe('1.362 viagens');
    expect(linhas()).toHaveLength(20);
    expect(rodape()).toContain('Mostrando 1–20 de 1.362');
    expect(rodape()).toContain('Página 1 de 69');
    botao('Próxima ›').click();
    await atualizar();
    expect(rodape()).toContain('Mostrando 21–40 de 1.362');
    expect(numeros()[0]).toBe('021');

    // "Só com problema" vale para as 1.362, não só para a página: ficam as 18 do fim da lista.
    tela.querySelector<HTMLInputElement>('input[role="switch"]')!.click();
    await atualizar();
    expect(texto(tela.querySelector('.total'))).toBe('18 viagens de 1.362');
    expect(rodape()).toContain('Mostrando 1–18 de 18');
    expect(linhas()).toHaveLength(18);

    tela.querySelector<HTMLInputElement>('input[role="switch"]')!.click();
    await atualizar();
    await buscar('1360');
    expect(texto(tela.querySelector('.total'))).toBe('1 viagem de 1.362');
    expect(numeros()).toEqual(['1360']);
    await buscar('');

    botao('Marcadas').click();
    await atualizar();
    http.expectOne('/api/viagens?aba=marcadas').flush(MASSA_MARCADA);
    await atualizar();
    expect(texto(tela.querySelector('.total'))).toBe('308 viagens');
    expect(rodape()).toContain('Mostrando 1–20 de 308');
    expect(rodape()).toContain('Página 1 de 16');
  });

  it('polimento: atalhos de período em Já aconteceram (Ontem, 7 dias, Personalizado) e em Marcadas', async () => {
    const dia = (data: string, n: number): ResumoDaViagem => ({
      ...deHoje(n),
      id: `d${data}${n}`,
      data,
      status: 'concluida',
    });
    await abrir('/viagens');
    http
      .expectOne('/api/viagens?aba=aconteceram')
      .flush([
        dia('2026-10-05', 1),
        dia('2026-09-30', 2),
        dia('2026-09-29', 3),
        dia('2026-08-31', 4),
      ]);
    await atualizar();
    const datas = () => linhas().map((l) => texto(l.querySelectorAll('td')[1]));
    expect(datas()).toEqual(['30/09/2026', '29/09/2026']);

    botao('Ontem').click();
    await atualizar();
    expect(url()).toContain('periodo=ontem');
    expect(datas()).toEqual(['05/10/2026']);
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Período: Ontem×');

    botao('Últimos 7 dias').click();
    await atualizar();
    expect(datas()).toEqual(['05/10/2026', '30/09/2026', '29/09/2026']);

    // Clicar no atalho marcado tira o período.
    botao('Últimos 7 dias').click();
    await atualizar();
    expect(url()).toContain('periodo=tudo');
    expect(datas()).toHaveLength(4);

    botao('Personalizado').click();
    await atualizar();
    const [de, ate] = Array.from(tela.querySelectorAll<HTMLInputElement>('input[type="date"]'));
    de.value = '2026-09-30';
    de.dispatchEvent(new Event('change'));
    await atualizar();
    expect(url()).toContain('de=2026-09-30');
    expect(datas()).toEqual(['05/10/2026', '30/09/2026']);
    const ateAgora = tela.querySelectorAll<HTMLInputElement>('input[type="date"]')[1] ?? ate;
    ateAgora.value = '2026-09-30';
    ateAgora.dispatchEvent(new Event('change'));
    await atualizar();
    expect(datas()).toEqual(['30/09/2026']);
    expect(Array.from(tela.querySelectorAll('.filtro-ativo')).map(texto)).toEqual([
      'De: 30/09/2026×',
      'Até: 30/09/2026×',
    ]);

    // Endereço só com `de` e `ate`: vale como personalizado.
    await harness.navigateByUrl('/viagens?de=2026-08-01&ate=2026-08-31');
    await atualizar();
    expect(texto(tela.querySelector('mv-periodo .atalho.marcado'))).toBe('Personalizado');
    expect(datas()).toEqual(['31/08/2026']);

    botao('Marcadas').click();
    await atualizar();
    http
      .expectOne('/api/viagens?aba=marcadas')
      .flush([
        dia('2026-10-07', 1),
        dia('2026-10-13', 2),
        dia('2026-10-14', 3),
        dia('2026-11-10', 4),
      ]);
    await atualizar();
    expect(url()).not.toContain('de=');
    expect(Array.from(tela.querySelectorAll('mv-periodo .atalho')).map(texto)).toEqual([
      'Amanhã',
      'Próximos 7 dias',
      'Próximos 30 dias',
      'Personalizado',
    ]);
    expect(tela.querySelector('mv-periodo .atalho.marcado')).toBeNull();
    expect(datas()).toHaveLength(4);
    botao('Amanhã').click();
    await atualizar();
    expect(datas()).toEqual(['07/10/2026']);
    botao('Próximos 7 dias').click();
    await atualizar();
    expect(datas()).toEqual(['07/10/2026', '13/10/2026']);
    botao('Próximos 30 dias').click();
    await atualizar();
    expect(datas()).toEqual(['07/10/2026', '13/10/2026', '14/10/2026']);
  });

  it('polimento: na aba Hoje, a faixa do dia com uma barra por viagem filtrada e "agora · 06:40"', async () => {
    await abrir('/viagens?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje').flush(HOJE);
    await atualizar();

    const faixa = () => tela.querySelector('.dia mv-linha-do-tempo')!;
    expect(faixa().querySelectorAll('.barra')).toHaveLength(53);
    expect(texto(faixa().querySelector('.rotulo-agora'))).toBe('agora · 06:40');
    expect(faixa().querySelectorAll('.barra.sev-BLOQUEANTE')).toHaveLength(2);
    // O nº da viagem aparece num balão ao passar o mouse na barra (polimento do Início).
    const baloes: string[] = [];
    for (const barra of Array.from(faixa().querySelectorAll('.barra'))) {
      barra.dispatchEvent(new MouseEvent('mouseenter'));
      await atualizar();
      baloes.push(texto(faixa().querySelector('.balao')));
    }
    expect(baloes).toContain('007 · 05:10 · concluída com atraso');
    expect(
      Array.from(tela.querySelectorAll('.indicadores .contador')).map((c) => c.className),
    ).toEqual([
      'contador todos',
      'contador no-horario',
      'contador em-andamento',
      'contador programada',
      'contador atrasada',
    ]);
    expect(tela.querySelector('mv-periodo')).toBeNull();

    // A faixa respeita os filtros, como os indicadores.
    tela.querySelector<HTMLInputElement>('.interruptor input')!.click();
    await atualizar();
    expect(faixa().querySelectorAll('.barra')).toHaveLength(2);
  });

  it('polimento: seta de ordenação nas colunas, do menor para o maior e de volta; com o "⋯" (018b)', async () => {
    await abrir('/viagens?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje').flush(HOJE);
    await atualizar();

    const cabecalho = (rotulo: string) =>
      Array.from(tela.querySelectorAll('thead th')).find((th) => texto(th).startsWith(rotulo))!;
    expect(texto(cabecalho('Atraso'))).toBe('Atraso↕');
    expect(cabecalho('Atraso').getAttribute('aria-sort')).toBe('none');
    expect(tela.querySelector('tbody [aria-haspopup]')).not.toBeNull();

    (cabecalho('Atraso').querySelector('button') as HTMLElement).click();
    await atualizar();
    expect(cabecalho('Atraso').getAttribute('aria-sort')).toBe('ascending');
    expect(texto(cabecalho('Atraso'))).toBe('Atraso↑');

    (cabecalho('Atraso').querySelector('button') as HTMLElement).click();
    await atualizar();
    expect(cabecalho('Atraso').getAttribute('aria-sort')).toBe('descending');
    expect(numeros().slice(0, 2)).toEqual(['007', '004']);

    (cabecalho('Nº').querySelector('button') as HTMLElement).click();
    await atualizar();
    (cabecalho('Nº').querySelector('button') as HTMLElement).click();
    await atualizar();
    expect(numeros()[0]).toBe('053');
    expect(cabecalho('Atraso').getAttribute('aria-sort')).toBe('none');
  });

  it('polimento: com o painel aberto, mudar um filtro não fecha o painel', async () => {
    await abrir('/viagens/v7?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje').flush(HOJE);
    http.expectOne('/api/viagens/v7/historico').flush([]);
    http.expectOne('/api/viagens/v7').flush(DETALHE_007);
    http.expectOne('/api/ocorrencias?viagem=v7').flush([OC_0405]);
    await atualizar();

    tela.querySelector<HTMLInputElement>('.interruptor input')!.click();
    await atualizar();
    expect(url()).toBe('/viagens/v7?aba=hoje&problema=sim');
    expect(texto(tela.querySelector('.painel h2'))).toBe('Viagem 007');
    expect(numeros()).toEqual(['004', '007']);

    await buscar('007');
    expect(url()).toContain('/viagens/v7?');
    expect(tela.querySelector('.painel')).not.toBeNull();
  });

  it('polimento: painel com o horário previsto de cada ponto e as ocorrências com hora e gravidade', async () => {
    await abrir('/viagens/v7?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje').flush(HOJE);
    http.expectOne('/api/viagens/v7/historico').flush([]);
    http.expectOne('/api/viagens/v7').flush(DETALHE_007);
    http.expectOne('/api/ocorrencias?viagem=v7').flush([
      OC_0405,
      {
        ...OC_0405,
        id: 'oc9',
        numero: 'OC-0399',
        data: '2026-10-07',
        hora: '07:00',
        gravidade: 'baixa',
        status: 'aberta',
      },
    ]);
    await atualizar();

    const painel = tela.querySelector('.painel')!;
    expect(Array.from(painel.querySelectorAll('.pontos li')).map(texto)).toEqual([
      '05:10 Praça da CEMIG',
      '05:15 Av. Babita Camargos, 800',
      '05:21 Bairro Jardim Riacho',
      '05:26 Trevo de Betim',
      '05:50 Portaria — Metalúrgica Ferrovale',
    ]);
    const partes = (li: Element) => Array.from(li.children).map(texto);
    const [quebra, outra] = Array.from(painel.querySelectorAll('.ocorrencias-da-viagem li'));
    expect(partes(quebra)).toEqual(['05:28', 'OC-0405', 'Quebra', '▲Alta', '▸Em tratamento']);
    // De outro dia, com a data.
    expect(partes(outra)).toEqual(['07/10/2026 07:00', 'OC-0399', 'Quebra', '▼Baixa', '!Aberta']);
  });

  it('CA-5: a manutenção vê "sem permissão" e a lista não é pedida', async () => {
    await abrir('/viagens', 'manutencao');
    await atualizar();
    expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
    http.expectNone('/api/viagens?aba=aconteceram');
  });
});
