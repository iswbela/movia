import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';
import { Inicio } from './inicio';
import { Bloco, Cartao, PainelDoInicio, Severidade, linhaDaData, saudacao } from './inicio-api';

const emBreve = (chave: string, titulo: string | null = null): Bloco => ({
  chave,
  titulo,
  emBreve: true,
  principal: null,
  detalhes: [],
  lista: [],
});

const cartao = (
  chave: string,
  ordem: number,
  titulo: string,
  blocos: Bloco[],
  separado = false,
): Cartao => ({
  chave,
  ordem,
  titulo,
  separado,
  blocos,
  itens: [],
});

/** A resposta do diretor da IML às 06:40 de 06/10/2026 (CA-1). */
function painelDoDiretor(): PainelDoInicio {
  return {
    empresa: { codigo: 'IML', nome: 'Irmãos Lessa' },
    atualizadoEm: '2026-10-06T09:40:00Z',
    cartoes: [
      {
        ...cartao('precisa-de-voce', 0, 'Precisa de você agora', []),
        itens: [
          {
            rotulo: 'Bloqueante · documento',
            texto: 'Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.',
            severidade: 'BLOQUEANTE',
            acao: 'Ver documentos',
            rota: '/cadastros/onibus/o1011?aba=documentos',
          },
          {
            rotulo: 'Bloqueante · documento',
            texto: 'Rogério Campos não pode dirigir: exame toxicológico venceu em 05/10/2026.',
            severidade: 'BLOQUEANTE',
            acao: 'Ver documentos',
            rota: '/cadastros/motoristas/m1009?aba=documentos',
          },
        ],
      },
      cartao('viagens-de-hoje', 1, 'Viagens de hoje', [emBreve('viagens')]),
      cartao('em-viagem-agora', 2, 'Em viagem agora', [emBreve('em-viagem')]),
      cartao(
        'frota-e-motoristas',
        3,
        'Frota e motoristas',
        [
          {
            chave: 'frota',
            titulo: 'Frota',
            emBreve: false,
            principal: {
              valor: 17,
              rotulo: 'de 18 aptos',
              severidade: 'NEUTRO',
              link: '/cadastros/onibus',
            },
            detalhes: [
              {
                valor: 1,
                rotulo: 'parado por documento',
                severidade: 'BLOQUEANTE',
                link: '/cadastros/onibus?situacao=parado',
              },
            ],
            lista: [],
          },
          {
            chave: 'motoristas',
            titulo: 'Motoristas',
            emBreve: false,
            principal: { valor: 31, rotulo: 'motoristas', severidade: 'NEUTRO', link: null },
            detalhes: [
              {
                valor: 30,
                rotulo: 'podem dirigir',
                severidade: 'POSITIVO',
                link: '/cadastros/motoristas?situacao=pode',
              },
              {
                valor: 1,
                rotulo: 'não pode dirigir',
                severidade: 'BLOQUEANTE',
                link: '/cadastros/motoristas?situacao=nao-pode',
              },
            ],
            lista: [],
          },
        ],
        true,
      ),
      cartao('alertas-e-ocorrencias', 4, 'Alertas e ocorrências', [
        {
          chave: 'alertas',
          titulo: 'Alertas',
          emBreve: false,
          principal: null,
          detalhes: [
            { valor: 2, rotulo: 'vencidos', severidade: 'BLOQUEANTE', link: null },
            { valor: 2, rotulo: 'críticos', severidade: 'CRITICO', link: null },
            { valor: 3, rotulo: 'atenção', severidade: 'ATENCAO', link: null },
          ],
          lista: [
            {
              texto: 'Licença de fretamento — ônibus 1011',
              complemento: 'vencido há 6 dias',
              severidade: 'BLOQUEANTE',
            },
            {
              texto: 'Exame toxicológico — Rogério Campos',
              complemento: 'vencido há 1 dia',
              severidade: 'BLOQUEANTE',
            },
            {
              texto: 'Seguro APP/RC — ônibus 1003',
              complemento: 'vence em 9 dias',
              severidade: 'CRITICO',
            },
          ],
        },
        emBreve('avisos', 'Avisos'),
        emBreve('ocorrencias', 'Ocorrências abertas'),
      ]),
      cartao('mes-anterior', 5, 'Setembro', [emBreve('medicoes')]),
      cartao('proximos-30-dias', 6, 'Próximos 30 dias', [emBreve('contas')]),
    ],
  };
}

describe('Início (demanda 019a)', () => {
  let fixture: ComponentFixture<Inicio>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar() {
    await TestBed.configureTestingModule({
      imports: [Inicio],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Sr. Lessa' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true },
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(Inicio);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  async function responder(painel: PainelDoInicio) {
    http.expectOne('/api/inicio').flush(painel);
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const cartaoDe = (chave: string) => tela.querySelector(`.cartao[data-chave="${chave}"]`);
  const chips = (chave: string) =>
    Array.from(cartaoDe(chave)?.querySelectorAll('.chip') ?? []).map((c) => limpo(c));

  afterEach(() => http.verify());

  it('025 CA-6: "Em viagem agora" com 4 em viagem, as linhas, o mini mapa e a legenda', async () => {
    await montar();
    const painel = painelDoDiretor();
    const marcador = (rotulo: string, latitude: number, longitude: number, percentual: number) => ({
      rotulo,
      latitude,
      longitude,
      percentual,
    });
    painel.cartoes[2] = cartao('em-viagem-agora', 2, 'Em viagem agora', [
      {
        chave: 'em-viagem',
        titulo: null,
        emBreve: false,
        principal: { valor: 4, rotulo: 'em viagem', severidade: 'INFORMATIVO', link: '/mapa' },
        detalhes: [],
        lista: [
          {
            texto: 'Linha 101 · 1001',
            complemento: '43% · chega 07:23',
            severidade: 'INFORMATIVO',
          },
          {
            texto: 'Linha 102 · 1002',
            complemento: '52% · chega 07:11',
            severidade: 'INFORMATIVO',
          },
          {
            texto: 'Linha 103 · 1003',
            complemento: '78% · chega 06:50',
            severidade: 'INFORMATIVO',
          },
          {
            texto: 'Linha 501 · 1017',
            complemento: '69% · chega 06:51',
            severidade: 'INFORMATIVO',
          },
        ],
        mapa: {
          legenda: 'posição estimada às 06:40',
          marcadores: [
            marcador('1001', -20.126, -43.9, 43),
            marcador('1002', -20.05, -44.0, 52),
            marcador('1003', -20.0, -43.87, 78),
            marcador('1017', -19.95, -44.1, 69),
          ],
        },
      },
    ]);
    await responder(painel);

    const emViagem = cartaoDe('em-viagem-agora')!;
    expect(limpo(emViagem)).not.toContain('Em breve');
    expect(limpo(emViagem.querySelector('.principal'))).toBe('4 em viagem');
    expect(emViagem.querySelector('a.principal')!.getAttribute('href')).toBe('/mapa');
    expect(Array.from(emViagem.querySelectorAll('.lista li')).map(limpo)).toEqual([
      'Linha 101 · 1001 43% · chega 07:23',
      'Linha 102 · 1002 52% · chega 07:11',
      'Linha 103 · 1003 78% · chega 06:50',
      'Linha 501 · 1017 69% · chega 06:51',
    ]);
    expect(limpo(emViagem.querySelector('mv-mini-mapa .legenda'))).toBe(
      'posição estimada às 06:40',
    );
    expect(Array.from(emViagem.querySelectorAll('mv-mini-mapa .prefixo')).map(limpo)).toEqual([
      '1001',
      '1002',
      '1003',
      '1017',
    ]);
    expect(emViagem.querySelector('mv-mini-mapa a.caixa')!.getAttribute('href')).toBe('/mapa');
  });

  it('025 CA-6: na Expresso Vale Sereno, "0 em viagem" e nenhum veículo', async () => {
    await montar();
    const painel = painelDoDiretor();
    painel.cartoes[2] = cartao('em-viagem-agora', 2, 'Em viagem agora', [
      {
        chave: 'em-viagem',
        titulo: null,
        emBreve: false,
        principal: { valor: 0, rotulo: 'em viagem', severidade: 'INFORMATIVO', link: '/mapa' },
        detalhes: [],
        lista: [],
        mapa: { legenda: 'posição estimada às 06:40', marcadores: [] },
      },
    ]);
    await responder(painel);

    const emViagem = cartaoDe('em-viagem-agora')!;
    expect(limpo(emViagem.querySelector('.principal'))).toBe('0 em viagem');
    expect(emViagem.querySelectorAll('.lista li')).toHaveLength(0);
    expect(emViagem.querySelectorAll('mv-mini-mapa .prefixo')).toHaveLength(0);
  });

  it('018a CA-7: "Viagens de hoje" com os números, os links e a linha do tempo', async () => {
    await montar();
    const painel = painelDoDiretor();
    const n = (valor: number, rotulo: string, severidade: Severidade, link: string) => ({
      valor,
      rotulo,
      severidade,
      link,
    });
    painel.cartoes[1] = cartao('viagens-de-hoje', 1, 'Viagens de hoje', [
      {
        chave: 'viagens',
        titulo: null,
        emBreve: false,
        principal: n(53, 'viagens', 'NEUTRO', '/viagens?aba=hoje'),
        detalhes: [
          n(10, 'concluídas', 'POSITIVO', '/viagens?aba=hoje&status=concluida'),
          n(4, 'em andamento', 'INFORMATIVO', '/viagens?aba=hoje&status=em_andamento'),
          n(39, 'programadas', 'NEUTRO', '/viagens?aba=hoje&status=programada'),
          n(2, 'atrasadas acima da tolerância', 'BLOQUEANTE', '/viagens?aba=hoje&problema=atraso'),
        ],
        lista: [],
        linhaDoTempo: [
          { hora: '04:45', severidade: 'BLOQUEANTE', texto: '004' },
          { hora: '06:05', severidade: 'INFORMATIVO', texto: '010' },
        ],
      },
    ]);
    await responder(painel);

    const viagens = cartaoDe('viagens-de-hoje')!;
    expect(limpo(viagens.querySelector('.principal'))).toBe('53 viagens');
    expect(chips('viagens-de-hoje')).toEqual([
      '10 concluídas',
      '4 em andamento',
      '39 programadas',
      '2 atrasadas acima da tolerância',
    ]);
    const atrasadas = Array.from(viagens.querySelectorAll('a.chip')).find((a) =>
      limpo(a).startsWith('2 atrasadas'),
    )!;
    expect(atrasadas.getAttribute('href')).toBe('/viagens?aba=hoje&problema=atraso');
    expect(atrasadas.classList).toContain('sev-BLOQUEANTE');
    expect(viagens.querySelectorAll('mv-linha-do-tempo .barra')).toHaveLength(2);
    expect(limpo(viagens.querySelector('.rotulo-agora'))).toBe('agora · 06:40');
  });

  it('026 CA-6: cartão "Setembro" com o valor em reais, a pontualidade e as faturadas, com os links', async () => {
    await montar();
    const painel = painelDoDiretor();
    painel.cartoes[painel.cartoes.findIndex((c) => c.chave === 'mes-anterior')] = cartao(
      'mes-anterior',
      5,
      'Setembro',
      [
        {
          chave: 'medicoes',
          titulo: null,
          emBreve: false,
          principal: {
            valor: 410535,
            rotulo: 'valor medido',
            severidade: 'NEUTRO',
            link: '/financeiro/medicoes',
            valorFormatado: 'R$ 410.535,00',
          },
          detalhes: [
            {
              valor: 99,
              rotulo: 'pontualidade',
              severidade: 'NEUTRO',
              link: '/financeiro/medicoes',
              valorFormatado: '99,1%',
            },
            {
              valor: 1,
              rotulo: 'medições foi faturada',
              severidade: 'CRITICO',
              link: '/financeiro/medicoes?status=faturada',
              valorFormatado: 'Só 1 de 5',
            },
          ],
          lista: [],
        },
      ],
    );
    await responder(painel);

    const setembro = cartaoDe('mes-anterior')!;
    expect(limpo(setembro.querySelector('.principal'))).toBe('R$ 410.535,00 valor medido');
    expect(setembro.querySelector('a.principal')!.getAttribute('href')).toBe(
      '/financeiro/medicoes',
    );
    expect(setembro.textContent).not.toContain('Em breve');
    expect(chips('mes-anterior')).toEqual([
      '99,1% pontualidade',
      'Só 1 de 5 medições foi faturada',
    ]);
    const faturadas = Array.from(setembro.querySelectorAll('a.chip')).find((a) =>
      limpo(a).startsWith('Só 1 de 5'),
    )!;
    expect(faturadas.getAttribute('href')).toBe('/financeiro/medicoes?status=faturada');
    expect(faturadas.classList).toContain('sev-CRITICO');
  });

  it('027 CA-6: cartão "Próximos 30 dias" com os 4 valores do resumo e o em atraso em vermelho, com os links', async () => {
    await montar();
    const painel = painelDoDiretor();
    const n = (
      valor: number,
      rotulo: string,
      severidade: Severidade,
      link: string,
      valorFormatado: string,
    ) => ({ valor, rotulo, severidade, link, valorFormatado });
    painel.cartoes[painel.cartoes.findIndex((c) => c.chave === 'proximos-30-dias')] = cartao(
      'proximos-30-dias',
      6,
      'Próximos 30 dias',
      [
        {
          chave: 'contas',
          titulo: null,
          emBreve: false,
          principal: n(
            410618,
            'a receber',
            'NEUTRO',
            '/financeiro/contas?aba=receber',
            'R$ 410.618,00',
          ),
          detalhes: [
            n(
              24200,
              'em atraso',
              'BLOQUEANTE',
              '/financeiro/contas?aba=receber&situacao=em_atraso',
              '+ R$ 24.200,00',
            ),
            n(303230, 'a pagar', 'NEUTRO', '/financeiro/contas?aba=pagar', 'R$ 303.230,00'),
            n(248400, 'saldo hoje', 'NEUTRO', '/financeiro/contas', 'R$ 248.400,00'),
            n(355788, 'saldo previsto', 'POSITIVO', '/financeiro/contas', 'R$ 355.788,00'),
          ],
          lista: [],
        },
      ],
    );
    await responder(painel);

    const contas = cartaoDe('proximos-30-dias')!;
    expect(contas.textContent).not.toContain('Em breve');
    expect(limpo(contas.querySelector('.principal'))).toBe('R$ 410.618,00 a receber');
    expect(contas.querySelector('a.principal')!.getAttribute('href')).toBe(
      '/financeiro/contas?aba=receber',
    );
    expect(chips('proximos-30-dias')).toEqual([
      '+ R$ 24.200,00 em atraso',
      'R$ 303.230,00 a pagar',
      'R$ 248.400,00 saldo hoje',
      'R$ 355.788,00 saldo previsto',
    ]);
    const atraso = Array.from(contas.querySelectorAll('a.chip')).find((a) =>
      limpo(a).endsWith('em atraso'),
    )!;
    expect(atraso.getAttribute('href')).toBe('/financeiro/contas?aba=receber&situacao=em_atraso');
    expect(atraso.classList).toContain('sev-BLOQUEANTE');
    const previsto = Array.from(contas.querySelectorAll('a.chip')).find((a) =>
      limpo(a).endsWith('saldo previsto'),
    )!;
    expect(previsto.classList).toContain('sev-POSITIVO');
  });

  it('CA-1: saudação, data, "atualizado às 06:40" e os cartões na ordem, com os números e textos', async () => {
    await montar();
    await responder(painelDoDiretor());

    expect(limpo(tela.querySelector('h1'))).toBe('Bom dia, Sr. Lessa');
    expect(limpo(tela.querySelector('.data'))).toBe(
      'Terça-feira, 06/10/2026 · atualizado às 06:40',
    );

    const titulos = Array.from(tela.querySelectorAll('h2')).map((h) => limpo(h));
    expect(titulos).toEqual([
      'Precisa de você agora',
      'Viagens de hoje',
      'Em viagem agora',
      'Frota',
      'Motoristas',
      'Alertas e ocorrências',
      'Setembro',
      'Próximos 30 dias',
    ]);

    expect(limpo(cartaoDe('frota')!.querySelector('.principal'))).toBe('17 de 18 aptos');
    expect(chips('frota')).toEqual(['1 parado por documento']);
    expect(limpo(cartaoDe('motoristas')!.querySelector('.principal'))).toBe('31 motoristas');
    expect(chips('motoristas')).toEqual(['30 podem dirigir', '1 não pode dirigir']);
    expect(chips('alertas-e-ocorrencias')).toEqual([
      '2 vencidos',
      '2 críticos',
      '3 atenção',
      'Avisos · Em breve',
      'Ocorrências abertas · Em breve',
    ]);
    const alertas = Array.from(
      cartaoDe('alertas-e-ocorrencias')!.querySelectorAll('.lista li'),
    ).map(limpo);
    expect(alertas).toEqual([
      'Licença de fretamento — ônibus 1011 vencido há 6 dias',
      'Exame toxicológico — Rogério Campos vencido há 1 dia',
      'Seguro APP/RC — ônibus 1003 vence em 9 dias',
    ]);

    const itens = Array.from(tela.querySelectorAll('.precisa .item'));
    expect(limpo(tela.querySelector('.precisa .quantos'))).toBe('2 itens');
    expect(itens.map((i) => limpo(i.querySelector('.frase')))).toEqual([
      'Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.',
      'Rogério Campos não pode dirigir: exame toxicológico venceu em 05/10/2026.',
    ]);
    expect(limpo(itens[0].querySelector('.selo'))).toBe('Bloqueante · documento');
    const acao = itens[0].querySelector<HTMLAnchorElement>('a.acao')!;
    expect(limpo(acao)).toBe('Ver documentos');
    expect(acao.getAttribute('href')).toBe('/cadastros/onibus/o1011?aba=documentos');
  });

  it('CA-2: os cartões sem dono mostram "Em breve" e nenhum número', async () => {
    await montar();
    await responder(painelDoDiretor());

    for (const chave of [
      'viagens-de-hoje',
      'em-viagem-agora',
      'mes-anterior',
      'proximos-30-dias',
    ]) {
      const c = cartaoDe(chave)!;
      const corpo = limpo(c)
        .replace(limpo(c.querySelector('h2')), '')
        .trim();
      expect(corpo).toBe('Em breve');
      expect(c.querySelector('.principal')).toBeNull();
    }
  });

  it('CA-3 e RN-7: cada número com lista é link para a lista filtrada; alertas não são link', async () => {
    await montar();
    await responder(painelDoDiretor());

    const links = (chave: string) =>
      Array.from(cartaoDe(chave)!.querySelectorAll<HTMLAnchorElement>('a')).map((a) => [
        limpo(a),
        a.getAttribute('href'),
      ]);
    expect(links('frota')).toEqual([
      ['17 de 18 aptos', '/cadastros/onibus'],
      ['1 parado por documento', '/cadastros/onibus?situacao=parado'],
    ]);
    expect(links('motoristas')).toEqual([
      ['30 podem dirigir', '/cadastros/motoristas?situacao=pode'],
      ['1 não pode dirigir', '/cadastros/motoristas?situacao=nao-pode'],
    ]);
    expect(links('alertas-e-ocorrencias')).toEqual([]);
  });

  it('CA-4 e CA-5: desenha só o que a resposta traz (sem Setembro, sem Motoristas)', async () => {
    await montar();
    const painel = painelDoDiretor();
    painel.cartoes = painel.cartoes
      .filter((c) => !['mes-anterior', 'proximos-30-dias'].includes(c.chave))
      .map((c) =>
        c.separado ? { ...c, blocos: c.blocos.filter((b) => b.chave !== 'motoristas') } : c,
      );
    await responder(painel);

    expect(cartaoDe('mes-anterior')).toBeNull();
    expect(cartaoDe('proximos-30-dias')).toBeNull();
    expect(cartaoDe('motoristas')).toBeNull();
    expect(cartaoDe('frota')).not.toBeNull();
  });

  it('CA-6 e RN-8: sem itens, "Precisa de você agora" não aparece; números zerados aparecem', async () => {
    await montar();
    const painel = painelDoDiretor();
    painel.cartoes[0].itens = [];
    painel.cartoes[3].blocos[0].principal = {
      valor: 0,
      rotulo: 'de 0 aptos',
      severidade: 'NEUTRO',
      link: '/cadastros/onibus',
    };
    await responder(painel);

    expect(tela.querySelector('.precisa')).toBeNull();
    expect(limpo(tela)).not.toContain('Precisa de você agora');
    expect(limpo(cartaoDe('frota')!.querySelector('.principal'))).toBe('0 de 0 aptos');
  });

  it('CA-8: esqueleto enquanto carrega; erro com "Tentar de novo", que repete a carga', async () => {
    await montar();

    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(tela.querySelectorAll('.esqueleto').length).toBeGreaterThan(0);

    http.expectOne('/api/inicio').error(new ProgressEvent('error'), { status: 0, statusText: '' });
    await atualizar();
    expect(tela.querySelector('.esqueleto')).toBeNull();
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

  it('CA-8: resposta 500 também mostra o erro', async () => {
    await montar();
    http.expectOne('/api/inicio').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(limpo(tela.querySelector('[role="alert"]'))).toContain('Tentar de novo');
  });

  it('403: mostra "Acesso não autorizado"', async () => {
    await montar();
    http.expectOne('/api/inicio').flush(null, { status: 403, statusText: 'Forbidden' });
    await atualizar();
    expect(limpo(tela)).toContain('Acesso não autorizado');
  });
});

describe('Textos do topo do Início', () => {
  it('saudação pelo horário de Brasília', () => {
    expect(saudacao('2026-10-06T14:59:00Z')).toBe('Bom dia'); // 11:59
    expect(saudacao('2026-10-06T15:00:00Z')).toBe('Boa tarde'); // 12:00
    expect(saudacao('2026-10-06T20:59:00Z')).toBe('Boa tarde'); // 17:59
    expect(saudacao('2026-10-06T21:00:00Z')).toBe('Boa noite'); // 18:00
    expect(saudacao('2026-10-07T02:59:00Z')).toBe('Boa noite'); // 23:59
  });

  it('data e hora da resposta', () => {
    expect(linhaDaData('2026-10-06T09:40:00Z')).toBe(
      'Terça-feira, 06/10/2026 · atualizado às 06:40',
    );
  });
});
