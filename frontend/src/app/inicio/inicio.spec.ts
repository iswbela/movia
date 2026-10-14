import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';
import { AvisarUmProblema } from '../pendencias/avisar-um-problema';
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
            '/cadastros/onibus/o1011?aba=documentos',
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
  p.cartoes[2].blocos[0].principal!.link = '/cadastros/onibus';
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

describe('Início do Home v2 (demanda 031)', () => {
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
      perfil: { codigo: perfil, rotulo: perfil, acessaGestao: true },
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
  const cartaoDe = (chave: string) =>
    tela.querySelector<HTMLElement>(`.cartao[data-chave="${chave}"]`);
  const textos = (seletor: string) =>
    Array.from(tela.querySelectorAll(seletor)).map((e) => limpo(e));

  afterEach(() => http.verify());

  it('CA-1: a foto com a data, a saudação e a linha-resumo; o link dos pontos rola até "Precisa de atenção"', async () => {
    await montar();
    await responder(painelDoDiretor());

    const hero = tela.querySelector('.hero')!;
    expect(limpo(hero.querySelector('.data'))).toBe('Terça-feira, 06 de outubro · 06:40');
    expect(limpo(hero.querySelector('h1'))).toBe('Bom dia, Sr. Lessa.');
    expect(limpo(hero.querySelector('.resumo'))).toBe(
      '5 pontos precisam de atenção · 53 viagens hoje · 15 de 18 ônibus prontos',
    );
    expect(limpo(tela)).not.toContain('atualiza sozinho');

    const alvo = tela.querySelector<HTMLElement>('#atencao')!;
    expect(alvo.getAttribute('data-chave')).toBe('precisa-de-voce');
    const rolar = vi.fn();
    alvo.scrollIntoView = rolar;
    const link = hero.querySelector<HTMLAnchorElement>('a.pontos')!;
    expect(link.getAttribute('href')).toBe('#atencao');
    link.click();
    expect(rolar).toHaveBeenCalled();
  });

  it('CA-1 e RN-2: sem a imagem configurada, o topo fica com o fundo neutro; com ela, a foto, o degradê sobre ela e o texto alternativo', async () => {
    await montar();
    await responder(painelDoDiretor());
    expect(tela.querySelector('.hero img')).toBeNull();
    expect(tela.querySelector('.hero .degrade')).not.toBeNull();
    fixture.destroy();
    http.verify();
    TestBed.resetTestingModule();

    await montar('diretor', 'Sr. Lessa', '/inicio/onibus.png');
    await responder(painelDoDiretor());
    const foto = tela.querySelector<HTMLImageElement>('.hero img')!;
    expect(foto.getAttribute('src')).toBe('/inicio/onibus.png');
    expect(foto.alt).toBe('Ônibus na estrada ao amanhecer');
    expect(tela.querySelector('.hero.com-foto .moldura-da-foto .degrade')).not.toBeNull();
    // Se a imagem não carregar, fica o fundo do design.
    foto.dispatchEvent(new Event('error'));
    await atualizar();
    expect(tela.querySelector('.hero img')).toBeNull();
  });

  it('CA-2: os 4 cartões na ordem, com os números, as descrições e os destinos', async () => {
    await montar();
    await responder(painelDoDiretor());

    expect(textos('.cartoes .cartao .titulo')).toEqual([
      'Precisa de atenção',
      'Viagens de hoje',
      'Frota',
      'Vencimentos',
    ]);
    const atencao = cartaoDe('precisa-de-voce')!;
    expect(limpo(atencao.querySelector('.numero'))).toBe('5');
    expect(atencao.querySelector('.numero')!.classList).toContain('vermelho');
    expect(limpo(atencao.querySelector('.descricao'))).toBe(
      '1011 parado por documento · Rogério Campos não pode dirigir · 1009 escalado e na oficina · viagem extra em conflito · 1009 quebrou',
    );
    expect(atencao.getAttribute('href')).toBe('/escala');

    const viagens = cartaoDe('viagens')!;
    expect(limpo(viagens.querySelector('.numero'))).toBe('10 de 53 feitas');
    expect(limpo(viagens.querySelector('.descricao'))).toBe(
      '4 em andamento · 2 chegaram atrasadas',
    );
    expect(viagens.getAttribute('href')).toBe('/viagens?aba=hoje');
    expect(limpo(viagens.querySelector('.seta'))).toBe('→');

    const frota = cartaoDe('frota')!;
    expect(limpo(frota.querySelector('.numero'))).toBe('15 de 18 prontos');
    expect(limpo(frota.querySelector('.descricao'))).toBe(
      '3 parados: 1009 (oficina), 1015 (revisão), 1011 (documento vencido)',
    );
    expect(frota.getAttribute('href')).toBe('/escala');

    const vencimentos = cartaoDe('vencimentos')!;
    expect(limpo(vencimentos.querySelector('.numero'))).toBe('4 vencidos');
    expect(limpo(vencimentos.querySelector('.descricao'))).toBe('2 vencem em até 15 dias');
    expect(vencimentos.getAttribute('href')).toBe('/alertas');
  });

  it('CA-3: "Agora na operação" com os 4 quadros na ordem, nenhum é link', async () => {
    await montar();
    await responder(painelDoDiretor());

    expect(textos('.quadro')).toEqual([
      '4 em viagem',
      '2 atrasadas hoje',
      '3 ônibus parados',
      '2 motoristas de reserva livres',
    ]);
    expect(tela.querySelector('.quadros a')).toBeNull();
  });

  it('CA-4 e RN-10: as notificações na ordem, com a cor, o resumo, o texto e o link de cada item', async () => {
    await montar();
    await responder(painelDoDiretor());

    const caixa = tela.querySelector('#notificacoes')!;
    expect(caixa.querySelector('.tem-notificacao')).not.toBeNull();
    const linhas = Array.from(caixa.querySelectorAll<HTMLAnchorElement>('a.notificacao'));
    expect(linhas.map((l) => limpo(l.querySelector('b')))).toEqual([
      '1011 parado por documento',
      'Rogério Campos não pode dirigir',
      '1009 escalado e na oficina',
      'Viagem extra em conflito',
      '1009 quebrou',
    ]);
    expect(limpo(linhas[0].querySelector('.frase'))).toBe(
      'Ônibus 1011 está parado: licença de fretamento venceu em 30/09/2026.',
    );
    expect(
      linhas.map((l) => l.querySelector('.bolinha')!.classList.contains('sev-BLOQUEANTE')),
    ).toEqual([true, true, true, true, false]);
    expect(linhas[4].querySelector('.bolinha')!.classList).toContain('sev-CRITICO');
    expect(linhas[0].getAttribute('href')).toBe('/cadastros/onibus/o1011?aba=documentos');
    expect(linhas[1].getAttribute('href')).toBe('/escala');
    expect(linhas[4].getAttribute('href')).toBe('/ocorrencias/oc0405');
    expect(linhas[0].getAttribute('aria-label')).toMatch(
      /^Ver documentos: Ônibus 1011 está parado/,
    );
    expect(linhas[0].getAttribute('title')).toBe('Ver documentos');
  });

  it('CA-4 e 016b CA-13: a notificação de atenção é amarela', async () => {
    await montar();
    const p = painelDoDiretor();
    p.cartoes[0].itens.push(
      item(
        '1003 com problema no ar-condicionado',
        'Ônibus 1003 com problema no ar-condicionado, roda. Quem cuida: Oficina.',
        'ATENCAO',
        'Ver o aviso',
        '/pendencias/p1',
      ),
    );
    await responder(p);
    const ultima = Array.from(tela.querySelectorAll('a.notificacao')).at(-1)!;
    expect(ultima.querySelector('.bolinha')!.classList).toContain('sev-ATENCAO');
  });

  it('CA-5: "Diário de hoje" abaixo de "Agora na operação"', async () => {
    await montar();
    await responder(painelDoDiretor());

    expect(textos('.quadro-branco h2')).toEqual(['Agora na operação', 'Diário de hoje']);
  });

  describe('Diário de hoje (demanda 031b)', () => {
    const diarioDe = (p: PainelDoInicio) => p.cartoes[5].blocos[0];

    it('CA-1 e RN-1: as 5 linhas do dia na ordem, com o ícone do tipo, o começo em negrito, o selo e "Hoje, HH:MM", sem links nem "Ver todas"', async () => {
      await montar();
      await responder(painelDoDiretor());

      expect(textos('.linha-do-diario')).toEqual([
        'Linha 302 chegou 41 min atrasada Atraso Hoje, 06:31',
        'Linha 102 chegou 14 min atrasada Atraso Hoje, 06:04',
        'Conserto do 1009 aberto na oficina Em andamento Hoje, 05:40',
        'Ônibus 1009 quebrou na linha 302 Problema Hoje, 05:28',
        'Passageiro ocorrência registrada na linha 201 Registrado Hoje, 04:31',
      ]);
      expect(textos('.linha-do-diario b')).toEqual([
        'Linha 302',
        'Linha 102',
        'Conserto do 1009',
        'Ônibus 1009',
        'Passageiro',
      ]);
      expect(textos('.linha-do-diario .resto')[0]).toBe('chegou 41 min atrasada');
      const icones = Array.from(tela.querySelectorAll('.icone-do-diario'));
      expect(icones.map((i) => i.className.replace('icone-do-diario', '').trim())).toEqual([
        'ATRASO',
        'ATRASO',
        'CONSERTO',
        'QUEBRA',
        'OCORRENCIA',
      ]);
      expect(icones.every((i) => i.querySelector('svg') && i.getAttribute('aria-hidden'))).toBe(
        true,
      );
      const selos = Array.from(tela.querySelectorAll('.selo-do-diario'));
      expect(selos.map((s) => s.className.replace('selo-do-diario', '').trim())).toEqual([
        'CRITICO',
        'CRITICO',
        'INFORMATIVO',
        'BLOQUEANTE',
        'NEUTRO',
      ]);
      expect(tela.querySelector('.diario a, .diario button')).toBeNull();
      expect(tela.querySelector('.ver-todas')).toBeNull();
      expect(limpo(tela.querySelector('.cabeca-do-diario'))).toBe('Diário de hoje');
    });

    it('CA-2 e RN-3: com 7 linhas, as 6 mais recentes e "Ver todas →", que mostra as 7 e vira "Ver menos"', async () => {
      await montar();
      const p = painelDoDiretor();
      diarioDe(p).diario = [
        linha('06:40', 'AVISO', 'Micro 1014', 'pneu furado, não roda', 'Problema', 'BLOQUEANTE'),
        linha(
          '06:40',
          'TROCA',
          'Ônibus 1007',
          'assume as viagens 031, 034 e 051 da linha 302',
          'Não enviado',
          'CRITICO',
        ),
        ...linhasDoDiretor(),
      ];
      await responder(p);

      expect(textos('.linha-do-diario')).toHaveLength(6);
      expect(textos('.linha-do-diario')[0]).toBe(
        'Micro 1014 pneu furado, não roda Problema Hoje, 06:40',
      );
      expect(textos('.linha-do-diario')[1]).toBe(
        'Ônibus 1007 assume as viagens 031, 034 e 051 da linha 302 Não enviado Hoje, 06:40',
      );
      expect(tela.querySelector('.icone-do-diario.TROCA')).not.toBeNull();
      expect(limpo(tela)).not.toContain('Passageiro');
      const verTodas = tela.querySelector<HTMLButtonElement>('.ver-todas')!;
      expect(limpo(verTodas)).toBe('Ver todas →');
      expect(verTodas.getAttribute('aria-expanded')).toBe('false');

      verTodas.click();
      await atualizar();
      expect(textos('.linha-do-diario')).toHaveLength(7);
      expect(textos('.linha-do-diario').at(-1)).toContain('Passageiro');
      expect(limpo(verTodas)).toBe('Ver menos');
      expect(verTodas.getAttribute('aria-expanded')).toBe('true');

      verTodas.click();
      await atualizar();
      expect(textos('.linha-do-diario')).toHaveLength(6);
      expect(limpo(verTodas)).toBe('Ver todas →');
    });

    it('CA-4: sem nada hoje, "Nada registrado hoje." e sem "Ver todas"', async () => {
      await montar();
      const p = painelZerado();
      diarioDe(p).diario = [];
      await responder(p);

      expect(limpo(tela.querySelector('.nada-no-diario'))).toBe('Nada registrado hoje.');
      expect(tela.querySelector('.linha-do-diario, .ver-todas')).toBeNull();
    });

    it('CA-6: um fato novo aparece no topo na atualização de um minuto, sem o esqueleto', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
      try {
        await montar();
        await responder(painelDoDiretor());

        vi.advanceTimersByTime(ATUALIZACAO_AUTOMATICA_MS);
        const depois = painelDoDiretor();
        depois.atualizadoEm = '2026-10-06T09:41:00Z';
        diarioDe(depois).diario = [
          linha(
            '06:41',
            'OCORRENCIA',
            'Avaria',
            'ocorrência registrada na linha 302',
            'Registrado',
            'NEUTRO',
          ),
          ...linhasDoDiretor(),
        ];
        http.expectOne('/api/inicio').flush(depois);
        await atualizar();

        expect(tela.querySelector('.esqueleto')).toBeNull();
        expect(textos('.linha-do-diario')[0]).toBe(
          'Avaria ocorrência registrada na linha 302 Registrado Hoje, 06:41',
        );
        expect(textos('.linha-do-diario')).toHaveLength(6);
      } finally {
        vi.useRealTimers();
      }
    });

    it('perfil que não vê o diário: sem o título nem as linhas', async () => {
      await montar();
      const p = painelDoDiretor();
      p.cartoes = p.cartoes.filter((c) => c.chave !== 'diario-de-hoje');
      await responder(p);

      expect(textos('.quadro-branco h2')).toEqual(['Agora na operação']);
      expect(tela.querySelector('.diario, .nada-no-diario')).toBeNull();
    });
  });

  it('CA-6: os 4 atalhos; "Avisar um problema" abre o modal da 016b, "Trocar" leva à Escala e os "Em breve" não fazem nada', async () => {
    await montar();
    await responder(painelDoDiretor());
    const abrir = vi.spyOn(TestBed.inject(AvisarUmProblema), 'abrir').mockResolvedValue(null);
    const router = TestBed.inject(Router);
    const navegar = vi.spyOn(router, 'navigateByUrl');

    expect(textos('.atalho .texto-do-atalho')).toEqual([
      'Avisar um problema',
      'Trocar ônibus ou motorista',
      'Lançar abastecimento',
      'Mandar a escala no WhatsApp',
    ]);
    tela.querySelector<HTMLButtonElement>('button.atalho')!.click();
    expect(abrir).toHaveBeenCalledWith();

    const trocar = Array.from(tela.querySelectorAll<HTMLAnchorElement>('a.atalho')).find((a) =>
      limpo(a).startsWith('Trocar'),
    )!;
    expect(trocar.getAttribute('href')).toBe('/escala');

    const indisponiveis = Array.from(
      tela.querySelectorAll<HTMLAnchorElement>('a.atalho.indisponivel'),
    );
    expect(indisponiveis.map((a) => limpo(a))).toEqual([
      'Lançar abastecimento Em breve ›',
      'Mandar a escala no WhatsApp Em breve ›',
    ]);
    for (const a of indisponiveis) {
      expect(a.getAttribute('aria-disabled')).toBe('true');
      expect(a.hasAttribute('href')).toBe(false);
      a.click();
    }
    expect(navegar).not.toHaveBeenCalled();
  });

  it('CA-7: nada do Início antigo (faixa com botões, Motoristas, Setembro, linha do tempo, mini mapa)', async () => {
    await montar();
    await responder(painelDoDiretor());

    const texto = limpo(tela);
    for (const antigo of [
      'Precisa de você agora',
      'Em viagem agora',
      'Motoristas',
      'Alertas e ocorrências',
      'Setembro',
      'Próximos 30 dias',
      'atualiza sozinho',
    ]) {
      expect(texto).not.toContain(antigo);
    }
    expect(tela.querySelector('mv-linha-do-tempo, mv-mini-mapa, .precisa, .acao')).toBeNull();
  });

  it('CA-10: a manutenção vê os pontos levando às notificações, Viagens sem link nem seta, Frota na lista e 3 quadros', async () => {
    await montar('manutencao', 'Edson Pires');
    await responder(painelDaManutencao());

    expect(limpo(tela.querySelector('.resumo'))).toBe(
      '2 pontos precisam de atenção · 53 viagens hoje · 15 de 18 ônibus prontos',
    );
    const atencao = cartaoDe('precisa-de-voce')!;
    expect(limpo(atencao.querySelector('.descricao'))).toBe(
      '1011 parado por documento · 1009 quebrou',
    );
    expect(atencao.getAttribute('href')).toBe('#notificacoes');
    const notificacoes = tela.querySelector<HTMLElement>('#notificacoes')!;
    const rolar = vi.fn();
    notificacoes.scrollIntoView = rolar;
    atencao.click();
    expect(rolar).toHaveBeenCalled();

    const viagens = cartaoDe('viagens')!;
    expect(viagens.tagName).toBe('DIV');
    expect(viagens.querySelector('.seta')).toBeNull();
    expect(cartaoDe('frota')!.getAttribute('href')).toBe('/cadastros/onibus');
    expect(limpo(cartaoDe('vencimentos')!.querySelector('.descricao'))).toBe(
      '1 vence em até 15 dias',
    );
    expect(tela.querySelectorAll('.quadro').length).toBe(3);
    expect(tela.querySelectorAll('a.notificacao').length).toBe(2);
    expect(textos('.atalho .texto-do-atalho')).toEqual([
      'Avisar um problema',
      'Lançar abastecimento',
    ]);
    expect(limpo(tela)).not.toMatch(/Rogério|Paulo Barbosa|reserva/);
  });

  it('CA-11: o administrativo não tem "Trocar ônibus ou motorista"; o tráfego tem os 4 atalhos', async () => {
    await montar('administrativo', 'Patrícia Moura');
    await responder(painelDoDiretor());
    expect(textos('.atalho .texto-do-atalho')).toEqual([
      'Avisar um problema',
      'Lançar abastecimento',
      'Mandar a escala no WhatsApp',
    ]);
    fixture.destroy();
    http.verify();
    TestBed.resetTestingModule();

    await montar('trafego', 'Júlio Ramos');
    await responder(painelDoDiretor());
    expect(textos('.atalho .texto-do-atalho')).toHaveLength(4);
  });

  it('CA-13: empresa zerada, com "Nada precisa de atenção", "Nenhum parado" e "Nenhuma notificação."', async () => {
    await montar('administrador', 'Equipe Movia');
    await responder(painelZerado());

    expect(limpo(tela.querySelector('.resumo'))).toBe(
      'Nada precisa de atenção · 0 viagens hoje · 0 de 0 ônibus prontos',
    );
    expect(limpo(cartaoDe('precisa-de-voce')!.querySelector('.numero'))).toBe('0');
    expect(limpo(cartaoDe('precisa-de-voce')!.querySelector('.descricao'))).toBe(
      'Nada precisa de atenção',
    );
    expect(limpo(cartaoDe('viagens')!.querySelector('.numero'))).toBe('0 de 0 feitas');
    expect(limpo(cartaoDe('viagens')!.querySelector('.descricao'))).toBe(
      '0 em andamento · 0 chegaram atrasadas',
    );
    expect(limpo(cartaoDe('frota')!.querySelector('.numero'))).toBe('0 de 0 prontos');
    expect(limpo(cartaoDe('frota')!.querySelector('.descricao'))).toBe('Nenhum parado');
    expect(limpo(cartaoDe('vencimentos')!.querySelector('.numero'))).toBe('0 vencidos');
    expect(textos('.quadro .numero-do-quadro')).toEqual(['0', '0', '0', '0']);
    expect(limpo(tela.querySelector('#notificacoes'))).toContain('Nenhuma notificação.');
    expect(tela.querySelector('.tem-notificacao')).toBeNull();
  });

  it('CA-14: esqueleto no desenho do Home v2 enquanto carrega; erro com "Tentar de novo", que repete a carga', async () => {
    await montar();

    const esqueleto = tela.querySelector('[aria-busy="true"]')!;
    expect(esqueleto.querySelector('.hero.esqueleto')).not.toBeNull();
    expect(esqueleto.querySelectorAll('.cartao.esqueleto').length).toBe(4);
    expect(esqueleto.querySelector('.quadro-branco.esqueleto')).not.toBeNull();
    expect(esqueleto.querySelectorAll('.direita .caixa.esqueleto').length).toBe(2);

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

  it('CA-14: resposta 500 também mostra o erro', async () => {
    await montar();
    http.expectOne('/api/inicio').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(limpo(tela.querySelector('[role="alert"]'))).toContain('Tentar de novo');
  });

  it('CA-12: 403 mostra "Acesso não autorizado"', async () => {
    await montar();
    http.expectOne('/api/inicio').flush(null, { status: 403, statusText: 'Forbidden' });
    await atualizar();
    expect(limpo(tela)).toContain('Acesso não autorizado');
  });

  it('CA-14: atualiza sozinho a cada minuto, sem o esqueleto, e a hora do topo passa para 06:41; se falhar, fica como estava', async () => {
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
      expect(limpo(tela.querySelector('.hero .data'))).toBe('Terça-feira, 06 de outubro · 06:41');

      vi.advanceTimersByTime(ATUALIZACAO_AUTOMATICA_MS);
      http.expectOne('/api/inicio').flush(null, { status: 500, statusText: 'Erro' });
      await atualizar();
      expect(tela.querySelector('[role="alert"]')).toBeNull();
      expect(limpo(tela.querySelector('.hero .data'))).toBe('Terça-feira, 06 de outubro · 06:41');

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
      perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true },
      empresas: [],
      contato: null,
    });
    sessao.carregarInicio().subscribe();
    http.expectOne('/api/inicio').flush(painelDoDiretor());

    fixture = TestBed.createComponent(Inicio);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();

    http.expectNone('/api/inicio');
    expect(cartaoDe('frota')).not.toBeNull();
    expect(sessao.aproveitarInicio()).toBeNull();
  });

  it('RN-3: sem nome na sessão, só "Bom dia."', async () => {
    await montar('diretor', null);
    await responder(painelDoDiretor());
    expect(limpo(tela.querySelector('h1'))).toBe('Bom dia.');
  });
});

describe('Textos do topo do Início', () => {
  it('CA-1 e RN-3: saudação pelo horário de Brasília (14:00 é "Boa tarde"; 03:59, "Boa noite")', () => {
    expect(saudacao('2026-10-06T09:40:00Z')).toBe('Bom dia'); // 06:40
    expect(saudacao('2026-10-06T14:59:00Z')).toBe('Bom dia'); // 11:59
    expect(saudacao('2026-10-06T17:00:00Z')).toBe('Boa tarde'); // 14:00
    expect(saudacao('2026-10-06T20:59:00Z')).toBe('Boa tarde'); // 17:59
    expect(saudacao('2026-10-06T21:00:00Z')).toBe('Boa noite'); // 18:00
    expect(saudacao('2026-10-07T06:59:00Z')).toBe('Boa noite'); // 03:59
    expect(saudacao('2026-10-07T07:00:00Z')).toBe('Bom dia'); // 04:00
  });

  it('RN-3: data com o dia da semana, o dia com dois dígitos, o mês por extenso e a hora, sem o ano', () => {
    expect(linhaDaData('2026-10-06T09:40:00Z')).toBe('Terça-feira, 06 de outubro · 06:40');
    expect(linhaDaData('2026-10-01T03:05:00Z')).toBe('Quinta-feira, 01 de outubro · 00:05');
  });

  it('RN-4: "Nada", "1 ponto" ou "N pontos" precisam de atenção', () => {
    expect(rotuloDosPontos(0)).toBe('Nada precisa de atenção');
    expect(rotuloDosPontos(1)).toBe('1 ponto precisa de atenção');
    expect(rotuloDosPontos(5)).toBe('5 pontos precisam de atenção');
    expect(rotuloDosPontos(1384)).toBe('1.384 pontos precisam de atenção');
  });

  it('RN-10: o resumo com a primeira letra maiúscula', () => {
    expect(comMaiuscula('viagem extra em conflito')).toBe('Viagem extra em conflito');
  });
});
