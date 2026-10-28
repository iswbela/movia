import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { SessaoService } from '../nucleo/sessao';
import {
  Cena,
  Coordenada,
  DesenhoDoMapa,
  FABRICA_DO_DESENHO,
  OpcoesDoDesenho,
} from './desenho-do-mapa';
import { Mapa } from './mapa';
import {
  LinhaNoMapa,
  LocalNoMapa,
  MapaDaEmpresa,
  OnibusNoMapa,
  ProximaViagem,
  Situacao,
  combinaComABusca,
  corDaSituacao,
  dicaDoPonto,
  iniciais,
  linkDeLigar,
  linkDoWhatsapp,
  minutosEntre,
  podeVerOMapa,
  rotuloDoTipo,
  telefoneFormatado,
} from './mapa-api';
import { acessoDeTeste, permissoesDoPerfil } from '../nucleo/permissoes-de-teste';

/** A garagem e os locais da massa às 06:40 de 06/10/2026 (040, CA-4). */
const GARAGEM: LocalNoMapa = {
  id: 'garagem',
  nome: 'Garagem Irmãos Lessa',
  descricao: 'Contagem · pátio e oficina própria',
  latitude: -19.93,
  longitude: -44.07,
  garagem: true,
};
const FERROVALE: LocalNoMapa = {
  id: 'ponto:Portaria — Metalúrgica Ferrovale@-19.97,-44.15',
  nome: 'Portaria — Metalúrgica Ferrovale',
  descricao: 'Metalúrgica Ferrovale',
  latitude: -19.97,
  longitude: -44.15,
  garagem: false,
};
const VERTENTE: LocalNoMapa = {
  id: 'ponto:Portaria — Laticínios Vertente@-19.44,-44.22',
  nome: 'Portaria — Laticínios Vertente',
  descricao: 'Laticínios Vertente',
  latitude: -19.44,
  longitude: -44.22,
  garagem: false,
};
const ITABIRITO: LocalNoMapa = {
  id: 'ponto:Rodoviária de Itabirito@-20.253,-43.802',
  nome: 'Rodoviária de Itabirito',
  descricao: 'Mineração Pedra Alta',
  latitude: -20.253,
  longitude: -43.802,
  garagem: false,
};

function proxima(
  hora: string,
  linha: string,
  sentido: 'ida' | 'volta',
  turno: string,
  motorista: string,
): ProximaViagem {
  return {
    viagemId: `v-${linha}-${hora}`,
    hora,
    linha,
    sentido,
    turno,
    linhaNome: `Nome da ${linha}`,
    motorista,
  };
}

function onibus(
  prefixo: string,
  situacao: Situacao,
  resumo: string,
  extra: Partial<OnibusNoMapa> = {},
): OnibusNoMapa {
  const local = situacao === 'em_viagem' ? null : situacao === 'aguardando' ? FERROVALE : GARAGEM;
  return {
    id: `id-${prefixo}`,
    prefixo,
    placa: `AAA${prefixo}`,
    tipo: 'onibus',
    ficha: 'Volkswagen 17.230 OD · Marcopolo Torino · 2019 · 44 lugares · com ar',
    situacao,
    linha: null,
    resumo,
    localId: local?.id ?? null,
    latitude: local?.latitude ?? -20.0,
    longitude: local?.longitude ?? -43.95,
    desde: null,
    viagem: null,
    motorista: null,
    chegouDe: null,
    oficina: null,
    documento: null,
    proximas: [],
    ...extra,
  };
}

function emViagem(
  prefixo: string,
  linha: string,
  numero: string,
  extra: Partial<OnibusNoMapa> = {},
) {
  return onibus(prefixo, 'em_viagem', `Linha ${linha} · volta · chega 07:00`, {
    linha,
    viagem: {
      viagemId: `v${numero}`,
      numero,
      linha,
      linhaNome: `Mina → Bairro da ${linha}`,
      cliente: 'Mineração Pedra Alta',
      sentido: 'volta',
      turno: 'C',
      saida: '06:05',
      chegadaEstimada: '07:00',
      minutosParaChegar: 20,
      percentual: 50,
      kmFaltando: 10,
      proximoPonto: null,
      horaDoProximo: null,
      rumo: 90,
      itinerario: [
        { nome: 'Portaria', hora: '06:05', latitude: -20.25, longitude: -43.8, passado: true },
        { nome: 'Bairro', hora: '07:00', latitude: -19.95, longitude: -44.0, passado: false },
      ],
    },
    ...extra,
  });
}

/** O 1001 da massa: volta da 101, Fernando Martins, 43% (025, CA-2, e 040, CA-5). */
const O1001 = emViagem('1001', '101', '010', {
  placa: 'GWK4R35',
  resumo: 'Linha 101 · volta · chega 07:23',
  latitude: -20.126,
  longitude: -43.9,
  motorista: { nome: 'Fernando Martins', telefone: '31900001003' },
  viagem: {
    viagemId: 'v010',
    numero: '010',
    linha: '101',
    linhaNome: 'Mina Pedra Alta → Contagem (Eldorado)',
    cliente: 'Mineração Pedra Alta',
    sentido: 'volta',
    turno: 'C',
    saida: '06:08',
    chegadaEstimada: '07:23',
    minutosParaChegar: 43,
    percentual: 43,
    kmFaltando: 41,
    proximoPonto: 'Posto da BR-040 (km 530)',
    horaDoProximo: '06:53',
    rumo: 330,
    itinerario: [
      {
        nome: 'Portaria — Mineração Pedra Alta',
        hora: '06:08',
        latitude: -20.258,
        longitude: -43.801,
        passado: true,
      },
      {
        nome: 'Posto da BR-040 (km 530)',
        hora: '06:53',
        latitude: -20.05,
        longitude: -43.96,
        passado: false,
      },
      {
        nome: 'Praça do Eldorado',
        hora: '07:23',
        latitude: -19.938,
        longitude: -44.039,
        passado: false,
      },
    ],
  },
  proximas: [
    proxima('12:35', '101', 'ida', 'B', 'Cícero Valadares'),
    proxima('14:05', '101', 'volta', 'A', 'Ademir Pereira'),
    proxima('20:35', '101', 'ida', 'C', 'Fernando Martins'),
  ],
});

/** A frota da massa às 06:40 (040, CA-1 e CA-2), com os campos que os testes conferem. */
function frotaDaMassa(): OnibusNoMapa[] {
  return [
    O1001,
    emViagem('1002', '102', '011'),
    emViagem('1003', '103', '012'),
    onibus('1004', 'aguardando', 'Rodoviária de Itabirito · desde 06:39', {
      linha: '104',
      localId: ITABIRITO.id,
      latitude: ITABIRITO.latitude,
      longitude: ITABIRITO.longitude,
      desde: '06:39',
      chegouDe: 'Chegou da linha 104 (volta das 06:05)',
      motorista: { nome: 'Marcos Nogueira', telefone: null },
    }),
    onibus('1005', 'aguardando', 'Portaria — Metalúrgica Ferrovale · desde 05:52', {
      linha: '301',
    }),
    onibus('1006', 'aguardando', 'Portaria — Metalúrgica Ferrovale · desde 05:54', {
      linha: '303',
    }),
    onibus('1007', 'aguardando', 'Portaria — Metalúrgica Ferrovale · desde 06:31', {
      linha: '302',
      desde: '06:31',
      chegouDe: 'Cobriu a linha 302 no lugar do 1009 — chegou com 41 min de atraso',
      motorista: { nome: 'Vinícius Lima', telefone: '31900001010' },
    }),
    onibus('1008', 'garagem', 'Reserva livre'),
    onibus('1009', 'oficina', 'OS-0241 · desde 05:40', {
      placa: 'HDP0R23',
      linha: '302',
      desde: '05:40',
      oficina: {
        osId: 'os-241',
        os: 'OS-0241',
        descricao: 'Não ligou no ponto 2 da linha 302. Rebocado para a oficina própria.',
        pendenciaId: 'p-1',
        aviso: 'quebrou / não liga',
      },
      proximas: [
        proxima('14:10', '302', 'ida', '2º', 'Bruno Carvalho'),
        proxima('15:05', '302', 'volta', '1º', 'Vinícius Lima'),
        proxima('23:53', '302', 'volta', '2º', 'Bruno Carvalho'),
      ],
    }),
    onibus('1010', 'garagem', 'Reserva livre'),
    onibus('1011', 'documento', 'Licença de fretamento vencida', {
      documento: { tipo: 'Licença de fretamento', vencidoEm: '30/09/2026' },
    }),
    onibus('1012', 'garagem', 'Sai 07:05 · linha 401', {
      tipo: 'micro',
      linha: '401',
      motorista: { nome: 'Thiago Santos', telefone: '31900001020' },
      proximas: [proxima('07:05', '401', 'ida', 'ADM', 'Thiago Santos')],
    }),
    onibus('1013', 'aguardando', 'Portaria — Laticínios Vertente · desde 04:50', {
      tipo: 'micro',
      localId: VERTENTE.id,
      latitude: VERTENTE.latitude,
      longitude: VERTENTE.longitude,
    }),
    onibus('1014', 'aguardando', 'Portaria — Laticínios Vertente · desde 04:50', {
      tipo: 'micro',
      localId: VERTENTE.id,
      latitude: VERTENTE.latitude,
      longitude: VERTENTE.longitude,
    }),
    onibus('1015', 'oficina', 'OS-0238 · desde ontem, 08:00', { tipo: 'micro' }),
    onibus('1016', 'garagem', 'Sai 07:25 · linha 402', {
      tipo: 'van',
      proximas: [proxima('07:25', '402', 'ida', 'ADM', 'Paulo Barbosa')],
    }),
    emViagem('1017', '501', '014', { tipo: 'van' }),
    onibus('1018', 'garagem', 'Reserva livre', { tipo: 'van' }),
  ];
}

/** A linha 101 com 3 pontos, para o `?linha=101` (025, CA-3). */
const LINHA_101: LinhaNoMapa = {
  id: 'l101',
  codigo: '101',
  nome: 'Contagem (Eldorado) → Mina Pedra Alta',
  contratoId: 'ct1',
  contrato: 'CT-2024-007',
  cliente: 'Mineração Pedra Alta',
  pontos: [
    {
      ordem: 1,
      nome: 'Praça do Eldorado',
      minutosAntesDaChegada: 75,
      latitude: -19.938,
      longitude: -44.039,
      chegada: false,
    },
    {
      ordem: 2,
      nome: 'Posto da BR-040 (km 530)',
      minutosAntesDaChegada: 30,
      latitude: -20.05,
      longitude: -43.96,
      chegada: false,
    },
    {
      ordem: 3,
      nome: 'Portaria — Mineração Pedra Alta',
      minutosAntesDaChegada: 0,
      latitude: -20.258,
      longitude: -43.801,
      chegada: true,
    },
  ],
};

function mapaDaMassa(): MapaDaEmpresa {
  return {
    dia: '2026-10-06',
    agora: '06:40',
    linhas: [LINHA_101],
    onibus: frotaDaMassa(),
    locais: [GARAGEM, FERROVALE, VERTENTE, ITABIRITO],
    garagemCadastrada: true,
  };
}

/** Desenho falso: grava o que a tela pede ao mapa e deixa o teste simular os cliques e a falha do fundo. */
class DesenhoFalso implements DesenhoDoMapa {
  cenas: Cena[] = [];
  ajustes: { coordenadas: Coordenada[]; painelAberto: boolean }[] = [];
  focos: [number, number, number][] = [];
  destruido = false;

  constructor(readonly opcoes: OpcoesDoDesenho) {}

  get cena(): Cena {
    return this.cenas[this.cenas.length - 1];
  }

  desenhar(cena: Cena): void {
    this.cenas.push(cena);
  }

  ajustar(coordenadas: Coordenada[], painelAberto: boolean): void {
    this.ajustes.push({ coordenadas, painelAberto });
  }

  focar(latitude: number, longitude: number, zoomMinimo: number): void {
    this.focos.push([latitude, longitude, zoomMinimo]);
  }

  destruir(): void {
    this.destruido = true;
  }
}

@Component({ template: 'outra tela' })
class OutraTela {}

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Textos e regras puras do Mapa (040)', () => {
  it('RN-5: a busca ignora maiúsculas e acentos e olha prefixo, placa, linha, motorista e cliente', () => {
    const frota = frotaDaMassa();
    const locais = [GARAGEM, FERROVALE, VERTENTE, ITABIRITO];
    const achados = (busca: string) =>
      frota.filter((o) => combinaComABusca(o, busca, locais)).map((o) => o.prefixo);
    expect(achados('thiago')).toEqual(['1012']);
    expect(achados('THIAGO')).toEqual(['1012']);
    expect(achados('hdp')).toEqual(['1009']);
    expect(achados('vinicius')).toEqual(['1007']);
    expect(achados('laticinios')).toEqual(['1013', '1014']);
    expect(achados('zzz')).toEqual([]);
    expect(achados('  ')).toHaveLength(18);
  });

  it('telefone, links, minutos, iniciais, tipo e perfis', () => {
    expect(telefoneFormatado('31900001003')).toBe('(31) 90000-1003');
    expect(telefoneFormatado('3133334444')).toBe('(31) 3333-4444');
    expect(linkDeLigar('31900001003')).toBe('tel:+5531900001003');
    expect(linkDoWhatsapp('31900001003')).toBe('https://wa.me/5531900001003');
    expect(minutosEntre('06:40', '07:05')).toBe(25);
    expect(iniciais('Fernando Martins')).toBe('FM');
    expect(iniciais('Vinícius de Souza Lima')).toBe('VL');
    expect(rotuloDoTipo('micro')).toBe('Micro');
    expect(corDaSituacao('documento')).toBe('var(--mv-mapa-documento)');
    expect(corDaSituacao('oficina', 'fundo')).toBe('var(--mv-mapa-oficina-fundo)');
    expect(dicaDoPonto(LINHA_101.pontos[0])).toBe('Praça do Eldorado · 75 min antes da chegada');
    expect(dicaDoPonto(LINHA_101.pontos[2])).toBe('Portaria — Mineração Pedra Alta · Chegada');
    expect(podeVerOMapa(permissoesDoPerfil('trafego'))).toBe(true);
    expect(podeVerOMapa(permissoesDoPerfil('administrativo'))).toBe(true);
    expect(podeVerOMapa(permissoesDoPerfil('manutencao'))).toBe(false);
    expect(podeVerOMapa(permissoesDoPerfil('cliente'))).toBe(false);
    expect(podeVerOMapa(permissoesDoPerfil('motorista'))).toBe(false);
  });
});

describe('Mapa (demanda 040)', () => {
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
          { path: '**', component: OutraTela },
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
  const chips = () => Array.from(tela.querySelectorAll('.chips .chip')).map(texto);
  const chip = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.chips .chip')).find(
      (b) => texto(b) === rotulo,
    )!;
  const grupos = () =>
    Array.from(tela.querySelectorAll('.itens .grupo')).map((g) => ({
      titulo: texto(g),
      prefixos: Array.from(g.nextElementSibling!.querySelectorAll('.item')).map((i) =>
        i.getAttribute('data-prefixo')!,
      ),
    }));
  const item = (prefixo: string) =>
    tela.querySelector<HTMLButtonElement>(`.item[data-prefixo="${prefixo}"]`)!;
  const resumo = (prefixo: string) => texto(item(prefixo).querySelector('.item-resumo'));
  const painel = () => tela.querySelector('mv-painel-do-onibus');
  const painelDoLocal = () => tela.querySelector('mv-painel-do-local');
  const botao = (raiz: Element, rotulo: string) =>
    Array.from(raiz.querySelectorAll<HTMLElement>('button, a')).find(
      (b) => texto(b) === rotulo || b.getAttribute('aria-label') === rotulo,
    )!;
  async function buscar(valor: string) {
    const campo = tela.querySelector<HTMLInputElement>('.busca input')!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-1: título, posição estimada, chips e os grupos da lista na ordem; nada de "ao vivo" nem linhas desenhadas', async () => {
    await abrir('/mapa');
    await responder();

    expect(texto(tela.querySelector('h1'))).toBe('Onde está cada ônibus');
    expect(texto(tela.querySelector('.estimada'))).toBe(
      'Posição estimada às 06:40 — sem rastreador',
    );
    expect(chips()).toEqual([
      '18 ônibus',
      '4 em viagem',
      '6 aguardando no destino',
      '5 na garagem',
      '2 na oficina',
      '1 parado por documento',
    ]);
    expect(tela.querySelector('.chips .chip.marcado')).toBe(chip('18 ônibus'));
    expect(grupos()).toEqual([
      { titulo: 'Em viagem 4', prefixos: ['1001', '1002', '1003', '1017'] },
      {
        titulo: 'Aguardando no destino 6',
        prefixos: ['1004', '1005', '1006', '1007', '1013', '1014'],
      },
      { titulo: 'Na garagem 5', prefixos: ['1008', '1010', '1012', '1016', '1018'] },
      { titulo: 'Na oficina 2', prefixos: ['1009', '1015'] },
      { titulo: 'Parado por documento 1', prefixos: ['1011'] },
    ]);
    expect(texto(item('1001').querySelector('.item-nome'))).toBe('1001 GWK4R35 · Ônibus');
    expect(tela.textContent).not.toMatch(/ao vivo/i);
    expect(tela.textContent).not.toContain('dados de exemplo');
    // Todos os ônibus no mapa, nenhuma linha desenhada e o mapa ajustado a todos ao abrir.
    expect(desenho!.cena.onibus).toHaveLength(18);
    expect(desenho!.cena.linha).toBeNull();
    expect(desenho!.cena.trajetos).toEqual([]);
    expect(desenho!.cena.aberto).toBeNull();
    expect(desenho!.ajustes).toHaveLength(1);
    expect(desenho!.ajustes[0].coordenadas).toHaveLength(18);
    expect(desenho!.cena.onibus.find((o) => o.prefixo === '1001')).toMatchObject({
      emViagem: true,
      rumo: 330,
      cor: 'var(--mv-mapa-em-viagem)',
      titulo: '1001 · Em viagem',
    });
    expect(desenho!.cena.onibus.find((o) => o.prefixo === '1011')).toMatchObject({
      emViagem: false,
      localId: 'garagem',
      cor: 'var(--mv-mapa-documento)',
    });
  });

  it('CA-2: os resumos da lista', async () => {
    await abrir('/mapa');
    await responder();

    expect(resumo('1001')).toBe('Linha 101 · volta · chega 07:23');
    expect(resumo('1014')).toBe('Portaria — Laticínios Vertente · desde 04:50');
    expect(resumo('1004')).toBe('Rodoviária de Itabirito · desde 06:39');
    expect(resumo('1009')).toBe('OS-0241 · desde 05:40');
    expect(resumo('1015')).toBe('OS-0238 · desde ontem, 08:00');
    expect(resumo('1011')).toBe('Licença de fretamento vencida');
    expect(resumo('1012')).toBe('Sai 07:05 · linha 401');
    expect(resumo('1016')).toBe('Sai 07:25 · linha 402');
    for (const p of ['1008', '1010', '1018']) {
      expect(resumo(p)).toBe('Reserva livre');
    }
  });

  it('CA-3: o chip filtra a lista e o mapa e ajusta o mapa; a busca filtra enquanto digita; "Limpar busca e filtro"', async () => {
    await abrir('/mapa');
    await responder();

    chip('2 na oficina').click();
    await atualizar();
    expect(grupos()).toEqual([{ titulo: 'Na oficina 2', prefixos: ['1009', '1015'] }]);
    expect(desenho!.cena.onibus.map((o) => o.prefixo)).toEqual(['1009', '1015']);
    expect(tela.querySelector('.chips .chip.marcado')).toBe(chip('2 na oficina'));
    expect(chip('2 na oficina').getAttribute('aria-pressed')).toBe('true');
    expect(desenho!.ajustes.at(-1)!.coordenadas).toEqual([
      [-19.93, -44.07],
      [-19.93, -44.07],
    ]);
    // O filtro não vai para o endereço (RN-11).
    expect(url()).toBe('/mapa');

    chip('18 ônibus').click();
    await buscar('thiago');
    expect(grupos()).toEqual([{ titulo: 'Na garagem 1', prefixos: ['1012'] }]);
    expect(desenho!.cena.onibus.map((o) => o.prefixo)).toEqual(['1012']);

    await buscar('HDP');
    expect(grupos()).toEqual([{ titulo: 'Na oficina 1', prefixos: ['1009'] }]);

    chip('1 parado por documento').click();
    await buscar('zzz');
    const vazio = tela.querySelector('.itens .vazio')!;
    expect(texto(vazio)).toBe('Nenhum ônibus com esse filtro. Limpar busca e filtro');
    expect(desenho!.cena.onibus).toEqual([]);
    botao(vazio, 'Limpar busca e filtro').click();
    await atualizar();
    expect(tela.querySelector<HTMLInputElement>('.busca input')!.value).toBe('');
    expect(tela.querySelector('.chips .chip.marcado')).toBe(chip('18 ônibus'));
    expect(grupos()).toHaveLength(5);
  });

  it('CA-5: o painel do 1001 em viagem, o trajeto no mapa e o Esc fechando', async () => {
    await abrir('/mapa');
    await responder();

    item('1001').click();
    await atualizar();
    const p = painel()!;
    expect(texto(p.querySelector('.sobretitulo'))).toBe('Ônibus · linha 101');
    expect(texto(p.querySelector('h2'))).toBe('1001 GWK4R35');
    expect(texto(p.querySelector('.ficha'))).toBe(
      'Volkswagen 17.230 OD · Marcopolo Torino · 2019 · 44 lugares · com ar',
    );
    expect(texto(p.querySelector('.selo'))).toBe('Em viagem');
    expect(texto(p.querySelector('.rota'))).toBe('Mina Pedra Alta → Contagem (Eldorado)');
    expect(texto(p.querySelector('.cartao-agora .sub'))).toBe(
      'Mineração Pedra Alta · volta do turno C',
    );
    expect(texto(p.querySelector('.previsao'))).toBe('Previsão de chegada 07:23 em 43 min');
    expect(p.querySelector<HTMLElement>('.barra span')!.style.width).toBe('43%');
    expect(texto(p.querySelector('.barra-legenda'))).toBe('Saiu 06:08 43% do trajeto');
    const quadros = Array.from(p.querySelectorAll('.quadro')).map(texto);
    expect(quadros).toEqual(['Viagem 010', 'Faltam ~41 km', 'Posição estimada']);
    expect(p.querySelector('a.quadro')!.getAttribute('href')).toBe('/viagens/v010?aba=hoje');
    expect(texto(p.querySelector('.operador .nome'))).toBe('Fernando Martins');
    expect(texto(p.querySelector('.operador .papel'))).toBe('Motorista · (31) 90000-1003');
    expect(botao(p, 'Ligar').getAttribute('href')).toBe('tel:+5531900001003');
    expect(botao(p, 'Mandar no WhatsApp').getAttribute('href')).toBe('https://wa.me/5531900001003');
    const titulos = Array.from(p.querySelectorAll('.secao-titulo')).map(texto);
    expect(titulos).toEqual([
      'Operador',
      'Itinerário · próximo ponto às 06:53',
      'Próximas viagens de hoje',
    ]);
    const itinerario = Array.from(p.querySelectorAll('.itinerario li')).map((li) => ({
      texto: texto(li),
      passada: li.classList.contains('passada'),
    }));
    expect(itinerario).toEqual([
      { texto: 'Portaria — Mineração Pedra Alta 06:08', passada: true },
      { texto: '1001 está aqui', passada: false },
      { texto: 'Posto da BR-040 (km 530) 06:53', passada: false },
      { texto: 'Praça do Eldorado 07:23', passada: false },
    ]);
    expect(Array.from(p.querySelectorAll('.viagem .hora')).map(texto)).toEqual([
      '12:35',
      '14:05',
      '20:35',
    ]);
    expect(texto(p.querySelector('.viagem'))).toBe(
      '12:35Linha 101 · ida · turno B Nome da 101 · Cícero Valadares',
    );
    // 042 CA-5: a ficha no endereço novo, sem /cadastros.
    expect(botao(p, 'Abrir ficha do ônibus').getAttribute('href')).toBe(
      '/onibus/id-1001',
    );
    expect(p.querySelectorAll('a[href^="/cadastros"]')).toHaveLength(0);
    expect(botao(p, 'Ver na escala').getAttribute('href')).toBe('/escala');
    expect(item('1001').classList).toContain('marcado');
    expect(url()).toBe('/mapa?onibus=1001');

    // O trajeto do 1001: a parte feita até a posição e o resto tracejado, e o mapa ajustado a ele.
    expect(desenho!.cena.aberto).toEqual({
      feito: [
        [-20.258, -43.801],
        [-20.126, -43.9],
      ],
      falta: [
        [-20.126, -43.9],
        [-20.05, -43.96],
        [-19.938, -44.039],
      ],
      paradas: [
        { latitude: -20.258, longitude: -43.801, passada: true, fim: false },
        { latitude: -20.05, longitude: -43.96, passada: false, fim: false },
        { latitude: -19.938, longitude: -44.039, passada: false, fim: true },
      ],
    });
    expect(desenho!.cena.onibus.find((o) => o.prefixo === '1001')!.selecionado).toBe(true);
    expect(desenho!.ajustes.at(-1)!.painelAberto).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await atualizar();
    expect(painel()).toBeNull();
    expect(desenho!.cena.aberto).toBeNull();
    expect(url()).toBe('/mapa');
  });

  it('CA-6: os painéis da oficina, do documento, do que cobriu, da reserva e da próxima saída', async () => {
    await abrir('/mapa');
    await responder();

    item('1009').click();
    await atualizar();
    let p = painel()!;
    expect(texto(p.querySelector('.selo'))).toBe('Na oficina');
    expect(texto(p.querySelector('.rota'))).toBe('Na oficina desde 05:40');
    expect(texto(p.querySelector('.cartao-agora .texto'))).toBe(
      'Não ligou no ponto 2 da linha 302. Rebocado para a oficina própria.',
    );
    expect(botao(p, 'OS-0241').getAttribute('href')).toBe('/manutencao/os/os-241');
    expect(texto(p.querySelector('.cartao-agora .local'))).toBe(
      'Garagem Irmãos Lessa · Contagem · pátio e oficina própria',
    );
    expect(texto(p.querySelector('.aviso-da-escala'))).toBe(
      'Estas viagens ainda estão com o 1009. Escolha um reserva na Escala.',
    );
    expect(botao(p.querySelector('.aviso-da-escala')!, 'Escala').getAttribute('href')).toBe(
      '/escala',
    );
    expect(Array.from(p.querySelectorAll('.viagem .hora')).map(texto)).toEqual([
      '14:10',
      '15:05',
      '23:53',
    ]);

    item('1011').click();
    await atualizar();
    p = painel()!;
    expect(texto(p.querySelector('.rota'))).toBe('Parado na garagem');
    expect(texto(p.querySelector('.cartao-agora .texto'))).toBe(
      'Licença de fretamento vencida desde 30/09/2026. Não pode entrar na escala até renovar.',
    );
    expect(p.textContent).not.toContain('Próximas viagens de hoje');

    item('1007').click();
    await atualizar();
    p = painel()!;
    expect(texto(p.querySelector('.rota'))).toBe('Portaria — Metalúrgica Ferrovale');
    expect(texto(p.querySelector('.cartao-agora .texto'))).toBe(
      'Parado desde 06:31. Cobriu a linha 302 no lugar do 1009 — chegou com 41 min de atraso.',
    );
    expect(texto(p.querySelector('.operador .nome'))).toBe('Vinícius Lima');
    expect(texto(p.querySelector('.operador .papel'))).toBe(
      'Motorista · aguardando · (31) 90000-1010',
    );

    // Sem telefone, "Ligar" e "WhatsApp" somem.
    item('1004').click();
    await atualizar();
    p = painel()!;
    expect(texto(p.querySelector('.operador .papel'))).toBe('Motorista · aguardando');
    expect(p.querySelector('.operador .acoes')).toBeNull();

    item('1010').click();
    await atualizar();
    p = painel()!;
    expect(texto(p.querySelector('.rota'))).toBe('Garagem Irmãos Lessa');
    expect(texto(p.querySelector('.cartao-agora .texto'))).toBe(
      'Pronto para rodar, sem viagem marcada.',
    );
    expect(texto(p.querySelector('.texto-livre'))).toBe(
      'Nenhuma viagem marcada hoje. Pode cobrir qualquer linha que precise de um reserva.',
    );
    expect(texto(p.querySelector('.sobretitulo'))).toBe('Ônibus · reserva');

    item('1012').click();
    await atualizar();
    p = painel()!;
    expect(texto(p.querySelector('.previsao'))).toBe('Próxima saída 07:05 em 25 min');
    expect(Array.from(p.querySelectorAll('.secao-titulo')).map(texto)).toContain(
      'Motorista da próxima saída',
    );
    expect(texto(p.querySelector('.operador .nome'))).toBe('Thiago Santos');
    expect(texto(p.querySelector('.sobretitulo'))).toBe('Micro · linha 401');

    // A pílula da Ferrovale abre o painel do local; clicar num ônibus abre o painel dele.
    desenho!.opcoes.aoClicarNoLocal(FERROVALE.id);
    await atualizar();
    const l = painelDoLocal()!;
    expect(painel()).toBeNull();
    expect(texto(l.querySelector('.sobretitulo'))).toBe('Local');
    expect(texto(l.querySelector('h2'))).toBe('Portaria — Metalúrgica Ferrovale');
    expect(texto(l.querySelector('.ficha'))).toBe('Metalúrgica Ferrovale');
    expect(texto(l.querySelector('.secao-titulo'))).toBe('3 ônibus aqui agora');
    const doLocal = Array.from(l.querySelectorAll('.onibus-do-local')).map(texto);
    expect(doLocal).toEqual([
      '1005 AAA1005 · Ônibus Aguardando no destino · Portaria — Metalúrgica Ferrovale · desde 05:52',
      '1006 AAA1006 · Ônibus Aguardando no destino · Portaria — Metalúrgica Ferrovale · desde 05:54',
      '1007 AAA1007 · Ônibus Aguardando no destino · Portaria — Metalúrgica Ferrovale · desde 06:31',
    ]);
    expect(desenho!.cena.locais.find((x) => x.id === FERROVALE.id)!.selecionado).toBe(true);
    expect(desenho!.focos.at(-1)).toEqual([-19.97, -44.15, 15]);
    l.querySelector<HTMLButtonElement>('.onibus-do-local')!.click();
    await atualizar();
    expect(texto(painel()!.querySelector('h2'))).toBe('1005 AAA1005');

    // Clicar no mapa vazio fecha o painel.
    desenho!.opcoes.aoClicarNoMapa();
    await atualizar();
    expect(painel()).toBeNull();
  });

  it('CA-6: o painel do ônibus aberto pelo mapa marca o item da lista', async () => {
    await abrir('/mapa');
    await responder();
    desenho!.opcoes.aoClicarNoOnibus('id-1015');
    await atualizar();
    expect(item('1015').classList).toContain('marcado');
    expect(item('1015').getAttribute('aria-pressed')).toBe('true');
    expect(desenho!.focos.at(-1)).toEqual([-19.93, -44.07, 16]);
  });

  it('CA-7: "Trajetos em andamento" liga e desliga; "Ver toda a frota" ajusta aos visíveis', async () => {
    await abrir('/mapa');
    await responder();
    const trajetos = botao(tela, 'Trajetos em andamento');
    expect(trajetos.getAttribute('aria-pressed')).toBe('false');

    trajetos.click();
    await atualizar();
    expect(trajetos.getAttribute('aria-pressed')).toBe('true');
    expect(desenho!.cena.trajetos).toHaveLength(4);
    trajetos.click();
    await atualizar();
    expect(desenho!.cena.trajetos).toEqual([]);

    chip('4 em viagem').click();
    await atualizar();
    const antes = desenho!.ajustes.length;
    botao(tela, 'Ver toda a frota').click();
    expect(desenho!.ajustes).toHaveLength(antes + 1);
    expect(desenho!.ajustes.at(-1)!.coordenadas).toHaveLength(4);
  });

  it('CA-7: /mapa?onibus=1009 abre com o painel do 1009', async () => {
    await abrir('/mapa?onibus=1009');
    await responder();
    expect(texto(painel()!.querySelector('h2'))).toBe('1009 HDP0R23');
    expect(item('1009').classList).toContain('marcado');
  });

  it('CA-7: /mapa?linha=101 desenha a linha, ajusta o mapa a ela e mostra "Linha: 101 ×", que a apaga', async () => {
    await abrir('/mapa?linha=101');
    await responder();

    expect(desenho!.cena.linha!.pontos.map((p) => p.dica)).toEqual([
      'Praça do Eldorado · 75 min antes da chegada',
      'Posto da BR-040 (km 530) · 30 min antes da chegada',
      'Portaria — Mineração Pedra Alta · Chegada',
    ]);
    expect(desenho!.ajustes[0].coordenadas).toEqual([
      [-19.938, -44.039],
      [-20.05, -43.96],
      [-20.258, -43.801],
    ]);
    const fechar = tela.querySelector<HTMLButtonElement>('.chip-da-linha')!;
    expect(texto(fechar)).toBe('Linha: 101×');
    expect(fechar.getAttribute('aria-label')).toBe('Tirar a linha 101 do mapa');
    // A lista continua com a frota inteira.
    expect(grupos()).toHaveLength(5);

    fechar.click();
    await atualizar();
    expect(url()).toBe('/mapa');
    expect(tela.querySelector('.chip-da-linha')).toBeNull();
    expect(desenho!.cena.linha).toBeNull();
  });

  it('CA-8: o tráfego vê a tela com os telefones', async () => {
    await abrir('/mapa', 'trafego');
    await responder();
    item('1001').click();
    await atualizar();
    expect(texto(painel()!.querySelector('.operador .papel'))).toContain('(31) 90000-1003');
  });

  it('CA-8: a manutenção vê "Acesso não autorizado" e o mapa não é pedido', async () => {
    await abrir('/mapa', 'manutencao');
    await atualizar();
    expect(texto(tela.querySelector('h1'))).toBe('Acesso não autorizado');
    http.expectNone('/api/mapa');
  });

  it('CA-10: esqueleto da lista e do mapa enquanto carrega; erro com "Tentar de novo"', async () => {
    await abrir('/mapa');
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(tela.querySelector('.esqueleto-da-lista')).not.toBeNull();
    expect(tela.querySelector('.esqueleto-do-mapa')).not.toBeNull();
    expect(desenho).toBeNull();

    http.expectOne('/api/mapa').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar o mapa',
    );

    botao(tela, 'Tentar de novo').click();
    await responder();
    expect(tela.querySelector('[role="alert"]')).toBeNull();
    expect(desenho!.cena.onibus).toHaveLength(18);
  });

  it('CA-10: fundo que não carrega mantém os ônibus, com "Mapa de fundo indisponível"', async () => {
    await abrir('/mapa');
    await responder();
    expect(tela.querySelector('.aviso-do-mapa')).toBeNull();

    desenho!.opcoes.aoFalharOFundo();
    await atualizar();

    expect(texto(tela.querySelector('.aviso-do-mapa'))).toBe('Mapa de fundo indisponível');
    expect(tela.querySelector('.caixa-do-mapa')!.classList).toContain('sem-fundo');
    expect(desenho!.cena.onibus).toHaveLength(18);
    expect(desenho!.destruido).toBe(false);
  });

  it('CA-10: sem garagem, o ônibus sem viagem fica só na lista e o mapa avisa', async () => {
    await abrir('/mapa');
    const van = {
      ...frotaDaMassa()[7],
      prefixo: '1901',
      id: 'id-1901',
      localId: null,
      latitude: null,
      longitude: null,
    };
    await responder({
      ...mapaDaMassa(),
      onibus: [van],
      locais: [],
      garagemCadastrada: false,
    });

    expect(grupos()).toEqual([{ titulo: 'Na garagem 1', prefixos: ['1901'] }]);
    expect(desenho!.cena.onibus).toEqual([]);
    expect(texto(tela.querySelector('.aviso-do-mapa'))).toBe('Local da garagem não cadastrado');
    expect(chips()).toEqual(['1 ônibus', '0 em viagem', '1 na garagem']);

    item('1901').click();
    await atualizar();
    expect(texto(painel()!.querySelector('.cartao-agora .sub'))).toBe(
      'Local da garagem não cadastrado',
    );
  });

  it('CA-10: nenhum ônibus em viagem: chip "0 em viagem" e sem o grupo "Em viagem"', async () => {
    await abrir('/mapa');
    await responder({
      ...mapaDaMassa(),
      onibus: frotaDaMassa().filter((o) => o.situacao !== 'em_viagem'),
    });

    expect(chips()).toContain('0 em viagem');
    expect(grupos().map((g) => g.titulo)).not.toContain('Em viagem 0');
    expect(grupos()[0].titulo).toBe('Aguardando no destino 6');
  });

  it('frota vazia: "Nenhum ônibus ativo na frota."', async () => {
    await abrir('/mapa');
    await responder({ ...mapaDaMassa(), onibus: [], locais: [] });
    expect(texto(tela.querySelector('.itens .vazio'))).toBe('Nenhum ônibus ativo na frota.');
    expect(chips()).toEqual(['0 ônibus', '0 em viagem']);
  });
});
