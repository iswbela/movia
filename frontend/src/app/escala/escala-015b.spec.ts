import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AvisosService } from '../compartilhado/avisos';
import { linhasDaEntrada } from '../motoristas/motorista';
import { SessaoService } from '../nucleo/sessao';
import { fraseDaEntrada, linhasDaEntradaDaViagem } from '../viagens/viagem';
import { Escala } from './escala';
import {
  BlocoDaEscala,
  Candidato,
  ConflitoDaEscala,
  EscalaDoDia,
  FileiraDaEscala,
  podeTrocarEscala,
} from './escala-api';
import {
  NOTA_DA_TROCA,
  TrocaNaTela,
  avisoDaTroca,
  pedidoDaTroca,
  tituloDaTroca,
  viagensDaTroca,
} from './troca';
import { acessoDeTeste, permissoesDoPerfil } from '../nucleo/permissoes-de-teste';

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

const linha = (codigo: string, viagens: BlocoDaEscala[]): FileiraDaEscala => ({
  id: `l${codigo}`,
  codigo,
  nome: `Linha ${codigo}`,
  veiculo: null,
  viagens,
});

const CF1 = 'veiculo-o1009';
const CF2 = 'motorista-rogerio';
const CF3 = 'sobreposicao-053-037';

/** O recorte da massa de D com os 3 conflitos e as sugestões da 015b (CA-2). */
function massa(): EscalaDoDia {
  return {
    dia: '2026-10-06',
    agora: '06:40',
    resumo: { viagens: 8, concluidas: 0, emAndamento: 1, programadas: 7, bloqueantes: 3 },
    grupos: [
      {
        cliente: 'Mineração Pedra Alta',
        turnos: '',
        linhas: [
          linha('103', [
            bloco('012', '06:05', '06:50', 'em_andamento', '1003', 'Rogério Campos', {
              conflitos: [CF2],
            }),
            bloco('042', '21:05', '21:50', 'programada', '1003', 'Rogério Campos', {
              turno: 'C',
              conflitos: [CF2],
            }),
          ]),
        ],
      },
      {
        cliente: 'Metalúrgica Ferrovale',
        turnos: '',
        linhas: [
          linha('302', [
            bloco('031', '14:10', '14:50', 'programada', '1009', 'Bruno Carvalho', {
              conflitos: [CF1],
            }),
            bloco('034', '15:05', '15:45', 'programada', '1009', 'Vinícius Lima', {
              conflitos: [CF1],
            }),
            bloco('051', '23:53', '00:33', 'programada', '1009', 'Bruno Carvalho', {
              conflitos: [CF1],
            }),
          ]),
        ],
      },
      {
        cliente: 'Atlas Log — Centro de Distribuição',
        turnos: '',
        linhas: [
          linha('401', [bloco('015', '07:05', '07:50', 'programada', '1012', 'Thiago Santos')]),
          linha('402', [
            bloco('053', '17:40', '18:20', 'programada', '1016', 'Paulo Barbosa', {
              tipo: 'extra',
              conflitos: [CF3],
            }),
            bloco('037', '18:05', '18:30', 'programada', '1016', 'Paulo Barbosa', {
              conflitos: [CF3],
            }),
          ]),
        ],
      },
    ],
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
      },
      {
        id: CF1,
        tipo: 'VEICULO_INDISPONIVEL',
        rotulo: 'Alerta · veículo indisponível',
        nivel: 'alerta',
        destaques: ['1009', '3 viagens'],
        texto:
          'Ônibus 1009 está na oficina e continua escalado em 3 viagens: 031 (14:10), 034 (15:05) e 051 (23:53).',
        viagens: [
          { id: 'v031', numero: '031' },
          { id: 'v034', numero: '034' },
          { id: 'v051', numero: '051' },
        ],
        sugestao: {
          texto:
            'Trocar pelo ônibus 1007: 46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.',
          botao: 'Aplicar sugestão nas 3 viagens',
          viagens: ['v031', 'v034', 'v051'],
          veiculo: { id: 'o1007', rotulo: '1007', tipo: 'onibus' },
          motorista: null,
        },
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
        sugestao: {
          texto: 'Fazer a extra 053 com a van 1018 e o folguista Anderson Rodrigues.',
          botao: 'Aplicar sugestão',
          viagens: ['v053'],
          veiculo: { id: 'o1018', rotulo: '1018', tipo: 'van' },
          motorista: { id: 'mAnderson', rotulo: 'Anderson Rodrigues', tipo: null },
        },
        afastar: null,
      },
    ],
    livres: {
      veiculosLivres: 11,
      motoristasLivres: 2,
      veiculos: [
        ['1007', 'DIA_TODO', 'livre o dia todo', 'Sugerido: substitui o 1009'],
        ['1008', 'DIA_TODO', 'livre o dia todo', null],
        ['1010', 'DIA_TODO', 'livre o dia todo', null],
        ['1018', 'DIA_TODO', 'livre o dia todo', 'Sugerido: faz a extra 053'],
        ['1004', 'ENTRE_VIAGENS', 'próxima viagem às 13:20', null],
        ['1005', 'ENTRE_VIAGENS', 'próxima viagem às 14:10', null],
        ['1006', 'ENTRE_VIAGENS', 'próxima viagem às 14:10', null],
        ['1012', 'ENTRE_VIAGENS', 'próxima viagem às 07:05', null],
        ['1013', 'ENTRE_VIAGENS', 'próxima viagem às 12:40', null],
        ['1014', 'ENTRE_VIAGENS', 'próxima viagem às 12:35', null],
        ['1016', 'ENTRE_VIAGENS', 'próxima viagem às 07:25', null],
        ['1009', 'NAO_PODE', 'Na oficina', null],
        ['1015', 'NAO_PODE', 'Na oficina', null],
        ['1011', 'NAO_PODE', 'Parado (documento)', null],
      ].map(([prefixo, quando, texto, sugerido]) => ({
        id: `o${prefixo}`,
        prefixo: prefixo as string,
        tipo: 'onibus' as const,
        lugares: 46,
        ano: 2023,
        situacao:
          quando !== 'NAO_PODE' ? 'apto' : prefixo === '1011' ? 'parado_documento' : 'na_oficina',
        rotulo: quando === 'NAO_PODE' ? (texto as string) : 'Apto',
        disponivel: quando !== 'NAO_PODE',
        quando: quando as 'DIA_TODO' | 'ENTRE_VIAGENS' | 'NAO_PODE',
        texto: texto as string,
        sugerido: sugerido,
      })),
      motoristas: [
        {
          id: 'mAdriano',
          nome: 'Adriano Gomes',
          podeDirigir: true,
          quando: 'DIA_TODO',
          texto: 'livre o dia todo',
          sugerido: 'Sugerido: substitui Rogério Campos',
        },
        {
          id: 'mAnderson',
          nome: 'Anderson Rodrigues',
          podeDirigir: true,
          quando: 'DIA_TODO',
          texto: 'livre o dia todo',
          sugerido: 'Sugerido: faz a extra 053',
        },
      ],
      foraHoje: [],
    },
    naoEnviadas: 0,
    acoes: [],
    ultimoEnvio: null,
    enviadasHoje: 0,
  };
}

/** A massa depois de aplicar a sugestão do 1009 (CA-1). */
function depoisDoCf1(): EscalaDoDia {
  const m = massa();
  const linha302 = m.grupos[1].linhas[0];
  linha302.viagens = linha302.viagens.map((b) => ({
    ...b,
    veiculo: '1007',
    veiculoId: 'o1007',
    conflitos: [],
    alterada: true,
  }));
  m.conflitos = m.conflitos.filter((c) => c.id !== CF1);
  m.resumo = { ...m.resumo, bloqueantes: 2 };
  m.naoEnviadas = 3;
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

function candidato(
  rotulo: string,
  grupo: Candidato['grupo'],
  motivo: string | null = null,
  extra: Partial<Candidato> = {},
): Candidato {
  return {
    id: `c-${rotulo}`,
    rotulo,
    tipo: null,
    grupo,
    descricao: grupo === 'NAO_PODE' ? 'motorista' : 'pode dirigir · livre o dia todo',
    motivo,
    sugerido: false,
    reserva: false,
    ...extra,
  };
}

describe('Textos da troca (015b, RN-7)', () => {
  const m = massa();
  const da302 = m.grupos[1].linhas[0];
  const cf1: TrocaNaTela = {
    viagens: da302.viagens.map((b) => ({ bloco: b, linha: da302 })),
    veiculo: { id: 'o1007', rotulo: '1007', tipo: 'onibus' },
    motorista: null,
    conflito: 'VEICULO_INDISPONIVEL',
    naoAtende: null,
  };

  it('CA-1: "Trocar o 1009 pelo 1007 nas 3 viagens?" com as viagens, o horário e o motorista', () => {
    expect(tituloDaTroca(cf1)).toBe('Trocar o 1009 pelo 1007 nas 3 viagens?');
    expect(viagensDaTroca(cf1)).toBe(
      'Linha 302 — viagens 031 (14:10, Bruno Carvalho), 034 (15:05, Vinícius Lima) e 051 (23:53, Bruno Carvalho).',
    );
    // 036 RN-14 e CA-8: o texto do design, agora verdadeiro com o envio da 015c.
    expect(NOTA_DA_TROCA).toBe(
      'Os motoristas serão avisados quando você clicar em "Enviar alterações". A troca entra no histórico de cada viagem.',
    );
    expect(avisoDaTroca(cf1)).toBe('1009 → 1007 nas viagens 031, 034 e 051.');
    expect(pedidoDaTroca(cf1, 'ignorado na sugestão')).toEqual({
      viagens: [
        { id: 'v031', veiculoAtual: 'o1009', motoristaAtual: 'm-Bruno Carvalho' },
        { id: 'v034', veiculoAtual: 'o1009', motoristaAtual: 'm-Vinícius Lima' },
        { id: 'v051', veiculoAtual: 'o1009', motoristaAtual: 'm-Bruno Carvalho' },
      ],
      veiculo: 'o1007',
      motorista: null,
      conflito: 'VEICULO_INDISPONIVEL',
      motivo: null,
    });
  });

  it('CA-3: "Trocar Rogério Campos por Adriano Gomes?"; CF-3: a extra com a van e o motorista', () => {
    const da103 = m.grupos[0].linhas[0];
    const cf2: TrocaNaTela = {
      viagens: [{ bloco: da103.viagens[1], linha: da103 }],
      veiculo: null,
      motorista: { id: 'mAdriano', rotulo: 'Adriano Gomes', tipo: null },
      conflito: 'MOTORISTA_NAO_PODE_DIRIGIR',
      naoAtende: null,
    };
    expect(tituloDaTroca(cf2)).toBe('Trocar Rogério Campos por Adriano Gomes?');
    expect(viagensDaTroca(cf2)).toBe('Linha 103 — viagem 042 (21:05–21:50, 1003).');

    const da402 = m.grupos[2].linhas[1];
    const cf3: TrocaNaTela = {
      viagens: [{ bloco: da402.viagens[0], linha: da402 }],
      veiculo: { id: 'o1018', rotulo: '1018', tipo: 'van' },
      motorista: { id: 'mAnderson', rotulo: 'Anderson Rodrigues', tipo: null },
      conflito: 'SOBREPOSICAO',
      naoAtende: null,
    };
    expect(tituloDaTroca(cf3)).toBe('Fazer a extra 053 com a van 1018 e Anderson Rodrigues?');
    expect(avisoDaTroca(cf3)).toBe(
      '1016 → 1018 e Paulo Barbosa → Anderson Rodrigues na viagem 053.',
    );
  });

  it('CA-6: a troca manual leva o motivo opcional; vazio vai como nulo', () => {
    const manual = { ...cf1, conflito: null };
    expect(pedidoDaTroca(manual, '  pedido do cliente ').motivo).toBe('pedido do cliente');
    expect(pedidoDaTroca(manual, '   ').motivo).toBeNull();
  });

  it('CA-7: só administrador, diretor e tráfego trocam', () => {
    expect(['administrador', 'diretor', 'trafego'].every((p) => podeTrocarEscala(permissoesDoPerfil(p)))).toBe(true);
    expect(
      ['administrativo', 'manutencao', 'motorista', 'cliente', undefined].some((p) => podeTrocarEscala(permissoesDoPerfil(p))),
    ).toBe(false);
  });
});

describe('Histórico da troca e do afastamento (015b, CA-3 e CA-6)', () => {
  it('CA-6: a viagem mostra "Trocou na escala (motivo)" e "Veículo: 1009 → 1007"', () => {
    const troca = {
      ocorridoEm: '2026-10-06T09:45:00Z',
      autorNome: 'Júlio Ramos',
      operacao: 'alteracao',
      alteracoes: [{ campo: 'veiculo', antes: '1009', depois: '1007' }],
      motivo: 'Escala: veículo indisponível',
      detalhe: { acao: 'troca_na_escala' },
    };
    expect(fraseDaEntrada(troca)).toBe('Trocou na escala (Escala: veículo indisponível)');
    expect(linhasDaEntradaDaViagem(troca)).toEqual(['Veículo: 1009 → 1007']);
    const manual = {
      ...troca,
      motivo: null,
      alteracoes: [{ campo: 'motorista', antes: 'Rogério Campos', depois: 'Adriano Gomes' }],
    };
    expect(fraseDaEntrada(manual)).toBe('Trocou na escala');
    expect(linhasDaEntradaDaViagem(manual)).toEqual(['Motorista: Rogério Campos → Adriano Gomes']);
  });

  it('CA-3: o motorista mostra "Afastado após a chegada da viagem 012"', () => {
    expect(
      linhasDaEntrada({
        ocorridoEm: '2026-10-06T09:45:00Z',
        autorNome: 'Júlio Ramos',
        operacao: 'alteracao',
        alteracoes: [],
        motivo: 'Afastado após a chegada da viagem 012',
        detalhe: { acao: 'afastado_apos_a_chegada', viagem: '012' },
      }),
    ).toEqual(['Afastado após a chegada da viagem 012']);
  });
});

describe('Escala: trocar e aplicar a sugestão (demanda 015b)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(perfil = 'trafego') {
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
    for (let i = 0; i < 3; i++) {
      harness.detectChanges();
      await harness.fixture.whenStable();
      await Promise.resolve();
    }
    harness.detectChanges();
  }

  async function comAMassa(perfil = 'trafego', escala = massa()) {
    await abrir(perfil);
    http.expectOne('/api/escala').flush(escala);
    await atualizar();
  }

  const blocoDa = (numero: string) =>
    tela.querySelector<HTMLButtonElement>(`.bloco[data-numero="${numero}"]`)!;
  const cartao = (id: string) =>
    Array.from(tela.querySelectorAll('.alerta-da-escala')).find((a) =>
      texto(a.querySelector('.texto-do-alerta')).startsWith(
        id === CF1 ? 'Ônibus 1009' : id === CF2 ? 'Rogério Campos' : 'Paulo Barbosa',
      ),
    )!;
  const botaoEm = (raiz: Element | null | undefined, rotulo: string) =>
    Array.from(raiz?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(
      (b) => texto(b) === rotulo,
    );
  const modal = () => document.querySelector('mv-modal-da-troca');
  const avisos = () => TestBed.inject(AvisosService);
  const escalaPedida = () => http.expectOne('/api/escala');

  afterEach(() => {
    http.verify();
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });

  it('015b CA-1 e 036 CA-8: o tráfego aplica a sugestão do 1009: confirmação, troca nas 3, tracejado, 2 alertas e 3 não enviadas', async () => {
    await comAMassa('trafego');

    const do1009 = cartao(CF1);
    expect(texto(do1009.querySelector('.sugestao'))).toBe(
      'Sugestão — Trocar pelo ônibus 1007: 46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.',
    );
    botaoEm(do1009, 'Aplicar sugestão nas 3 viagens')!.click();
    await atualizar();

    expect(texto(modal()!.querySelector('h2'))).toBe('Trocar o 1009 pelo 1007 nas 3 viagens?');
    expect(texto(modal())).toContain(
      'Linha 302 — viagens 031 (14:10, Bruno Carvalho), 034 (15:05, Vinícius Lima) e 051 (23:53, Bruno Carvalho).',
    );
    expect(texto(modal())).toContain(NOTA_DA_TROCA);
    // Na sugestão, o motivo é o rótulo do conflito: sem campo de motivo.
    expect(modal()!.querySelector('textarea')).toBeNull();

    botaoEm(modal(), 'Confirmar troca')!.click();
    await atualizar();
    const pedido = http.expectOne('/api/escala/trocas');
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({
      viagens: [
        { id: 'v031', veiculoAtual: 'o1009', motoristaAtual: 'm-Bruno Carvalho' },
        { id: 'v034', veiculoAtual: 'o1009', motoristaAtual: 'm-Vinícius Lima' },
        { id: 'v051', veiculoAtual: 'o1009', motoristaAtual: 'm-Bruno Carvalho' },
      ],
      veiculo: 'o1007',
      motorista: null,
      conflito: 'VEICULO_INDISPONIVEL',
      motivo: null,
    });
    pedido.flush({ acao: 'a1' });
    await atualizar();
    escalaPedida().flush(depoisDoCf1());
    await atualizar();

    expect(modal()).toBeNull();
    expect(avisos().atual()?.texto).toBe('1009 → 1007 nas viagens 031, 034 e 051.');
    for (const numero of ['031', '034', '051']) {
      expect(blocoDa(numero).classList).toContain('alterada');
      expect(texto(blocoDa(numero).querySelector('.linha-1'))).toBe('↻ 1007');
      expect(blocoDa(numero).getAttribute('title')).toContain('\nalterado, não enviado');
    }
    expect(texto(tela.querySelector('.contador.alertas'))).toBe('2 alertas');
    expect(texto(tela.querySelector('.nao-enviadas'))).toBe(
      '3 alterações ainda não enviadas aos motoristas',
    );
    expect(cartao(CF1)).toBeUndefined();
    expect(texto(tela.querySelector('.legenda'))).toContain('alterado, não enviado');
  });

  it('015b CA-2 e 036 CA-5: três cartões laranja, com o rótulo, os negritos, a caixa branca, o botão e o "Afastar após a chegada"', async () => {
    await comAMassa('diretor');

    const cartoes = Array.from(tela.querySelectorAll('.alerta-da-escala'));
    expect(cartoes.map((c) => texto(c.querySelector('.rotulo-do-alerta')))).toEqual([
      'Vencido · documento',
      'Alerta · veículo indisponível',
      'Alerta · sobreposição de horário',
    ]);
    expect(cartoes.every((c) => c.classList.contains('com-acao'))).toBe(true);
    expect(cartoes[0].querySelector('.rotulo-do-alerta')!.classList).toContain('vencido');
    expect(texto(tela.querySelector('#titulo-alertas + .quantos'))).toBe('3');
    const negritos = (c: Element) =>
      Array.from(c.querySelectorAll('.texto-do-alerta b, .texto-do-alerta .numero-da-viagem')).map(
        texto,
      );
    expect(negritos(cartao(CF2))).toEqual(['Rogério Campos', '2 viagens', '012', '042']);
    expect(negritos(cartao(CF1))).toEqual(['1009', '3 viagens', '031', '034', '051']);
    expect(negritos(cartao(CF3))).toEqual(['Paulo Barbosa', '1016', '053', '037']);
    expect(texto(cartao(CF1).querySelector('.texto-do-alerta'))).toBe(
      'Ônibus 1009 está na oficina e continua escalado em 3 viagens: 031 (14:10), 034 (15:05) e 051 (23:53).',
    );
    expect(tela.querySelector('.viagens-do-alerta')).toBeNull();
    expect(texto(cartao(CF1).querySelector('.aplicar'))).toBe('Aplicar sugestão nas 3 viagens');
    // O afastar vem depois do botão de aplicar, no cartão de Rogério.
    const botoesDoCf2 = Array.from(cartao(CF2).querySelectorAll('.aplicar, .afastar')).map(
      (b) => b.className,
    );
    expect(botoesDoCf2).toEqual(['aplicar', 'afastar']);

    expect(texto(cartao(CF2).querySelector('.sugestao'))).toBe(
      'Sugestão — Às 21:05, escalar Adriano Gomes: pode dirigir e está livre o dia todo.',
    );
    expect(botaoEm(cartao(CF2), 'Afastar após a chegada')).toBeDefined();
    expect(texto(cartao(CF3).querySelector('.sugestao'))).toBe(
      'Sugestão — Fazer a extra 053 com a van 1018 e o folguista Anderson Rodrigues.',
    );
    expect(botaoEm(cartao(CF3), 'Aplicar sugestão')).toBeDefined();
  });

  it('015b CA-2 e 036 CA-6: sem candidato, o cartão fica cinza, com o aviso no rodapé e sem "Aplicar sugestão"', async () => {
    const semCandidato = massa();
    const cf1 = semCandidato.conflitos.find((c) => c.id === CF1)!;
    cf1.sugestao = {
      ...cf1.sugestao!,
      texto: "Nenhum veículo atende a todas as regras. Use 'Trocar' para escolher.",
      botao: null,
      veiculo: null,
    };
    await comAMassa('trafego', semCandidato);

    const do1009 = cartao(CF1);
    expect(do1009.classList).toContain('sem-acao');
    expect(do1009.querySelector('.sugestao')).toBeNull();
    expect(texto(do1009.querySelector('.rodape-do-alerta'))).toBe(
      "Nenhum veículo atende a todas as regras. Use 'Trocar' para escolher.",
    );
    expect(do1009.querySelector('.aplicar')).toBeNull();
    expect(cartao(CF3).classList).toContain('com-acao');
  });

  it('CA-3: afastar Rogério Campos após a chegada e aplicar a sugestão da 042', async () => {
    await comAMassa('trafego');

    botaoEm(cartao(CF2), 'Afastar após a chegada')!.click();
    await atualizar();
    expect(texto(modal()!.querySelector('h2'))).toBe('Afastar Rogério Campos após a chegada?');
    expect(texto(modal())).toContain(
      'A viagem 012 segue até o destino (chegada prevista 06:50). Depois disso ele não entra em nenhuma viagem até regularizar a documentação.',
    );
    botaoEm(modal(), 'Confirmar afastamento')!.click();
    await atualizar();
    const afastamento = http.expectOne('/api/escala/afastamentos');
    expect(afastamento.request.body).toEqual({ motorista: 'm-Rogério Campos', viagem: 'v012' });
    afastamento.flush(null);
    await atualizar();
    const depois = massa();
    const cf2 = depois.conflitos[0] as ConflitoDaEscala;
    cf2.texto = 'Rogério Campos não pode dirigir e está escalado em 1 viagem: 042 (21:05).';
    cf2.viagens = [{ id: 'v042', numero: '042' }];
    cf2.afastar = null;
    depois.naoEnviadas = 1;
    escalaPedida().flush(depois);
    await atualizar();

    expect(avisos().atual()?.texto).toBe('Rogério Campos afastado após a chegada da viagem 012.');
    expect(botaoEm(cartao(CF2), 'Afastar após a chegada')).toBeUndefined();
    expect(texto(tela.querySelector('.nao-enviadas'))).toBe(
      '1 alteração ainda não enviada aos motoristas',
    );

    botaoEm(cartao(CF2), 'Aplicar sugestão')!.click();
    await atualizar();
    expect(texto(modal()!.querySelector('h2'))).toBe('Trocar Rogério Campos por Adriano Gomes?');
    botaoEm(modal(), 'Confirmar troca')!.click();
    await atualizar();
    const troca = http.expectOne('/api/escala/trocas');
    expect(troca.request.body).toEqual({
      viagens: [{ id: 'v042', veiculoAtual: 'o1003', motoristaAtual: 'm-Rogério Campos' }],
      veiculo: null,
      motorista: 'mAdriano',
      conflito: 'MOTORISTA_NAO_PODE_DIRIGIR',
      motivo: null,
    });
    troca.flush({ acao: 'a2' });
    await atualizar();
    escalaPedida().flush(massa());
    await atualizar();
    expect(avisos().atual()?.texto).toBe('Rogério Campos → Adriano Gomes na viagem 042.');
  });

  it('CA-4: "Trocar motorista" na 042 mostra os três grupos, o "Sugerido" e os que não podem esmaecidos', async () => {
    await comAMassa('diretor');

    blocoDa('042').click();
    await atualizar();
    botaoEm(tela.querySelector('.selecionada'), 'Trocar motorista')!.click();
    await atualizar();
    const lista = http.expectOne((r) => r.url === '/api/escala/candidatos');
    expect(lista.request.params.get('campo')).toBe('motorista');
    expect(lista.request.params.get('viagens')).toBe('v042');
    lista.flush([
      candidato('Adriano Gomes', 'APTO', null, { sugerido: true, reserva: true }),
      candidato('Anderson Rodrigues', 'APTO', null, { reserva: true }),
      candidato('Marcos Nogueira', 'NAO_PODE', 'Ocupado: viagem 043 (21:20–21:50)'),
      candidato('Luiz Batista', 'NAO_PODE', 'Folga'),
      candidato('Rafael Freitas', 'NAO_PODE', 'Férias até 20/10/2026'),
    ]);
    await atualizar();

    expect(texto(modal()!.querySelector('h2'))).toBe(
      'Quem pode substituir Rogério Campos na viagem 042',
    );
    const aptos = Array.from(
      modal()!.querySelectorAll('[aria-label="Podem substituir"] .candidato'),
    );
    expect(aptos.map((a) => texto(a.querySelector('b')))).toEqual([
      'Adriano Gomes',
      'Anderson Rodrigues',
    ]);
    expect(texto(aptos[0].querySelector('.selo'))).toBe('Sugerido');
    expect(aptos[1].querySelector('.selo')).toBeNull();
    const naoPodem = Array.from(modal()!.querySelectorAll('[aria-label="Não podem"] .candidato'));
    expect(
      naoPodem.map((n) => `${texto(n.querySelector('b'))}: ${texto(n.querySelector('.motivo'))}`),
    ).toEqual([
      'Marcos Nogueira: Ocupado: viagem 043 (21:20–21:50)',
      'Luiz Batista: Folga',
      'Rafael Freitas: Férias até 20/10/2026',
    ]);
    // Não selecionáveis: não são botões.
    expect(
      naoPodem.every((n) => n.tagName === 'LI' && n.getAttribute('aria-disabled') === 'true'),
    ).toBe(true);
    botaoEm(modal(), 'Cancelar')!.click();
    await atualizar();
    expect(modal()).toBeNull();
  });

  it('CA-4: na 015 nenhum apto; escolher o 1013 mostra o aviso em destaque e troca sem motivo', async () => {
    await comAMassa('diretor');

    blocoDa('015').click();
    await atualizar();
    botaoEm(tela.querySelector('.selecionada'), 'Trocar veículo')!.click();
    await atualizar();
    http
      .expectOne((r) => r.url === '/api/escala/candidatos')
      .flush([
        candidato('1013', 'NAO_ATENDE', 'sem ar-condicionado (exigido pelo contrato)', {
          tipo: 'micro',
          descricao: '30 lugares · 2019 · livre das 07:50 às 12:40',
        }),
        candidato('1018', 'NAO_ATENDE', '16 lugares para 25 previstos', { tipo: 'van' }),
        candidato('1007', 'NAO_ATENDE', 'tipo não atende (micro ou van)', { tipo: 'onibus' }),
        candidato('1016', 'NAO_PODE', 'Ocupado: viagem 017 (07:25–07:50)', { tipo: 'van' }),
        candidato('1015', 'NAO_PODE', 'Na oficina', { tipo: 'micro' }),
        candidato('1011', 'NAO_PODE', 'Parado (documento)', { tipo: 'onibus' }),
      ]);
    await atualizar();

    expect(modal()!.querySelector('[aria-label="Podem substituir"]')).toBeNull();
    const naoAtendem = Array.from(
      modal()!.querySelectorAll<HTMLButtonElement>(
        '[aria-label="Não atendem ao contrato"] .candidato',
      ),
    );
    expect(naoAtendem.map((n) => texto(n.querySelector('.motivo')))).toEqual([
      'Não atende: sem ar-condicionado (exigido pelo contrato)',
      'Não atende: 16 lugares para 25 previstos',
      'Não atende: tipo não atende (micro ou van)',
    ]);
    naoAtendem[0].click();
    await atualizar();

    expect(texto(modal()!.querySelector('h2'))).toBe('Trocar o 1012 pelo 1013?');
    expect(texto(modal()!.querySelector('.nao-atende'))).toBe(
      '! Não atende: sem ar-condicionado (exigido pelo contrato)',
    );
    botaoEm(modal(), 'Confirmar troca')!.click();
    await atualizar();
    const troca = http.expectOne('/api/escala/trocas');
    expect(troca.request.body).toEqual({
      viagens: [{ id: 'v015', veiculoAtual: 'o1012', motoristaAtual: 'm-Thiago Santos' }],
      veiculo: 'c-1013',
      motorista: null,
      conflito: null,
      motivo: null,
    });
    troca.flush({ acao: 'a3' });
    await atualizar();
    const depois = massa();
    depois.grupos[2].linhas[0].viagens[0] = {
      ...depois.grupos[2].linhas[0].viagens[0],
      veiculo: '1013',
      veiculoId: 'c-1013',
      alterada: true,
    };
    escalaPedida().flush(depois);
    await atualizar();
    expect(texto(tela.querySelector('.selecionada'))).toContain('Veículo 1013');
    // 036 RN-10: "Alterada, não enviada" sai do painel; o bloco tracejado e o balão mostram.
    expect(texto(tela.querySelector('.selecionada'))).not.toContain('Alterada, não enviada');
    expect(blocoDa('015').classList).toContain('alterada');
  });

  it('015b CA-7 e 036 CA-6/CA-10: o administrativo vê os cartões cinza com a sugestão no rodapé, sem trocar, aplicar nem afastar', async () => {
    await comAMassa('administrativo');

    const cartoes = Array.from(tela.querySelectorAll('.alerta-da-escala'));
    expect(cartoes.length).toBe(3);
    expect(cartoes.every((c) => c.classList.contains('sem-acao'))).toBe(true);
    expect(texto(cartao(CF1).querySelector('.rodape-do-alerta'))).toBe(
      'Trocar pelo ônibus 1007: 46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.',
    );
    expect(texto(tela)).not.toContain('Sugestão —');
    expect(tela.querySelector('.aplicar')).toBeNull();
    expect(tela.querySelector('.afastar')).toBeNull();
    expect(texto(tela.querySelector('.legenda .dica'))).toBe(
      'E = viagem extra · role para o lado para ver a noite · clique numa viagem para ver detalhes',
    );
    blocoDa('042').click();
    await atualizar();
    expect(
      Array.from(tela.querySelectorAll('.selecionada .acoes-da-viagem > *')).map(texto),
    ).toEqual(['Ver viagem']);
    expect(texto(tela.querySelector('#titulo-livres'))).toBe('Livres agora');
    const botoes = Array.from(tela.querySelectorAll('button')).map(texto).join(' | ');
    for (const acao of ['Trocar motorista', 'Trocar veículo', 'Aplicar sugestão', 'Afastar']) {
      expect(botoes).not.toContain(acao);
    }
  });

  it('RN-1 e 036 CA-4: na 042 as três pílulas; na 012 (em andamento) só "Ver viagem"', async () => {
    await comAMassa('trafego');
    const pilulas = () =>
      Array.from(tela.querySelectorAll('.selecionada .acoes-da-viagem .botao-pilula')).map(texto);
    blocoDa('042').click();
    await atualizar();
    expect(texto(tela.querySelector('.selecionada .titulo-da-viagem'))).toBe(
      'Viagem 042 · ida · turno C',
    );
    expect(texto(tela.querySelector('.selecionada .dados-da-viagem'))).toContain(
      '21:05 → 21:50 Motorista Rogério Campos · Veículo 1003',
    );
    expect(pilulas()).toEqual(['Trocar motorista', 'Trocar veículo', 'Ver viagem']);
    expect(texto(tela.querySelector('.selecionada'))).not.toContain('não pode dirigir');
    blocoDa('012').click();
    await atualizar();
    expect(pilulas()).toEqual(['Ver viagem']);
  });

  it('036 CA-9: Livres agora numa lista só, na ordem do design, com os sugeridos, os entre viagens recolhidos e os que não podem esmaecidos', async () => {
    await comAMassa('diretor');

    expect(texto(tela.querySelector('#titulo-livres + .contagem-dos-livres'))).toBe(
      '11 veículos · 2 motoristas',
    );
    const lista = tela.querySelector('[aria-label="Livres agora"]')!;
    const itens = () =>
      Array.from(lista.querySelectorAll(':scope > li')).map((li) =>
        li.classList.contains('ver-entre')
          ? `[${texto(li)}]`
          : `${texto(li.querySelector('b'))} | ${texto(li.querySelector('.descricao'))} | ${texto(li.querySelector('.selo'))}`,
      );
    expect(itens()).toEqual([
      '1007 | ônibus · 46 lug. · 2023 · reserva | substitui o 1009',
      '1008 | ônibus · 46 lug. · 2023 · reserva | livre o dia todo',
      '1010 | ônibus · 46 lug. · 2023 · reserva | livre o dia todo',
      '1018 | ônibus · 46 lug. · 2023 · reserva | faz a extra 053',
      '[Ver os 7 entre viagens]',
      'Adriano Gomes | folguista | substitui Rogério Campos',
      'Anderson Rodrigues | folguista | faz a extra 053',
      '1009 | ônibus · 46 lug. · 2023 | Na oficina',
      '1015 | ônibus · 46 lug. · 2023 | Na oficina',
      '1011 | ônibus · 46 lug. · 2023 | Parado (documento)',
    ]);
    const naoPodem = Array.from(lista.querySelectorAll('.livre.indisponivel'));
    expect(naoPodem.map((l) => l.getAttribute('title'))).toEqual([
      'Não pode entrar em nova viagem: Na oficina',
      'Não pode entrar em nova viagem: Na oficina',
      'Não pode entrar em nova viagem: Parado (documento)',
    ]);
    expect(naoPodem[0].querySelector('.selo')!.classList).toContain('laranja');
    expect(naoPodem[2].querySelector('.selo')!.classList).toContain('vermelho');
    expect(texto(lista)).not.toContain('Sugerido:');
    expect(texto(lista)).not.toContain('Apto');

    const ver = botaoEm(lista, 'Ver os 7 entre viagens')!;
    expect(ver.getAttribute('aria-expanded')).toBe('false');
    ver.click();
    await atualizar();
    const abertos = itens();
    expect(abertos.slice(4, 11)).toEqual(
      ['1004', '1005', '1006', '1012', '1013', '1014', '1016'].map(
        (p, i) =>
          `${p} | ônibus · 46 lug. · 2023 | ${
            [
              'próxima viagem às 13:20',
              'próxima viagem às 14:10',
              'próxima viagem às 14:10',
              'próxima viagem às 07:05',
              'próxima viagem às 12:40',
              'próxima viagem às 12:35',
              'próxima viagem às 07:25',
            ][i]
          }`,
      ),
    );
    expect(abertos[11]).toBe('[Esconder os entre viagens]');
    expect(lista.querySelectorAll('.livre .selo.cinza').length).toBe(7);
  });

  it('CA-10: a lista demorando mostra o esqueleto; a falha, "Tentar de novo"; a confirmação recusada fica aberta e recarrega', async () => {
    await comAMassa('trafego');

    blocoDa('042').click();
    await atualizar();
    botaoEm(tela.querySelector('.selecionada'), 'Trocar motorista')!.click();
    await atualizar();
    expect(modal()!.querySelector('[aria-busy="true"]')).not.toBeNull();
    http
      .expectOne((r) => r.url === '/api/escala/candidatos')
      .flush(null, { status: 0, statusText: 'Sem conexão' });
    await atualizar();
    expect(texto(modal()!.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar quem pode substituir',
    );
    botaoEm(modal(), 'Tentar de novo')!.click();
    await atualizar();
    http
      .expectOne((r) => r.url === '/api/escala/candidatos')
      .flush([candidato('Adriano Gomes', 'APTO', null, { sugerido: true })]);
    await atualizar();
    modal()!.querySelector<HTMLButtonElement>('button.candidato')!.click();
    await atualizar();
    // Na troca manual, o motivo é opcional.
    const campo = modal()!.querySelector<HTMLTextAreaElement>('textarea')!;
    campo.value = 'Pedido do cliente';
    campo.dispatchEvent(new Event('input'));
    await atualizar();
    botaoEm(modal(), 'Confirmar troca')!.click();
    await atualizar();
    const recusada = http.expectOne('/api/escala/trocas');
    expect(recusada.request.body.motivo).toBe('Pedido do cliente');
    recusada.flush(
      { title: 'A escala mudou enquanto você decidia. Atualize e tente de novo.' },
      { status: 409, statusText: 'Conflict' },
    );
    await atualizar();
    expect(texto(modal()!.querySelector('.falha'))).toBe(
      'A escala mudou enquanto você decidia. Atualize e tente de novo.',
    );
    // A escala de trás é recarregada sem fechar o modal.
    escalaPedida().flush(massa());
    await atualizar();
    expect(modal()).not.toBeNull();

    botaoEm(modal(), 'Confirmar troca')!.click();
    await atualizar();
    http.expectOne('/api/escala/trocas').flush(null, { status: 0, statusText: 'Sem conexão' });
    await atualizar();
    expect(texto(modal()!.querySelector('.falha'))).toBe(
      'Não foi possível salvar. Nada foi alterado. Verifique sua conexão e tente de novo.',
    );
    botaoEm(modal(), 'Voltar')!.click();
    await atualizar();
    expect(modal()!.querySelector('[aria-label="Podem substituir"]')).not.toBeNull();
  });

  describe('a 390 px (celular)', () => {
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

    it('CA-10: tocar na viagem mostra "Trocar motorista" e "Trocar veículo", e a lista abre no modal', async () => {
      await comAMassa('trafego');

      tela.querySelector<HTMLButtonElement>('.viagem-celular[data-id="v042"]')!.click();
      await atualizar();
      const detalhe = tela.querySelector('.selecionada')!;
      expect(botaoEm(detalhe, 'Trocar motorista')).toBeDefined();
      expect(botaoEm(detalhe, 'Trocar veículo')).toBeDefined();
      botaoEm(detalhe, 'Trocar veículo')!.click();
      await atualizar();
      http
        .expectOne((r) => r.url === '/api/escala/candidatos')
        .flush([candidato('1007', 'APTO', null, { tipo: 'onibus', sugerido: true })]);
      await atualizar();
      modal()!.querySelector<HTMLButtonElement>('button.candidato')!.click();
      await atualizar();
      expect(texto(modal()!.querySelector('h2'))).toBe('Trocar o 1003 pelo 1007?');
      expect(botaoEm(modal(), 'Confirmar troca')).toBeDefined();
      botaoEm(modal(), 'Voltar')!.click();
      await atualizar();
      botaoEm(modal(), 'Cancelar')!.click();
      await atualizar();
      expect(modal()).toBeNull();
    });
  });
});
