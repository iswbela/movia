import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Alerta, AlertasService, PainelDeAlertas } from '../alertas/alertas-api';
import { ItemDoPlano } from '../manutencao/manutencao';
import { MenuDoSino, destinoDoAlerta, maisUrgentes, seloDoAlerta } from './menu-do-sino';

@Component({ template: '<h1>Tela</h1>' })
class TelaFalsa {}

/** Uma linha como a API de alertas devolve (016a, 017a, 016c, 047c). */
function alerta(
  severidade: Alerta['severidade'],
  texto: string,
  prazo: string,
  extra: Partial<Alerta> = {},
): Alerta {
  return {
    severidade,
    categoria: 'documento',
    texto,
    prazo,
    validade: null,
    donoTipo: 'veiculo',
    donoId: 'o1011',
    complemento: null,
    detalhe: null,
    ...extra,
  };
}

const LICENCA_1011 = alerta('vencido', 'Licença de fretamento — ônibus 1011', 'venceu há 6 dias');
const CNH_ROGERIO = alerta('critico', 'CNH — Rogério Campos', '9 dias', { donoTipo: 'motorista', donoId: 'm7' });
const AVISO = alerta('atencao', 'Pneu furado — ônibus 1003', 'Em andamento · Júlio Ramos (tráfego)', {
  categoria: 'problema',
  detalhe: { pendencia: 'p-12' } as unknown as Alerta['detalhe'],
});
const SEGURO = alerta('planejamento', 'Seguro APP/RC — ônibus 1002', 'sem data — completar');

function painel(alertas: Alerta[]): PainelDeAlertas {
  return { criticoDias: 15, atencaoDias: 30, alertas };
}

describe('057: funções do menu do sino', () => {
  it('RN-9: as mais urgentes na ordem da tela Alertas (vencido, crítico, atenção, planejamento), até 10', () => {
    const muitos = Array.from({ length: 12 }, (_, i) => alerta('atencao', `Atenção ${i + 1}`, `${i + 20} dias`));
    const linhas = maisUrgentes([SEGURO, ...muitos, CNH_ROGERIO, LICENCA_1011]);
    expect(linhas).toHaveLength(10);
    expect(linhas.slice(0, 4).map((l) => l.texto)).toEqual([
      'Licença de fretamento — ônibus 1011',
      'CNH — Rogério Campos',
      'Atenção 1',
      'Atenção 2',
    ]);
    expect(linhas.map((l) => l.texto)).not.toContain('Seguro APP/RC — ônibus 1002');
  });

  it('RN-9: o prazo no selo do revamp; no aviso, a situação', () => {
    const selo = (prazo: string) => seloDoAlerta(alerta('critico', 'X', prazo));
    expect(selo('venceu há 6 dias')).toBe('Venceu há 6 dias');
    expect(selo('venceu ontem')).toBe('Venceu ontem');
    expect(selo('vence hoje')).toBe('Vence hoje');
    expect(selo('1 dia')).toBe('Vence amanhã');
    expect(selo('9 dias')).toBe('Vence em 9 dias');
    expect(selo('vencida há 1.200 km')).toBe('Venceu há 1.200 km');
    expect(selo('vencida há 3 dias')).toBe('Venceu há 3 dias');
    expect(selo('faltam 420 km')).toBe('Vence em 420 km');
    expect(selo('falta 1 dia')).toBe('Vence amanhã');
    expect(selo('faltam 15 dias')).toBe('Vence em 15 dias');
    expect(selo('sem data — completar')).toBe('Sem data');
    expect(seloDoAlerta(AVISO)).toBe('Em andamento · Júlio Ramos (tráfego)');
  });

  it('RN-10: o destino é o mesmo da linha na tela Alertas', () => {
    expect(destinoDoAlerta(LICENCA_1011)).toEqual({ rota: ['/onibus/o1011'], parametros: { aba: 'documentos' } });
    expect(destinoDoAlerta(CNH_ROGERIO)).toEqual({ rota: ['/motoristas/m7'], parametros: { aba: 'documentos' } });
    expect(destinoDoAlerta(AVISO)).toEqual({ rota: ['/pendencias', 'p-12'], parametros: null });
    const jornada = alerta('atencao', 'Descanso curto em 30/09 — Paulo Barbosa', 'Infração de jornada', {
      categoria: 'jornada',
      donoTipo: 'motorista',
      donoId: 'm3',
      detalhe: { motorista: 'm3', mes: '2026-09', dia: '2026-09-30', tipo: 'x', frase: 'y' } as unknown as Alerta['detalhe'],
    });
    expect(destinoDoAlerta(jornada)).toEqual({ rota: ['/ponto', 'm3'], parametros: { mes: '2026-09', dia: '2026-09-30' } });
    const item = { id: 'i1', veiculoId: 'o1003', osAberta: null } as unknown as ItemDoPlano;
    const prev = alerta('vencido', 'Alinhamento — ônibus 1003', 'vencida há 1.200 km', {
      categoria: 'preventiva',
      donoId: 'o1003',
      detalhe: item,
    });
    expect(destinoDoAlerta(prev)).toEqual({ rota: ['/onibus', 'o1003'], parametros: { aba: 'problemas' } });
    const comOs = { ...prev, detalhe: { ...item, osAberta: { id: 'os-1', numero: 'OS-0001' } } };
    expect(destinoDoAlerta(comOs)).toEqual({ rota: ['/manutencao/os', 'os-1'], parametros: null });
  });
});

describe('057: menu do sino', () => {
  let fixture: ComponentFixture<MenuDoSino>;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MenuDoSino],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          ['inicio', 'alertas', 'onibus/:id', 'motoristas/:id', 'pendencias/:id'].map((path) => ({
            path,
            component: TelaFalsa,
          })),
        ),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    await router.navigateByUrl('/inicio');
    TestBed.inject(AlertasService).totalNoTopo.set(4);
    fixture = TestBed.createComponent(MenuDoSino);
    document.body.appendChild(fixture.nativeElement);
    await atualizar();
  });

  afterEach(() => {
    (fixture.nativeElement as HTMLElement).remove();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const sino = () => (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('.sino')!;
  const menu = () => document.querySelector<HTMLElement>('.menu-do-sino');
  const linhas = () => Array.from(document.querySelectorAll<HTMLAnchorElement>('.menu-do-sino .notificacao'));

  async function abrir() {
    sino().click();
    await atualizar();
  }

  async function responder(alertas: Alerta[]) {
    http.expectOne('/api/alertas').flush(painel(alertas));
    await atualizar();
  }

  it('CA-9/RN-8: clicar no sino abre o menu sem navegar, com "Notificações", o total e "Acessar notificações"', async () => {
    expect(sino().getAttribute('aria-haspopup')).toBe('menu');
    expect(sino().getAttribute('aria-expanded')).toBe('false');
    expect(sino().getAttribute('aria-label')).toBe('Alertas: 4');
    await abrir();
    expect(router.url).toBe('/inicio');
    expect(sino().getAttribute('aria-expanded')).toBe('true');
    await responder([SEGURO, AVISO, CNH_ROGERIO, LICENCA_1011]);
    expect(menu()!.querySelector('.titulo-do-sino')!.textContent).toBe('Notificações');
    expect(menu()!.querySelector('.total-do-sino')!.textContent).toBe('4');
    // O total do cabeçalho é o número do sino.
    expect(sino().querySelector('.selo-do-sino')!.textContent).toBe('4');
    expect(linhas()[0].textContent).toContain('Licença de fretamento — ônibus 1011');
    expect(linhas()[0].querySelector('.selo-da-notificacao')!.textContent).toBe('Venceu há 6 dias');
    expect(linhas()[0].classList).toContain('vencido');
    expect(linhas()[0].querySelector('.icone-da-severidade svg')).not.toBeNull();
    expect(linhas()[0].querySelector('.mv-somente-leitor')!.textContent).toBe('Vencido: ');
    expect(linhas()[1].querySelector('.selo-da-notificacao')!.textContent).toBe('Vence em 9 dias');
    expect(menu()!.querySelector('.rodape-do-sino .acessar')!.textContent!.trim()).toBe('Acessar notificações');
  });

  it('CA-9: com mais de 10, mostra só as 10 mais urgentes e o total de todas', async () => {
    await abrir();
    await responder(Array.from({ length: 14 }, (_, i) => alerta('critico', `Doc ${i}`, '9 dias')));
    expect(linhas()).toHaveLength(10);
    expect(menu()!.querySelector('.total-do-sino')!.textContent).toBe('14');
  });

  it('CA-10/RN-9: cabeçalho e rodapé ficam fora da lista, que é a única parte que rola', async () => {
    await abrir();
    await responder([LICENCA_1011]);
    const filhos = Array.from(menu()!.children).map((e) => e.className);
    expect(filhos).toEqual(['cabecalho-do-sino', 'lista-do-sino', 'rodape-do-sino']);
    expect(menu()!.querySelector('.lista-do-sino .notificacao')).not.toBeNull();
    expect(menu()!.querySelector('.lista-do-sino .acessar')).toBeNull();
  });

  it('CA-11/RN-10: clicar numa linha de documento de ônibus abre a ficha na aba Documentos e fecha o menu', async () => {
    await abrir();
    await responder([LICENCA_1011]);
    expect(linhas()[0].getAttribute('href')).toBe('/onibus/o1011?aba=documentos');
    linhas()[0].click();
    await atualizar();
    expect(router.url).toBe('/onibus/o1011?aba=documentos');
    expect(menu()).toBeNull();
  });

  it('CA-11: "Acessar notificações" abre /alertas e fecha o menu', async () => {
    await abrir();
    await responder([LICENCA_1011]);
    const acessar = menu()!.querySelector<HTMLAnchorElement>('.acessar')!;
    expect(acessar.getAttribute('href')).toBe('/alertas');
    acessar.click();
    await atualizar();
    expect(router.url).toBe('/alertas');
    expect(menu()).toBeNull();
  });

  it('CA-12/RN-11: carregando mostra 3 linhas-esqueleto; na falha, a mensagem, "Tentar de novo" e o rodapé', async () => {
    await abrir();
    expect(menu()!.querySelectorAll('.linha-esqueleto')).toHaveLength(3);
    expect(menu()!.querySelector('.acessar')).not.toBeNull();
    http.expectOne('/api/alertas').flush('falhou', { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(menu()!.querySelector('[role="alert"]')!.textContent).toContain(
      'Não foi possível carregar as notificações.',
    );
    expect(menu()!.querySelector('.acessar')).not.toBeNull();
    menu()!.querySelector<HTMLButtonElement>('.tentar')!.click();
    await atualizar();
    // Tentar de novo lê de novo, sem fechar o menu.
    expect(menu()).not.toBeNull();
    await responder([LICENCA_1011]);
    expect(linhas()).toHaveLength(1);
  });

  it('CA-12/RN-11: sem alertas, "Nenhuma notificação agora." com o rodapé', async () => {
    await abrir();
    await responder([]);
    expect(menu()!.querySelector('.vazio')!.textContent).toBe('Nenhuma notificação agora.');
    expect(menu()!.querySelector('.acessar')).not.toBeNull();
    expect(menu()!.querySelector('.total-do-sino')!.textContent).toBe('0');
  });

  it('RN-11: lê de novo cada vez que abre', async () => {
    await abrir();
    await responder([LICENCA_1011]);
    await abrir(); // fecha
    expect(menu()).toBeNull();
    await abrir();
    await responder([LICENCA_1011, CNH_ROGERIO]);
    expect(linhas()).toHaveLength(2);
  });

  it('CA-14/RN-12: Esc fecha e devolve o foco ao sino; setas andam entre as linhas', async () => {
    sino().focus();
    await abrir();
    await responder([LICENCA_1011, CNH_ROGERIO]);
    expect(document.activeElement).toBe(linhas()[0]);
    const tecla = (alvo: Element, key: string, keyCode: number) =>
      alvo.dispatchEvent(new KeyboardEvent('keydown', { key, keyCode, bubbles: true, cancelable: true }));
    tecla(linhas()[0], 'ArrowDown', 40);
    await atualizar();
    expect(document.activeElement).toBe(linhas()[1]);
    tecla(linhas()[1], 'Escape', 27);
    await atualizar();
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(sino());
  });

  it('CA-14: Esc com o foco ainda no sino (lista carregando) também fecha', async () => {
    sino().focus();
    await abrir();
    sino().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    await atualizar();
    expect(menu()).toBeNull();
    http.expectOne('/api/alertas').flush(painel([LICENCA_1011]));
  });

  it('CA-13/RN-13: a lista é a da tela Alertas, filtrada no servidor (a mesma consulta GET /api/alertas)', async () => {
    await abrir();
    const pedido = http.expectOne('/api/alertas');
    expect(pedido.request.method).toBe('GET');
    pedido.flush(painel([LICENCA_1011]));
    await atualizar();
    expect(linhas().some((l) => l.getAttribute('href')!.startsWith('/motoristas/'))).toBe(false);
  });
});
