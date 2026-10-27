import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AcoesDaOs } from '../manutencao/acoes-da-os';
import { ItemDoPlano } from '../manutencao/manutencao';
import { item, os, sessao } from '../manutencao/os-de-teste';
import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { Alertas } from './alertas';
import { Alerta, AlertasService, PainelDeAlertas } from './alertas-api';

@Component({ template: '<h1>Ficha</h1>' })
class FichaFalsa {}

function alerta(
  severidade: Alerta['severidade'],
  texto: string,
  prazo: string,
  validade: string | null,
  donoTipo: Alerta['donoTipo'],
  donoId: string,
): Alerta {
  const [tipo, dono] = texto.split(' — ');
  // O detalhe do documento (033a): o tipo e o documento atual, para "Anexar".
  const detalhe = { tipoId: `t-${tipo}`, documentoId: validade ? `d-${donoId}-${tipo}` : null, tipo, obrigatorio: true, dono };
  return {
    severidade,
    categoria: 'documento',
    texto,
    prazo,
    validade,
    donoTipo,
    donoId,
    complemento: null,
    detalhe: detalhe as unknown as Alerta['detalhe'],
  };
}

/** Uma linha de preventiva como a API devolve (017a): o detalhe é o item do plano. */
function preventiva(
  severidade: Alerta['severidade'],
  texto: string,
  prazo: string,
  detalhe: ItemDoPlano,
  validade: string | null = null,
): Alerta {
  return {
    severidade,
    categoria: 'preventiva',
    texto,
    prazo,
    validade,
    complemento: validade ? null : 'por km',
    donoTipo: 'veiculo',
    donoId: detalhe.veiculoId,
    detalhe,
  };
}

const ALINHAMENTO_1003 = item('1003', 'Alinhamento e balanceamento', { faltamKm: -1200, situacao: 'vencida' });
const FREIOS_1015 = item('1015', 'Revisão de freios', {
  faltamKm: -150,
  situacao: 'vencida',
  osAberta: { id: 'os-0238', numero: 'OS-0238' },
});
const OLEO_1005 = item('1005', 'Troca de óleo do motor e filtros', {
  faltamKm: 420,
  situacao: 'proxima',
  intervaloDias: 180,
  proximaData: '2027-02-01',
  osAberta: { id: 'os-0240', numero: 'OS-0240' },
});

/** Os 7 documentos (016a) e as 3 preventivas (017a) da massa em 06/10/2026: 4 · 2 · 4 · 0. */
const MASSA: PainelDeAlertas = {
  criticoDias: 15,
  atencaoDias: 30,
  alertas: [
    alerta('vencido', 'Licença de fretamento — ônibus 1011', 'venceu há 6 dias', '2026-09-30', 'veiculo', 'v1011'),
    alerta('vencido', 'Exame toxicológico — Rogério Campos', 'venceu ontem', '2026-10-05', 'motorista', 'm-rogerio'),
    preventiva('vencido', 'Alinhamento e balanceamento — ônibus 1003', 'vencida há 1.200 km', ALINHAMENTO_1003),
    preventiva('vencido', 'Revisão de freios — micro 1015', 'vencida há 150 km', FREIOS_1015),
    alerta('critico', 'Seguro APP/RC — ônibus 1003', '9 dias', '2026-10-15', 'veiculo', 'v1003'),
    alerta('critico', 'CNH — Sabrina Silva', '14 dias', '2026-10-20', 'motorista', 'm-sabrina'),
    alerta('atencao', 'Aferição do cronotacógrafo — ônibus 1006', '22 dias', '2026-10-28', 'veiculo', 'v1006'),
    alerta('atencao', 'CRLV — micro 1014', '25 dias', '2026-10-31', 'veiculo', 'v1014'),
    alerta('atencao', 'Curso de transporte coletivo — Thiago Santos', '28 dias', '2026-11-03', 'motorista', 'm-thiago'),
    preventiva(
      'atencao',
      'Troca de óleo do motor e filtros — ônibus 1005',
      'faltam 420 km',
      OLEO_1005,
      '2027-02-01',
    ),
  ],
};

/** O dia da massa (D = 06/10/2026): a nova validade do "Anexar" é conferida contra ele, não contra o relógio real. */
class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

describe('Alertas (016a e 017a)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;
  let abrirNova: ReturnType<typeof vi.fn>;

  /** Sem perfil, a sessão não está carregada (ninguém abre OS); com perfil, ela vem do `/api/sessao`. */
  async function abrir(url = '/alertas', perfil?: string) {
    abrirNova = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'alertas', component: Alertas },
          { path: 'motoristas/:id', component: FichaFalsa },
          { path: 'onibus/:id', component: FichaFalsa },
          { path: 'manutencao/os/:id', component: FichaFalsa },
        ]),
        { provide: AcoesDaOs, useValue: { abrirNova } },
        { provide: Relogio, useClass: RelogioDaDemo },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    if (perfil) {
      TestBed.inject(SessaoService).carregar().subscribe();
      http.expectOne('/api/sessao').flush(sessao(perfil));
    }
    harness = await RouterTestingHarness.create(url);
  }

  async function responder(corpo: PainelDeAlertas) {
    http.expectOne('/api/alertas').flush(corpo);
    await atualizar();
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  const tela = () => harness.routeNativeElement as HTMLElement;
  const numeros = () =>
    Array.from(tela().querySelectorAll('.cartao-resumo .numero')).map((e) => e.textContent!.trim());
  const subtitulos = () =>
    Array.from(tela().querySelectorAll('.cartao-resumo .sub')).map((e) => e.textContent!.trim());
  const grupos = () => Array.from(tela().querySelectorAll('.grupo-de-alertas h2')).map((e) => e.textContent!.trim());
  const textos = () => Array.from(tela().querySelectorAll('.alerta .texto')).map((e) => e.textContent!.trim());
  const cartao = (rotulo: string) =>
    Array.from(tela().querySelectorAll<HTMLButtonElement>('.cartao-resumo')).find((b) =>
      b.querySelector('.rotulo')!.textContent!.includes(rotulo),
    )!;

  it('CA-1 (016a e 017a): resumo 4 · 2 · 4 · 0, os 10 alertas nos grupos e na ordem, com prazo e data', async () => {
    await abrir();
    await responder(MASSA);

    expect(tela().querySelector('h1')!.textContent).toBe('O que vence e o que precisa de atenção');
    expect(tela().textContent).toContain('Vencimentos e alertas');
    expect(tela().textContent).not.toContain('Configurar avisos');
    expect(tela().textContent).not.toContain('versão 1a');
    expect(tela().textContent).not.toContain('Quem recebe os avisos');
    expect(numeros()).toEqual(['4', '2', '4', '0']);
    expect(subtitulos()).toEqual([
      'bloqueia nova viagem',
      'até 15 dias',
      'até 30 dias',
      'mais de 30 dias ou sem data',
    ]);
    expect(grupos()).toEqual(['Vencido', 'Crítico', 'Atenção']);
    expect(Array.from(tela().querySelectorAll('.grupo-de-alertas .contagem')).map((e) => e.textContent)).toEqual([
      '4 alertas',
      '2 alertas',
      '4 alertas',
    ]);
    expect(textos()).toEqual(MASSA.alertas.map((a) => a.texto));
    const primeira = tela().querySelector('.alerta')!;
    expect(primeira.querySelector('.dias')!.textContent).toBe('venceu há 6 dias');
    expect(primeira.querySelector('.data')!.textContent).toBe('30/09/2026');
    expect(primeira.querySelector('.chip-categoria')!.textContent).toBe('documento');
    expect(tela().querySelector('.como-funciona')!.textContent).toContain(
      'Anexar o documento renovado atualiza a validade e encerra o alerta.',
    );
  });

  it('CA-1 (042 CA-5): "Ver motorista" na linha de Rogério Campos abre a ficha dele na aba Documentos', async () => {
    await abrir();
    await responder(MASSA);
    const linha = Array.from(tela().querySelectorAll('.alerta')).find((l) =>
      l.textContent!.includes('Rogério Campos'),
    )!;
    const link = linha.querySelector<HTMLAnchorElement>('a.ver')!;
    expect(link.textContent!.trim()).toBe('Ver motorista');
    expect(link.getAttribute('href')).toBe('/motoristas/m-rogerio?aba=documentos');
    const onibus = tela().querySelector<HTMLAnchorElement>('.alerta a.ver')!;
    expect(onibus.textContent!.trim()).toBe('Ver veículo');
    // 042 CA-5: nenhum link da tela começa por /cadastros.
    expect(tela().querySelectorAll('a[href^="/cadastros"]')).toHaveLength(0);

    link.click();
    await atualizar();
    expect(router.url).toBe('/motoristas/m-rogerio?aba=documentos');
  });

  it('CA-1 (017a): linhas de preventiva com chip, "por km" ou a data do próximo, e o atalho', async () => {
    await abrir('/alertas', 'diretor');
    await responder(MASSA);
    const linha = (texto: string) =>
      Array.from(tela().querySelectorAll('.alerta')).find((l) => l.querySelector('.texto')!.textContent!.trim() === texto)!;

    const alinhamento = linha('Alinhamento e balanceamento — ônibus 1003');
    expect(alinhamento.querySelector('.chip-categoria')!.textContent).toBe('preventiva');
    expect(alinhamento.querySelector('.dias')!.textContent).toBe('vencida há 1.200 km');
    expect(alinhamento.querySelector('.data')!.textContent).toBe('por km');
    expect(alinhamento.querySelector('.ver')!.textContent!.trim()).toBe('Gerar OS');

    const freios = linha('Revisão de freios — micro 1015');
    expect(freios.querySelector('.dias')!.textContent).toBe('vencida há 150 km');
    expect(freios.querySelector('.data')!.textContent).toBe('por km');
    expect(freios.querySelector('.ver')!.textContent!.trim()).toBe('Ver OS-0238');

    const oleo = linha('Troca de óleo do motor e filtros — ônibus 1005');
    expect(oleo.querySelector('.dias')!.textContent).toBe('faltam 420 km');
    expect(oleo.querySelector('.data')!.textContent).toBe('01/02/2027');
    expect(oleo.querySelector('.ver')!.textContent!.trim()).toBe('Ver OS-0240');
    // RN-6: na Atenção, a preventiva vem depois dos documentos.
    expect(textos().slice(-2)).toEqual([
      'Curso de transporte coletivo — Thiago Santos',
      'Troca de óleo do motor e filtros — ônibus 1005',
    ]);
  });

  it('CA-3 (017a): diretor clica em "Ver OS-0238" e abre o detalhe da OS', async () => {
    await abrir('/alertas', 'diretor');
    await responder(MASSA);
    const link = Array.from(tela().querySelectorAll<HTMLAnchorElement>('a.ver')).find(
      (a) => a.textContent!.trim() === 'Ver OS-0238',
    )!;
    expect(link.getAttribute('href')).toBe('/manutencao/os/os-0238');
    link.click();
    await atualizar();
    expect(router.url).toBe('/manutencao/os/os-0238');
  });

  it('CA-3 (017a): "Gerar OS" abre o painel da 024c com o item do 1003 e, aberta a OS, a linha passa a "Ver OS-0243"', async () => {
    await abrir('/alertas', 'diretor');
    await responder(MASSA);
    abrirNova.mockResolvedValue(
      os('OS-0243', '1003', 'aberta', { tipo: 'preventiva', itensDoPlano: [ALINHAMENTO_1003] }),
    );
    const gerar = Array.from(tela().querySelectorAll<HTMLButtonElement>('button.ver')).find(
      (b) => b.textContent!.trim() === 'Gerar OS',
    )!;

    gerar.click();
    await atualizar();

    expect(abrirNova).toHaveBeenCalledWith({ item: ALINHAMENTO_1003 });
    const linha = Array.from(tela().querySelectorAll('.alerta')).find((l) =>
      l.textContent!.includes('Alinhamento e balanceamento'),
    )!;
    expect(linha.querySelector('.ver')!.textContent!.trim()).toBe('Ver OS-0243');
    expect(linha.querySelector('.ver')!.getAttribute('href')).toBe('/manutencao/os/os-0243');
    expect(tela().querySelectorAll('button.ver')).toHaveLength(0);
    // Sem recarregar a página.
    http.expectNone('/api/alertas');
  });

  it('CA-3 (017a): fechar o painel sem abrir a OS deixa o "Gerar OS"', async () => {
    await abrir('/alertas', 'manutencao');
    await responder(MASSA);
    abrirNova.mockResolvedValue(null);
    const gerar = tela().querySelector<HTMLButtonElement>('button.ver')!;
    expect(gerar.textContent!.trim()).toBe('Gerar OS');
    gerar.click();
    await atualizar();
    expect(tela().querySelector<HTMLButtonElement>('button.ver')!.textContent!.trim()).toBe('Gerar OS');
  });

  for (const perfil of ['administrativo', 'trafego']) {
    it(`CA-3 (017a): ${perfil} vê "Ver plano" no 1003, que abre a ficha em "Problemas e consertos" (042 CA-5), e "Ver OS-0238" no 1015`, async () => {
      await abrir('/alertas', perfil);
      await responder(MASSA);
      expect(tela().querySelectorAll('button.ver')).toHaveLength(0);
      const verPlano = Array.from(tela().querySelectorAll<HTMLAnchorElement>('a.ver')).find(
        (a) => a.textContent!.trim() === 'Ver plano',
      )!;
      expect(verPlano.closest('.alerta')!.textContent).toContain('Alinhamento e balanceamento — ônibus 1003');
      expect(verPlano.getAttribute('href')).toBe('/onibus/o1003?aba=problemas');
      expect(
        Array.from(tela().querySelectorAll('a.ver')).some((a) => a.textContent!.trim() === 'Ver OS-0238'),
      ).toBe(true);

      verPlano.click();
      await atualizar();
      expect(router.url).toBe('/onibus/o1003?aba=problemas');
    });
  }

  it('CA-2: o cartão Vencido filtra, fica com contorno e vai para o endereço; de novo, tira', async () => {
    await abrir();
    await responder(MASSA);

    cartao('Vencido').click();
    await atualizar();
    expect(router.url).toBe('/alertas?severidade=vencido');
    expect(grupos()).toEqual(['Vencido']);
    expect(cartao('Vencido').classList).toContain('ativo');
    expect(cartao('Vencido').getAttribute('aria-pressed')).toBe('true');

    cartao('Vencido').click();
    await atualizar();
    expect(router.url).toBe('/alertas');
    expect(grupos()).toEqual(['Vencido', 'Crítico', 'Atenção']);
  });

  it('CA-2: Planejamento sem alertas mostra "Nenhum alerta nesta categoria." e "Limpar filtros" volta aos 10', async () => {
    await abrir();
    await responder(MASSA);

    cartao('Planejamento').click();
    await atualizar();
    expect(tela().textContent).toContain('Nenhum alerta nesta categoria.');
    const limpar = Array.from(tela().querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent!.trim() === 'Limpar filtros',
    )!;
    limpar.click();
    await atualizar();
    expect(textos()).toHaveLength(10);
    expect(router.url).toBe('/alertas');
  });

  const chip = (rotulo: string) =>
    Array.from(tela().querySelectorAll<HTMLButtonElement>('.chip')).find((c) => c.textContent!.includes(rotulo))!;

  it('CA-2 (017a): "Preventiva" filtra as 3 preventivas, "Documento" as 7, e "contrato" continua "Em breve"', async () => {
    await abrir();
    await responder(MASSA);
    const preventiva = chip('preventiva');
    expect(preventiva.getAttribute('aria-disabled')).toBeNull();
    expect(preventiva.textContent).not.toContain('Em breve');

    preventiva.click();
    await atualizar();
    expect(preventiva.getAttribute('aria-pressed')).toBe('true');
    expect(textos()).toEqual([
      'Alinhamento e balanceamento — ônibus 1003',
      'Revisão de freios — micro 1015',
      'Troca de óleo do motor e filtros — ônibus 1005',
    ]);
    expect(grupos()).toEqual(['Vencido', 'Atenção']);

    chip('documento').click();
    await atualizar();
    expect(textos()).toHaveLength(7);
    expect(textos()).not.toContain('Revisão de freios — micro 1015');

    // 047c: "jornada" passou a existir; "contrato" continua "Em breve".
    const contrato = chip('contrato');
    expect(contrato.getAttribute('aria-disabled')).toBe('true');
    expect(contrato.textContent).toContain('Em breve');
    expect(contrato.textContent).not.toMatch(/\d/);
    // Polimento: a dica é só a do passar do mouse, sem o balão do navegador.
    expect(contrato.hasAttribute('title')).toBe(false);
    expect(contrato.querySelector('.dica')!.getAttribute('aria-hidden')).toBe('true');
    contrato.click();
    await atualizar();
    expect(textos()).toHaveLength(7);
  });

  it('CA-2 (017a): "Preventiva" com o cartão Crítico mostra "Nenhum alerta nesta categoria." e "Limpar filtros"', async () => {
    await abrir();
    await responder(MASSA);
    chip('preventiva').click();
    cartao('Crítico').click();
    await atualizar();
    expect(tela().textContent).toContain('Nenhum alerta nesta categoria.');
    Array.from(tela().querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent!.trim() === 'Limpar filtros')!
      .click();
    await atualizar();
    expect(textos()).toHaveLength(10);
  });

  it('CA-2 (017a) e 047c: "Como funciona" diz "até 30 dias, preventiva próxima ou jornada acima do limite"', async () => {
    await abrir();
    await responder(MASSA);
    const comoFunciona = (classe: string) =>
      tela().querySelector(`.como-funciona .${classe}`)!.textContent!.replace(/\s+/g, ' ');
    expect(comoFunciona('atencao')).toContain('Atenção — até 30 dias, preventiva próxima ou jornada acima do limite.');
    // Polimento: a escala existe (015a); o Vencido volta a citá-la.
    expect(comoFunciona('vencido')).toContain('não entra em nova viagem; as já escaladas viram alerta na escala.');
  });

  it('CA-9 (017a): "Preventiva" numa empresa sem preventiva vencida nem próxima mostra "Nenhum alerta nesta categoria."', async () => {
    await abrir();
    await responder({ ...MASSA, alertas: MASSA.alertas.filter((a) => a.categoria === 'documento') });
    chip('preventiva').click();
    await atualizar();
    expect(tela().textContent).toContain('Nenhum alerta nesta categoria.');
    expect(
      Array.from(tela().querySelectorAll('button')).some((b) => b.textContent!.trim() === 'Limpar filtros'),
    ).toBe(true);
  });

  it('CA-6: aberta com ?severidade=vencido (link do cartão do Início), só o grupo Vencido', async () => {
    await abrir('/alertas?severidade=vencido');
    await responder(MASSA);
    expect(grupos()).toEqual(['Vencido']);
    expect(cartao('Vencido').classList).toContain('ativo');
  });

  it('CA-7: subtítulos com as faixas da empresa', async () => {
    await abrir();
    await responder({
      criticoDias: 7,
      atencaoDias: 20,
      alertas: [alerta('atencao', 'Seguro APP/RC — ônibus 9812', '10 dias', '2026-10-16', 'veiculo', 'b1')],
    });
    expect(subtitulos()).toEqual(['bloqueia nova viagem', 'até 7 dias', 'até 20 dias', 'mais de 20 dias ou sem data']);
    expect(numeros()).toEqual(['0', '0', '1', '0']);
    expect(tela().querySelector('.como-funciona')!.textContent).toContain('vence em até 7 dias');
  });

  it('CA-3: "sem data" em Planejamento, com "sem data — completar" e sem data', async () => {
    await abrir();
    await responder({
      criticoDias: 15,
      atencaoDias: 30,
      alertas: [alerta('planejamento', 'CRLV — ônibus 1019', 'sem data — completar', null, 'veiculo', 'v1019')],
    });
    expect(grupos()).toEqual(['Planejamento']);
    expect(tela().querySelector('.alerta .dias')!.textContent).toBe('sem data — completar');
    expect(tela().querySelector('.alerta .data')!.textContent).toBe('');
  });

  it('CA-8: carregando mostra os grupos-esqueleto', async () => {
    await abrir();
    harness.detectChanges();
    expect(tela().querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(tela().querySelectorAll('.grupo-de-alertas.esqueleto').length).toBeGreaterThan(0);
    http.expectOne('/api/alertas').flush(MASSA);
  });

  it('CA-8: erro mostra a mensagem e "Tentar de novo" carrega outra vez', async () => {
    await abrir();
    http.expectOne('/api/alertas').flush(null, { status: 0, statusText: 'Sem conexão' });
    await atualizar();
    expect(tela().textContent).toContain(
      'Não foi possível carregar os alertas. Verifique sua conexão e tente de novo.',
    );
    Array.from(tela().querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.textContent!.trim() === 'Tentar de novo')!
      .click();
    await responder(MASSA);
    expect(textos()).toHaveLength(10);
  });

  it('CA-8: empresa sem alertas mostra "Nenhum documento vencido ou perto de vencer."', async () => {
    await abrir();
    await responder({ criticoDias: 15, atencaoDias: 30, alertas: [] });
    expect(tela().textContent).toContain('Nenhum documento vencido ou perto de vencer.');
    expect(numeros()).toEqual(['0', '0', '0', '0']);
  });

  it('RN-5: 403 mostra "sem permissão"', async () => {
    await abrir();
    http.expectOne('/api/alertas').flush(null, { status: 403, statusText: 'Proibido' });
    await atualizar();
    expect(tela().textContent).toContain('Acesso não autorizado');
  });

  it('047c CA-6: a infração da jornada entra na Atenção, com o chip "jornada" e "Ver espelho" no dia', async () => {
    const infracao: Alerta = {
      severidade: 'atencao',
      categoria: 'jornada',
      texto: 'Descanso curto em 30/09 — Paulo Barbosa',
      prazo: 'Infração de jornada',
      validade: '2026-09-30',
      complemento: null,
      donoTipo: 'motorista',
      donoId: 'm-paulo',
      detalhe: {
        motorista: 'm-paulo',
        mes: '2026-09',
        dia: '2026-09-30',
        tipo: 'descanso',
        frase: 'Descansou só 9:50 nas 24 horas antes da entrada das 07:10 (das 21:20 de 29/09 às 07:10). Mínimo: 11:00.',
      } as unknown as Alerta['detalhe'],
    };
    await abrir();
    await responder({ ...MASSA, alertas: [...MASSA.alertas, infracao] });
    const linha = Array.from(tela().querySelectorAll('.alerta')).find((l) =>
      l.textContent!.includes('Descanso curto em 30/09'),
    )!;
    expect(linha.closest('.grupo-de-alertas')!.getAttribute('aria-label')).toBe('Atenção');
    expect(linha.querySelector('.chip-categoria')!.textContent!.trim()).toBe('jornada');
    expect(linha.querySelector('.dias')!.textContent!.trim()).toBe('Infração de jornada');
    expect(linha.querySelector('.data')!.textContent!.trim()).toBe('30/09/2026');
    const ver = linha.querySelector('a.ver')!;
    expect(ver.textContent!.trim()).toBe('Ver espelho');
    expect(ver.getAttribute('href')).toBe('/ponto/m-paulo?mes=2026-09&dia=2026-09-30');
    expect(linha.querySelector('button.anexar')).toBeNull();

    chip('jornada').click();
    await atualizar();
    expect(textos()).toEqual(['Descanso curto em 30/09 — Paulo Barbosa']);
  });

  describe('033a: fiel ao design e "Anexar"', () => {
    const linha = (texto: string) =>
      Array.from(tela().querySelectorAll<HTMLElement>('.alerta')).find(
        (l) => l.querySelector('.texto')!.textContent!.trim() === texto,
      )!;
    const anexar = (texto: string) => linha(texto).querySelector<HTMLButtonElement>('button.anexar');
    const modal = () => document.querySelector<HTMLElement>('mv-modal-do-documento');
    const SEGURO = 'Seguro APP/RC — ônibus 1003';
    const SEM_O_SEGURO: PainelDeAlertas = { ...MASSA, alertas: MASSA.alertas.filter((a) => a.texto !== SEGURO) };

    async function digitarNoModal(valor: string) {
      const campo = modal()!.querySelector<HTMLInputElement>('.campo input')!;
      campo.value = valor;
      campo.dispatchEvent(new Event('input'));
      campo.dispatchEvent(new Event('blur'));
      await atualizar();
    }

    const botaoDoModal = (rotulo: string) =>
      Array.from(modal()!.querySelectorAll<HTMLButtonElement>('button')).find(
        (b) => b.textContent!.trim() === rotulo,
      )!;

    async function abrirOModal(texto = SEGURO) {
      const botao = anexar(texto)!;
      botao.focus();
      botao.click();
      await atualizar();
      return botao;
    }

    afterEach(() => {
      TestBed.inject(AvisosService).fechar();
    });

    it('CA-1 e CA-7: cabeçalho com "Exportar" indisponível e "Em breve", sem "Configurar avisos" nem "versão 1a"', async () => {
      await abrir('/alertas', 'diretor');
      await responder(MASSA);
      const cabecalho = tela().querySelector('.cabecalho')!;
      expect(cabecalho.querySelector('.subtitulo')!.textContent!.trim()).toBe('Vencimentos e alertas');
      const exportar = cabecalho.querySelector<HTMLButtonElement>('.botao-claro')!;
      expect(exportar.textContent).toContain('Exportar');
      expect(exportar.getAttribute('aria-disabled')).toBe('true');
      expect(exportar.querySelector('.mv-somente-leitor')!.textContent).toBe(' (em breve)');
      expect(exportar.querySelector('.dica')!.textContent).toBe('Em breve');
      expect(cabecalho.textContent).not.toContain('Configurar avisos');
      // CA-7: clicar não faz nada. A situação da conferência de prazos (017b) e a situação de hoje do Rogério
      // (044, a segunda chamada) foram pedidas ao abrir a tela.
      http.match('/api/prazos/conferencia');
      http.match('/api/escala/afastar-pelo-alerta?motoristas=m-rogerio');
      exportar.click();
      await atualizar();
      expect(router.url).toBe('/alertas');
      http.expectNone(() => true);
    });

    it('CA-1: o diretor não vê "Anexar"; todas as linhas de documento têm "Ver veículo"/"Ver motorista"', async () => {
      await abrir('/alertas', 'diretor');
      await responder(MASSA);
      expect(tela().querySelectorAll('button.anexar')).toHaveLength(0);
      const documentos = MASSA.alertas.filter((a) => a.categoria === 'documento');
      for (const a of documentos) {
        expect(linha(a.texto).querySelector('a.ver')!.textContent!.trim()).toBe(
          a.donoTipo === 'veiculo' ? 'Ver veículo' : 'Ver motorista',
        );
      }
      const seguro = linha(SEGURO);
      expect(seguro.querySelector('.dias')!.textContent).toBe('9 dias');
      expect(seguro.querySelector('.data')!.textContent).toBe('15/10/2026');
      // RN-6: o prazo fica no mesmo bloco do texto, e os botões à direita.
      expect(seguro.querySelector('.corpo .prazo')).not.toBeNull();
      expect(seguro.querySelector('.acoes-do-alerta a.ver')).not.toBeNull();
      expect(linha('Exame toxicológico — Rogério Campos').querySelector('.dias')!.textContent).toBe('venceu ontem');
    });

    it('CA-1 (RN-9): "Como funciona" com os textos do design que existem hoje', async () => {
      await abrir();
      await responder(MASSA);
      const texto = tela().querySelector('.como-funciona')!.textContent!.replace(/\s+/g, ' ');
      expect(texto).toContain('Crítico — vence em até 15 dias.');
      // 047c: as infrações da jornada existem; o texto do design volta inteiro.
      expect(texto).toContain('Atenção — até 30 dias, preventiva próxima ou jornada acima do limite.');
      expect(texto).toContain('Planejamento — mais de 30 dias ou sem data.');
      expect(texto).toContain('Anexar o documento renovado atualiza a validade e encerra o alerta.');
      expect(texto).not.toContain('renovação de contrato');
      expect(texto).not.toContain('Os prazos são configuráveis.');
    });

    it('CA-7 (RN-4): chips na ordem do design, com "problema" entre "Todas" e "documento", e os outros "Em breve"', async () => {
      await abrir();
      await responder(MASSA);
      const chips = Array.from(tela().querySelectorAll('.categorias .chip')).map((c) =>
        c.childNodes[0].textContent!.trim(),
      );
      expect(chips).toEqual([
        'Todas',
        'problema',
        'documento',
        'preventiva',
        'jornada',
        'contrato',
        'frota',
        'consumo',
        'multa',
      ]);
      for (const rotulo of ['contrato', 'frota', 'consumo', 'multa']) {
        expect(chip(rotulo).getAttribute('aria-disabled')).toBe('true');
      }
      expect(chip('jornada').getAttribute('aria-disabled')).toBeNull();
    });

    /** A segunda chamada da 044: a situação de hoje do Rogério (exame vencido), pela Escala. */
    async function situacaoDoRogerio(afastar: boolean, afastado = false) {
      http.expectOne('/api/escala/afastar-pelo-alerta?motoristas=m-rogerio').flush([
        { motoristaId: 'm-rogerio', contexto: afastado ? 'Sai da escala às 06:50' : 'Escalado hoje às 21:05', afastar, afastado },
      ]);
      await atualizar();
    }

    it('CA-3: a administradora vê "Anexar" nas 7 linhas de documento e em nenhuma de preventiva', async () => {
      await abrir('/alertas', 'administrador');
      await responder(MASSA);
      // 044: sem o Rogério escalado hoje, a linha dele continua com "Anexar".
      await situacaoDoRogerio(false);
      expect(tela().querySelectorAll('button.anexar')).toHaveLength(7);
      for (const a of MASSA.alertas) {
        expect(anexar(a.texto) === null).toBe(a.categoria === 'preventiva');
      }
      // Na ordem do design: o atalho grafite e depois "Anexar".
      const acoes = Array.from(linha(SEGURO).querySelectorAll('.acoes-do-alerta > *')).map((e) =>
        e.textContent!.trim(),
      );
      expect(acoes).toEqual(['Ver veículo', 'Anexar']);
      expect(anexar(SEGURO)!.getAttribute('aria-label')).toBe('Anexar: Seguro APP/RC — ônibus 1003');
    });

    it('CA-3 (mudado pela 044): com o Rogério escalado hoje, a linha dele tem "Afastar" no lugar de "Anexar": 6 linhas com "Anexar"', async () => {
      await abrir('/alertas', 'administrador');
      await responder(MASSA);
      await situacaoDoRogerio(true);
      expect(tela().querySelectorAll('button.anexar')).toHaveLength(6);
      expect(anexar('Exame toxicológico — Rogério Campos')).toBeNull();
      expect(linha('Exame toxicológico — Rogério Campos').querySelector('button.afastar')!.textContent!.trim()).toBe(
        'Afastar',
      );
    });

    for (const perfil of ['administrativo', 'trafego', 'manutencao']) {
      it(`CA-5: ${perfil} não vê "Anexar"`, async () => {
        await abrir('/alertas', perfil);
        await responder(MASSA);
        expect(tela().querySelectorAll('button.anexar')).toHaveLength(0);
      });
    }

    it('CA-5 (mudado pela 044): o tráfego não vê "Anexar", mas vê "Afastar" na linha do Rogério escalado', async () => {
      await abrir('/alertas', 'trafego');
      await responder(MASSA);
      await situacaoDoRogerio(true);
      expect(tela().querySelectorAll('button.anexar')).toHaveLength(0);
      expect(tela().querySelectorAll('button.afastar')).toHaveLength(1);
    });

    it('CA-3: anexar o seguro do 1003 encerra o alerta: aviso, resumo 4 · 1 · 4 · 0 e total 9, sem recarregar', async () => {
      await abrir('/alertas', 'administrador');
      await responder(MASSA);
      TestBed.inject(AlertasService).totalNoTopo.set(10);
      await abrirOModal();

      expect(modal()!.querySelector('h2')!.textContent!.trim()).toBe('Anexar documento renovado');
      expect(modal()!.querySelector('.sub')!.textContent!.trim()).toBe(SEGURO);
      expect(modal()!.querySelector('.area')).not.toBeNull();
      expect(modal()!.querySelector('.campo')!.textContent).toContain('Nova validade');
      await digitarNoModal('15/10/2027');
      const arquivo = new File(['%PDF-1.4'], 'seguro-1003.pdf', { type: 'application/pdf' });
      const input = modal()!.querySelector<HTMLInputElement>('input[type="file"]')!;
      Object.defineProperty(input, 'files', { value: [arquivo], configurable: true });
      input.dispatchEvent(new Event('change'));
      await atualizar();
      botaoDoModal('Salvar e encerrar alerta').click();

      const envio = http.expectOne('/api/onibus/v1003/documentos');
      const corpo = envio.request.body as FormData;
      expect(corpo.get('tipoId')).toBe('t-Seguro APP/RC');
      expect(corpo.get('documentoAtual')).toBe('d-v1003-Seguro APP/RC');
      expect(corpo.get('validade')).toBe('2027-10-15');
      expect((corpo.get('arquivo') as File).name).toBe('seguro-1003.pdf');
      envio.flush({ linha: {}, renovacao: true, situacao: {} });
      await atualizar();
      await responder(SEM_O_SEGURO);

      expect(modal()).toBeNull();
      expect(textos()).not.toContain(SEGURO);
      expect(numeros()).toEqual(['4', '1', '4', '0']);
      expect(TestBed.inject(AlertasService).totalNoTopo()).toBe(9);
      expect(TestBed.inject(AvisosService).atual()!.texto).toBe(
        '✓ Documento anexado e validade atualizada. Alerta encerrado.',
      );
      // Sem "Desfazer" (RN-8).
      expect(TestBed.inject(AvisosService).atual()!.acao).toBeUndefined();
    });

    it('CA-4: nova validade ainda na faixa: aviso sem "Alerta encerrado." e a linha continua em Crítico', async () => {
      await abrir('/alertas', 'administrador');
      await responder(MASSA);
      await abrirOModal();
      await digitarNoModal('20/10/2026');
      botaoDoModal('Salvar e encerrar alerta').click();
      http.expectOne('/api/onibus/v1003/documentos').flush({ linha: {}, renovacao: true, situacao: {} });
      await atualizar();
      const seguro = alerta('critico', SEGURO, '14 dias', '2026-10-20', 'veiculo', 'v1003');
      await responder({ ...MASSA, alertas: MASSA.alertas.map((a) => (a.texto === SEGURO ? seguro : a)) });

      expect(TestBed.inject(AvisosService).atual()!.texto).toBe('✓ Documento anexado e validade atualizada.');
      expect(linha(SEGURO).querySelector('.dias')!.textContent).toBe('14 dias');
      expect(linha(SEGURO).querySelector('.data')!.textContent).toBe('20/10/2026');
      expect(linha(SEGURO).closest('.grupo-de-alertas')!.querySelector('h2')!.textContent).toBe('Crítico');
    });

    it('CA-4: data passada mostra a mensagem da 011a e o botão continua desabilitado', async () => {
      await abrir('/alertas', 'administrador');
      await responder(MASSA);
      await abrirOModal();
      await digitarNoModal('01/10/2026');
      expect(modal()!.querySelector('.erro')!.textContent).toContain('A nova validade precisa ser depois de hoje');
      expect(botaoDoModal('Salvar e encerrar alerta').disabled).toBe(true);
    });

    it('CA-4: "Cancelar" fecha sem gravar e o foco volta ao "Anexar" da linha', async () => {
      await abrir('/alertas', 'administrador');
      await responder(MASSA);
      const botao = await abrirOModal();
      await digitarNoModal('15/10/2027');
      botaoDoModal('Cancelar').click();
      await atualizar();
      await new Promise((r) => setTimeout(r));

      expect(modal()).toBeNull();
      http.expectNone('/api/onibus/v1003/documentos');
      http.expectNone('/api/alertas');
      expect(document.activeElement).toBe(botao);
      expect(TestBed.inject(AvisosService).atual()).toBeNull();
    });

    it('CA-4: na linha "sem data — completar", "Anexar" abre "Informar documento" sem documento atual', async () => {
      await abrir('/alertas', 'administrador');
      await responder({
        criticoDias: 15,
        atencaoDias: 30,
        alertas: [alerta('planejamento', 'CRLV — ônibus 1019', 'sem data — completar', null, 'veiculo', 'v1019')],
      });
      await abrirOModal('CRLV — ônibus 1019');
      expect(modal()!.querySelector('h2')!.textContent!.trim()).toBe('Informar documento');
      await digitarNoModal('10/03/2027');
      botaoDoModal('Salvar').click();
      const envio = http.expectOne('/api/onibus/v1019/documentos');
      expect((envio.request.body as FormData).has('documentoAtual')).toBe(false);
      envio.flush({ linha: {}, renovacao: false, situacao: {} });
      await atualizar();
      await responder({ criticoDias: 15, atencaoDias: 30, alertas: [] });
      expect(tela().textContent).toContain('Nenhum documento vencido ou perto de vencer.');
      expect(TestBed.inject(AlertasService).totalNoTopo()).toBe(0);
    });

    it('CA-4 (mudado pela 044): no exame toxicológico, depois do afastamento, o modal manda para a rota do motorista', async () => {
      await abrir('/alertas', 'administrador');
      await responder(MASSA);
      // 044: enquanto ele está escalado, a linha tem "Afastar"; depois do afastamento, volta o "Anexar".
      await situacaoDoRogerio(false, true);
      await abrirOModal('Exame toxicológico — Rogério Campos');
      await digitarNoModal('05/10/2027');
      botaoDoModal('Salvar e encerrar alerta').click();
      http
        .expectOne('/api/motoristas/m-rogerio/documentos')
        .flush({ linha: {}, renovacao: true, situacao: {} });
      await atualizar();
      await responder({
        ...MASSA,
        alertas: MASSA.alertas.filter((a) => a.texto !== 'Exame toxicológico — Rogério Campos'),
      });
      expect(numeros()).toEqual(['3', '2', '4', '0']);
    });

    it('CA-9: a rede cai ao salvar: o modal continua com o que foi digitado e a lista não muda', async () => {
      await abrir('/alertas', 'administrador');
      await responder(MASSA);
      await abrirOModal();
      await digitarNoModal('15/10/2027');
      botaoDoModal('Salvar e encerrar alerta').click();
      http
        .expectOne('/api/onibus/v1003/documentos')
        .flush(null, { status: 0, statusText: 'Sem conexão' });
      await atualizar();

      expect(modal()).not.toBeNull();
      expect(modal()!.querySelector<HTMLInputElement>('.campo input')!.value).toBe('15/10/2027');
      expect(modal()!.querySelector('.falha')!.textContent!.trim()).toBe(
        'Não foi possível salvar agora. Verifique sua conexão e tente de novo.',
      );
      http.expectNone('/api/alertas');
      expect(textos()).toContain(SEGURO);
      expect(numeros()).toEqual(['4', '2', '4', '0']);
    });

    it('CA-4 e CA-9: 409 de renovação simultânea mostra a mensagem da 011a e a lista não muda', async () => {
      await abrir('/alertas', 'administrador');
      await responder(MASSA);
      await abrirOModal();
      await digitarNoModal('15/10/2027');
      botaoDoModal('Salvar e encerrar alerta').click();
      const mensagem =
        'Este documento foi atualizado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.';
      http
        .expectOne('/api/onibus/v1003/documentos')
        .flush({ title: mensagem }, { status: 409, statusText: 'conflito' });
      await atualizar();
      expect(modal()!.querySelector('.falha')!.textContent!.trim()).toBe(mensagem);
      http.expectNone('/api/alertas');
    });
  });

  it('035 RN-8 e CA-7: "Configurar avisos" só para o administrador, levando aos prazos', async () => {
    await abrir('/alertas', 'administrador');
    await responder(MASSA);
    const link = Array.from(tela().querySelectorAll<HTMLAnchorElement>('a')).find(
      (a) => a.textContent!.trim() === 'Configurar avisos',
    )!;
    expect(link.getAttribute('href')).toBe('/configuracoes?secao=prazos');

    for (const perfil of ['diretor', 'administrativo', 'trafego', 'manutencao']) {
      TestBed.resetTestingModule();
      await abrir('/alertas', perfil);
      await responder(MASSA);
      expect(tela().textContent).not.toContain('Configurar avisos');
    }
  });
});
