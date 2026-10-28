import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { SessaoService } from '../nucleo/sessao';
import { Escala } from './escala';
import {
  BlocoDaEscala,
  ConflitoDaEscala,
  EscalaDoDia,
  FileiraDaEscala,
  balaoDoBloco,
  linhaDoMotorista,
  linhaDoVeiculo,
  seloDoBloco,
  trechosDoAlerta,
} from './escala-api';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** Demanda 036: a Escala do dia igual ao design atual (docs/design/atual/Escala.dc.html). */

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
    turno: 'C',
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

const linha = (codigo: string, nome: string, viagens: BlocoDaEscala[]): FileiraDaEscala => ({
  id: `l${codigo}`,
  codigo,
  nome,
  veiculo: null,
  viagens,
});

const CF2 = 'motorista-rogerio';
const THIAGO = 'motorista-thiago';

function conflitoDoRogerio(): ConflitoDaEscala {
  return {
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
    sugestao: {
      texto: 'Às 21:05, escalar Adriano Gomes: pode dirigir e está livre o dia todo.',
      botao: 'Aplicar sugestão',
      viagens: ['v042'],
      veiculo: null,
      motorista: { id: 'mAdriano', rotulo: 'Adriano Gomes', tipo: null },
    },
    afastar: {
      motoristaId: 'm-Rogério Campos',
      motorista: 'Rogério Campos',
      viagemId: 'v012',
      numero: '012',
      chegada: '06:50',
    },
  };
}

/** Um recorte de D: a 103 com a 012 e a 042, a 302 com a 040 e a 045, e a 401 com o Thiago. */
function massa(): EscalaDoDia {
  return {
    dia: '2026-10-06',
    agora: '06:40',
    resumo: { viagens: 6, concluidas: 0, emAndamento: 1, programadas: 5, bloqueantes: 2 },
    grupos: [
      {
        cliente: 'Mineração Pedra Alta',
        turnos: 'A 06:00–14:00 · B 14:00–22:00 · C 22:00–06:00',
        linhas: [
          linha('103', 'Nova Lima (Centro) → Mina', [
            bloco('012', '06:05', '06:50', 'em_andamento', '1003', 'Rogério Campos', {
              sentido: 'volta',
              conflitos: [CF2],
            }),
            bloco('042', '21:05', '21:50', 'programada', '1003', 'Rogério Campos', {
              conflitos: [CF2],
            }),
          ]),
          linha('302', 'Contagem (C. Industrial) → Ferrovale', [
            bloco('040', '19:05', '19:45', 'programada', '1009', 'Bruno Carvalho', {
              turno: '2º',
            }),
            bloco('045', '20:10', '20:50', 'programada', '1014', 'Vinícius Lima', {
              turno: '2º',
            }),
          ]),
          linha('401', 'BH (Est. Vilarinho) → CD Atlas', [
            bloco('015', '07:05', '07:50', 'programada', '1012', 'Thiago Santos', {
              turno: 'ADM',
              conflitos: [THIAGO],
            }),
            bloco('036', '18:05', '18:50', 'programada', '1012', 'Thiago Santos', {
              turno: 'ADM',
              sentido: 'volta',
              conflitos: [THIAGO],
            }),
          ]),
        ],
      },
    ],
    conflitos: [
      conflitoDoRogerio(),
      {
        id: THIAGO,
        tipo: 'MOTORISTA_NAO_PODE_DIRIGIR',
        rotulo: 'Alerta · motorista indisponível',
        nivel: 'alerta',
        destaques: ['Thiago Santos', '2 viagens'],
        texto:
          'Thiago Santos não vai dirigir (faltou, avisado às 06:42) e está escalado em 2 viagens: 015 (07:05) e 036 (18:05).',
        viagens: [
          { id: 'v015', numero: '015' },
          { id: 'v036', numero: '036' },
        ],
        sugestao: null,
        afastar: null,
      },
    ],
    livres: {
      veiculos: [
        {
          id: 'o1007',
          prefixo: '1007',
          tipo: 'onibus',
          lugares: 46,
          ano: 2023,
          situacao: 'apto',
          rotulo: 'Apto',
          disponivel: true,
          quando: 'DIA_TODO',
          texto: 'livre o dia todo',
          sugerido: 'Sugerido: substitui o 1009',
        },
      ],
      motoristas: [
        {
          id: 'mAdriano',
          nome: 'Adriano Gomes',
          podeDirigir: true,
          quando: 'DIA_TODO',
          texto: 'livre o dia todo',
          sugerido: null,
        },
      ],
      foraHoje: [],
      veiculosLivres: 1,
      motoristasLivres: 1,
    },
    naoEnviadas: 0,
    acoes: [],
    ultimoEnvio: null,
    enviadasHoje: 0,
  };
}

/** A 040 cancelada (sai do total e das programadas) e a 045 não realizada (fica no total). */
function comCanceladaENaoRealizada(): EscalaDoDia {
  const m = massa();
  const da302 = m.grupos[0].linhas[1];
  da302.viagens = [
    { ...da302.viagens[0], status: 'cancelada' },
    { ...da302.viagens[1], status: 'nao_realizada' },
  ];
  m.resumo = { viagens: 5, concluidas: 0, emAndamento: 1, programadas: 3, bloqueantes: 2 };
  return m;
}

const texto = (el: Element | null | undefined) =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

describe('Escala fiel ao design: funções (036)', () => {
  it('RN-12 e CA-5: o texto do alerta em pedaços, com os destaques e os números em negrito', () => {
    const trechos = trechosDoAlerta(conflitoDoRogerio());
    expect(trechos.filter((t) => t.negrito).map((t) => t.texto)).toEqual([
      'Rogério Campos',
      '2 viagens',
      '012',
      '042',
    ]);
    expect(trechos.map((t) => t.texto).join('')).toBe(conflitoDoRogerio().texto);
    expect(trechos.find((t) => t.texto === '042')!.viagem).toEqual({ id: 'v042', numero: '042' });
    expect(trechos.find((t) => t.texto === '2 viagens')!.viagem).toBeNull();
  });

  it('RN-12: o número só vale inteiro (o "009" não casa dentro do "1009")', () => {
    const trechos = trechosDoAlerta({
      texto: 'Ônibus 1009 está na oficina e continua escalado em 1 viagem: 009 (14:10).',
      destaques: ['1009', '1 viagem'],
      viagens: [{ id: 'v9', numero: '009' }],
    });
    expect(trechos.filter((t) => t.viagem).length).toBe(1);
    expect(trechos.filter((t) => t.negrito).map((t) => t.texto)).toEqual([
      '1009',
      '1 viagem',
      '009',
    ]);
  });

  it('RN-7 e CA-3: o ícone e a cor na precedência do design', () => {
    const b = bloco('040', '19:05', '19:45', 'programada', '1009', 'X');
    expect(seloDoBloco(b)).toMatchObject({ classe: 'programada', icone: '' });
    expect(seloDoBloco({ ...b, status: 'concluida', atrasoMin: 41 })).toMatchObject({
      classe: 'concluida',
      icone: '+41min',
    });
    expect(seloDoBloco({ ...b, conflitos: ['x'], atrasoMin: 10 })).toMatchObject({
      classe: 'conflito',
      icone: '!',
    });
    expect(seloDoBloco({ ...b, conflitos: ['x'], alterada: true })).toMatchObject({
      classe: 'alterada',
      icone: '↻',
    });
    expect(seloDoBloco({ ...b, status: 'cancelada' })).toMatchObject({
      classe: 'riscada',
      icone: '⊘',
    });
    expect(seloDoBloco({ ...b, status: 'nao_realizada' })).toMatchObject({
      classe: 'riscada',
      icone: '×',
    });
  });

  it('RN-8 e CA-3: o balão termina em "cancelada" ou "não realizada"; a extra diz "extra"', () => {
    const l = { codigo: '302' };
    const b = bloco('040', '19:05', '19:45', 'cancelada', '1009', 'Bruno Carvalho', {
      turno: '2º',
    });
    expect(balaoDoBloco(b, l, [])).toBe(
      'Viagem 040 · linha 302 · ida 2º\n19:05–19:45\nBruno Carvalho · 1009\ncancelada',
    );
    expect(
      balaoDoBloco({ ...b, status: 'nao_realizada' }, l, [])
        .split('\n')
        .pop(),
    ).toBe('não realizada');
    expect(
      balaoDoBloco({ ...b, status: 'programada', tipo: 'extra', motorista: null }, l, []).split(
        '\n',
      ),
    ).toEqual(['Viagem 040 · linha 302 · ida extra', '19:05–19:45', '— · 1009']);
  });

  it('RN-13: o motorista que não pode pelo documento é vermelho; pelo aviso, laranja; sugerido sem o prefixo', () => {
    const base = {
      id: 'm1',
      nome: 'Thiago Santos',
      podeDirigir: false,
      quando: 'NAO_PODE' as const,
      texto: 'Não pode dirigir',
      sugerido: null,
    };
    expect(linhaDoMotorista(base)).toMatchObject({
      descricao: 'motorista',
      selo: 'Não pode dirigir',
      cor: 'vermelho',
      pode: false,
      dica: 'Não pode entrar em nova viagem: Não pode dirigir',
    });
    expect(linhaDoMotorista({ ...base, texto: 'Não vai dirigir (faltou)' }).cor).toBe('laranja');
    expect(
      linhaDoMotorista({
        ...base,
        podeDirigir: true,
        quando: 'DIA_TODO',
        texto: 'livre o dia todo',
        sugerido: 'Sugerido: substitui Rogério Campos',
      }),
    ).toMatchObject({ descricao: 'folguista', selo: 'substitui Rogério Campos', cor: 'verde' });
    expect(
      linhaDoMotorista({
        ...base,
        podeDirigir: true,
        quando: 'ENTRE_VIAGENS',
        texto: 'sem mais viagens hoje',
      }),
    ).toMatchObject({ descricao: 'motorista', selo: 'sem mais viagens hoje', cor: 'cinza' });
    expect(
      linhaDoVeiculo({
        id: 'o1018',
        prefixo: '1018',
        tipo: 'van',
        lugares: 16,
        ano: 2024,
        situacao: 'apto',
        rotulo: 'Apto',
        disponivel: true,
        quando: 'DIA_TODO',
        texto: 'livre o dia todo',
        sugerido: 'Sugerido: faz a extra 053',
      }),
    ).toMatchObject({ descricao: 'van · 16 lug. · 2024 · reserva', selo: 'faz a extra 053' });
  });
});

describe('Escala fiel ao design: tela (036)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function com(escala: EscalaDoDia, perfil = 'diretor') {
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
    http.expectOne('/api/escala').flush(escala);
    await atualizar();
  }

  async function atualizar() {
    for (let i = 0; i < 3; i++) {
      harness.detectChanges();
      await harness.fixture.whenStable();
      await Promise.resolve();
    }
    harness.detectChanges();
  }

  const blocoDa = (numero: string) =>
    tela.querySelector<HTMLButtonElement>(`.bloco[data-numero="${numero}"]`)!;

  afterEach(() => {
    http.verify();
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });

  it('CA-3: a 040 cancelada e a 045 não realizada ficam riscadas, com o ícone e o balão; o título diz "cancelada" e não há "Trocar"', async () => {
    await com(comCanceladaENaoRealizada());

    expect(texto(tela.querySelector('.contador.todos'))).toBe('5 viagens');
    expect(texto(tela.querySelector('.contador.programadas'))).toBe('3 programadas');
    const v040 = blocoDa('040');
    expect(v040.classList).toContain('riscada');
    expect(texto(v040.querySelector('.linha-1'))).toBe('⊘ 1009');
    expect(v040.getAttribute('title')!.split('\n').pop()).toBe('cancelada');
    const v045 = blocoDa('045');
    expect(v045.classList).toContain('riscada');
    expect(texto(v045.querySelector('.linha-1'))).toBe('× 1014');
    expect(v045.getAttribute('title')!.split('\n').pop()).toBe('não realizada');

    v040.click();
    await atualizar();
    expect(texto(tela.querySelector('.selecionada .titulo-da-viagem'))).toBe(
      'Viagem 040 · ida · turno 2º · cancelada',
    );
    expect(texto(tela.querySelector('.selecionada'))).not.toContain('Trocar');
  });

  it('CA-7: o motorista que faltou tem o rótulo laranja "Alerta · motorista indisponível" e o texto da 016b', async () => {
    await com(massa(), 'trafego');

    const cartoes = Array.from(tela.querySelectorAll('.alerta-da-escala'));
    const doThiago = cartoes.find((c) => texto(c).includes('Thiago Santos'))!;
    const rotulo = doThiago.querySelector('.rotulo-do-alerta')!;
    expect(texto(rotulo)).toBe('Alerta · motorista indisponível');
    expect(rotulo.classList).not.toContain('vencido');
    expect(texto(doThiago.querySelector('.texto-do-alerta'))).toBe(
      'Thiago Santos não vai dirigir (faltou, avisado às 06:42) e está escalado em 2 viagens: 015 (07:05) e 036 (18:05).',
    );
    // Sem sugestão: cinza, sem rodapé e sem botão.
    expect(doThiago.classList).toContain('sem-acao');
    expect(doThiago.querySelector('.rodape-do-alerta, .aplicar')).toBeNull();
    // O de Rogério: laranja, vermelho no rótulo, caixa branca, botão e afastar.
    const doRogerio = cartoes.find((c) => texto(c).includes('Rogério Campos'))!;
    expect(doRogerio.classList).toContain('com-acao');
    expect(doRogerio.querySelector('.rotulo-do-alerta')!.classList).toContain('vencido');
    expect(texto(doRogerio.querySelector('.sugestao'))).toBe(
      'Sugestão — Às 21:05, escalar Adriano Gomes: pode dirigir e está livre o dia todo.',
    );
    expect(texto(doRogerio.querySelector('.aplicar'))).toBe('Aplicar sugestão');
    expect(texto(doRogerio.querySelector('.afastar'))).toBe('Afastar após a chegada');
  });

  it('CA-1: "Enviar alterações" desabilitado sem nada a enviar; o chip e os textos de amanhã não aparecem', async () => {
    await com(massa(), 'trafego');

    const enviar = tela.querySelector('.enviar-alteracoes')!;
    expect(texto(enviar)).toBe('Enviar alterações');
    expect(enviar.getAttribute('aria-disabled')).toBe('true');
    expect(enviar.getAttribute('title')).toBe('Nenhuma alteração para enviar');
    expect(texto(tela.querySelector('.contador.alertas'))).toBe('2 alertas');
    expect(texto(tela)).not.toContain('Amanhã');
  });

  describe('no celular (CA-12)', () => {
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

    it('os alertas vêm no topo no formato novo, as viagens por horário e "Livres agora" no fim; tocar na 042 abre o painel', async () => {
      await com(massa(), 'trafego');

      const secoes = Array.from(tela.querySelectorAll('.corpo-celular > section h2')).map(texto);
      expect(secoes).toEqual(['Alertas de hoje', 'Viagens por horário', 'Livres agora']);
      const doRogerio = tela.querySelector('.corpo-celular .alerta-da-escala.com-acao')!;
      expect(doRogerio.querySelector('.sugestao')).not.toBeNull();
      expect(doRogerio.querySelector('.aplicar')).not.toBeNull();
      expect(
        Array.from(tela.querySelectorAll('[aria-label="Livres agora"] .livre')).map((l) =>
          texto(l.querySelector('.selo')),
        ),
      ).toEqual(['substitui o 1009', 'livre o dia todo']);

      const v042 = tela.querySelector<HTMLButtonElement>('.viagem-celular[data-id="v042"]')!;
      v042.click();
      await atualizar();
      const painel = v042.parentElement!.querySelector('.selecionada')!;
      expect(texto(painel.querySelector('.titulo-da-viagem'))).toBe('Viagem 042 · ida · turno C');
      expect(
        Array.from(painel.querySelectorAll('.acoes-da-viagem .botao-pilula')).map(texto),
      ).toEqual(['Trocar motorista', 'Trocar veículo', 'Ver viagem']);
    });
  });
});
