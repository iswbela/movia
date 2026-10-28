import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { ListaDeOcorrencias } from './lista-de-ocorrencias';
import { Ocorrencia, ResumoDaOcorrencia, textoDoQuando } from './ocorrencia';
import { PainelDaOcorrencia } from './painel-da-ocorrencia';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

function oc(
  n: number,
  data: string,
  hora: string,
  tipo: ResumoDaOcorrencia['tipo'],
  gravidade: ResumoDaOcorrencia['gravidade'],
  status: ResumoDaOcorrencia['status'],
  veiculo: string,
  viagem: { numero: string; linha: string } | null,
): ResumoDaOcorrencia {
  return {
    id: `oc${n}`,
    numero: `OC-040${n}`,
    data,
    hora,
    tipo,
    gravidade,
    status,
    veiculoId: `o${veiculo}`,
    veiculo,
    linha: viagem?.linha ?? null,
    viagemId: viagem ? `v${viagem.numero}` : null,
    viagem: viagem?.numero ?? null,
    responsavel: 'Júlio Ramos (tráfego)',
  };
}

/** As 6 da massa, da mais recente para a mais antiga, como a API devolve. */
const MASSA: ResumoDaOcorrencia[] = [
  oc(6, '2026-10-06', '06:04', 'atraso', 'media', 'aberta', '1002', {
    numero: '004',
    linha: '101',
  }),
  oc(5, '2026-10-06', '05:28', 'quebra', 'alta', 'em_tratamento', '1009', {
    numero: '007',
    linha: '302',
  }),
  oc(4, '2026-10-06', '04:31', 'passageiro', 'baixa', 'aberta', '1013', {
    numero: '002',
    linha: '102',
  }),
  oc(3, '2026-10-05', '22:41', 'objeto_esquecido', 'baixa', 'resolvida', '1003', null),
  oc(2, '2026-10-03', '14:12', 'avaria', 'media', 'resolvida', '1006', null),
  oc(1, '2026-10-01', '06:18', 'atraso', 'media', 'resolvida', '1001', null),
];

const DETALHE_0405: Ocorrencia = {
  resumo: MASSA[1],
  descricao:
    'Pane elétrica: ônibus 1009 não ligou após a parada no ponto 2 (Av. Babita Camargos, 800). 21 passageiros já embarcados esperaram o reserva 1007; os demais foram buscados nos pontos 3 e 4. Guincho acionado.',
  viagemDescricao: '007 · linha 302 · 1º ida',
  motoristaId: 'm19',
  motorista: 'Vinícius Lima',
  os: 'OS-0241',
  registradaPor: 'motorista (app)',
  historico: [
    {
      data: '2026-10-06',
      hora: '05:29',
      quem: 'motorista (app)',
      oQue: 'Ocorrência de quebra registrada (um toque)',
    },
    {
      data: '2026-10-06',
      hora: '05:33',
      quem: 'Júlio Ramos',
      oQue: 'Reserva 1007 enviado da garagem',
    },
    { data: '2026-10-06', hora: '05:40', quem: 'Edson Pires', oQue: 'OS-0241 aberta' },
    {
      data: '2026-10-06',
      hora: '06:05',
      quem: 'motorista (app)',
      oQue: 'Passageiros transferidos para o 1007',
    },
  ],
};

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

describe('Textos das ocorrências (demanda 023)', () => {
  it('quando em dd/mm/aaaa HH:MM', () => {
    expect(textoDoQuando(MASSA[1])).toBe('06/10/2026 05:28');
  });
});

describe('Ocorrências (demanda 023)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil = 'diretor') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useValue: { agora: () => new Date('2026-10-06T09:40:00Z') } },
        provideRouter([
          {
            path: 'ocorrencias',
            component: ListaDeOcorrencias,
            children: [{ path: ':id', component: PainelDaOcorrencia }],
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
  const url = () => decodeURIComponent(TestBed.inject(Router).url);
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;

  async function irPara(endereco: string) {
    await harness.navigateByUrl(endereco);
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-1: 6 linhas da OC-0406 à OC-0401, o contador e a OC-0405 com os dados da massa', async () => {
    await abrir('/ocorrencias');
    http.expectOne('/api/ocorrencias').flush(MASSA);
    await atualizar();

    expect(numeros()).toEqual(['OC-0406', 'OC-0405', 'OC-0404', 'OC-0403', 'OC-0402', 'OC-0401']);
    expect(texto(tela.querySelector('.total'))).toBe('6 ocorrências · 3 abertas');
    expect(Array.from(tela.querySelectorAll('thead th')).map(texto)).toEqual([
      'Nº↕',
      'Quando↕',
      'Tipo↕',
      'Gravidade↕',
      'Ônibus↕',
      'Linha↕',
      'Viagem↕',
      'Status↕',
      'Responsável↕',
    ]);
    expect(Array.from(linhas()[1].querySelectorAll('td')).map(texto)).toEqual([
      'OC-0405',
      '06/10/2026 05:28',
      'Quebra',
      '▲Alta',
      '1009',
      '302',
      '007',
      '▸Em tratamento',
      'Júlio Ramos (tráfego)',
    ]);
    expect(Array.from(linhas()[3].querySelectorAll('td')).map(texto).slice(5, 7)).toEqual([
      '—',
      '—',
    ]);
  });

  it('CA-2: Tipo Atraso; Ônibus 1009 com chip; Linha 302 + Resolvida sem resultado; filtros no endereço', async () => {
    await abrir('/ocorrencias?tipo=atraso');
    http.expectOne('/api/ocorrencias').flush(MASSA);
    await atualizar();
    expect(numeros()).toEqual(['OC-0406', 'OC-0401']);
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Tipo: Atraso×');

    await irPara('/ocorrencias?onibus=1009');
    expect(numeros()).toEqual(['OC-0405']);
    expect(Array.from(tela.querySelectorAll('.filtro-ativo')).map(texto)).toEqual([
      'Ônibus: 1009×',
    ]);
    expect(texto(tela.querySelector('.total'))).toBe('1 ocorrência de 6 · 1 aberta');

    await irPara('/ocorrencias?linha=302&status=resolvida');
    expect(linhas()).toHaveLength(0);
    expect(texto(tela.querySelector('.sem-resultado p'))).toBe(
      'Nenhuma ocorrência com esses filtros',
    );
    expect(url()).toContain('linha=302');
    expect(url()).toContain('status=resolvida');

    botao('Limpar filtros').click();
    await atualizar();
    expect(url()).toBe('/ocorrencias');
    expect(linhas()).toHaveLength(6);
  });

  it('CA-2/CA-7: o link do Início (aberta e em tratamento) mostra OC-0406, OC-0405 e OC-0404', async () => {
    await abrir('/ocorrencias?status=aberta,em_tratamento');
    http.expectOne('/api/ocorrencias').flush(MASSA);
    await atualizar();
    expect(numeros()).toEqual(['OC-0406', 'OC-0405', 'OC-0404']);
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Status: Aberta, Em tratamento×');
  });

  it('CA-3: o painel da OC-0405 com descrição, ônibus, viagem com link, motorista, OS e o histórico em ordem', async () => {
    await abrir('/ocorrencias/oc5?tipo=quebra');
    http.expectOne('/api/ocorrencias').flush(MASSA);
    http.expectOne('/api/ocorrencias/oc5').flush(DETALHE_0405);
    await atualizar();

    const painel = tela.querySelector('.painel')!;
    expect(texto(painel.querySelector('h2'))).toBe('Quebra');
    expect(texto(painel.querySelector('.codigo'))).toBe('OC-0405 · 06/10/2026 05:28');
    expect(Array.from(painel.querySelectorAll('.selos > *')).map(texto)).toEqual([
      '▲Gravidade Alta',
      '▸Em tratamento',
    ]);
    expect(texto(painel.querySelector('.descricao'))).toBe(DETALHE_0405.descricao);
    expect(painel.querySelector('a[href="/onibus/o1009"]')).not.toBeNull();
    expect(texto(painel.querySelector('a[href="/viagens/v007"]'))).toBe('007 · linha 302 · 1º ida');
    expect(texto(painel.querySelector('a[href="/motoristas/m19"]'))).toBe(
      'Vinícius Lima',
    );
    expect(texto(painel)).toContain('OS-0241');
    expect(texto(painel)).toContain('motorista (app)');
    const historico = Array.from(painel.querySelectorAll('.historico li')).map(texto);
    expect(historico).toHaveLength(4);
    expect(historico[0]).toContain('06/10/2026 05:29 · motorista (app)');
    expect(historico[0]).toContain('Ocorrência de quebra registrada (um toque)');
    expect(historico[3]).toContain('Passageiros transferidos para o 1007');

    (painel.querySelector('.fechar') as HTMLElement).click();
    await atualizar();
    expect(url()).toBe('/ocorrencias?tipo=quebra');
  });

  it('polimento: busca livre por nº, tipo, ônibus, linha, viagem ou responsável, no endereço', async () => {
    await abrir('/ocorrencias');
    http.expectOne('/api/ocorrencias').flush(MASSA);
    await atualizar();

    const campo = tela.querySelector<HTMLInputElement>('input[type="search"]')!;
    const buscar = async (termo: string) => {
      campo.value = termo;
      campo.dispatchEvent(new Event('input'));
      await atualizar();
    };
    await buscar('objeto');
    expect(numeros()).toEqual(['OC-0403']);
    expect(url()).toContain('q=objeto');
    expect(texto(tela.querySelector('.total'))).toBe('1 ocorrência de 6 · 0 abertas');
    await buscar('1009');
    expect(numeros()).toEqual(['OC-0405']);
    await buscar('302');
    expect(numeros()).toEqual(['OC-0405']);
    await buscar('oc-0401');
    expect(numeros()).toEqual(['OC-0401']);
    await buscar('nada disso');
    expect(texto(tela.querySelector('.sem-resultado p'))).toBe(
      'Nenhuma ocorrência com esses filtros',
    );
    botao('Limpar filtros').click();
    await atualizar();
    expect(url()).toBe('/ocorrencias');
    expect(linhas()).toHaveLength(6);
  });

  it('polimento: filtro de período com atalhos (Hoje, Ontem, Últimos 7 dias, mês anterior, Personalizado)', async () => {
    await abrir('/ocorrencias');
    http
      .expectOne('/api/ocorrencias')
      .flush([
        ...MASSA,
        oc(0, '2026-09-20', '10:00', 'avaria', 'baixa', 'resolvida', '1005', null),
      ]);
    await atualizar();
    expect(linhas()).toHaveLength(7);
    expect(Array.from(tela.querySelectorAll('mv-periodo .atalho')).map(texto)).toEqual([
      'Hoje',
      'Ontem',
      'Últimos 7 dias',
      'Setembro/2026',
      'Personalizado',
    ]);

    botao('Hoje').click();
    await atualizar();
    expect(url()).toContain('periodo=hoje');
    expect(numeros()).toEqual(['OC-0406', 'OC-0405', 'OC-0404']);
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('Período: Hoje×');

    botao('Ontem').click();
    await atualizar();
    expect(numeros()).toEqual(['OC-0403']);

    botao('Últimos 7 dias').click();
    await atualizar();
    expect(numeros()).toHaveLength(6);

    botao('Setembro/2026').click();
    await atualizar();
    expect(numeros()).toEqual(['OC-0400']);

    botao('Personalizado').click();
    await atualizar();
    const de = tela.querySelector<HTMLInputElement>('input[type="date"]')!;
    de.value = '2026-10-03';
    de.dispatchEvent(new Event('change'));
    await atualizar();
    expect(url()).toContain('de=2026-10-03');
    expect(numeros()).toEqual(['OC-0406', 'OC-0405', 'OC-0404', 'OC-0403', 'OC-0402']);
    expect(texto(tela.querySelector('.filtro-ativo'))).toBe('De: 03/10/2026×');

    (tela.querySelector('.filtro-ativo') as HTMLElement).click();
    await atualizar();
    expect(linhas()).toHaveLength(7);
  });

  it('polimento: seta de ordenação nas colunas; gravidade pelo peso', async () => {
    await abrir('/ocorrencias');
    http.expectOne('/api/ocorrencias').flush(MASSA);
    await atualizar();

    const cabecalho = (rotulo: string) =>
      Array.from(tela.querySelectorAll('thead th')).find((th) => texto(th).startsWith(rotulo))!;
    expect(cabecalho('Gravidade').getAttribute('aria-sort')).toBe('none');
    (cabecalho('Gravidade').querySelector('button') as HTMLElement).click();
    await atualizar();
    expect(cabecalho('Gravidade').getAttribute('aria-sort')).toBe('ascending');
    expect(texto(cabecalho('Gravidade'))).toBe('Gravidade↑');
    expect(numeros()).toEqual(['OC-0403', 'OC-0404', 'OC-0401', 'OC-0402', 'OC-0406', 'OC-0405']);

    (cabecalho('Gravidade').querySelector('button') as HTMLElement).click();
    await atualizar();
    expect(numeros()[0]).toBe('OC-0405');

    (cabecalho('Quando').querySelector('button') as HTMLElement).click();
    await atualizar();
    expect(numeros()).toEqual(['OC-0401', 'OC-0402', 'OC-0403', 'OC-0404', 'OC-0405', 'OC-0406']);
    expect(tela.querySelector('tbody [aria-haspopup]')).toBeNull();
  });

  it('polimento: com o painel aberto, mudar um filtro não fecha o painel', async () => {
    await abrir('/ocorrencias/oc5');
    http.expectOne('/api/ocorrencias').flush(MASSA);
    http.expectOne('/api/ocorrencias/oc5').flush(DETALHE_0405);
    await atualizar();

    botao('Hoje').click();
    await atualizar();
    expect(url()).toBe('/ocorrencias/oc5?periodo=hoje');
    expect(texto(tela.querySelector('.painel h2'))).toBe('Quebra');
    expect(linhas()).toHaveLength(3);

    botao('Limpar filtros').click();
    await atualizar();
    expect(url()).toBe('/ocorrencias/oc5');
    expect(tela.querySelector('.painel')).not.toBeNull();
  });

  it('CA-5: para a manutenção, a viagem sem link e sem o motorista', async () => {
    await abrir('/ocorrencias/oc5', 'manutencao');
    http.expectOne('/api/ocorrencias').flush([{ ...MASSA[1], viagemId: null }, MASSA[4]]);
    http.expectOne('/api/ocorrencias/oc5').flush({
      ...DETALHE_0405,
      resumo: { ...MASSA[1], viagemId: null },
      motoristaId: null,
      motorista: null,
    });
    await atualizar();
    const painel = tela.querySelector('.painel')!;
    expect(texto(painel.querySelector('.viagem'))).toBe('007 · linha 302 · 1º ida');
    expect(painel.querySelector('a[href^="/viagens"]')).toBeNull();
    expect(texto(painel.querySelector('.motorista'))).toBe('—');
    expect(texto(painel)).not.toContain('Vinícius');
  });

  it('CA-5: cliente vê "Acesso não autorizado" e a lista não é pedida', async () => {
    await abrir('/ocorrencias', 'cliente');
    await atualizar();
    expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
    http.expectNone('/api/ocorrencias');
  });

  it('CA-8: esqueleto enquanto carrega; erro com "Tentar de novo"; empresa sem ocorrências', async () => {
    await abrir('/ocorrencias');
    await atualizar();
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    http.expectOne('/api/ocorrencias').flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar as ocorrências.',
    );
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne('/api/ocorrencias').flush([]);
    await atualizar();
    expect(texto(tela.querySelector('.sem-resultado'))).toBe('Nenhuma ocorrência registrada.');
  });
});
