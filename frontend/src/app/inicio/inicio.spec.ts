import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';
import { ATUALIZACAO_AUTOMATICA_MS, Inicio } from './inicio';
import {
  Bloco,
  Cartao,
  LinkDoTitulo,
  PainelDoInicio,
  Severidade,
  linhaDaData,
  saudacao,
  trechosDaFrase,
} from './inicio-api';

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
  link: LinkDoTitulo | null = null,
): Cartao => ({
  chave,
  ordem,
  titulo,
  separado,
  blocos,
  itens: [],
  link,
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
            complemento: 'chega 07:23',
            severidade: 'INFORMATIVO',
            percentual: 43,
          },
          {
            texto: 'Linha 102 · 1002',
            complemento: 'chega 07:11',
            severidade: 'INFORMATIVO',
            percentual: 52,
          },
          {
            texto: 'Linha 103 · 1003',
            complemento: 'chega 06:50',
            severidade: 'INFORMATIVO',
            percentual: 78,
          },
          {
            texto: 'Linha 501 · 1017',
            complemento: 'chega 06:51',
            severidade: 'INFORMATIVO',
            percentual: 69,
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
    // Polimento: como no design, a legenda ao lado do título, o mini mapa à esquerda e as linhas com a
    // barra do percentual à direita.
    expect(limpo(emViagem.querySelector('.cabeca .legenda-do-titulo'))).toBe(
      'posição estimada às 06:40',
    );
    expect(emViagem.querySelector('mv-mini-mapa .legenda')).toBeNull();
    const trajetos = Array.from(emViagem.querySelectorAll('.em-viagem .trajetos li'));
    expect(trajetos.map(limpo)).toEqual([
      'Linha 101 · 1001 chega 07:23',
      'Linha 102 · 1002 chega 07:11',
      'Linha 103 · 1003 chega 06:50',
      'Linha 501 · 1017 chega 06:51',
    ]);
    expect(
      trajetos.map((li) => li.querySelector<HTMLElement>('.trilho .feito')!.style.width),
    ).toEqual(['43%', '52%', '78%', '69%']);
    expect(trajetos[0].querySelector('[role="progressbar"]')!.getAttribute('aria-valuenow')).toBe(
      '43',
    );
    const filhos = Array.from(emViagem.querySelector('.em-viagem')!.children).map((e) =>
      e.tagName.toLowerCase(),
    );
    expect(filhos).toEqual(['mv-mini-mapa', 'ul']);
    expect(Array.from(emViagem.querySelectorAll('mv-mini-mapa .prefixo')).map(limpo)).toEqual([
      '1001',
      '1002',
      '1003',
      '1017',
    ]);
    expect(emViagem.querySelector('mv-mini-mapa a.caixa')!.getAttribute('href')).toBe('/mapa');
  });

  it('025 CA-6: na Expresso Vale Sereno, nenhum veículo em viagem', async () => {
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
    expect(limpo(emViagem.querySelector('.nenhum'))).toBe('Nenhum veículo em viagem agora.');
    expect(emViagem.querySelectorAll('.trajetos li')).toHaveLength(0);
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
    // Polimento: o total grande à direita do título, como no design.
    const total = viagens.querySelector('.cabeca a.numero-do-titulo')!;
    expect(limpo(total)).toBe('53');
    expect(total.getAttribute('aria-label')).toBe('53 viagens');
    expect(total.getAttribute('href')).toBe('/viagens?aba=hoje');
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
    // Polimento: os chips de Viagens de hoje têm a bolinha da cor, como no design.
    expect(viagens.querySelectorAll('.chips .chip .ponto')).toHaveLength(4);
    expect(cartaoDe('frota')!.querySelectorAll('.chip .ponto')).toHaveLength(0);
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
          ],
          lista: [],
          faixa: {
            total: 5,
            cheios: 1,
            legenda: {
              valor: 1,
              rotulo: 'medições foi faturada',
              severidade: 'CRITICO',
              link: '/financeiro/medicoes?status=faturada',
              valorFormatado: 'Só 1 de 5',
            },
          },
        },
      ],
      false,
      { texto: 'medições', rota: '/financeiro/medicoes' },
    );
    await responder(painel);

    const setembro = cartaoDe('mes-anterior')!;
    expect(setembro.textContent).not.toContain('Em breve');
    // Polimento: o link "medições" no título, os dois números grandes lado a lado, a faixa de 5
    // segmentos (1 verde) e a legenda das faturadas.
    const link = setembro.querySelector('.cabeca a.link-do-titulo')!;
    expect(limpo(link)).toBe('medições');
    expect(link.getAttribute('href')).toBe('/financeiro/medicoes');
    const grandes = Array.from(setembro.querySelectorAll('.numeros-grandes .grande'));
    expect(grandes.map(limpo)).toEqual(['R$ 410.535,00 valor medido', '99,1% pontualidade']);
    expect(grandes[0].getAttribute('href')).toBe('/financeiro/medicoes');
    expect(setembro.querySelectorAll('.faixa .segmento')).toHaveLength(5);
    expect(setembro.querySelectorAll('.faixa .segmento.cheio')).toHaveLength(1);
    expect(setembro.querySelector('.faixa .segmento')!.classList).toContain('cheio');
    const faturadas = setembro.querySelector('a.legenda-da-faixa')!;
    expect(limpo(faturadas)).toBe('Só 1 de 5 medições foi faturada');
    expect(faturadas.getAttribute('href')).toBe('/financeiro/medicoes?status=faturada');
    expect(faturadas.classList).toContain('sev-CRITICO');
    expect(chips('mes-anterior')).toEqual([]);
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
          principal: {
            ...n(410618, 'a receber', 'NEUTRO', '/financeiro/contas?aba=receber', 'R$ 410.618'),
            apoio: n(
              24200,
              'em atraso',
              'BLOQUEANTE',
              '/financeiro/contas?aba=receber&situacao=em_atraso',
              '+ R$ 24.200',
            ),
          },
          detalhes: [
            n(303230, 'a pagar', 'NEUTRO', '/financeiro/contas?aba=pagar', 'R$ 303.230'),
            n(248400, 'saldo hoje', 'NEUTRO', '/financeiro/contas', 'R$ 248.400'),
            {
              ...n(355788, 'saldo previsto', 'POSITIVO', '/financeiro/contas', 'R$ 355.788'),
              apoio: {
                valor: 0,
                rotulo: 'se tudo for pago e recebido',
                severidade: 'POSITIVO',
                link: null,
                valorFormatado: '',
              },
            },
          ],
          lista: [],
        },
      ],
      false,
      { texto: 'contas', rota: '/financeiro/contas' },
    );
    await responder(painel);

    const contas = cartaoDe('proximos-30-dias')!;
    expect(contas.textContent).not.toContain('Em breve');
    // Polimento: os 4 valores grandes em quadros, como no A1, com o link "contas" no título.
    expect(limpo(contas.querySelector('.cabeca a.link-do-titulo'))).toBe('contas');
    const quadros = Array.from(contas.querySelectorAll('.quadros .quadro'));
    expect(quadros.map(limpo)).toEqual([
      'A receber R$ 410.618 + R$ 24.200 em atraso',
      'A pagar R$ 303.230',
      'Saldo hoje R$ 248.400',
      'Saldo previsto R$ 355.788 se tudo for pago e recebido',
    ]);
    expect(quadros[0].querySelector('a.valor')!.getAttribute('href')).toBe(
      '/financeiro/contas?aba=receber',
    );
    const atraso = quadros[0].querySelector('a.apoio')!;
    expect(atraso.getAttribute('href')).toBe('/financeiro/contas?aba=receber&situacao=em_atraso');
    expect(atraso.classList).toContain('sev-BLOQUEANTE');
    expect(quadros[3].classList).toContain('sev-POSITIVO');
    expect(chips('proximos-30-dias')).toEqual([]);
  });

  it('polimento: nomes e prefixos em negrito e o botão vermelho só no primeiro item', async () => {
    await montar();
    const painel = painelDoDiretor();
    painel.cartoes[0].itens[0].destaques = ['1011', 'está parado'];
    painel.cartoes[0].itens[1].destaques = ['Rogério Campos'];
    await responder(painel);

    const itens = Array.from(tela.querySelectorAll('.precisa .item'));
    expect(Array.from(itens[0].querySelectorAll('.frase b')).map(limpo)).toEqual([
      '1011',
      'está parado',
    ]);
    expect(Array.from(itens[1].querySelectorAll('.frase b')).map(limpo)).toEqual([
      'Rogério Campos',
    ]);
    // Sem espaço a mais em volta do negrito ("em 3 viagens: 031", e não "em 3 viagens : 031").
    expect(itens[0].querySelector('.frase')!.textContent!.trim()).toBe(
      'Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.',
    );
    expect(itens[0].querySelector('a.acao')!.classList).toContain('primeira');
    expect(itens[1].querySelector('a.acao')!.classList).not.toContain('primeira');
  });

  it('polimento: link "ver todos" no título de Alertas e ocorrências', async () => {
    await montar();
    const painel = painelDoDiretor();
    painel.cartoes[4].link = { texto: 'ver todos', rota: '/alertas' };
    await responder(painel);

    const link = cartaoDe('alertas-e-ocorrencias')!.querySelector('.cabeca a.link-do-titulo')!;
    expect(limpo(link)).toBe('ver todos');
    expect(link.getAttribute('href')).toBe('/alertas');
    expect(limpo(cartaoDe('alertas-e-ocorrencias')!.querySelector('h2'))).toBe(
      'Alertas e ocorrências',
    );
  });

  it('polimento: sem o cartão Motoristas (manutenção), Alertas ocupa o espaço dele', async () => {
    await montar();
    const painel = painelDoDiretor();
    painel.cartoes[3].blocos = painel.cartoes[3].blocos.filter((b) => b.chave !== 'motoristas');
    await responder(painel);
    expect(tela.querySelector('.grade')!.classList).toContain('sem-motoristas');
  });

  it('polimento: com Motoristas, a grade fica como no design', async () => {
    await montar();
    await responder(painelDoDiretor());
    expect(tela.querySelector('.grade')!.classList).not.toContain('sem-motoristas');
  });

  it('polimento: atualiza sozinho a cada minuto, sem o esqueleto; se falhar, fica como estava', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      await montar();
      await responder(painelDoDiretor());

      vi.advanceTimersByTime(ATUALIZACAO_AUTOMATICA_MS);
      const depois = painelDoDiretor();
      depois.atualizadoEm = '2026-10-06T09:41:00Z';
      http.expectOne('/api/inicio').flush(depois);
      await atualizar();
      expect(tela.querySelector('.esqueleto')).toBeNull();
      expect(limpo(tela.querySelector('.data'))).toContain('atualizado às 06:41');

      vi.advanceTimersByTime(ATUALIZACAO_AUTOMATICA_MS);
      http.expectOne('/api/inicio').flush(null, { status: 500, statusText: 'Erro' });
      await atualizar();
      expect(tela.querySelector('[role="alert"]')).toBeNull();
      expect(limpo(tela.querySelector('.data'))).toContain('atualizado às 06:41');
      expect(cartaoDe('frota')).not.toBeNull();

      fixture.destroy();
      vi.advanceTimersByTime(ATUALIZACAO_AUTOMATICA_MS);
      http.expectNone('/api/inicio');
    } finally {
      vi.useRealTimers();
    }
  });

  it('polimento: ao entrar, aproveita a chamada da tela de carregamento (uma chamada só)', async () => {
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
      perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true },
      empresas: [],
      contato: null,
    });
    // A tela de carregamento pede o Início e, com a resposta, vai para /inicio.
    sessao.carregarInicio().subscribe();
    http.expectOne('/api/inicio').flush(painelDoDiretor());

    fixture = TestBed.createComponent(Inicio);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();

    http.expectNone('/api/inicio');
    expect(cartaoDe('frota')).not.toBeNull();
    // "Tentar de novo" e as próximas aberturas pedem de novo.
    expect(sessao.aproveitarInicio()).toBeNull();
  });

  it('CA-1: saudação, data, "atualizado às 06:40" e os cartões na ordem, com os números e textos', async () => {
    await montar();
    await responder(painelDoDiretor());

    expect(limpo(tela.querySelector('h1'))).toBe('Bom dia, Sr. Lessa');
    expect(limpo(tela.querySelector('.data'))).toBe(
      'Terça-feira, 06/10/2026 · atualizado às 06:40 · atualiza sozinho',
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

  it('polimento: na madrugada é "Boa noite"; das 04:00 em diante, "Bom dia"', () => {
    expect(saudacao('2026-10-07T03:00:00Z')).toBe('Boa noite'); // 00:00
    expect(saudacao('2026-10-07T06:59:00Z')).toBe('Boa noite'); // 03:59
    expect(saudacao('2026-10-07T07:00:00Z')).toBe('Bom dia'); // 04:00
  });

  it('polimento: trechos em negrito só onde o destaque é palavra inteira', () => {
    expect(
      trechosDaFrase('Ônibus 1009 está na oficina e continua escalado em 3 viagens: 10090.', [
        '1009',
        '3 viagens',
      ]),
    ).toEqual([
      { texto: 'Ônibus ', negrito: false },
      { texto: '1009', negrito: true },
      { texto: ' está na oficina e continua escalado em ', negrito: false },
      { texto: '3 viagens', negrito: true },
      { texto: ': 10090.', negrito: false },
    ]);
    expect(trechosDaFrase('Sem destaque.', [])).toEqual([
      { texto: 'Sem destaque.', negrito: false },
    ]);
    expect(trechosDaFrase('Valor (R$ 1.0) e R$ 1.0', ['R$ 1.0'])).toEqual([
      { texto: 'Valor (', negrito: false },
      { texto: 'R$ 1.0', negrito: true },
      { texto: ') e ', negrito: false },
      { texto: 'R$ 1.0', negrito: true },
    ]);
  });

  it('data e hora da resposta', () => {
    expect(linhaDaData('2026-10-06T09:40:00Z')).toBe(
      'Terça-feira, 06/10/2026 · atualizado às 06:40',
    );
  });
});
