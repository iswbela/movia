import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDasViagens } from './acoes-da-viagem';
import { ListaDeViagens } from './lista-de-viagens';
import { PainelDaViagem } from './painel-da-viagem';
import { ResumoDaViagem } from './viagem';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** O relógio da demo: terça, 06/10/2026, 06:40 em Brasília. */
const RELOGIO_DA_DEMO = { agora: () => new Date('2026-10-06T09:40:00Z') };
const HOJE = '2026-10-06';

const LINHAS: Record<string, { cliente: string; nome: string }> = {
  '101': { cliente: 'Mineração Pedra Alta', nome: 'Contagem (Eldorado) → Mina' },
  '104': { cliente: 'Mineração Pedra Alta', nome: 'Betim (Centro) → Mina' },
  '202': { cliente: 'Laticínios Vertente', nome: 'Ibirité → Vertente' },
  '302': { cliente: 'Metalúrgica Ferrovale', nome: 'Contagem (Cidade Industrial) → Ferrovale' },
  '401': { cliente: 'Atlas Log — Centro de Distribuição', nome: 'Contagem → Atlas Log' },
  '501': { cliente: 'Hospital Vida Plena', nome: 'Barreiro → Hospital' },
};
const CODIGOS = Object.keys(LINHAS);

function viagem(
  data: string,
  n: number,
  extra: Partial<ResumoDaViagem> = {},
  linha = CODIGOS[n % CODIGOS.length],
): ResumoDaViagem {
  const numero = String(n).padStart(3, '0');
  const minutos = 240 + n * 15;
  const hora = `${String(Math.floor(minutos / 60) % 24).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
  const status = extra.status ?? 'concluida';
  return {
    id: `v${data}-${numero}`,
    numero,
    codigo: `V-${data.replaceAll('-', '')}-${numero}`,
    data,
    saidaPrevista: hora,
    saidaReal: status === 'concluida' ? hora : null,
    contratoId: `ct${linha}`,
    contrato: `CT-${linha}`,
    clienteId: `c${linha}`,
    cliente: LINHAS[linha].cliente,
    linhaId: `l${linha}`,
    linha,
    linhaNome: LINHAS[linha].nome,
    turno: '1º',
    sentido: 'ida',
    tipo: 'regular',
    veiculoId: `o${n}`,
    veiculo: String(1000 + (n % 8) + 1),
    motoristaId: `m${n}`,
    motorista: `Motorista ${n}`,
    passageirosEmbarcados: status === 'concluida' ? 30 : null,
    passageirosPrevistos: 36,
    status,
    atrasoMin: 0,
    acimaDaTolerancia: false,
    motivo: null,
    veiculosDosTrechos: [],
    excluida: false,
    ...extra,
  };
}

/** Hoje, no molde da massa: 001 a 009 e 013 concluídas (004 e 007 atrasadas), 010 a 012 e 014 em andamento. */
function deHoje(n: number): ResumoDaViagem {
  const status = n <= 9 || n === 13 ? 'concluida' : n <= 14 ? 'em_andamento' : 'programada';
  const pedraAlta = n <= 25 && ![7, 31, 34, 51, 53].includes(n);
  return viagem(
    HOJE,
    n,
    {
      status,
      veiculo: [31, 34, 51].includes(n) ? '1009' : String(1001 + (n % 8)),
      atrasoMin: n === 4 ? 14 : 0,
      acimaDaTolerancia: n === 4,
      passageirosEmbarcados: status === 'programada' ? null : 30,
      saidaReal: status === 'programada' ? null : viagem(HOJE, n).saidaPrevista,
    },
    pedraAlta ? '101' : '302',
  );
}

const V007: ResumoDaViagem = {
  ...deHoje(7),
  saidaPrevista: '05:10',
  saidaReal: '05:10',
  veiculo: '1007',
  veiculosDosTrechos: ['1009', '1007'],
  motorista: 'Vinícius Lima',
  passageirosEmbarcados: 32,
  passageirosPrevistos: 36,
  atrasoMin: 41,
  acimaDaTolerancia: true,
};
const V053: ResumoDaViagem = {
  ...deHoje(53),
  tipo: 'extra',
  turno: 'ADM',
  veiculo: '1016',
  motorista: 'Paulo Barbosa',
  passageirosPrevistos: 14,
};
const LISTA_HOJE = Array.from({ length: 53 }, (_, i) =>
  i === 6 ? V007 : i === 52 ? V053 : deHoje(i + 1),
);
const TERMINADAS_HOJE = LISTA_HOJE.filter((v) => v.status === 'concluida');

/** D−6 a D−1 como na massa: 52, 52, 52, 36, 28 e 52, com 2 atrasos em 30/09. */
const SEMANA: ResumoDaViagem[] = (
  [
    ['2026-09-30', 52],
    ['2026-10-01', 52],
    ['2026-10-02', 52],
    ['2026-10-03', 36],
    ['2026-10-04', 28],
    ['2026-10-05', 52],
  ] as const
).flatMap(([data, n]) =>
  Array.from({ length: n }, (_, i) => {
    if (data === '2026-09-30' && i === 42) {
      return viagem(data, 43, { atrasoMin: 26, acimaDaTolerancia: true }, '104');
    }
    if (data === '2026-09-30' && i === 24) {
      return viagem(data, 25, { atrasoMin: 25, acimaDaTolerancia: true }, '202');
    }
    return viagem(data, i + 1);
  }),
);

/** O resto de setembro: 104 com mais 2 atrasos (3 no mês, em horas diferentes), 2 outros e 2 não realizadas. */
const SETEMBRO: ResumoDaViagem[] = [
  ...Array.from({ length: 40 }, (_, i) => viagem('2026-09-10', i + 1)),
  viagem('2026-09-09', 1, { atrasoMin: 20, acimaDaTolerancia: true }, '104'),
  viagem('2026-09-24', 32, { atrasoMin: 18, acimaDaTolerancia: true }, '104'),
  viagem('2026-09-15', 2, { atrasoMin: 30, acimaDaTolerancia: true, motivo: 'Trânsito intenso' }),
  viagem('2026-09-16', 3, { atrasoMin: 30, acimaDaTolerancia: true, motivo: 'Trânsito intenso' }),
  viagem(
    '2026-09-08',
    10,
    {
      status: 'nao_realizada',
      saidaReal: null,
      passageirosEmbarcados: null,
      veiculo: null,
      motorista: null,
      motivo: 'Quebra do veículo sem reserva disponível a tempo',
    },
    '501',
  ),
  viagem('2026-09-05', 6, {
    status: 'nao_realizada',
    saidaReal: null,
    passageirosEmbarcados: null,
    motivo: 'Pneu furado na saída da garagem',
  }),
];

const PASSADAS = [...TERMINADAS_HOJE, ...SEMANA, ...SETEMBRO];

/** D+1 a D+7 como na massa (308) e uma de D+10, fora dos 7 dias. */
const MARCADAS: ResumoDaViagem[] = [
  ...(
    [
      ['2026-10-07', 52],
      ['2026-10-08', 52],
      ['2026-10-09', 52],
      ['2026-10-10', 36],
      ['2026-10-11', 28],
      ['2026-10-12', 36],
      ['2026-10-13', 52],
    ] as const
  ).flatMap(([data, n]) =>
    Array.from({ length: n }, (_, i) =>
      viagem(data, i + 1, { status: 'programada' }, i === 0 ? '202' : undefined),
    ),
  ),
  viagem('2026-10-16', 1, { status: 'programada' }),
];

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
const URL_DA_ABA = (aba: string) => `/api/viagens?aba=${aba}&excluidas=true`;

describe('Lista de Viagens fiel ao design 1b (demanda 032a)', () => {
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

  async function carregar(aba: string, lista: ResumoDaViagem[]) {
    http.expectOne(URL_DA_ABA(aba)).flush(lista);
    await atualizar();
  }

  async function clicar(el: Element | null | undefined) {
    (el as HTMLElement).click();
    await atualizar();
  }

  const url = () => TestBed.inject(Router).url;
  const linhas = () => Array.from(tela.querySelectorAll('.linha.clicavel'));
  const numeros = () => linhas().map((l) => texto(l.querySelector('.numero')));
  const linha = (numero: string) =>
    linhas().find((l) => texto(l.querySelector('.numero')) === numero)!;
  const celulas = (l: Element) => Array.from(l.querySelectorAll('[role="cell"]')).map(texto);
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;
  const indicador = (rotulo: string) =>
    Array.from(tela.querySelectorAll('.indicador')).find(
      (i) => texto(i.querySelector('.rotulo-do-indicador')) === rotulo,
    )!;
  const indicadoresNaTela = () =>
    Array.from(tela.querySelectorAll('.indicador')).map((i) => [
      texto(i.querySelector('.rotulo-do-indicador')),
      texto(i.querySelector('.valor-do-indicador')),
      texto(i.querySelector('.apoio-do-indicador')),
    ]);
  const pilulas = () => Array.from(tela.querySelectorAll('.filtro-ativo')).map(texto);
  const rodape = () => texto(tela.querySelector('mv-paginacao'));
  const cabecalho = (rotulo: string) =>
    Array.from(tela.querySelectorAll('[role="columnheader"]')).find((c) =>
      texto(c).startsWith(rotulo),
    )!;

  async function buscar(termo: string) {
    const campo = tela.querySelector<HTMLInputElement>('input[type="search"]')!;
    campo.value = termo;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  afterEach(() => {
    http.verify();
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });

  it('CA-1: abre em Já aconteceram, "Últimos 7 dias", filtros fechados, indicadores, total e rodapé', async () => {
    await abrir('/viagens');
    await carregar('aconteceram', PASSADAS);

    expect(texto(tela.querySelector('.aba.ativa'))).toBe('Já aconteceram');
    expect(texto(tela.querySelector('.atalho.marcado'))).toBe('Últimos 7 dias');
    expect(Array.from(tela.querySelectorAll('.atalho')).map(texto)).toEqual([
      'Hoje',
      'Ontem',
      'Últimos 7 dias',
      'Setembro/2026',
      'Personalizado',
    ]);
    expect(texto(tela.querySelector('.botao-filtros'))).toBe('Filtros ▾');
    expect(tela.querySelector('.chips')).toBeNull();
    expect(indicadoresNaTela()).toEqual([
      ['Viagens realizadas', '282', 'de 282 (100%)'],
      ['Pontualidade', '98,6%', 'pela tolerância de cada contrato'],
      ['Atrasos acima da tolerância', '4', 'na chegada, pela tolerância do contrato'],
      ['Não realizadas', '0', 'entram como falta na medição'],
      ['Extras', '0', 'fora da escala regular'],
    ]);
    expect(indicador('Atrasos acima da tolerância').querySelector('.laranja')).not.toBeNull();
    expect(indicador('Atrasos acima da tolerância').getAttribute('title')).toBe(
      'Clique para filtrar a tabela',
    );
    expect(indicador('Pontualidade').tagName).toBe('DIV');
    expect(texto(tela.querySelector('.titulo-da-tabela h2'))).toBe('Viagens que já aconteceram');
    expect(texto(tela.querySelector('.total'))).toBe('282 viagens · 30/09 a 06/10');
    expect(rodape()).toContain('1–20 de 282');
    expect(rodape()).not.toContain('Mostrando');
    expect(rodape()).toContain('Página 1 de 15');
    expect(celulas(linhas()[0])[1]).toBe('06/10ter');
    expect(tela.querySelector('.achado')).toBeNull();
    // RN-17: sem o "⋯" na linha.
    expect(tela.querySelector('.mais')).toBeNull();
  });

  it('CA-2: "Viagens por dia" com 7 colunas; clicar em "qua 30" mostra só o dia', async () => {
    await abrir('/viagens');
    await carregar('aconteceram', PASSADAS);

    const colunas = Array.from(tela.querySelectorAll('.por-dia .coluna'));
    expect(colunas).toHaveLength(7);
    expect(Array.from(tela.querySelectorAll('.por-dia .rotulo-da-coluna')).map(texto)).toEqual([
      'qua 30',
      'qui 01',
      'sex 02',
      'sáb 03',
      'dom 04',
      'seg 05',
      'ter 06',
    ]);
    expect(colunas[0].getAttribute('title')).toBe(
      'qua 30/09: 52 viagens · 50 no horário · 2 atrasadas · clique para ver o dia',
    );
    expect(tela.querySelector('.por-dia .rotulo-da-coluna')!.classList).toContain('com-falha');
    expect(colunas[4].getAttribute('title')).toBe(
      'dom 04/10: 28 viagens · 28 no horário · clique para ver o dia',
    );
    expect(colunas[6].getAttribute('title')).toBe(
      'ter 06/10: 10 viagens · 8 no horário · 2 atrasadas · clique para ver o dia',
    );
    // Sem a linha de meta e sem "meta 99%" (029).
    expect(texto(tela.querySelector('.graficos'))).not.toContain('meta');

    await clicar(colunas[0]);
    expect(url()).toContain('periodo=personalizado');
    expect(url()).toContain('de=2026-09-30');
    expect(url()).toContain('ate=2026-09-30');
    expect(texto(tela.querySelector('.atalho.marcado'))).toBe('Personalizado');
    const datas = Array.from(tela.querySelectorAll<HTMLInputElement>('.datas input'));
    expect(datas.map((d) => d.value)).toEqual(['2026-09-30', '2026-09-30']);
    expect(texto(tela.querySelector('.datas'))).toBe('até');
    expect(texto(tela.querySelector('.total'))).toBe('52 viagens · qua 30/09');
  });

  it('CA-3: Setembro/2026 com o achado da 104, a pontualidade por cliente e os motivos; "Ver essas viagens →"', async () => {
    await abrir('/viagens');
    await carregar('aconteceram', PASSADAS);
    await clicar(botao('Setembro/2026'));

    expect(url()).toContain('periodo=mes-anterior');
    expect(indicadoresNaTela().map((i) => i[1])).toEqual(['96', '93,8%', '6', '2', '0']);
    expect(texto(tela.querySelector('.total'))).toBe('98 viagens · 01/09 a 30/09');
    const barras = (seletor: string) =>
      Array.from(tela.querySelectorAll(seletor)).map((b) => [
        texto(b.querySelector('.nome-da-barra')),
        texto(b.querySelector('.valor-da-barra')),
      ]);
    expect(barras('.barra-do-cliente')).toEqual([
      ['Atlas Log — Centro de Distribuição', '100%'],
      ['Hospital Vida Plena', '100%'],
      ['Laticínios Vertente', '88,9%'],
      ['Metalúrgica Ferrovale', '94,1%'],
      ['Mineração Pedra Alta', '90,3%'],
    ]);
    expect(
      Array.from(tela.querySelectorAll('.barra-do-cliente .enchimento')).map((e) =>
        e.classList.contains('bom'),
      ),
    ).toEqual([true, true, false, false, false]);
    expect(texto(tela.querySelector('.marcas-do-eixo'))).toMatch(/^\d+%100%$/);
    expect(
      texto(
        tela.querySelector('[aria-label="Por que atrasou ou não aconteceu"] .subtitulo-do-grafico'),
      ),
    ).toBe('8 ocorrências · 6 atrasos e 2 não realizadas');
    expect(barras('.barra-do-motivo')).toEqual([
      ['Sem motivo informado', '4'],
      ['Trânsito intenso', '2'],
      ['Pneu furado na saída da garagem', '1'],
      ['Quebra do veículo sem reserva disponível a tempo', '1'],
    ]);
    expect(texto(tela.querySelector('.achado'))).toBe(
      '3 dos 6 atrasos foram na linha 104Ver essas viagens →',
    );

    await clicar(tela.querySelector('.achado'));
    expect(numeros()).toHaveLength(3);
    expect(pilulas()).toEqual(['Linha: 104×', 'Status: atrasada×']);
    expect(texto(tela.querySelector('.botao-filtros'))).toBe('Filtros 2▾');
    // Com o filtro de Linha, o achado sai.
    expect(tela.querySelector('.achado')).toBeNull();

    // Clicar num cliente filtra o Cliente.
    await clicar(botao('Limpar filtros'));
    await clicar(tela.querySelector('.barra-do-cliente'));
    expect(pilulas()).toEqual(['Cliente: Atlas Log — Centro de Distribuição×']);
  });

  it('CA-4: o indicador "Não realizadas" filtra com o contorno; o triângulo tem o motivo; de novo, volta', async () => {
    await abrir('/viagens?periodo=mes-anterior');
    await carregar('aconteceram', PASSADAS);

    await clicar(indicador('Não realizadas'));
    expect(indicador('Não realizadas').classList).toContain('marcado');
    expect(url()).toContain('status=nao_realizada');
    expect(linhas()).toHaveLength(2);
    expect(linhas().map((l) => texto(l.querySelector('.status-viagem')))).toEqual([
      '×não realizada',
      '×não realizada',
    ]);
    const quebra = linhas().find((l) => texto(l).includes('Hospital Vida Plena'))!;
    expect(quebra.querySelector('.icone-problema')!.getAttribute('title')).toBe(
      'Quebra do veículo sem reserva disponível a tempo',
    );

    await clicar(indicador('Não realizadas'));
    expect(indicador('Não realizadas').classList).not.toContain('marcado');
    expect(texto(tela.querySelector('.total'))).toBe('98 viagens · 01/09 a 30/09');
  });

  it('CA-6: Hoje com os indicadores, 53 traços e a dica da 007; o traço abre a viagem; "Em andamento" filtra', async () => {
    await abrir('/viagens?aba=hoje');
    await carregar('hoje', LISTA_HOJE);

    expect(indicadoresNaTela()).toEqual([
      ['Viagens hoje', '53', 'ter 06/10'],
      ['Concluídas', '10', 'até as 06:40'],
      ['Em andamento', '4', 'agora'],
      ['Programadas', '39', 'até a 01h'],
      ['Atrasadas', '2', 'acima da tolerância'],
    ]);
    const tracos = Array.from(tela.querySelectorAll('.traco'));
    expect(tracos).toHaveLength(53);
    const quantos = (c: string) => tracos.filter((t) => t.classList.contains(c)).length;
    expect([
      quantos('no-horario'),
      quantos('atrasada'),
      quantos('em-andamento'),
      quantos('programada'),
    ]).toEqual([8, 2, 4, 39]);
    const t007 = tracos.find((t) => t.getAttribute('title')!.startsWith('007'))!;
    expect(t007.getAttribute('title')).toBe('007 · 05:10 · linha 302 · Vinícius Lima · atrasada');
    expect(texto(tela.querySelector('.rotulo-agora'))).toBe('agora 06:40');
    expect(Array.from(tela.querySelectorAll('.hora')).map(texto)).toEqual([
      '04h',
      '07h',
      '10h',
      '13h',
      '16h',
      '19h',
      '22h',
      '01h',
    ]);
    expect(tela.querySelector('.periodo')).toBeNull();
    expect(texto(tela.querySelector('.titulo-da-tabela h2'))).toBe('Viagens de hoje');
    expect(texto(tela.querySelector('.total'))).toBe('53 viagens · ter 06/10');
    expect(numeros()[0]).toBe('001');

    await clicar(t007);
    expect(url()).toMatch(/^\/viagens\/v2026-10-06-007\?aba=hoje/);
    http.expectOne('/api/viagens/v2026-10-06-007').flush({
      resumo: V007,
      linhaNome: 'Contagem (Cidade Industrial) → Ferrovale',
      toleranciaAtrasoMin: 10,
      chegadaPrevista: '05:50',
      chegadaReal: '06:31',
      kmPrevisto: 22,
      kmInicial: null,
      kmFinal: null,
      kmRodado: 23,
      observacao: null,
      trechos: [],
      pontos: [],
      exclusao: null,
    });
    http.expectOne('/api/viagens/v2026-10-06-007/historico').flush([]);
    http.expectOne('/api/ocorrencias?viagem=v2026-10-06-007').flush([]);
    await atualizar();
    expect(texto(tela.querySelector('.painel h2'))).toBe('Viagem 007');

    await clicar(indicador('Em andamento'));
    expect(numeros()).toEqual(['010', '011', '012', '014']);
    expect(pilulas()).toEqual(['Status: em andamento×']);
  });

  it('CA-7: as linhas da 007 e da 053 no design', async () => {
    await abrir('/viagens?aba=hoje');
    await carregar('hoje', LISTA_HOJE);

    expect(celulas(linha('007'))).toEqual([
      '007',
      '06/10ter',
      '05:10 → 05:10',
      'Metalúrgica Ferrovale302 · Contagem (Cidade Industrial) → Ferrovale',
      '1º · ida',
      '1009 → 1007',
      'Vinícius Lima',
      '32 / 36',
      '!atrasada',
      '+41 min',
      '',
    ]);
    expect(linha('007').querySelector('.atraso')!.classList).toContain('acima');
    expect(linha('007').querySelector('.icone-problema')!.getAttribute('title')).toBe(
      'Atraso de 41 min',
    );
    await clicar(botao('Próxima ›'));
    await clicar(botao('Próxima ›'));
    const l053 = celulas(linha('053'));
    expect(l053[4]).toBe('ADM · ida · extra');
    expect(l053[5]).toBe('1016');
    expect(l053[6]).toBe('Paulo Barbosa');
    expect(l053[7]).toBe('— / 14');
    expect(l053[8]).toBe('○programada');
    expect(l053[9]).toBe('—');
    expect(linha('053').querySelector('.selo-extra')).toBeNull();
  });

  it('CA-8: com a 053 cancelada, 52 com "1 cancelada", 38 programadas, a pílula riscada e 52 traços', async () => {
    await abrir('/viagens?aba=hoje');
    await carregar(
      'hoje',
      LISTA_HOJE.map((v) => (v.numero === '053' ? { ...v, status: 'cancelada' as const } : v)),
    );

    expect(indicadoresNaTela()[0]).toEqual(['Viagens hoje', '52', 'ter 06/10 · 1 cancelada']);
    expect(indicadoresNaTela()[3][1]).toBe('38');
    expect(tela.querySelectorAll('.traco')).toHaveLength(52);
    await buscar('053');
    const pilula = linha('053').querySelector('.status-viagem')!;
    expect(texto(pilula)).toBe('⊘cancelada');
    expect(pilula.classList).toContain('riscado');
  });

  it('CA-9: Marcadas com "Próximos 7 dias", os indicadores, 14 colunas e a 001 de 07/10 primeiro', async () => {
    await abrir('/viagens?aba=marcadas');
    await carregar('marcadas', MARCADAS);

    expect(texto(tela.querySelector('.atalho.marcado'))).toBe('Próximos 7 dias');
    expect(indicadoresNaTela()).toEqual([
      ['Viagens no período', '308', '07/10 a 13/10'],
      ['Extras marcadas', '0', 'fora da escala regular'],
      ['Sem motorista ou ônibus definido', '0', 'tudo definido'],
    ]);
    const colunas = Array.from(tela.querySelectorAll('.colunas.marcadas .coluna'));
    expect(colunas.map((c) => texto(c.querySelector('.total-da-coluna')))).toEqual([
      '52',
      '52',
      '52',
      '36',
      '28',
      '36',
      '52',
      '0',
      '0',
      '1',
      '0',
      '0',
      '0',
      '0',
    ]);
    expect(colunas.filter((c) => c.classList.contains('fora'))).toHaveLength(7);
    expect(colunas[0].getAttribute('title')).toBe(
      'qua 07/10: 52 regulares, 0 extras · clique para ver o dia',
    );
    expect(texto(tela.querySelector('.rotulos.marcadas .rotulo-da-coluna'))).toBe('qua07');
    const primeira = celulas(linhas()[0]);
    expect(primeira.slice(0, 3)).toEqual(['001', '07/10qua', '04:15 → —']);
    expect(primeira[3]).toContain('202 · ');
    expect(primeira[4]).toBe('1º · ida');
    expect(primeira[8]).toBe('○programada');
    expect(texto(tela.querySelector('.total'))).toBe('308 viagens · 07/10 a 13/10');

    await clicar(colunas[9]);
    expect(texto(tela.querySelector('.total'))).toBe('1 viagem · sex 16/10');
  });

  it('CA-10: a nova sem motorista com "nova" e "Motorista a definir"; o indicador filtra "A definir"', async () => {
    await abrir('/viagens?aba=marcadas');
    const nova = viagem('2026-10-07', 54, {
      status: 'programada',
      nova: true,
      motorista: null,
      motoristaId: null,
    });
    await carregar('marcadas', [...MARCADAS, nova]);

    const sem = indicador('Sem motorista ou ônibus definido');
    expect(texto(sem.querySelector('.valor-do-indicador'))).toBe('1');
    expect(sem.querySelector('.laranja')).not.toBeNull();
    expect(texto(sem.querySelector('.apoio-do-indicador'))).toBe(
      'definir antes de publicar a escala',
    );
    await clicar(sem);
    expect(pilulas()).toEqual(['Motorista: A definir×']);
    expect(numeros()).toEqual(['054']);
    expect(texto(linha('054').querySelector('.selo-nova'))).toBe('nova');
    expect(texto(linha('054').querySelector('.selo-a-definir'))).toBe('Motorista a definir');
  });

  it('CA-11: "Filtros" abre os 8 chips e o interruptor; Cliente e "Só com problema" viram pílulas; "Limpar filtros"', async () => {
    await abrir('/viagens?aba=hoje');
    await carregar('hoje', LISTA_HOJE);

    await clicar(tela.querySelector('.botao-filtros'));
    expect(tela.querySelector('.botao-filtros')!.classList).toContain('aberto');
    expect(texto(tela.querySelector('.botao-filtros'))).toBe('Filtros ▴');
    expect(Array.from(tela.querySelectorAll('mv-chip-de-filtro')).map(texto)).toEqual([
      'Cliente ▾',
      'Linha ▾',
      'Turno ▾',
      'Sentido ▾',
      'Tipo ▾',
      'Status ▾',
      'Motorista ▾',
      'Ônibus ▾',
    ]);
    expect(texto(tela.querySelector('[role="switch"]'))).toBe('Só com problema');

    await clicar(tela.querySelector('mv-chip-de-filtro .chip'));
    const menu = document.querySelector('.cdk-overlay-container .menu')!;
    expect(menu.querySelector<HTMLInputElement>('input[type="search"]')!.placeholder).toBe(
      'Buscar cliente',
    );
    expect(Array.from(menu.querySelectorAll('.opcao')).map(texto)).toEqual([
      'Metalúrgica Ferrovale29',
      'Mineração Pedra Alta24',
    ]);
    const pedraAlta = Array.from(menu.querySelectorAll('.opcao')).find((o) =>
      texto(o).startsWith('Mineração Pedra Alta'),
    )!;
    await clicar(pedraAlta.querySelector('input'));
    await clicar(tela.querySelector('[role="switch"]'));

    expect(pilulas()).toEqual(['Cliente: Mineração Pedra Alta×', 'Só com problema×']);
    expect(texto(tela.querySelector('.botao-filtros'))).toBe('Filtros 2▴');
    expect(numeros()).toEqual(['004']);

    await clicar(tela.querySelector('.botao-filtros'));
    expect(tela.querySelector('.chips')).toBeNull();
    expect(pilulas()).toHaveLength(2);
    await clicar(botao('Limpar filtros'));
    expect(texto(tela.querySelector('.total'))).toBe('53 viagens · ter 06/10');
    expect(texto(tela.querySelector('.botao-filtros'))).toBe('Filtros ▾');
  });

  it('CA-12: a busca "1009" traz 031, 034 e 051 com a pílula; "9999" mostra o vazio com "Limpar filtros"', async () => {
    await abrir('/viagens?aba=hoje');
    await carregar('hoje', LISTA_HOJE);

    await buscar('1009');
    expect(numeros()).toEqual(['031', '034', '051']);
    expect(pilulas()).toEqual(['Busca: “1009”×']);
    await buscar('9999');
    expect(texto(tela.querySelector('.sem-resultado p'))).toBe('Nenhuma viagem com esses filtros');
    expect(tela.querySelector('.sem-resultado .botao-grafite')).not.toBeNull();
    expect(rodape()).toContain('0 viagens');
    await clicar(tela.querySelector('.sem-resultado .botao-grafite'));
    expect(texto(tela.querySelector('.total'))).toBe('53 viagens · ter 06/10');
  });

  it('CA-13: o link do Início e os filtros no endereço; o "status=concluida" antigo vale como no horário e atrasada', async () => {
    await abrir('/viagens?aba=hoje&problema=atraso');
    await carregar('hoje', LISTA_HOJE);
    expect(numeros()).toEqual(['004', '007']);
    expect(pilulas()).toEqual(['Atraso acima da tolerância×']);

    await harness.navigateByUrl('/viagens?aba=hoje&turno=ADM&sentido=volta');
    await atualizar();
    await clicar(tela.querySelector('.botao-filtros'));
    const chips = Array.from(tela.querySelectorAll('mv-chip-de-filtro .chip'));
    expect(chips.filter((c) => c.classList.contains('com-selecao')).map(texto)).toEqual([
      'Turno 1▾',
      'Sentido 1▾',
    ]);
    expect(pilulas()).toEqual(['Turno: ADM×', 'Sentido: volta×']);

    await harness.navigateByUrl('/viagens?aba=hoje&status=concluida');
    await atualizar();
    expect(pilulas()).toEqual(['Status: no horário×', 'Status: atrasada×']);
    expect(numeros()).toHaveLength(10);
  });

  it('CA-14: a excluída só aparece com "Status: excluída", riscada; sem o filtro, não conta', async () => {
    await abrir('/viagens');
    const excluida = { ...viagem('2026-10-05', 3), excluida: true };
    await carregar('aconteceram', [...PASSADAS.filter((v) => v.id !== excluida.id), excluida]);

    expect(indicadoresNaTela()[0][1]).toBe('281');
    expect(texto(tela.querySelector('.total'))).toBe('281 viagens · 30/09 a 06/10');
    await buscar('003');
    expect(tela.querySelector('.status-viagem.excluida')).toBeNull();

    await harness.navigateByUrl('/viagens?status=excluida&q=003');
    await atualizar();
    expect(numeros()).toEqual(['003']);
    const pilula = linha('003').querySelector('.status-viagem')!;
    expect(texto(pilula)).toBe('–excluída');
    expect(pilula.classList).toContain('riscado');
    expect(indicadoresNaTela()[0][1]).toBe('0');
  });

  it('CA-15: "Atraso" ordena do maior (007, 004) com "↓"; de novo inverte com "↑"', async () => {
    await abrir('/viagens?aba=hoje');
    await carregar('hoje', LISTA_HOJE);

    expect(texto(cabecalho('Saída prevista'))).toBe('Saída prevista → real↑');
    expect(texto(cabecalho('Atraso'))).toBe('Atraso↕');
    await clicar(cabecalho('Atraso').querySelector('button'));
    expect(numeros().slice(0, 2)).toEqual(['007', '004']);
    expect(texto(cabecalho('Atraso'))).toBe('Atraso↓');
    expect(cabecalho('Atraso').getAttribute('aria-sort')).toBe('descending');

    await clicar(cabecalho('Atraso').querySelector('button'));
    expect(texto(cabecalho('Atraso'))).toBe('Atraso↑');
    await clicar(botao('Próxima ›'));
    await clicar(botao('Próxima ›'));
    expect(numeros().slice(-2)).toEqual(['004', '007']);
    // Passageiros também começa do maior; as outras, do menor.
    await clicar(cabecalho('Nº').querySelector('button'));
    expect(numeros()[0]).toBe('001');
  });

  it('CA-16: o tráfego vê "Nova viagem"; o administrativo vê a lista inteira sem ela; a manutenção, "sem permissão"', async () => {
    await abrir('/viagens?aba=hoje', 'trafego');
    await carregar('hoje', LISTA_HOJE);
    expect(botao('Nova viagem')).toBeDefined();
    TestBed.resetTestingModule();

    await abrir('/viagens?aba=hoje', 'administrativo');
    await carregar('hoje', LISTA_HOJE);
    expect(botao('Nova viagem')).toBeUndefined();
    expect(tela.querySelectorAll('.indicador')).toHaveLength(5);
    expect(tela.querySelector('.traco')).not.toBeNull();
    expect(tela.querySelector('.botao-filtros')).not.toBeNull();
    http.verify();
    TestBed.resetTestingModule();

    await abrir('/viagens', 'manutencao');
    await atualizar();
    expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
    http.expectNone(URL_DA_ABA('aconteceram'));
  });

  it('CA-18: esqueleto, erro com "Tentar de novo" e a aba vazia com os indicadores em 0 e "—"', async () => {
    await abrir('/viagens');
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(tela.querySelector('.indicador')).toBeNull();
    http.expectOne(URL_DA_ABA('aconteceram')).flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toBe(
      'Não foi possível carregar as viagens. Verifique sua conexão e tente de novo. Tentar de novo',
    );
    expect(tela.querySelector('.indicador')).toBeNull();
    await clicar(botao('Tentar de novo'));
    await carregar('aconteceram', []);
    expect(texto(tela.querySelector('.sem-resultado'))).toBe('Nenhuma viagem registrada.');
    expect(indicadoresNaTela().map((i) => i[1])).toEqual(['0', '—', '0', '0', '0']);
    expect(rodape()).toContain('0 viagens');
  });

  it('RN-4: trocar de aba volta o período e a ordem e limpa o Status; a busca e o Cliente continuam', async () => {
    await abrir('/viagens?periodo=ontem&status=atrasada&cliente=Metal%C3%BArgica%20Ferrovale&q=0');
    await carregar('aconteceram', PASSADAS);
    await clicar(botao('Marcadas'));
    await carregar('marcadas', MARCADAS);

    expect(url()).not.toContain('status=');
    expect(url()).not.toContain('periodo=');
    expect(url()).toContain('q=0');
    expect(url()).toContain('cliente=');
    expect(texto(tela.querySelector('.atalho.marcado'))).toBe('Próximos 7 dias');
    expect(cabecalho('Data').getAttribute('aria-sort')).toBe('ascending');
  });

  it('RN-19 e RN-21: a viagem destacada leva à página dela, em verde-claro, até trocar de página', async () => {
    await abrir('/viagens?aba=hoje');
    await carregar('hoje', LISTA_HOJE);
    TestBed.inject(AcoesDasViagens).destaque.set('v2026-10-06-045');
    await atualizar();

    expect(rodape()).toContain('41–53 de 53');
    expect(rodape()).toContain('Página 3 de 3');
    expect(linha('045').classList).toContain('destacada');
    expect(botao('Próxima ›').disabled).toBe(true);
    await clicar(botao('‹ Anterior'));
    expect(rodape()).toContain('21–40 de 53');
    expect(tela.querySelector('.destacada')).toBeNull();
  });
});
