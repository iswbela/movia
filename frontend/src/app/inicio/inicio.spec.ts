import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import type { PainelDeAlertas } from '../alertas/alertas-api';
import { CAIXA, PAINEL } from '../financeiro/financeiro-de-teste';
import type { OrdemDeServico } from '../manutencao/manutencao';
import type { MotoristaDaLista } from '../motoristas/motorista';
import { SessaoService } from '../nucleo/sessao';
import type { ResumoDaViagem } from '../viagens/viagem';
import { FOTO_DO_INICIO } from './foto-do-inicio';
import { ATUALIZACAO_AUTOMATICA_MS, Inicio } from './inicio';
import {
  Bloco,
  Cartao,
  ItemPrecisaDeVoce,
  LinhaDoDiario,
  Numero,
  PainelDoInicio,
  Severidade,
  comMaiuscula,
  linhaDaData,
  rotuloDosPontos,
  saudacao,
} from './inicio-api';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

const numero = (
  valor: number,
  rotulo: string,
  link: string | null = null,
  extra: Partial<Numero> = {},
): Numero => ({ valor, rotulo, severidade: 'NEUTRO', link, ...extra });

const bloco = (chave: string, principal: Numero | null, detalhes: Numero[] = []): Bloco => ({
  chave,
  titulo: null,
  emBreve: false,
  principal,
  detalhes,
  lista: [],
});

const cartao = (
  chave: string,
  ordem: number,
  titulo: string,
  blocos: Bloco[],
  separado = false,
): Cartao => ({ chave, ordem, titulo, separado, blocos, itens: [], link: null });

const linha = (
  hora: string,
  tipo: LinhaDoDiario['tipo'],
  destaque: string,
  texto: string,
  selo: string,
  corDoSelo: Severidade,
): LinhaDoDiario => ({ hora, tipo, destaque, texto, selo, corDoSelo });

/** As 5 linhas do diretor com a massa de hoje (031b, CA-1). */
const linhasDoDiretor = (): LinhaDoDiario[] => [
  linha('06:31', 'ATRASO', 'Linha 302', 'chegou 41 min atrasada', 'Atraso', 'CRITICO'),
  linha('06:04', 'ATRASO', 'Linha 102', 'chegou 14 min atrasada', 'Atraso', 'CRITICO'),
  linha(
    '05:40',
    'CONSERTO',
    'Conserto do 1009',
    'aberto na oficina',
    'Em andamento',
    'INFORMATIVO',
  ),
  linha('05:28', 'QUEBRA', 'Ônibus 1009', 'quebrou na linha 302', 'Problema', 'BLOQUEANTE'),
  linha(
    '04:31',
    'OCORRENCIA',
    'Passageiro',
    'ocorrência registrada na linha 201',
    'Registrado',
    'NEUTRO',
  ),
];

const item = (
  resumo: string,
  texto: string,
  severidade: Severidade,
  acao: string,
  rota: string,
): ItemPrecisaDeVoce => ({
  rotulo: 'Bloqueante · documento',
  texto,
  severidade,
  acao,
  rota,
  resumo,
});

/** A resposta do diretor da IML às 06:40 de 06/10/2026 (CA-1 a CA-5). */
function painelDoDiretor(): PainelDoInicio {
  return {
    empresa: { codigo: 'IML', nome: 'Irmãos Lessa' },
    atualizadoEm: '2026-10-06T09:40:00Z',
    cartoes: [
      {
        ...cartao('precisa-de-voce', 0, 'Precisa de atenção', []),
        link: { texto: 'Escala do dia', rota: '/escala' },
        itens: [
          item(
            '1011 parado por documento',
            'Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.',
            'BLOQUEANTE',
            'Ver documentos',
            '/onibus/o1011?aba=documentos',
          ),
          item(
            'Rogério Campos não pode dirigir',
            'Rogério Campos não pode dirigir: exame toxicológico venceu em 05/10/2026. Está escalado em 2 viagens: 012 (06:05, em andamento) e 042 (21:05).',
            'BLOQUEANTE',
            'Resolver na escala',
            '/escala',
          ),
          item(
            '1009 escalado e na oficina',
            'Ônibus 1009 está na oficina e continua escalado em 3 viagens: 031 (14:10), 034 (15:05) e 051 (23:53).',
            'BLOQUEANTE',
            'Resolver na escala',
            '/escala',
          ),
          item(
            'viagem extra em conflito',
            'Paulo Barbosa e a van 1016 estão em duas viagens ao mesmo tempo: 053 (extra, 17:40–18:20) e 037 (18:05–18:30).',
            'BLOQUEANTE',
            'Resolver na escala',
            '/escala',
          ),
          item(
            '1009 quebrou',
            'Ônibus 1009 quebrou na linha 302 às 05:28.',
            'CRITICO',
            'Ver ocorrência',
            '/ocorrencias/oc0405',
          ),
        ],
      },
      cartao('viagens-de-hoje', 1, 'Viagens de hoje', [
        bloco(
          'viagens',
          numero(10, 'de 53 feitas', '/viagens?aba=hoje', {
            apoio: numero(53, 'viagens hoje'),
          }),
          [numero(4, 'em andamento'), numero(2, 'chegaram atrasadas')],
        ),
      ]),
      cartao('frota', 2, 'Frota', [
        bloco(
          'frota',
          numero(15, 'de 18 prontos', '/escala', { apoio: numero(15, 'de 18 ônibus prontos') }),
          [numero(3, 'parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido)')],
        ),
      ]),
      cartao('vencimentos', 3, 'Vencimentos', [
        bloco('vencimentos', numero(4, 'vencidos', '/alertas'), [
          numero(2, 'vencem em até 15 dias'),
        ]),
      ]),
      cartao(
        'agora-na-operacao',
        4,
        'Agora na operação',
        [
          bloco('em-viagem', numero(4, 'em viagem')),
          bloco('atrasadas', numero(2, 'atrasadas hoje')),
          bloco('parados', numero(3, 'ônibus parados')),
          bloco('reserva', numero(2, 'motoristas de reserva livres')),
        ],
        true,
      ),
      cartao('diario-de-hoje', 5, 'Diário de hoje', [
        {
          chave: 'diario',
          titulo: 'Diário de hoje',
          emBreve: false,
          principal: null,
          detalhes: [],
          lista: [],
          diario: linhasDoDiretor(),
        },
      ]),
    ],
  };
}

/** A manutenção (Edson): sem motoristas, sem a Escala e sem a lista de viagens (CA-10). */
function painelDaManutencao(): PainelDoInicio {
  const p = painelDoDiretor();
  const precisa = p.cartoes[0];
  precisa.link = { texto: 'Notificações', rota: '#notificacoes' };
  precisa.itens = [precisa.itens[0], precisa.itens[4]];
  p.cartoes[1].blocos[0].principal!.link = null;
  p.cartoes[2].blocos[0].principal!.link = '/onibus';
  p.cartoes[3].blocos[0] = bloco('vencimentos', numero(3, 'vencidos', '/alertas'), [
    numero(1, 'vence em até 15 dias'),
  ]);
  p.cartoes[4].blocos = p.cartoes[4].blocos.filter((b) => b.chave !== 'reserva');
  return p;
}

/** A Expresso Vale Sereno: sem ônibus, motoristas nem viagens (CA-13). */
function painelZerado(): PainelDoInicio {
  const p = painelDoDiretor();
  p.empresa = { codigo: 'EVS', nome: 'Expresso Vale Sereno' };
  p.cartoes[0].itens = [];
  p.cartoes[1].blocos = [
    bloco(
      'viagens',
      numero(0, 'de 0 feitas', '/viagens?aba=hoje', { apoio: numero(0, 'viagens hoje') }),
      [numero(0, 'em andamento'), numero(0, 'chegaram atrasadas')],
    ),
  ];
  p.cartoes[2].blocos = [
    bloco(
      'frota',
      numero(0, 'de 0 prontos', '/escala', { apoio: numero(0, 'de 0 ônibus prontos') }),
      [numero(0, 'Nenhum parado', null, { valorFormatado: '' })],
    ),
  ];
  p.cartoes[3].blocos = [
    bloco('vencimentos', numero(0, 'vencidos', '/alertas'), [numero(0, 'vencem em até 15 dias')]),
  ];
  p.cartoes[4].blocos = [
    bloco('em-viagem', numero(0, 'em viagem')),
    bloco('atrasadas', numero(0, 'atrasadas hoje')),
    bloco('parados', numero(0, 'ônibus parados')),
    bloco('reserva', numero(0, 'motoristas de reserva livres')),
  ];
  return p;
}

const viagem = (
  id: string,
  saida: string,
  status: ResumoDaViagem['status'],
  extra: Partial<ResumoDaViagem> = {},
): ResumoDaViagem =>
  ({
    id,
    numero: id,
    codigo: `V-${id}`,
    data: '2026-10-06',
    saidaPrevista: saida,
    saidaReal: null,
    linha: `L-${id}`,
    linhaNome: `Trajeto ${id}`,
    veiculo: '1007',
    status,
    atrasoMin: 0,
    acimaDaTolerancia: false,
    ...extra,
  }) as ResumoDaViagem;

const VIAGENS: ResumoDaViagem[] = [
  viagem('001', '05:10', 'concluida'),
  viagem('002', '06:05', 'em_andamento', { veiculo: '1012' }),
  viagem('003', '06:20', 'em_andamento', { acimaDaTolerancia: true, veiculo: '1009' }),
  viagem('004', '14:10', 'programada'),
];

const ORDENS = [
  { status: 'aberta' },
  { status: 'em_execucao' },
  { status: 'concluida' },
] as OrdemDeServico[];

const motorista = (id: string, indisponivel: boolean, ativo = true) =>
  ({
    id,
    nome: id,
    ativo,
    situacaoDocumental: { indisponivel, vencidos: [] },
  }) as unknown as MotoristaDaLista;
const MOTORISTAS = [
  motorista('a', false),
  motorista('b', false),
  motorista('c', true),
  motorista('d', false, false),
];

const ALERTAS = {
  criticoDias: 7,
  atencaoDias: 20,
  alertas: [
    { severidade: 'atencao', texto: 'Tacógrafo — ônibus 1009', prazo: 'vence em 12 dias' },
    {
      severidade: 'vencido',
      texto: 'Licença de fretamento — ônibus 1011',
      prazo: 'vencido há 6 dias',
    },
    {
      severidade: 'vencido',
      texto: 'Exame toxicológico — Rogério Campos',
      prazo: 'vencido há 1 dia',
    },
  ],
} as PainelDeAlertas;

describe('Início no layout de painel', () => {
  let fixture: ComponentFixture<Inicio>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(
    perfil = 'diretor',
    nome: string | null = 'Sr. Lessa',
    foto: string | null = null,
  ) {
    await TestBed.configureTestingModule({
      imports: [Inicio],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: FOTO_DO_INICIO, useValue: foto },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: perfil, rotulo: perfil, acessaGestao: true }, ...acessoDeTeste(perfil),
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(Inicio);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const viagensDeHoje = () => http.expectOne((r) => r.url === '/api/viagens');

  /** Responde o Início e os módulos; `false` num módulo simula o perfil sem acesso (403). */
  async function responder(
    painel: PainelDoInicio,
    modulos: { financeiro?: boolean; motoristas?: boolean } = {},
  ) {
    http.expectOne('/api/inicio').flush(painel);
    await atualizar();
    viagensDeHoje().flush(VIAGENS);
    http.expectOne('/api/manutencao/os').flush(ORDENS);
    const m = http.expectOne('/api/motoristas');
    if (modulos.motoristas === false) {
      m.flush(null, { status: 403, statusText: 'Forbidden' });
    } else {
      m.flush(MOTORISTAS);
    }
    http.expectOne('/api/alertas').flush(ALERTAS);
    if (modulos.financeiro !== false) {
      http.expectOne('/api/financeiro').flush(PAINEL);
      http.expectOne('/api/financeiro/caixa').flush(CAIXA);
    }
    await atualizar();
  }

  const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const cartaoDe = (chave: string) =>
    tela.querySelector<HTMLElement>(`.cartao[data-chave="${chave}"]`);
  const textos = (seletor: string) =>
    Array.from(tela.querySelectorAll(seletor)).map((e) => limpo(e));

  afterEach(() => http.verify());

  it('o topo com a saudação, a data com o ano e a faixa da marca', async () => {
    await montar('diretor', 'Sr. Lessa', '/inicio/onibus.webp');
    await responder(painelDoDiretor());

    expect(limpo(tela.querySelector('h1'))).toBe('Bom dia, Sr. Lessa');
    expect(limpo(tela.querySelector('.topo .data'))).toBe(
      'Terça-feira, 06 de outubro de 2026 · 06:40',
    );
    expect(limpo(tela.querySelector('.faixa .lema'))).toBe(
      'Gestão de transportemais simples e eficiente.',
    );
    expect(tela.querySelector('.faixa img')?.getAttribute('src')).toBe('/inicio/onibus.webp');
    expect(limpo(tela)).not.toContain('Juntos por');
  });

  it('os 4 cartões: Alertas, Manutenções, Viagens e Escalas, com os destinos', async () => {
    await montar();
    const painel = painelDoDiretor();
    painel.cartoes[5].blocos[0].diario!.push(
      linha('07:10', 'TROCA', 'Troca', 'do 1009 pelo 1012', 'Enviado', 'POSITIVO'),
    );
    await responder(painel);

    expect(textos('.cartoes .titulo')).toEqual(['Alertas', 'Manutenções', 'Viagens', 'Escalas']);
    expect(limpo(cartaoDe('precisa-de-voce'))).toContain('5 itens precisam de atenção');
    expect(cartaoDe('precisa-de-voce')!.getAttribute('href')).toBe('/alertas');
    expect(limpo(cartaoDe('manutencao'))).toContain('2 OS em aberto');
    expect(cartaoDe('manutencao')!.getAttribute('href')).toBe('/manutencao');
    expect(limpo(cartaoDe('viagens'))).toContain('4 em andamento');
    expect(limpo(cartaoDe('escala'))).toContain('1 alteração hoje');
    expect(cartaoDe('escala')!.getAttribute('href')).toBe('/escala');
  });

  it('"Últimos alertas": os itens com o selo da severidade e o link da ação', async () => {
    await montar();
    await responder(painelDoDiretor());

    const itens = tela.querySelectorAll<HTMLAnchorElement>('#notificacoes a.notificacao');
    expect(itens.length).toBe(5);
    expect(textos('#notificacoes .selo')).toEqual([
      'Crítico',
      'Crítico',
      'Crítico',
      'Crítico',
      'Crítico',
    ]);
    expect(limpo(itens[0].querySelector('b'))).toBe('1011 parado por documento');
    expect(itens[0].getAttribute('href')).toBe('/onibus/o1011?aba=documentos');
    expect(itens[0].getAttribute('aria-label')).toMatch(/^Ver documentos: Ônibus 1011 está parado/);
    expect(itens[0].title).toBe('Ver documentos');
  });

  it('"Viagens de hoje": os contadores, o gráfico do dia e as rotas em andamento', async () => {
    await montar();
    await responder(painelDoDiretor());

    expect(textos('.contador')).toEqual(['1 concluídas', '2 em andamento', '1 programadas']);
    expect(tela.querySelectorAll('.grafico-do-dia .coluna').length).toBe(40);
    expect(textos('.rota')).toEqual([
      '06:05 Trajeto 002 Em andamento 1012',
      '06:20 Trajeto 003 Atrasada 1009',
    ]);
    expect(tela.querySelector('.rota')!.getAttribute('href')).toBe('/viagens/002');
  });

  it('Frota, Motoristas e "Alertas e ocorrências"', async () => {
    await montar();
    await responder(painelDoDiretor());

    expect(limpo(cartaoDe('frota')!.querySelector('.grande'))).toBe('15 de 18 prontos');
    expect(limpo(cartaoDe('frota')!.querySelector('.descricao'))).toContain(
      '1009 (oficina), 1015 (revisão)',
    );
    const motoristas = tela.querySelector('[data-chave="motoristas"]')!;
    expect(limpo(motoristas.querySelector('.grande'))).toBe('3 motoristas');
    expect(textos('[data-chave="motoristas"] .descricao li')).toEqual([
      '2 aptos para dirigir',
      '1 não apto',
    ]);
    expect(textos('.filtro')).toEqual(['2 vencidos', '1 atenção']);
    expect(textos('.linhas-dos-alertas li')).toEqual([
      'Licença de fretamento — ônibus 1011 vencido há 6 dias',
      'Exame toxicológico — Rogério Campos vencido há 1 dia',
      'Tacógrafo — ônibus 1009 vence em 12 dias',
    ]);
  });

  it('o diretor vê o Financeiro, o que precisa de atenção, o fluxo de caixa e a composição', async () => {
    await montar();
    await responder(painelDoDiretor());

    const titulos = textos('.quadro h2');
    expect(titulos).toContain('O que precisa de atenção');
    expect(titulos.some((t) => t.startsWith('Fluxo de caixa'))).toBe(true);
    expect(tela.querySelectorAll('.itens-do-financeiro li').length).toBeLessThanOrEqual(3);
    expect(tela.querySelector('.saldo')).not.toBeNull();
  });

  it('a manutenção não vê o Financeiro nem os Motoristas; o quarto cartão é Vencimentos', async () => {
    await montar('manutencao');
    await responder(painelDaManutencao(), { financeiro: false, motoristas: false });

    expect(textos('.cartoes .titulo')).toEqual([
      'Alertas',
      'Manutenções',
      'Viagens',
      'Vencimentos',
    ]);
    expect(limpo(cartaoDe('vencimentos'))).toContain('3 vencidos');
    expect(cartaoDe('vencimentos')!.getAttribute('href')).toBe('/alertas');
    expect(tela.querySelector('[data-chave="motoristas"]')).toBeNull();
    expect(limpo(tela)).not.toContain('Fluxo de caixa');
    expect(limpo(tela)).not.toContain('Composição da receita');
  });

  it('quem abre a Escala e não tem o Diário vê "0 alterações hoje"', async () => {
    await montar();
    const painel = painelDoDiretor();
    painel.cartoes = painel.cartoes.filter((c) => c.chave !== 'diario-de-hoje');
    await responder(painel);
    expect(limpo(cartaoDe('escala'))).toContain('0 alterações hoje');
  });

  it('"Últimos alertas" sem o resumo: o texto se parte em título e frase', async () => {
    await montar();
    const painel = painelDoDiretor();
    painel.cartoes[0].itens[0].resumo = null;
    await responder(painel);
    const primeira = tela.querySelector('#notificacoes a.notificacao')!;
    expect(limpo(primeira.querySelector('b'))).toBe('Ônibus 1011 está parado');
    expect(limpo(primeira.querySelector('.frase'))).toBe(
      'Licença de fretamento venceu em 30/09/2026.',
    );
  });

  it('sem nada pendente: "Nada precisa de atenção agora."', async () => {
    await montar();
    await responder(painelZerado());
    expect(limpo(cartaoDe('precisa-de-voce'))).toContain('0 itens precisam de atenção');
    expect(limpo(tela.querySelector('#notificacoes'))).toContain('Nada precisa de atenção agora.');
  });

  it('esqueleto enquanto carrega; erro com "Tentar de novo", que repete a carga', async () => {
    await montar();

    const esqueleto = tela.querySelector('[aria-busy="true"]')!;
    expect(esqueleto.querySelectorAll('.cartao.esqueleto').length).toBe(4);

    http.expectOne('/api/inicio').error(new ProgressEvent('error'), { status: 0, statusText: '' });
    await atualizar();
    const erro = tela.querySelector('[role="alert"]')!;
    expect(limpo(erro)).toContain(
      'Não foi possível carregar o Início. Verifique sua conexão e tente de novo.',
    );

    erro.querySelector<HTMLButtonElement>('button')!.click();
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    await responder(painelDoDiretor());
    expect(tela.querySelector('[role="alert"]')).toBeNull();
    expect(cartaoDe('frota')).not.toBeNull();
  });

  it('403 mostra "Acesso não autorizado"', async () => {
    await montar();
    http.expectOne('/api/inicio').flush(null, { status: 403, statusText: 'Forbidden' });
    await atualizar();
    expect(limpo(tela)).toContain('Acesso não autorizado');
  });

  it('um módulo que falha só some; o resto da tela continua', async () => {
    await montar('trafego');
    http.expectOne('/api/inicio').flush(painelDoDiretor());
    await atualizar();
    viagensDeHoje().flush(null, { status: 500, statusText: 'Erro' });
    http.expectOne('/api/manutencao/os').flush(null, { status: 403, statusText: 'Forbidden' });
    http.expectOne('/api/motoristas').flush(MOTORISTAS);
    http.expectOne('/api/alertas').flush(ALERTAS);
    await atualizar();

    expect(cartaoDe('manutencao')).toBeNull();
    expect(tela.querySelector('.contadores')).toBeNull();
    expect(limpo(tela)).toContain('Viagens de hoje');
    expect(tela.querySelector('[data-chave="motoristas"]')).not.toBeNull();
  });

  it('atualiza sozinho a cada minuto, sem o esqueleto; se falhar, fica como estava', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      await montar();
      await responder(painelDoDiretor());

      vi.advanceTimersByTime(ATUALIZACAO_AUTOMATICA_MS);
      const depois = painelDoDiretor();
      depois.atualizadoEm = '2026-10-06T09:41:00Z';
      await responder(depois);
      expect(tela.querySelector('.esqueleto')).toBeNull();
      expect(limpo(tela.querySelector('.topo .data'))).toBe(
        'Terça-feira, 06 de outubro de 2026 · 06:41',
      );

      vi.advanceTimersByTime(ATUALIZACAO_AUTOMATICA_MS);
      http.expectOne('/api/inicio').flush(null, { status: 500, statusText: 'Erro' });
      await atualizar();
      expect(tela.querySelector('[role="alert"]')).toBeNull();
      expect(limpo(tela.querySelector('.topo .data'))).toBe(
        'Terça-feira, 06 de outubro de 2026 · 06:41',
      );

      fixture.destroy();
      vi.advanceTimersByTime(ATUALIZACAO_AUTOMATICA_MS);
      http.expectNone('/api/inicio');
    } finally {
      vi.useRealTimers();
    }
  });

  it('ao entrar, aproveita a chamada da tela de carregamento (uma chamada só)', async () => {
    await TestBed.configureTestingModule({
      imports: [Inicio],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    const sessao = TestBed.inject(SessaoService);
    sessao.carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Sr. Lessa' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: 'trafego', rotulo: 'Tráfego', acessaGestao: true }, ...acessoDeTeste('trafego'),
      empresas: [],
      contato: null,
    });
    sessao.carregarInicio().subscribe();
    http.expectOne('/api/inicio').flush(painelDoDiretor());

    fixture = TestBed.createComponent(Inicio);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();

    http.expectNone('/api/inicio');
    viagensDeHoje().flush([]);
    http.expectOne('/api/manutencao/os').flush([]);
    http.expectOne('/api/motoristas').flush([]);
    http.expectOne('/api/alertas').flush(ALERTAS);
    expect(cartaoDe('frota')).not.toBeNull();
    expect(sessao.aproveitarInicio()).toBeNull();
  });

  it('sem nome na sessão, só "Bom dia"', async () => {
    await montar('diretor', null);
    await responder(painelDoDiretor());
    expect(limpo(tela.querySelector('h1'))).toBe('Bom dia');
  });
});

describe('Textos do topo do Início', () => {
  it('saudação pelo horário de Brasília (14:00 é "Boa tarde"; 03:59, "Boa noite")', () => {
    expect(saudacao('2026-10-06T09:40:00Z')).toBe('Bom dia'); // 06:40
    expect(saudacao('2026-10-06T14:59:00Z')).toBe('Bom dia'); // 11:59
    expect(saudacao('2026-10-06T17:00:00Z')).toBe('Boa tarde'); // 14:00
    expect(saudacao('2026-10-06T20:59:00Z')).toBe('Boa tarde'); // 17:59
    expect(saudacao('2026-10-06T21:00:00Z')).toBe('Boa noite'); // 18:00
    expect(saudacao('2026-10-07T06:59:00Z')).toBe('Boa noite'); // 03:59
    expect(saudacao('2026-10-07T07:00:00Z')).toBe('Bom dia'); // 04:00
  });

  it('data com o dia da semana, o dia com dois dígitos, o mês por extenso, o ano e a hora', () => {
    expect(linhaDaData('2026-10-06T09:40:00Z')).toBe('Terça-feira, 06 de outubro de 2026 · 06:40');
    expect(linhaDaData('2026-10-01T03:05:00Z')).toBe('Quinta-feira, 01 de outubro de 2026 · 00:05');
  });

  it('"Nada", "1 ponto" ou "N pontos" precisam de atenção', () => {
    expect(rotuloDosPontos(0)).toBe('Nada precisa de atenção');
    expect(rotuloDosPontos(1)).toBe('1 ponto precisa de atenção');
    expect(rotuloDosPontos(1384)).toBe('1.384 pontos precisam de atenção');
  });

  it('o resumo com a primeira letra maiúscula', () => {
    expect(comMaiuscula('viagem extra em conflito')).toBe('Viagem extra em conflito');
  });
});
