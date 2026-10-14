import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AcoesDaOs } from '../manutencao/acoes-da-os';
import { ItemDoPlano } from '../manutencao/manutencao';
import { item, os, sessao } from '../manutencao/os-de-teste';
import { SessaoService } from '../nucleo/sessao';
import { Alertas } from './alertas';
import { Alerta, PainelDeAlertas } from './alertas-api';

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
  return { severidade, categoria: 'documento', texto, prazo, validade, donoTipo, donoId, complemento: null, detalhe: null };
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
    alerta('vencido', 'Licença de fretamento — ônibus 1011', 'vencido há 6 dias', '2026-09-30', 'veiculo', 'v1011'),
    alerta('vencido', 'Exame toxicológico — Rogério Campos', 'vencido há 1 dia', '2026-10-05', 'motorista', 'm-rogerio'),
    preventiva('vencido', 'Alinhamento e balanceamento — ônibus 1003', 'vencida há 1.200 km', ALINHAMENTO_1003),
    preventiva('vencido', 'Revisão de freios — micro 1015', 'vencida há 150 km', FREIOS_1015),
    alerta('critico', 'Seguro APP/RC — ônibus 1003', 'vence em 9 dias', '2026-10-15', 'veiculo', 'v1003'),
    alerta('critico', 'CNH — Sabrina Silva', 'vence em 14 dias', '2026-10-20', 'motorista', 'm-sabrina'),
    alerta('atencao', 'Aferição do cronotacógrafo — ônibus 1006', 'vence em 22 dias', '2026-10-28', 'veiculo', 'v1006'),
    alerta('atencao', 'CRLV — micro 1014', 'vence em 25 dias', '2026-10-31', 'veiculo', 'v1014'),
    alerta('atencao', 'Curso de transporte coletivo — Thiago Santos', 'vence em 28 dias', '2026-11-03', 'motorista', 'm-thiago'),
    preventiva(
      'atencao',
      'Troca de óleo do motor e filtros — ônibus 1005',
      'faltam 420 km',
      OLEO_1005,
      '2027-02-01',
    ),
  ],
};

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
          { path: 'cadastros/motoristas/:id', component: FichaFalsa },
          { path: 'cadastros/onibus/:id', component: FichaFalsa },
          { path: 'manutencao/os/:id', component: FichaFalsa },
        ]),
        { provide: AcoesDaOs, useValue: { abrirNova } },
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
    expect(tela().textContent).not.toContain('Exportar');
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
    expect(primeira.querySelector('.dias')!.textContent).toBe('vencido há 6 dias');
    expect(primeira.querySelector('.data')!.textContent).toBe('30/09/2026');
    expect(primeira.querySelector('.chip-categoria')!.textContent).toBe('documento');
    expect(tela().querySelector('.como-funciona')!.textContent).toContain(
      'Renovar o documento na ficha atualiza a validade e tira o alerta.',
    );
  });

  it('CA-1: "Ver motorista" na linha de Rogério Campos abre a ficha dele na aba Documentos', async () => {
    await abrir();
    await responder(MASSA);
    const linha = Array.from(tela().querySelectorAll('.alerta')).find((l) =>
      l.textContent!.includes('Rogério Campos'),
    )!;
    const link = linha.querySelector<HTMLAnchorElement>('a.ver')!;
    expect(link.textContent!.trim()).toBe('Ver motorista');
    expect(link.getAttribute('href')).toBe('/cadastros/motoristas/m-rogerio?aba=documentos');
    const onibus = tela().querySelector<HTMLAnchorElement>('.alerta a.ver')!;
    expect(onibus.textContent!.trim()).toBe('Ver veículo');

    link.click();
    await atualizar();
    expect(router.url).toBe('/cadastros/motoristas/m-rogerio?aba=documentos');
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
    it(`CA-3 (017a): ${perfil} vê "Ver plano" no 1003, que abre a ficha na aba Manutenção, e "Ver OS-0238" no 1015`, async () => {
      await abrir('/alertas', perfil);
      await responder(MASSA);
      expect(tela().querySelectorAll('button.ver')).toHaveLength(0);
      const verPlano = Array.from(tela().querySelectorAll<HTMLAnchorElement>('a.ver')).find(
        (a) => a.textContent!.trim() === 'Ver plano',
      )!;
      expect(verPlano.closest('.alerta')!.textContent).toContain('Alinhamento e balanceamento — ônibus 1003');
      expect(verPlano.getAttribute('href')).toBe('/cadastros/onibus/o1003?aba=manutencao');
      expect(
        Array.from(tela().querySelectorAll('a.ver')).some((a) => a.textContent!.trim() === 'Ver OS-0238'),
      ).toBe(true);

      verPlano.click();
      await atualizar();
      expect(router.url).toBe('/cadastros/onibus/o1003?aba=manutencao');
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

  it('CA-2 (017a): "Preventiva" filtra as 3 preventivas, "Documento" as 7, e "Jornada" continua "Em breve"', async () => {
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

    const jornada = chip('jornada');
    expect(jornada.getAttribute('aria-disabled')).toBe('true');
    expect(jornada.textContent).toContain('Em breve');
    expect(jornada.textContent).not.toMatch(/\d/);
    // Polimento: a dica é só a do passar do mouse, sem o balão do navegador.
    expect(jornada.hasAttribute('title')).toBe(false);
    expect(jornada.querySelector('.dica')!.getAttribute('aria-hidden')).toBe('true');
    jornada.click();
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

  it('CA-2 (017a): "Como funciona" diz "até 30 dias ou preventiva próxima" na Atenção', async () => {
    await abrir();
    await responder(MASSA);
    const comoFunciona = (classe: string) =>
      tela().querySelector(`.como-funciona .${classe}`)!.textContent!.replace(/\s+/g, ' ');
    expect(comoFunciona('atencao')).toContain('Atenção — até 30 dias ou preventiva próxima.');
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
      alertas: [alerta('atencao', 'Seguro APP/RC — ônibus 9812', 'vence em 10 dias', '2026-10-16', 'veiculo', 'b1')],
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
