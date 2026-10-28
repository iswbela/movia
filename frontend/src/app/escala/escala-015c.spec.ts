import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AvisosService } from '../compartilhado/avisos';
import { linhasDaEntrada } from '../motoristas/motorista';
import { fraseDaEntrada } from '../viagens/viagem';
import { SessaoService } from '../nucleo/sessao';
import { Escala } from './escala';
import {
  BlocoDaEscala,
  EscalaDoDia,
  FileiraDaEscala,
  PreviaDoEnvio,
  podeTrocarEscala,
} from './escala-api';
import {
  NADA_A_ENVIAR,
  NOTA_DO_ENVIO,
  afetados,
  alertasPendentes,
  avisoDoEnvio,
  rotuloDoEnvio,
  situacaoDoEnvio,
} from './envio';
import { acessoDeTeste, permissoesDoPerfil } from '../nucleo/permissoes-de-teste';

const PREVIA_DO_FLUXO_1 = [
  '*Irmãos Lessa — escala de hoje (06/10) alterada*',
  'Bruno Carvalho: viagens 031 (14:10) e 051 (23:53), linha 302 — veículo agora é o *1007* (antes 1009).',
  'Vinícius Lima: viagem 034 (15:05), linha 302 — veículo agora é o *1007* (antes 1009).',
].join('\n');

function bloco(
  numero: string,
  saida: string,
  chegada: string,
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
    status: 'programada',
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

/** A escala com a linha 302 e o conflito do 1009 (antes de aplicar a sugestão). */
function massa(): EscalaDoDia {
  return {
    dia: '2026-10-06',
    agora: '06:40',
    resumo: { viagens: 3, concluidas: 0, emAndamento: 0, programadas: 3, bloqueantes: 3 },
    grupos: [
      {
        cliente: 'Metalúrgica Ferrovale',
        turnos: '',
        linhas: [
          linha('302', [
            bloco('031', '14:10', '14:50', '1009', 'Bruno Carvalho', { conflitos: ['cf1'] }),
            bloco('034', '15:05', '15:45', '1009', 'Vinícius Lima', { conflitos: ['cf1'] }),
            bloco('051', '23:53', '00:33', '1009', 'Bruno Carvalho', { conflitos: ['cf1'] }),
          ]),
        ],
      },
    ],
    conflitos: [
      {
        id: 'cf1',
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
        sugestao: null,
        afastar: null,
      },
    ],
    livres: { veiculos: [], motoristas: [], foraHoje: [], veiculosLivres: 0, motoristasLivres: 0 },
    naoEnviadas: 0,
    acoes: [],
    ultimoEnvio: null,
    enviadasHoje: 0,
  };
}

/** Depois de aplicar a sugestão do 1009 (015b, CA-1): 3 alterações não enviadas e o cartão "Resolvido". */
function depoisDoCf1(): EscalaDoDia {
  const m = massa();
  m.grupos[0].linhas[0].viagens = m.grupos[0].linhas[0].viagens.map((b) => ({
    ...b,
    veiculo: '1007',
    veiculoId: 'o1007',
    conflitos: [],
    alterada: true,
  }));
  m.conflitos = [];
  m.resumo = { ...m.resumo, bloqueantes: 2 };
  m.naoEnviadas = 3;
  m.acoes = [{ id: 'a1', texto: '1009 → 1007 nas viagens 031, 034 e 051' }];
  return m;
}

/** Depois de marcar como enviadas (CA-5). */
function depoisDoEnvio(): EscalaDoDia {
  const m = depoisDoCf1();
  m.grupos[0].linhas[0].viagens = m.grupos[0].linhas[0].viagens.map((b) => ({
    ...b,
    alterada: false,
  }));
  m.naoEnviadas = 0;
  m.acoes = [];
  m.ultimoEnvio = { quantidade: 3, hora: '06:40' };
  m.enviadasHoje = 3;
  return m;
}

function previa(): PreviaDoEnvio {
  return {
    quantidade: 3,
    texto: PREVIA_DO_FLUXO_1,
    motoristas: [
      {
        id: 'm-bruno',
        nome: 'Bruno Carvalho',
        telefone: '(31) 90000-1020',
        whatsapp: `https://wa.me/5531900001020?text=${encodeURIComponent(PREVIA_DO_FLUXO_1.split('\n').slice(0, 2).join('\n'))}`,
      },
      {
        id: 'm-vinicius',
        nome: 'Vinícius Lima',
        telefone: '(31) 90000-1019',
        whatsapp: `https://wa.me/5531900001019?text=${encodeURIComponent([PREVIA_DO_FLUXO_1.split('\n')[0], PREVIA_DO_FLUXO_1.split('\n')[2]].join('\n'))}`,
      },
    ],
    alertas: 2,
    alteracoes: ['x1', 'x2', 'x3'],
  };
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

describe('Textos do envio (015c)', () => {
  it('RN-1: "Enviar alterações (3)"; sem nenhuma, sem número', () => {
    expect(rotuloDoEnvio(3)).toBe('Enviar alterações (3)');
    expect(rotuloDoEnvio(0)).toBe('Enviar alterações');
    expect(NADA_A_ENVIAR).toBe('Nenhuma alteração para enviar');
  });

  it('015c RN-2 e 036 RN-4/CA-8: pendentes, "N alterações enviadas hoje · tudo enviado" (a soma do dia) ou nada', () => {
    expect(situacaoDoEnvio(3, 0)).toEqual({
      pendente: true,
      texto: '3 alterações ainda não enviadas aos motoristas',
    });
    expect(situacaoDoEnvio(0, 3)).toEqual({
      pendente: false,
      texto: '3 alterações enviadas hoje · tudo enviado',
    });
    expect(situacaoDoEnvio(0, 4)?.texto).toBe('4 alterações enviadas hoje · tudo enviado');
    expect(situacaoDoEnvio(0, 1)?.texto).toBe('1 alteração enviada hoje · tudo enviado');
    expect(situacaoDoEnvio(1, 3)?.texto).toBe('1 alteração ainda não enviada aos motoristas');
    expect(situacaoDoEnvio(0, 0)).toBeNull();
  });

  it('RN-5 e RN-6: afetados, alertas pendentes e o aviso do envio', () => {
    expect(afetados(2)).toBe('2 motoristas afetados.');
    expect(afetados(1)).toBe('1 motorista afetado.');
    // 036 RN-14: o rodapé do design.
    expect(alertasPendentes(2)).toBe(
      'Os outros 2 alertas continuam pendentes — não impedem este envio.',
    );
    expect(alertasPendentes(1)).toBe('O outro alerta continua pendente — não impede este envio.');
    expect(alertasPendentes(0)).toBe('Não há outros alertas pendentes.');
    expect(
      avisoDoEnvio({
        quantidade: 3,
        motoristas: ['Bruno Carvalho', 'Vinícius Lima'],
        hora: '06:40',
        alertas: 2,
      }),
    ).toBe(
      '✓ 3 alterações marcadas como enviadas a Bruno Carvalho e Vinícius Lima. Ficam 2 alertas.',
    );
    expect(
      avisoDoEnvio({ quantidade: 1, motoristas: ['Thiago Santos'], hora: '07:00', alertas: 0 }),
    ).toBe('✓ 1 alteração marcada como enviada a Thiago Santos. Nenhum alerta pendente.');
  });

  it('CA-7: só administrador, diretor e tráfego enviam e desfazem', () => {
    expect(['administrador', 'diretor', 'trafego'].every((p) => podeTrocarEscala(permissoesDoPerfil(p)))).toBe(true);
    expect(['administrativo', 'manutencao', 'motorista', 'cliente'].some((p) => podeTrocarEscala(permissoesDoPerfil(p)))).toBe(
      false,
    );
  });

  it('CA-6: o histórico mostra o desfazer da troca e do afastamento', () => {
    expect(
      fraseDaEntrada({
        id: 'h1',
        operacao: 'alteracao',
        autorNome: 'Júlio Ramos',
        ocorridoEm: '2026-10-06T09:41:00Z',
        motivo: 'Desfeito na escala antes do envio',
        alteracoes: [{ campo: 'veiculo', antes: '1007', depois: '1009', sensivel: false }],
        detalhe: { acao: 'desfez_troca_na_escala' },
      } as unknown as Parameters<typeof fraseDaEntrada>[0]),
    ).toBe('Desfez a troca na escala (Desfeito na escala antes do envio)');
    expect(
      linhasDaEntrada({
        id: 'h2',
        operacao: 'alteracao',
        autorNome: 'Júlio Ramos',
        ocorridoEm: '2026-10-06T09:41:00Z',
        motivo: 'Desfeito na escala antes do envio',
        alteracoes: [],
        detalhe: { acao: 'desfez_afastamento', viagem: '012' },
      } as unknown as Parameters<typeof linhasDaEntrada>[0]),
    ).toEqual([
      'Desfez o afastamento após a chegada da viagem 012 (Desfeito na escala antes do envio)',
    ]);
  });
});

describe('Escala: enviar as alterações e desfazer (demanda 015c)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;
  let escrever: ReturnType<typeof vi.fn>;

  async function abrir(perfil = 'trafego') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'escala', component: Escala },
          { path: 'inicio', children: [] },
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

  async function com(escala: EscalaDoDia, perfil = 'trafego') {
    await abrir(perfil);
    http.expectOne('/api/escala').flush(escala);
    await atualizar();
  }

  const botaoEnviar = () => tela.querySelector<HTMLButtonElement>('.enviar-alteracoes');
  const modal = () => document.querySelector('mv-modal-do-envio');
  const botaoEm = (raiz: Element | null | undefined, rotulo: string) =>
    Array.from(raiz?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(
      (b) => texto(b) === rotulo,
    );
  const avisos = () => TestBed.inject(AvisosService);

  beforeEach(() => {
    escrever = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: escrever },
      configurable: true,
    });
  });

  afterEach(() => {
    http.verify();
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });

  it('015c CA-1, CA-4 e CA-5 e 036 CA-8: prévia do fluxo 1, copiar, WhatsApp e marcar como enviadas', async () => {
    await com(depoisDoCf1());

    expect(texto(botaoEnviar())).toBe('Enviar alterações (3)');
    expect(botaoEnviar()!.getAttribute('aria-disabled')).toBe('false');
    expect(texto(tela.querySelector('.nao-enviadas'))).toBe(
      '3 alterações ainda não enviadas aos motoristas',
    );
    // 036 CA-8: o botão vermelho (aria-disabled falso) e o cartão verde no topo dos alertas.
    expect(texto(tela.querySelector('.resolvido'))).toBe(
      '✓ Resolvido — 1009 → 1007 nas viagens 031, 034 e 051. Desfazer',
    );
    botaoEnviar()!.click();
    await atualizar();

    // CA-9: a prévia demorando mostra o esqueleto.
    expect(texto(modal()!.querySelector('h2'))).toBe('Enviar alterações aos motoristas');
    expect(modal()!.querySelector('[aria-busy="true"]')).not.toBeNull();
    http.expectOne('/api/escala/previa').flush(previa());
    await atualizar();

    // CA-1
    expect(texto(modal())).toContain('2 motoristas afetados. Prévia da mensagem:');
    expect(modal()!.querySelector('pre.mensagem')!.textContent).toBe(PREVIA_DO_FLUXO_1);
    expect(texto(modal()!.querySelector('.rodape'))).toBe(
      'Os outros 2 alertas continuam pendentes — não impedem este envio.',
    );
    expect(texto(modal())).toContain(NOTA_DO_ENVIO);
    expect(botaoEm(modal(), 'Voltar')).toBeDefined();

    // CA-4: copiar e a lista com o telefone e "Abrir no WhatsApp"; nada é marcado.
    botaoEm(modal(), 'Copiar mensagem')!.click();
    await atualizar();
    expect(escrever).toHaveBeenCalledWith(PREVIA_DO_FLUXO_1);
    expect(texto(modal()!.querySelector('.copiada'))).toBe('Mensagem copiada.');
    const itens = Array.from(modal()!.querySelectorAll('.afetados li'));
    expect(
      itens.map((i) => `${texto(i.querySelector('b'))} ${texto(i.querySelector('.telefone'))}`),
    ).toEqual(['Bruno Carvalho (31) 90000-1020', 'Vinícius Lima (31) 90000-1019']);
    const link = itens[0].querySelector<HTMLAnchorElement>('a.whatsapp')!;
    expect(texto(link)).toBe('Abrir no WhatsApp');
    expect(link.target).toBe('_blank');
    const href = link.getAttribute('href')!;
    expect(href.startsWith('https://wa.me/5531900001020?text=')).toBe(true);
    const mensagemDele = decodeURIComponent(href.slice(href.indexOf('?text=') + 6));
    expect(mensagemDele).toBe(PREVIA_DO_FLUXO_1.split('\n').slice(0, 2).join('\n'));
    expect(mensagemDele).not.toContain('Vinícius Lima');
    http.expectNone('/api/escala/envios');

    // CA-5
    botaoEm(modal(), 'Marcar como enviadas')!.click();
    await atualizar();
    const pedido = http.expectOne('/api/escala/envios');
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({ alteracoes: ['x1', 'x2', 'x3'] });
    pedido.flush({
      quantidade: 3,
      motoristas: ['Bruno Carvalho', 'Vinícius Lima'],
      hora: '06:40',
      alertas: 2,
    });
    await atualizar();
    http.expectOne('/api/escala').flush(depoisDoEnvio());
    await atualizar();

    expect(modal()).toBeNull();
    expect(avisos().atual()?.texto).toBe(
      '✓ 3 alterações marcadas como enviadas a Bruno Carvalho e Vinícius Lima. Ficam 2 alertas.',
    );
    // Fluxo 1: o aviso leva de volta ao Início.
    expect(avisos().atual()?.acao).toEqual({ rotulo: 'Voltar ao início →', rota: ['/inicio'] });
    for (const numero of ['031', '034', '051']) {
      expect(tela.querySelector(`.bloco[data-numero="${numero}"]`)!.classList).not.toContain(
        'alterada',
      );
    }
    expect(texto(tela.querySelector('.nao-enviadas'))).toBe(
      '3 alterações enviadas hoje · tudo enviado',
    );
    expect(texto(botaoEnviar())).toBe('Enviar alterações');
    expect(botaoEnviar()!.getAttribute('aria-disabled')).toBe('true');
    expect(tela.querySelector('.resolvido')).toBeNull();
    avisos().fechar();
  });

  it('CA-6: "✓ Resolvido — 1009 → 1007 nas viagens 031, 034 e 051. Desfazer" e o desfazer', async () => {
    await com(depoisDoCf1());

    const cartao = tela.querySelector('.resolvido')!;
    expect(texto(cartao)).toBe('✓ Resolvido — 1009 → 1007 nas viagens 031, 034 e 051. Desfazer');
    // O cartão vem antes dos conflitos, no topo de "Alertas de hoje".
    expect(cartao.previousElementSibling?.classList).toContain('cabeca-da-secao');
    botaoEm(cartao, 'Desfazer')!.click();
    await atualizar();
    const pedido = http.expectOne('/api/escala/acoes/a1/desfazer');
    expect(pedido.request.method).toBe('POST');
    pedido.flush(null);
    await atualizar();
    http.expectOne('/api/escala').flush(massa());
    await atualizar();

    expect(tela.querySelector('.resolvido')).toBeNull();
    expect(texto(tela.querySelector('.alerta-da-escala .texto-do-alerta'))).toContain(
      'Ônibus 1009',
    );
    expect(botaoEnviar()!.getAttribute('aria-disabled')).toBe('true');
    expect(avisos().atual()?.texto).toBe('Desfeito: 1009 → 1007 nas viagens 031, 034 e 051.');
    avisos().fechar();
  });

  it('CA-6: a viagem trocada depois impede desfazer, com a mensagem do servidor', async () => {
    await com(depoisDoCf1());

    botaoEm(tela.querySelector('.resolvido'), 'Desfazer')!.click();
    await atualizar();
    http
      .expectOne('/api/escala/acoes/a1/desfazer')
      .flush(
        { title: 'Não dá para desfazer: a viagem 034 mudou depois.' },
        { status: 409, statusText: 'Conflict' },
      );
    await atualizar();
    http.expectOne('/api/escala').flush(depoisDoCf1());
    await atualizar();
    expect(avisos().atual()?.texto).toBe('Não dá para desfazer: a viagem 034 mudou depois.');
    avisos().fechar();
  });

  it('CA-7: o administrativo vê a situação, o tracejado e o cartão, sem enviar nem desfazer', async () => {
    await com(depoisDoCf1(), 'administrativo');

    expect(texto(tela.querySelector('.nao-enviadas'))).toBe(
      '3 alterações ainda não enviadas aos motoristas',
    );
    expect(tela.querySelector('.bloco[data-numero="031"]')!.classList).toContain('alterada');
    expect(botaoEnviar()).toBeNull();
    expect(texto(tela.querySelector('.resolvido'))).toBe(
      '✓ Resolvido — 1009 → 1007 nas viagens 031, 034 e 051.',
    );
    expect(botaoEm(tela, 'Desfazer')).toBeUndefined();
  });

  it('CA-9: sem alteração em D, o botão fica desabilitado com a dica e o cabeçalho sem situação', async () => {
    await com(massa());

    expect(texto(botaoEnviar())).toBe('Enviar alterações');
    expect(botaoEnviar()!.getAttribute('aria-disabled')).toBe('true');
    expect(botaoEnviar()!.getAttribute('title')).toBe('Nenhuma alteração para enviar');
    expect(tela.querySelector('.nao-enviadas')).toBeNull();
    botaoEnviar()!.click();
    await atualizar();
    expect(modal()).toBeNull();
    http.expectNone('/api/escala/previa');
  });

  it('CA-9: a prévia com erro tem "Tentar de novo"; marcar sem conexão deixa o diálogo aberto e nada marcado', async () => {
    await com(depoisDoCf1());

    botaoEnviar()!.click();
    await atualizar();
    http.expectOne('/api/escala/previa').flush(null, { status: 0, statusText: 'Sem conexão' });
    await atualizar();
    expect(texto(modal()!.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar a prévia',
    );
    expect(botaoEm(modal(), 'Marcar como enviadas')!.disabled).toBe(true);
    botaoEm(modal(), 'Tentar de novo')!.click();
    await atualizar();
    http.expectOne('/api/escala/previa').flush(previa());
    await atualizar();

    botaoEm(modal(), 'Marcar como enviadas')!.click();
    await atualizar();
    http.expectOne('/api/escala/envios').flush(null, { status: 0, statusText: 'Sem conexão' });
    await atualizar();
    expect(modal()).not.toBeNull();
    expect(texto(modal()!.querySelector('.falha'))).toContain(
      'Não foi possível marcar como enviadas. Nada foi marcado.',
    );
    botaoEm(modal()!.querySelector('.falha'), 'Tentar de novo')!.click();
    await atualizar();
    http
      .expectOne('/api/escala/envios')
      .flush(
        { title: 'Estas alterações já foram marcadas como enviadas.' },
        { status: 409, statusText: 'Conflict' },
      );
    await atualizar();
    // A escala mudou: a de trás e a prévia são recarregadas, com o diálogo aberto.
    http.expectOne('/api/escala').flush(depoisDoEnvio());
    http.expectOne('/api/escala/previa').flush({ ...previa(), quantidade: 0, motoristas: [] });
    await atualizar();
    expect(modal()).not.toBeNull();
    expect(texto(modal()!.querySelector('.falha'))).toBe(
      'Estas alterações já foram marcadas como enviadas.',
    );
    expect(texto(modal())).toContain('Nenhuma alteração para enviar.');
    expect(botaoEm(modal(), 'Marcar como enviadas')!.disabled).toBe(true);
    botaoEm(modal(), 'Voltar')!.click();
    await atualizar();
    expect(modal()).toBeNull();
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

    it('CA-9: o diálogo abre com o texto que quebra linha e o "Abrir no WhatsApp" de cada motorista', async () => {
      await com(depoisDoCf1());

      expect(tela.querySelector('.resolvido')).not.toBeNull();
      botaoEnviar()!.click();
      await atualizar();
      http.expectOne('/api/escala/previa').flush(previa());
      await atualizar();
      expect(modal()!.querySelector('pre.mensagem')!.textContent).toBe(PREVIA_DO_FLUXO_1);
      const links = Array.from(modal()!.querySelectorAll<HTMLAnchorElement>('a.whatsapp'));
      expect(links.map((l) => l.getAttribute('href')!.slice(0, 29))).toEqual([
        'https://wa.me/5531900001020?t',
        'https://wa.me/5531900001019?t',
      ]);
      botaoEm(modal(), 'Voltar')!.click();
      await atualizar();
    });
  });
});
