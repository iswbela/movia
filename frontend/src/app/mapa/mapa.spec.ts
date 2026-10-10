import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { SessaoService } from '../nucleo/sessao';
import {
  DesenhoDoMapa,
  FABRICA_DO_DESENHO,
  LinhaDesenhada,
  OpcoesDoDesenho,
  PortariaDesenhada,
  VeiculoDesenhado,
} from './desenho-do-mapa';
import { Mapa } from './mapa';
import {
  LinhaNoMapa,
  MapaDaEmpresa,
  VeiculoNoMapa,
  coresDoTema,
  coresDosContratos,
  dicaDoPonto,
  podeVerOMapa,
} from './mapa-api';

/** As 12 linhas da massa: 10 com 4 pontos e 2 com 5, somando 50 (a 101 é a do CA-2). */
const CODIGOS = [
  '101',
  '102',
  '103',
  '104',
  '201',
  '202',
  '301',
  '302',
  '401',
  '402',
  '501',
  '502',
];

function linha(codigo: string, i: number): LinhaNoMapa {
  const quantos = i < 2 ? 5 : 4;
  const cliente = i < 4 ? 'Mineração Pedra Alta' : `Cliente ${codigo[0]}`;
  return {
    id: `l${codigo}`,
    codigo,
    nome: `Linha ${codigo}`,
    contratoId: i < 4 ? 'ct1' : `ct${codigo[0]}`,
    contrato: i < 4 ? 'CT-2024-007' : `CT-${codigo[0]}`,
    cliente,
    pontos: Array.from({ length: quantos }, (_, k) => {
      const chegada = k === quantos - 1;
      return {
        ordem: k + 1,
        nome: chegada ? `Portaria — ${cliente}` : `Ponto ${k + 1} da ${codigo}`,
        minutosAntesDaChegada: chegada ? 0 : (quantos - 1 - k) * 10,
        latitude: -19.9 - i * 0.02 - k * 0.05,
        longitude: -44.0 + i * 0.01 + k * 0.05,
        chegada,
      };
    }),
  };
}

function veiculo(
  viagem: string,
  prefixo: string,
  codigo: string,
  extra: Partial<VeiculoNoMapa>,
): VeiculoNoMapa {
  return {
    viagemId: `v${viagem}`,
    viagem,
    veiculo: prefixo,
    linhaId: `l${codigo}`,
    linha: codigo,
    turno: 'C',
    sentido: 'volta',
    motorista: null,
    contratoId: 'ct1',
    cliente: 'Mineração Pedra Alta',
    saida: '06:05',
    chegadaEstimada: '07:00',
    percentual: 50,
    latitude: -20.0,
    longitude: -43.95,
    pontoAnterior: null,
    proximoPonto: null,
    horaDoProximo: null,
    ...extra,
  };
}

/** A massa às 06:40 de 06/10/2026: os 4 veículos da tabela da demanda. */
function mapaDaMassa(): MapaDaEmpresa {
  return {
    dia: '2026-10-06',
    agora: '06:40',
    linhas: CODIGOS.map(linha),
    veiculos: [
      veiculo('010', '1001', '101', {
        motorista: 'Fernando Martins',
        saida: '06:08',
        chegadaEstimada: '07:23',
        percentual: 43,
        latitude: -20.126,
        longitude: -43.9,
        pontoAnterior: 'Portaria — Mineração Pedra Alta',
        proximoPonto: 'Posto da BR-040 (km 530)',
        horaDoProximo: '06:53',
      }),
      veiculo('011', '1002', '102', {
        motorista: 'Elaine Fonseca',
        saida: '06:06',
        chegadaEstimada: '07:11',
        percentual: 52,
      }),
      veiculo('012', '1003', '103', {
        motorista: 'Rogério Campos',
        saida: '06:05',
        chegadaEstimada: '06:50',
        percentual: 78,
      }),
      veiculo('014', '1017', '501', {
        motorista: 'Hélio Correia',
        turno: 'Diurno',
        sentido: 'ida',
        contratoId: 'ct5',
        cliente: 'Cliente 5',
        saida: '06:16',
        chegadaEstimada: '06:51',
        percentual: 69,
      }),
    ],
  };
}

/** Desenho falso: grava o que a tela pede ao mapa e deixa o teste simular a falha do fundo. */
class DesenhoFalso implements DesenhoDoMapa {
  linhas: LinhaDesenhada[] = [];
  portarias: PortariaDesenhada[] = [];
  veiculos: VeiculoDesenhado[] = [];
  ajustes: [number, number][][] = [];
  centros: [number, number][] = [];
  destruido = false;

  constructor(readonly opcoes: OpcoesDoDesenho) {}

  desenhar(
    linhas: LinhaDesenhada[],
    portarias: PortariaDesenhada[],
    veiculos: VeiculoDesenhado[],
  ): void {
    this.linhas = linhas;
    this.portarias = portarias;
    this.veiculos = veiculos;
  }

  ajustar(coordenadas: [number, number][]): void {
    this.ajustes.push(coordenadas);
  }

  centralizar(latitude: number, longitude: number): void {
    this.centros.push([latitude, longitude]);
  }

  destruir(): void {
    this.destruido = true;
  }
}

@Component({ template: 'viagem' })
class ViagemFalsa {}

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

describe('Textos do Mapa (025)', () => {
  it('dica do ponto, cores por contrato e perfis', () => {
    const l = linha('101', 0);
    expect(dicaDoPonto(l.pontos[0])).toBe('Ponto 1 da 101 · 40 min antes da chegada');
    expect(dicaDoPonto(l.pontos[4])).toBe('Portaria — Mineração Pedra Alta · Chegada');
    const paleta = ['#e11d2e', '#2f9e44', '#e8590c', '#7048e8', '#0c8599'];
    const cores = coresDosContratos(CODIGOS.map(linha), paleta);
    expect(cores.get('ct1')).toBe('#e11d2e');
    expect(new Set(cores.values()).size).toBe(cores.size);
    // Mais contratos que cores: a paleta recomeça.
    expect([...coresDosContratos(CODIGOS.map(linha), ['#111111', '#222222']).values()]).toEqual([
      '#111111',
      '#222222',
      '#111111',
      '#222222',
      '#111111',
    ]);
    expect(podeVerOMapa('trafego')).toBe(true);
    expect(podeVerOMapa('administrativo')).toBe(true);
    expect(podeVerOMapa('manutencao')).toBe(false);
    expect(podeVerOMapa('cliente')).toBe(false);
  });
});

describe('Cores por contrato nos tokens do design (polimento do Mapa)', () => {
  afterEach(() => {
    for (let i = 1; i <= 3; i++) {
      document.documentElement.style.removeProperty(`--mv-mapa-contrato-${i}`);
    }
  });

  it('lê --mv-mapa-contrato-1, -2… em ordem até o primeiro que falta', () => {
    document.documentElement.style.setProperty('--mv-mapa-contrato-1', '#e11d2e');
    document.documentElement.style.setProperty('--mv-mapa-contrato-2', '#2f9e44');
    document.documentElement.style.setProperty('--mv-mapa-contrato-3', '#e8590c');

    expect(coresDoTema(document.documentElement)).toEqual(['#e11d2e', '#2f9e44', '#e8590c']);
  });

  it('sem os tokens, os traços ficam com a cor do texto', () => {
    expect(coresDoTema(document.documentElement)).toEqual(['currentColor']);
  });
});

describe('Mapa (demanda 025)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;
  let desenho: DesenhoFalso | null;

  async function abrir(url: string, perfil = 'diretor') {
    desenho = null;
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'mapa', component: Mapa },
          { path: 'viagens/:id', component: ViagemFalsa },
        ]),
        {
          provide: FABRICA_DO_DESENHO,
          useValue: (_el: HTMLElement, opcoes: OpcoesDoDesenho) => {
            desenho = new DesenhoFalso(opcoes);
            return desenho;
          },
        },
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

  async function responder(mapa: MapaDaEmpresa = mapaDaMassa()) {
    http.expectOne('/api/mapa').flush(mapa);
    await atualizar();
  }

  const url = () => TestBed.inject(Router).url;
  const itens = () => Array.from(tela.querySelectorAll('.em-viagem .veiculo'));
  /** Os pedaços de um item da lista, separados por espaço. */
  const partes = (el: Element) => Array.from(el.children).map(texto).filter(Boolean).join(' ');
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;

  afterEach(() => http.verify());

  it('CA-1: 12 linhas, 50 pontos, 4 veículos, o aviso e a lista "Em viagem agora (4)"', async () => {
    await abrir('/mapa');
    await responder();

    expect(desenho).not.toBeNull();
    expect(desenho!.linhas).toHaveLength(12);
    expect(desenho!.linhas.flatMap((l) => l.pontos)).toHaveLength(50);
    expect(desenho!.linhas.flatMap((l) => l.pontos).filter((p) => p.chegada)).toHaveLength(12);
    expect(desenho!.linhas.every((l) => !l.apagada)).toBe(true);
    expect(desenho!.linhas[0].pontos[0].dica).toBe('Ponto 1 da 101 · 40 min antes da chegada');
    expect(desenho!.veiculos.map((v) => v.prefixo)).toEqual(['1001', '1002', '1003', '1017']);
    expect(desenho!.ajustes).toHaveLength(1);
    expect(desenho!.ajustes[0]).toHaveLength(50);
    // As 12 portarias viram uma por cliente, com o nome dele.
    expect(desenho!.portarias.map((p) => p.cliente)).toEqual([
      'Mineração Pedra Alta',
      'Cliente 2',
      'Cliente 3',
      'Cliente 4',
      'Cliente 5',
    ]);
    expect(desenho!.portarias[0].dica).toBe(
      'Portaria — Mineração Pedra Alta · Linhas 101, 102, 103 e 104',
    );
    expect(desenho!.portarias[4].dica).toBe('Portaria — Cliente 5 · Linhas 501 e 502');
    // No meio das portarias das 4 linhas: −20,10, −20,12, −20,09 e −20,11.
    expect(desenho!.portarias[0].latitude).toBeCloseTo(-20.105, 6);
    expect(desenho!.portarias.every((p) => !p.apagada)).toBe(true);

    expect(texto(tela.querySelector('.aviso-estimado'))).toBe(
      'Posição estimada às 06:40 — sem rastreador',
    );
    expect(texto(tela.querySelector('.titulo-da-lista'))).toBe('Em viagem agora (4)');
    expect(itens().map(partes)).toEqual([
      '1001 Linha 101 chega 07:23 43%',
      '1002 Linha 102 chega 07:11 52%',
      '1003 Linha 103 chega 06:50 78%',
      '1017 Linha 501 chega 06:51 69%',
    ]);
    expect((tela.querySelector('.progresso') as HTMLElement).style.width).toBe('43%');
  });

  it('CA-3: filtrar a Linha 101 põe no endereço, mostra o chip e ajusta o mapa à 101', async () => {
    await abrir('/mapa');
    await responder();

    (
      Array.from(tela.querySelectorAll<HTMLButtonElement>('mv-chip-de-filtro button')).find((b) =>
        texto(b).startsWith('Linha'),
      ) as HTMLButtonElement
    ).click();
    await atualizar();
    const opcao = Array.from(document.querySelectorAll('.cdk-overlay-container label.opcao')).find(
      (l) => texto(l.querySelector('.rotulo-opcao')) === '101',
    )!;
    opcao.querySelector('input')!.dispatchEvent(new Event('change'));
    await atualizar();

    expect(url()).toBe('/mapa?linha=101');
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Linha: 101×');
    expect(desenho!.linhas.filter((l) => !l.apagada).map((l) => l.codigo)).toEqual(['101']);
    expect(desenho!.linhas.filter((l) => l.apagada)).toHaveLength(11);
    expect(desenho!.portarias.filter((p) => !p.apagada).map((p) => p.cliente)).toEqual([
      'Mineração Pedra Alta',
    ]);
    expect(desenho!.ajustes.at(-1)).toHaveLength(5);
    expect(desenho!.veiculos.map((v) => v.prefixo)).toEqual(['1001']);
    expect(texto(tela.querySelector('.titulo-da-lista'))).toBe('Em viagem agora (1)');

    (tela.querySelector('.filtro-ativo') as HTMLElement).click();
    await atualizar();
    expect(url()).toBe('/mapa');
    expect(desenho!.linhas.every((l) => !l.apagada)).toBe(true);
  });

  it('CA-3: clicar no 1001 centraliza e abre o painel com a viagem 010, o motorista e o aviso', async () => {
    await abrir('/mapa?linha=101');
    await responder();
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Linha: 101×');

    (itens()[0] as HTMLElement).click();
    await atualizar();

    expect(desenho!.centros).toEqual([[-20.126, -43.9]]);
    expect(desenho!.veiculos[0].selecionado).toBe(true);
    const painel = tela.querySelector('.painel-do-veiculo')!;
    expect(texto(painel.querySelector('h2'))).toBe('Ônibus 1001');
    const link = painel.querySelector('a')!;
    expect(texto(link)).toBe('Viagem 010');
    expect(link.getAttribute('href')).toBe('/viagens/v010?aba=hoje');
    expect(texto(painel)).toContain('Fernando Martins');
    expect(texto(painel)).toContain('volta');
    expect(texto(painel)).toContain('06:08 → 07:23');
    expect(texto(painel)).toContain('Posto da BR-040 (km 530) · 06:53');
    expect(texto(painel.querySelector('.aviso-do-painel'))).toBe(
      'Posição estimada pelo horário, sem rastreador',
    );

    botao('×').click();
    await atualizar();
    expect(tela.querySelector('.painel-do-veiculo')).toBeNull();
  });

  it('CA-3: clicar no marcador do veículo no mapa também abre o painel', async () => {
    await abrir('/mapa');
    await responder();

    desenho!.opcoes.aoClicarNoVeiculo('v014');
    await atualizar();
    expect(texto(tela.querySelector('.painel-do-veiculo h2'))).toBe('Ônibus 1017');
    expect(texto(tela.querySelector('.painel-do-veiculo'))).toContain('Hélio Correia');
  });

  it('CA-7: esqueleto enquanto carrega; erro com "Tentar de novo"', async () => {
    await abrir('/mapa');
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(tela.querySelector('.esqueleto-do-mapa')).not.toBeNull();
    expect(desenho).toBeNull();

    http.expectOne('/api/mapa').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar o mapa',
    );

    botao('Tentar de novo').click();
    await responder();
    expect(tela.querySelector('[role="alert"]')).toBeNull();
    expect(desenho!.linhas).toHaveLength(12);
  });

  it('CA-7: fundo do mapa que não carrega mantém linhas e pontos, com "Mapa de fundo indisponível"', async () => {
    await abrir('/mapa');
    await responder();
    expect(tela.querySelector('.aviso-sem-fundo')).toBeNull();

    desenho!.opcoes.aoFalharOFundo();
    await atualizar();

    expect(texto(tela.querySelector('.aviso-sem-fundo'))).toBe('Mapa de fundo indisponível');
    expect(tela.querySelector('.area-do-mapa')!.classList).toContain('sem-fundo');
    expect(desenho!.linhas).toHaveLength(12);
    expect(desenho!.destruido).toBe(false);
  });

  it('celular: a alça abre e fecha a gaveta "Em viagem agora"; escolher um veículo no mapa a abre', async () => {
    await abrir('/mapa');
    await responder();
    const gaveta = tela.querySelector<HTMLElement>('#gaveta-em-viagem')!;
    const alca = gaveta.querySelector<HTMLButtonElement>('.alca')!;
    expect(gaveta.classList).not.toContain('gaveta-aberta');
    expect(alca.getAttribute('aria-expanded')).toBe('false');

    alca.click();
    await atualizar();
    expect(gaveta.classList).toContain('gaveta-aberta');
    expect(alca.getAttribute('aria-expanded')).toBe('true');
    alca.click();
    await atualizar();
    expect(gaveta.classList).not.toContain('gaveta-aberta');

    desenho!.opcoes.aoClicarNoVeiculo('v014');
    await atualizar();
    expect(gaveta.classList).toContain('gaveta-aberta');
    // Fechar pela alça fecha também o painel do veículo.
    alca.click();
    await atualizar();
    expect(gaveta.classList).not.toContain('gaveta-aberta');
    expect(tela.querySelector('.painel-do-veiculo')).toBeNull();
  });

  it('nenhuma viagem em andamento: "Nenhum veículo em viagem agora."', async () => {
    await abrir('/mapa');
    await responder({ ...mapaDaMassa(), veiculos: [] });

    expect(texto(tela.querySelector('.titulo-da-lista'))).toBe('Em viagem agora (0)');
    expect(texto(tela.querySelector('.vazio'))).toBe('Nenhum veículo em viagem agora.');
    expect(desenho!.veiculos).toHaveLength(0);
  });

  it('CA-4: a manutenção vê "Acesso não autorizado" e o mapa não é pedido', async () => {
    await abrir('/mapa', 'manutencao');
    await atualizar();
    expect(texto(tela.querySelector('h1'))).toBe('Acesso não autorizado');
    http.expectNone('/api/mapa');
  });
});
