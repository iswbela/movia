import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { menuDoAcesso } from '../casca/menu';
import { SessaoService } from '../nucleo/sessao';
import { Escala } from './escala';
import {
  BlocoDaEscala,
  EscalaDoDia,
  FileiraDaEscala,
  QuandoLivre,
  VeiculoLivre,
  geometria,
  podeVerEscala,
  rotuloDoBloco,
  textoDoDia,
  viagensPorHorario,
} from './escala-api';
import { acessoDeTeste, acessoDoMenu, permissoesDoPerfil } from '../nucleo/permissoes-de-teste';

function bloco(
  numero: string,
  saida: string,
  chegada: string,
  status: BlocoDaEscala['status'],
  veiculo: string,
  motorista: string,
  extra: Partial<BlocoDaEscala> = {},
): BlocoDaEscala {
  return {
    id: `v${numero}`,
    numero,
    saida,
    chegada,
    turno: 'A',
    sentido: 'ida',
    tipo: 'regular',
    status,
    atrasoMin: 0,
    veiculo,
    motorista,
    conflitos: [],
    veiculoId: `o${veiculo}`,
    motoristaId: `m-${motorista}`,
    alterada: false,
    ...extra,
  };
}

const CF2 = 'motorista-rogerio';
const CF3 = 'sobreposicao-053-037';

/**
 * A massa de D como a API devolve, resumida: 5 clientes, 12 linhas e 53 viagens (10 concluídas, 4 em
 * andamento e 39 programadas), com a 007, a 012, a 042, a 053 e a 037 como na massa.
 */
function massa(): EscalaDoDia {
  const especiais: Record<string, BlocoDaEscala[]> = {
    '103': [
      bloco('012', '06:05', '06:50', 'em_andamento', '1003', 'Rogério Campos', {
        turno: 'C',
        sentido: 'volta',
        conflitos: [CF2],
      }),
      bloco('042', '21:05', '21:50', 'programada', '1003', 'Rogério Campos', {
        turno: 'C',
        conflitos: [CF2],
      }),
    ],
    '302': [
      bloco('007', '05:10', '05:50', 'concluida', '1007', 'Vinícius Lima', {
        turno: '1º',
        atrasoMin: 41,
      }),
      bloco('031', '14:10', '14:50', 'programada', '1009', 'Bruno Carvalho', { turno: '2º' }),
    ],
    '402': [
      bloco('053', '17:40', '18:20', 'programada', '1016', 'Paulo Barbosa', {
        turno: 'ADM',
        sentido: 'volta',
        tipo: 'extra',
        conflitos: [CF3],
      }),
      bloco('037', '18:05', '18:30', 'programada', '1016', 'Paulo Barbosa', {
        turno: 'ADM',
        sentido: 'volta',
        conflitos: [CF3],
      }),
    ],
  };
  const clientes: [string, string[]][] = [
    ['Mineração Pedra Alta', ['101', '102', '103', '104']],
    ['Laticínios Vertente', ['201', '202']],
    ['Metalúrgica Ferrovale', ['301', '302', '303']],
    ['Atlas Log — Centro de Distribuição', ['401', '402']],
    ['Hospital Vida Plena', ['501']],
  ];
  // Completa até 53: 9 concluídas, 3 em andamento e 35 programadas além das 6 acima.
  const status: BlocoDaEscala['status'][] = [
    ...Array<BlocoDaEscala['status']>(9).fill('concluida'),
    ...Array<BlocoDaEscala['status']>(3).fill('em_andamento'),
    ...Array<BlocoDaEscala['status']>(35).fill('programada'),
  ];
  let n = 100;
  const grupos = clientes.map(([cliente, codigos]) => ({
    cliente,
    turnos: 'A 06:00–14:00 · B 14:00–22:00',
    linhas: codigos.map((codigo): FileiraDaEscala => ({
      id: `l${codigo}`,
      codigo,
      nome: `Linha ${codigo}`,
      veiculo: codigo === '302' ? '1009' : '1001',
      viagens: [...(especiais[codigo] ?? [])],
    })),
  }));
  const linhas = grupos.flatMap((g) => g.linhas);
  status.forEach((s, i) =>
    linhas[i % linhas.length].viagens.push(
      bloco(String(n++), '08:00', '08:30', s, '1001', 'Motorista'),
    ),
  );
  return {
    dia: '2026-10-06',
    agora: '06:40',
    resumo: { viagens: 53, concluidas: 10, emAndamento: 4, programadas: 39, bloqueantes: 2 },
    grupos,
    conflitos: [
      {
        id: CF2,
        tipo: 'MOTORISTA_NAO_PODE_DIRIGIR',
        rotulo: 'Vencido · documento',
        nivel: 'vencido',
        destaques: ['Rogério Campos', '2 viagens'],
        texto:
          'Rogério Campos não pode dirigir e está escalado em 2 viagens: 012 (06:05, em andamento) e 042 (21:05).',
        viagens: [
          { id: 'v012', numero: '012' },
          { id: 'v042', numero: '042' },
        ],
        sugestao: null,
        afastar: null,
      },
      {
        id: CF3,
        tipo: 'SOBREPOSICAO',
        rotulo: 'Alerta · sobreposição de horário',
        nivel: 'alerta',
        destaques: ['Paulo Barbosa', '1016'],
        texto:
          'Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: 053 (extra, 17:40–18:20) e 037 (18:05–18:30).',
        viagens: [
          { id: 'v053', numero: '053' },
          { id: 'v037', numero: '037' },
        ],
        sugestao: null,
        afastar: null,
      },
    ],
    naoEnviadas: 0,
    acoes: [],
    ultimoEnvio: null,
    enviadasHoje: 0,
    livres: {
      veiculosLivres: 6,
      motoristasLivres: 2,
      veiculos: (
        [
          ['1007', 'onibus', 46, 2023, 'DIA_TODO', 'livre o dia todo'],
          ['1008', 'onibus', 46, 2016, 'DIA_TODO', 'livre o dia todo'],
          ['1010', 'onibus', 46, 2024, 'DIA_TODO', 'livre o dia todo'],
          ['1018', 'van', 16, 2024, 'DIA_TODO', 'livre o dia todo'],
          ['1004', 'onibus', 46, 2022, 'ENTRE_VIAGENS', 'próxima viagem às 13:20'],
          ['1016', 'van', 16, 2023, 'ENTRE_VIAGENS', 'próxima viagem às 07:25'],
        ] as const
      )
        .map(([prefixo, tipo, lugares, ano, quando, texto]): VeiculoLivre => ({
          id: `o${prefixo}`,
          prefixo,
          tipo: tipo as VeiculoLivre['tipo'],
          lugares,
          ano,
          situacao: 'apto',
          rotulo: 'Apto',
          disponivel: true,
          quando: quando as QuandoLivre,
          texto,
          sugerido: null,
        }))
        .concat({
          id: 'o1011',
          prefixo: '1011',
          tipo: 'onibus',
          lugares: 46,
          ano: 2018,
          situacao: 'parado_documento',
          rotulo: 'Parado (documento)',
          disponivel: false,
          quando: 'NAO_PODE',
          texto: 'Parado (documento)',
          sugerido: null,
        }),
      motoristas: [
        {
          id: 'm29',
          nome: 'Adriano Gomes',
          podeDirigir: true,
          quando: 'DIA_TODO',
          texto: 'livre o dia todo',
          sugerido: null,
        },
        {
          id: 'm30',
          nome: 'Anderson Rodrigues',
          podeDirigir: true,
          quando: 'DIA_TODO',
          texto: 'livre o dia todo',
          sugerido: null,
        },
      ],
      foraHoje: [
        { id: 'm27', nome: 'Luiz Batista', tipo: 'folga', fim: '2026-10-06', texto: 'Folga' },
        { id: 'm28', nome: 'Sérgio Quintino', tipo: 'folga', fim: '2026-10-06', texto: 'Folga' },
        {
          id: 'm31',
          nome: 'Rafael Freitas',
          tipo: 'ferias',
          fim: '2026-10-20',
          texto: 'Férias até 20/10/2026',
        },
      ],
    },
  };
}

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: codigo !== 'cliente' }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

describe('Textos e posições da escala (015a)', () => {
  it('"Hoje · ter 06/10" e só os 4 perfis veem', () => {
    expect(textoDoDia('2026-10-06')).toBe('Hoje · ter 06/10');
    expect(['administrador', 'diretor', 'administrativo', 'trafego'].every((p) => podeVerEscala(permissoesDoPerfil(p)))).toBe(
      true,
    );
    expect(['manutencao', 'motorista', 'cliente', undefined].some((p) => podeVerEscala(permissoesDoPerfil(p)))).toBe(false);
  });

  it('o bloco vai da saída à chegada, e a chegada depois da meia-noite continua à direita', () => {
    const tarde = geometria({ saida: '14:10', chegada: '14:50' });
    expect(tarde.largura).toBe(Math.max(72, (40 / 60) * 80 - 2));
    const noite = geometria({ saida: '23:53', chegada: '00:33' });
    expect(noite.esquerda).toBeGreaterThan(tarde.esquerda);
    expect(noite.largura).toBeGreaterThanOrEqual(72);
  });

  it('polimento: a largura soma o atraso, como no design', () => {
    const semAtraso = geometria({ saida: '05:10', chegada: '05:50' });
    const comAtraso = geometria({ saida: '05:10', chegada: '05:50', atrasoMin: 41 });
    expect(comAtraso.esquerda).toBe(semAtraso.esquerda);
    expect(comAtraso.largura).toBeCloseTo((81 / 60) * 80 - 2);
  });

  it('036 RN-7: a 2ª linha do bloco é "<sentido> <turno curto>" ou "E · <sentido>" e encurta se não cabe', () => {
    const b = { sentido: 'ida' as const, turno: 'ADM', tipo: 'regular' as const };
    expect(rotuloDoBloco(b, 72)).toBe('ida ADM');
    expect(rotuloDoBloco({ ...b, turno: 'Diurno' }, 72)).toBe('ida Diu.');
    expect(rotuloDoBloco({ ...b, sentido: 'volta', turno: 'C' }, 72)).toBe('volta C');
    expect(rotuloDoBloco({ ...b, sentido: 'volta', turno: 'Noturno' }, 60)).toBe('volta');
    expect(rotuloDoBloco({ ...b, tipo: 'extra' }, 72)).toBe('E · ida');
    expect(rotuloDoBloco({ ...b, sentido: 'volta', tipo: 'extra' }, 40)).toBe('E');
  });
});

describe('Escala do dia (demanda 015a)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(perfil = 'diretor') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'escala', component: Escala },
          { path: 'viagens/:id', children: [] },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/escala');
    tela = harness.routeNativeElement as HTMLElement;
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function comAMassa(perfil = 'diretor') {
    await abrir(perfil);
    http.expectOne('/api/escala').flush(massa());
    await atualizar();
  }

  const blocoDa = (numero: string) =>
    tela.querySelector<HTMLButtonElement>(`.bloco[data-numero="${numero}"]`)!;

  afterEach(() => http.verify());

  it('015a CA-1 e 036 CA-1/CA-2: cabeçalho, chips "N alertas", 5 grupos, 12 fileiras, 53 blocos e "agora 06:40"', async () => {
    await comAMassa();

    expect(texto(tela.querySelector('.subtitulo'))).toBe('Operação · Escala do dia');
    expect(texto(tela.querySelector('h1'))).toBe('Quem dirige o quê hoje');
    expect(texto(tela.querySelector('.capsula-do-dia .dia'))).toBe('Hoje · ter 06/10');
    expect(Array.from(tela.querySelectorAll('.contadores .contador')).map(texto)).toEqual([
      '53 viagens',
      '10 concluídas',
      '4 em andamento',
      '39 programadas',
      '2 alertas',
    ]);
    expect(tela.querySelector('.contador.alertas')).not.toBeNull();
    expect(tela.querySelector('.nao-enviadas')).toBeNull();
    expect(tela.querySelectorAll('.grupo').length).toBe(5);
    expect(tela.querySelectorAll('.fileira').length).toBe(12);
    expect(tela.querySelectorAll('.bloco').length).toBe(53);
    expect(texto(tela.querySelector('.agora-rotulo'))).toBe('agora 06:40');
    expect(texto(tela.querySelector('.cabeca .rotulo-fixo'))).toBe('Linha · veículo');
    const horas = Array.from(tela.querySelectorAll('.hora')).map(texto);
    expect([horas[0], horas[horas.length - 1], horas.length]).toEqual(['04h', '01h', 22]);

    // 036 CA-2: o atraso no lugar do ícone e a 2ª linha sem o atraso.
    const v007 = blocoDa('007');
    expect(v007.classList).toContain('concluida');
    expect(texto(v007.querySelector('.linha-1'))).toBe('+41min 1007');
    expect(texto(v007.querySelector('.linha-2'))).toBe('ida 1º');
    expect(texto(blocoDa('053').querySelector('.linha-1'))).toBe('! 1016');
    expect(texto(blocoDa('053').querySelector('.linha-2'))).toBe('E · volta');
    expect(texto(blocoDa('012').querySelector('.linha-1'))).toBe('! 1003');
    expect(texto(blocoDa('012').querySelector('.linha-2'))).toBe('volta C');

    // Sem "Amanhã", "Copiar", "Publicar", "1 aviso" nem "bloqueantes" (036 CA-1).
    const tudo = texto(tela);
    for (const fora of [
      'Amanhã',
      'Copiar para amanhã',
      'Publicar amanhã',
      '1 aviso',
      'bloqueante',
    ]) {
      expect(tudo).not.toContain(fora);
    }
    const botoes = Array.from(tela.querySelectorAll('button:not(.enviar-alteracoes)'))
      .map(texto)
      .join(' | ');
    for (const acao of ['Trocar', 'Aplicar sugestão']) {
      expect(botoes).not.toContain(acao);
    }
  });

  it('036 CA-2: o balão da 012 em quatro linhas e a legenda do design', async () => {
    await comAMassa();

    expect(blocoDa('012').getAttribute('title')).toBe(
      'Viagem 012 · linha 103 · volta C\n06:05–06:50\nRogério Campos · 1003\nvencido · documento',
    );
    expect(blocoDa('007').getAttribute('title')).toBe(
      'Viagem 007 · linha 302 · ida 1º\n05:10–05:50 · atraso 41 min\nVinícius Lima · 1007',
    );
    // A descrição para leitor de tela continua a da 015a.
    expect(blocoDa('012').getAttribute('aria-label')).toBe(
      'Viagem 012, linha 103, 06:05 às 06:50, em andamento, com conflito bloqueante, 1003, Rogério Campos',
    );
    const legenda = Array.from(tela.querySelectorAll('.legenda > span')).map(texto);
    expect(legenda.slice(0, 5)).toEqual([
      'concluída',
      'em andamento',
      'programada',
      'alerta',
      'alterado, não enviado',
    ]);
    expect(legenda[5]).toBe(
      'E = viagem extra · role para o lado para ver a noite · clique numa viagem para ver detalhes e trocar',
    );
  });

  it('036 CA-4: clicar na 012 mostra o título, as três linhas e só "Ver viagem", sem conflito', async () => {
    await comAMassa();

    blocoDa('012').click();
    await atualizar();

    const painel = tela.querySelector('.selecionada')!;
    expect(texto(painel.querySelector('.rotulo-do-painel'))).toBe('Viagem selecionada');
    expect(texto(painel.querySelector('.titulo-da-viagem'))).toBe('Viagem 012 · volta · turno C');
    expect(texto(painel.querySelector('.dados-da-viagem'))).toBe(
      'Linha 103 — Linha 103 06:05 → 06:50 Motorista Rogério Campos · Veículo 1003',
    );
    expect(painel.querySelector('a.ver-viagem')!.getAttribute('href')).toBe('/viagens/v012');
    expect(texto(painel)).not.toContain('Trocar');
    expect(texto(painel)).not.toContain('não pode dirigir');
    expect(blocoDa('012').classList).toContain('selecionado');
  });

  it('036 CA-5: os cartões cinza (sem ação) com o rótulo colorido e os nomes e números em negrito', async () => {
    await comAMassa();

    const alertas = Array.from(tela.querySelectorAll('.alerta-da-escala'));
    expect(alertas.length).toBe(2);
    expect(alertas.every((a) => a.classList.contains('sem-acao'))).toBe(true);
    const rotulo = alertas[0].querySelector('.rotulo-do-alerta')!;
    expect(texto(rotulo)).toBe('Vencido · documento');
    expect(rotulo.classList).toContain('vencido');
    expect(alertas[1].querySelector('.rotulo-do-alerta')!.classList).not.toContain('vencido');
    expect(texto(alertas[1].querySelector('.texto-do-alerta'))).toBe(
      'Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: 053 (extra, 17:40–18:20) e 037 (18:05–18:30).',
    );
    const negritos = Array.from(
      alertas[1].querySelectorAll('.texto-do-alerta b, .numero-da-viagem'),
    );
    expect(negritos.map(texto)).toEqual(['Paulo Barbosa', '1016', '053', '037']);
    expect(tela.querySelector('.viagens-do-alerta')).toBeNull();
    for (const numero of ['012', '042', '053', '037']) {
      expect(blocoDa(numero).classList).toContain('conflito');
      expect(texto(blocoDa(numero).querySelector('.linha-1'))).toContain('!');
    }
    expect(blocoDa('031').classList).not.toContain('conflito');
    expect(texto(tela)).not.toContain('Sugestão');
  });

  it('polimento e 036 CA-5: clicar no número da viagem em "Alertas de hoje" seleciona o bloco no quadro', async () => {
    await comAMassa();

    const numeros = Array.from(
      tela.querySelectorAll<HTMLButtonElement>('.alerta-da-escala .numero-da-viagem'),
    );
    expect(numeros.map(texto)).toEqual(['012', '042', '053', '037']);
    numeros[3].click();
    await atualizar();

    expect(blocoDa('037').classList).toContain('selecionado');
    expect(document.activeElement).toBe(blocoDa('037'));
    expect(texto(tela.querySelector('.selecionada'))).toContain('Viagem 037 · volta · turno ADM');
  });

  it('036 CA-9: Livres agora numa lista só, com a contagem em texto, descrição e selo colorido; Fora hoje no mesmo formato', async () => {
    await comAMassa();

    expect(texto(tela.querySelector('#titulo-livres + .contagem-dos-livres'))).toBe(
      '6 veículos · 2 motoristas',
    );
    expect(tela.querySelector('#titulo-livres + .quantos')).toBeNull();
    const lista = tela.querySelector('[aria-label="Livres agora"]')!;
    const linhas = Array.from(lista.querySelectorAll('.livre')).map((l) => [
      texto(l.querySelector('b')),
      texto(l.querySelector('.descricao')),
      texto(l.querySelector('.selo')),
    ]);
    expect(linhas).toEqual([
      ['1007', 'ônibus · 46 lug. · 2023 · reserva', 'livre o dia todo'],
      ['1008', 'ônibus · 46 lug. · 2016 · reserva', 'livre o dia todo'],
      ['1010', 'ônibus · 46 lug. · 2024 · reserva', 'livre o dia todo'],
      ['1018', 'van · 16 lug. · 2024 · reserva', 'livre o dia todo'],
      ['Adriano Gomes', 'folguista', 'livre o dia todo'],
      ['Anderson Rodrigues', 'folguista', 'livre o dia todo'],
      ['1011', 'ônibus · 46 lug. · 2018', 'Parado (documento)'],
    ]);
    const v1011 = Array.from(lista.querySelectorAll('.livre')).pop()!;
    expect(v1011.classList).toContain('indisponivel');
    expect(v1011.getAttribute('title')).toBe('Não pode entrar em nova viagem: Parado (documento)');
    expect(v1011.querySelector('.selo')!.classList).toContain('vermelho');
    expect(lista.querySelector('.livre .selo')!.classList).toContain('verde');
    expect(texto(lista)).not.toContain('Apto');
    expect(texto(lista)).not.toContain('Pode dirigir');

    const fora = Array.from(tela.querySelectorAll('[aria-label="Fora hoje"] .livre'));
    expect(
      fora.map((f) => `${texto(f.querySelector('b'))}: ${texto(f.querySelector('.selo'))}`),
    ).toEqual([
      'Luiz Batista: Folga',
      'Sérgio Quintino: Folga',
      'Rafael Freitas: Férias até 20/10/2026',
    ]);
    expect(fora[0].querySelector('.selo')!.classList).toContain('cinza');
    expect(texto(tela.querySelector('#titulo-livres'))).toBe('Livres agora');
  });

  it('CA-5: tráfego e administrativo veem a tela sem botão de ação', async () => {
    for (const perfil of ['trafego', 'administrativo']) {
      TestBed.resetTestingModule();
      await comAMassa(perfil);
      expect(tela.querySelectorAll('.bloco').length).toBe(53);
      const botoes = Array.from(
        tela.querySelectorAll(
          'button:not(.bloco):not(.numero-da-viagem):not(.link):not(.enviar-alteracoes)',
        ),
      ).map(texto);
      expect(botoes).toEqual([]);
      http.verify();
    }
  });

  it('CA-5: manutenção, motorista e cliente veem "Acesso não autorizado" e o item some do menu', async () => {
    await abrir('manutencao');
    await atualizar();
    expect(texto(tela.querySelector('h1'))).toBe('Acesso não autorizado');
    http.expectNone('/api/escala');
    for (const perfil of ['manutencao', 'motorista', 'cliente']) {
      const operacao = menuDoAcesso(acessoDoMenu(perfil)).find((i) => i.rotulo === 'Operação');
      expect((operacao?.filhos ?? []).map((f) => f.rotulo)).not.toContain('Escala do dia');
    }
    for (const perfil of ['administrador', 'diretor', 'administrativo', 'trafego']) {
      const operacao = menuDoAcesso(acessoDoMenu(perfil)).find((i) => i.rotulo === 'Operação')!;
      expect(operacao.filhos!.map((f) => [f.rotulo, f.rota])).toEqual([
        ['Escala do dia', '/escala'],
        ['Fadiga', '/fadiga'],
        ['Ocorrências', '/ocorrencias'],
      ]);
    }
  });

  it('015a CA-8 e 036 CA-11: carregando mostra o esqueleto; erro mostra "Tentar de novo", que carrega de novo', async () => {
    await abrir();
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(tela.querySelectorAll('.fileira-esqueleto').length).toBeGreaterThan(0);

    http.expectOne('/api/escala').flush(null, { status: 0, statusText: 'Sem conexão' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar a escala do dia',
    );
    const tentar = Array.from(tela.querySelectorAll('button')).find(
      (b) => texto(b) === 'Tentar de novo',
    )!;
    tentar.click();
    await atualizar();
    http.expectOne('/api/escala').flush(massa());
    await atualizar();
    expect(tela.querySelectorAll('.bloco').length).toBe(53);
  });

  it('015a CA-8 e 036 CA-11: dia sem viagens mostra "Nenhuma viagem hoje." e sem conflitos a frase própria', async () => {
    await abrir();
    const vazia = massa();
    vazia.resumo = { viagens: 0, concluidas: 0, emAndamento: 0, programadas: 0, bloqueantes: 0 };
    vazia.grupos = vazia.grupos.map((g) => ({
      ...g,
      linhas: g.linhas.map((l) => ({ ...l, viagens: [] })),
    }));
    vazia.conflitos = [];
    http.expectOne('/api/escala').flush(vazia);
    await atualizar();

    expect(texto(tela.querySelector('.quadro .sem-resultado'))).toBe('Nenhuma viagem hoje.');
    expect(texto(tela.querySelector('.sem-alerta'))).toBe('Nenhum conflito na escala de hoje.');
    expect(tela.querySelectorAll('.bloco').length).toBe(0);
    // 036 CA-11: o chip "0 alertas" continua (laranja, pela classe).
    expect(texto(tela.querySelector('.contador.alertas'))).toBe('0 alertas');
  });

  describe('no celular (A2: conflitos no topo e viagens por horário)', () => {
    const original = window.matchMedia;

    beforeEach(() => {
      window.matchMedia = ((consulta: string) => ({
        matches: consulta === '(max-width: 768px)',
        media: consulta,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      })) as unknown as typeof window.matchMedia;
    });

    afterEach(() => {
      window.matchMedia = original;
    });

    it('troca o quadro pela lista: Alertas de hoje primeiro, depois as viagens por horário e os livres', async () => {
      await comAMassa();
      expect(tela.querySelector('.quadro')).toBeNull();
      expect(tela.querySelectorAll('.bloco').length).toBe(0);
      const secoes = Array.from(tela.querySelectorAll('.corpo-celular > section h2')).map(texto);
      expect(secoes).toEqual(['Alertas de hoje', 'Viagens por horário', 'Livres agora']);
      expect(tela.querySelectorAll('.viagem-celular').length).toBe(53);
      const horas = Array.from(tela.querySelectorAll('.hora-da-lista')).map(texto);
      expect(horas[0]).toBe('05h');
      expect(horas).toEqual([...horas].sort((a, b) => a.localeCompare(b)));
    });

    it('a viagem em conflito aparece como conflito; tocar abre os detalhes logo abaixo e tocar de novo fecha', async () => {
      await comAMassa();
      const v012 = tela.querySelector<HTMLButtonElement>('.viagem-celular[data-id="v012"]')!;
      expect(v012.classList).toContain('conflito');
      expect(texto(v012.querySelector('.status-celular'))).toBe('! alerta');
      v012.click();
      await atualizar();
      expect(v012.getAttribute('aria-expanded')).toBe('true');
      const detalhe = v012.parentElement!.querySelector('.selecionada')!;
      expect(texto(detalhe.querySelector('.titulo-da-viagem'))).toBe(
        'Viagem 012 · volta · turno C',
      );
      expect(texto(detalhe)).toContain('Ver viagem');
      v012.click();
      await atualizar();
      expect(tela.querySelector('.selecionada')).toBeNull();
    });

    it('o número da viagem num alerta abre a viagem na lista', async () => {
      await comAMassa();
      tela.querySelector<HTMLButtonElement>('.alerta-da-escala .numero-da-viagem')!.click();
      await atualizar();
      const aberta = tela.querySelector('.viagem-celular.selecionado')!;
      expect(aberta.getAttribute('data-id')).toBe('v012');
      expect(document.activeElement).toBe(aberta);
    });
  });
});

describe('viagensPorHorario (Escala no celular)', () => {
  const linha = (codigo: string, viagens: BlocoDaEscala[]): FileiraDaEscala => ({
    id: `l${codigo}`,
    codigo,
    nome: `Linha ${codigo}`,
    veiculo: null,
    viagens,
  });

  it('agrupa pela hora da saída, na ordem do dia operacional (a 00:30 vem depois das 23h)', () => {
    const grupos = [
      {
        cliente: 'A',
        turnos: '',
        linhas: [
          linha('1', [
            bloco('3', '00:30', '01:00', 'programada', '1001', 'X'),
            bloco('2', '06:40', '07:30', 'programada', '1001', 'X'),
          ]),
          linha('2', [
            bloco('1', '06:05', '06:50', 'em_andamento', '1002', 'Y'),
            bloco('4', '23:10', '23:50', 'programada', '1002', 'Y'),
          ]),
        ],
      },
    ];
    const horas = viagensPorHorario(grupos);
    expect(horas.map((h) => h.hora)).toEqual(['06h', '23h', '00h']);
    expect(horas[0].viagens.map((v) => v.bloco.numero)).toEqual(['1', '2']);
    expect(horas[0].viagens[1].linha.codigo).toBe('1');
  });
});
