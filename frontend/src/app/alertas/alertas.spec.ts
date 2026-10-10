import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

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
  return { severidade, categoria: 'documento', texto, prazo, validade, donoTipo, donoId };
}

/** Os 7 alertas da massa em 06/10/2026 (016a, "Números da massa"). */
const MASSA: PainelDeAlertas = {
  criticoDias: 15,
  atencaoDias: 30,
  alertas: [
    alerta('vencido', 'Licença de fretamento — ônibus 1011', 'vencido há 6 dias', '2026-09-30', 'veiculo', 'v1011'),
    alerta('vencido', 'Exame toxicológico — Rogério Campos', 'vencido há 1 dia', '2026-10-05', 'motorista', 'm-rogerio'),
    alerta('critico', 'Seguro APP/RC — ônibus 1003', 'vence em 9 dias', '2026-10-15', 'veiculo', 'v1003'),
    alerta('critico', 'CNH — Sabrina Silva', 'vence em 14 dias', '2026-10-20', 'motorista', 'm-sabrina'),
    alerta('atencao', 'Aferição do cronotacógrafo — ônibus 1006', 'vence em 22 dias', '2026-10-28', 'veiculo', 'v1006'),
    alerta('atencao', 'CRLV — micro 1014', 'vence em 25 dias', '2026-10-31', 'veiculo', 'v1014'),
    alerta('atencao', 'Curso de transporte coletivo — Thiago Santos', 'vence em 28 dias', '2026-11-03', 'motorista', 'm-thiago'),
  ],
};

describe('Alertas (016a)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  async function abrir(url = '/alertas') {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'alertas', component: Alertas },
          { path: 'cadastros/motoristas/:id', component: FichaFalsa },
          { path: 'cadastros/onibus/:id', component: FichaFalsa },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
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

  it('CA-1: resumo 2 · 2 · 3 · 0, os 7 alertas nos grupos e na ordem, com prazo e data', async () => {
    await abrir();
    await responder(MASSA);

    expect(tela().querySelector('h1')!.textContent).toBe('O que vence e o que precisa de atenção');
    expect(tela().textContent).toContain('Vencimentos e alertas');
    expect(tela().textContent).not.toContain('Configurar avisos');
    expect(tela().textContent).not.toContain('Exportar');
    expect(tela().textContent).not.toContain('Quem recebe os avisos');
    expect(numeros()).toEqual(['2', '2', '3', '0']);
    expect(subtitulos()).toEqual([
      'bloqueia nova viagem',
      'até 15 dias',
      'até 30 dias',
      'mais de 30 dias ou sem data',
    ]);
    expect(grupos()).toEqual(['Vencido', 'Crítico', 'Atenção']);
    expect(Array.from(tela().querySelectorAll('.grupo-de-alertas .contagem')).map((e) => e.textContent)).toEqual([
      '2 alertas',
      '2 alertas',
      '3 alertas',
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

  it('CA-2: Planejamento sem alertas mostra "Nenhum alerta nesta categoria." e "Limpar filtros" volta aos 7', async () => {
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
    expect(textos()).toHaveLength(7);
    expect(router.url).toBe('/alertas');
  });

  it('CA-2: "Preventiva" fica indisponível, com "Em breve", sem número, e não filtra', async () => {
    await abrir();
    await responder(MASSA);
    const preventiva = Array.from(tela().querySelectorAll<HTMLButtonElement>('.chip')).find((c) =>
      c.textContent!.includes('preventiva'),
    )!;
    expect(preventiva.getAttribute('aria-disabled')).toBe('true');
    expect(preventiva.textContent).toContain('Em breve');
    expect(preventiva.textContent).not.toMatch(/\d/);
    // Polimento: a dica é só a do passar do mouse, sem o balão do navegador.
    expect(preventiva.hasAttribute('title')).toBe(false);
    expect(preventiva.querySelector('.dica')!.getAttribute('aria-hidden')).toBe('true');
    // Polimento: a escala existe (015a); o Vencido volta a citá-la.
    expect(tela().querySelector('.como-funciona .vencido')!.textContent!.replace(/\s+/g, ' ')).toContain(
      'não entra em nova viagem; as já escaladas viram alerta na escala.',
    );

    preventiva.click();
    await atualizar();
    expect(textos()).toHaveLength(7);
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
    expect(textos()).toHaveLength(7);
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
});
