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

  const linhas = () => Array.from(tela.querySelectorAll('.linha.clicavel'));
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

  it('CA-4: o painel da 007 com status, atraso, trechos, passageiros, pontos e "Em breve"', async () => {
    await abrir('/viagens/v7?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(HOJE);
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
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(HOJE);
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
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(HOJE);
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
    http
      .expectOne('/api/viagens?aba=hoje&excluidas=true')
      .flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar as viagens.',
    );
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush([]);
    await atualizar();
    expect(texto(tela.querySelector('.sem-resultado'))).toBe('Nenhuma viagem hoje.');
    // 032a, RN-22: com a aba vazia, os indicadores ficam em 0.
    expect(Array.from(tela.querySelectorAll('.valor-do-indicador')).map(texto)).toEqual([
      '0',
      '0',
      '0',
      '0',
      '0',
    ]);
  });

  it('polimento: com o painel aberto, mudar um filtro não fecha o painel', async () => {
    await abrir('/viagens/v7?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(HOJE);
    http.expectOne('/api/viagens/v7/historico').flush([]);
    http.expectOne('/api/viagens/v7').flush(DETALHE_007);
    http.expectOne('/api/ocorrencias?viagem=v7').flush([OC_0405]);
    await atualizar();

    (tela.querySelector('.botao-filtros') as HTMLElement).click();
    await atualizar();
    (tela.querySelector('[role="switch"]') as HTMLElement).click();
    await atualizar();
    expect(url()).toBe('/viagens/v7?aba=hoje&problema=sim');
    expect(texto(tela.querySelector('.painel h2'))).toBe('Viagem 007');
    // Pela saída prevista (032a, RN-4): a 007 sai às 05:10 e a 004, às 05:20.
    expect(numeros()).toEqual(['007', '004']);

    await buscar('007');
    expect(url()).toContain('/viagens/v7?');
    expect(tela.querySelector('.painel')).not.toBeNull();
  });

  it('polimento: painel com o horário previsto de cada ponto e as ocorrências com hora e gravidade', async () => {
    await abrir('/viagens/v7?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(HOJE);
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
    http.expectNone('/api/viagens?aba=aconteceram&excluidas=true');
  });
});
