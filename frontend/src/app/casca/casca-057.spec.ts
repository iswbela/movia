import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Sessao, SessaoService } from '../nucleo/sessao';
import { Casca } from './casca';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

@Component({ template: '<h1>Tela</h1>' })
class TelaFalsa {}

function sessao(nome: string, codigo: string, rotulo: string, adminDoSistema = false): Sessao {
  return {
    usuario: { nome },
    empresa: { id: 'e1', codigo: 'HML', nome: 'Homologação' },
    perfil: { codigo, rotulo, acessaGestao: true },
    ...acessoDeTeste(codigo, adminDoSistema),
    empresas: [],
    contato: null,
    adminDoSistema,
  };
}

const DIRETOR = sessao('Sr. Lessa', 'diretor', 'Diretor');
const EQUIPE_MOVIA = sessao('Equipe Movia', 'administrador', 'Admin do sistema', true);

/** Demanda 057: submenus em painel flutuante e respiro do logo. */
describe('Casca 057: painel flutuante do grupo', () => {
  let fixture: ComponentFixture<Casca>;
  let http: HttpTestingController;
  let router: Router;
  let tela: HTMLElement;

  async function montar(s: Sessao, url = '/inicio') {
    await TestBed.configureTestingModule({
      imports: [Casca],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(
          ['inicio', 'escala', 'fadiga', 'ocorrencias', 'viagens', 'plataforma/clientes', 'plataforma/admins'].map(
            (path) => ({ path, component: TelaFalsa }),
          ),
        ),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(s);
    await router.navigateByUrl(url);
    fixture = TestBed.createComponent(Casca);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
    document.body.appendChild(tela);
  }

  afterEach(() => tela?.remove());

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const grupo = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('aside nav button.grupo')).find((b) =>
      b.textContent!.includes(rotulo),
    )!;
  const painel = () => tela.querySelector<HTMLElement>('#painel-do-grupo')!;
  const aberto = () => painel().classList.contains('aberto');
  const subitens = () => Array.from(painel().querySelectorAll<HTMLElement>('.subitem'));
  const subitem = (rotulo: string) => subitens().find((e) => e.textContent!.trim().startsWith(rotulo))!;

  /** Clique do mouse (detail 1) ou do teclado (Enter/Espaço disparam o clique com detail 0). */
  async function clicar(alvo: HTMLElement, peloTeclado = false) {
    alvo.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: peloTeclado ? 0 : 1 }));
    await atualizar();
  }

  async function tecla(alvo: HTMLElement, key: string, shiftKey = false) {
    const evento = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true });
    alvo.dispatchEvent(evento);
    await atualizar();
    return evento;
  }

  it('CA-1/RN-1: "Operação" abre o painel ao lado com o título e os subitens, sem mudar o menu lateral', async () => {
    await montar(DIRETOR);
    expect(aberto()).toBe(false);
    const viagens = () => tela.querySelector<HTMLElement>('aside nav a.item[href="/viagens"]')!;
    const antes = Array.from(tela.querySelectorAll('aside nav > *')).length;
    await clicar(grupo('Operação'));
    expect(aberto()).toBe(true);
    expect(painel().querySelector('.titulo-do-painel')!.textContent!.trim()).toBe('Operação');
    expect(subitens().map((e) => e.textContent!.trim())).toEqual(['Escala do dia', 'Fadiga', 'Ocorrências']);
    expect(subitem('Escala do dia').getAttribute('href')).toBe('/escala');
    // O painel fica fora do menu lateral: nenhum elemento novo dentro dele, Viagens no mesmo lugar.
    expect(tela.querySelector('aside #painel-do-grupo')).toBeNull();
    expect(Array.from(tela.querySelectorAll('aside nav > *')).length).toBe(antes);
    expect(viagens()).not.toBeNull();
    expect(grupo('Operação').getAttribute('aria-expanded')).toBe('true');
    expect(grupo('Operação').getAttribute('aria-controls')).toBe('painel-do-grupo');
    expect(painel().getAttribute('aria-label')).toBe('Operação');
  });

  it('CA-1/RN-1: o painel fica à direita do menu, com o topo no do grupo', async () => {
    await montar(DIRETOR);
    const operacao = grupo('Operação');
    vi.spyOn(operacao, 'getBoundingClientRect').mockReturnValue(new DOMRect(16, 140, 192, 48));
    vi.spyOn(tela.querySelector('aside')!, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 224, 900));
    await clicar(operacao);
    expect(painel().style.top).toBe('140px');
    expect(painel().style.left).toBe('232px');
  });

  it('CA-3/RN-3: escolher um subitem navega e fecha o painel', async () => {
    await montar(DIRETOR);
    await clicar(grupo('Operação'));
    subitem('Escala do dia').click();
    await atualizar();
    expect(router.url).toBe('/escala');
    expect(aberto()).toBe(false);
  });

  it('CA-3/RN-3: Esc fecha o painel e devolve o foco a "Operação"', async () => {
    await montar(DIRETOR);
    await clicar(grupo('Operação'), true);
    expect(aberto()).toBe(true);
    await tecla(document.activeElement as HTMLElement, 'Escape');
    expect(aberto()).toBe(false);
    expect(document.activeElement).toBe(grupo('Operação'));
  });

  it('CA-3/RN-3: clicar fora fecha; clicar no painel não fecha; clicar de novo no grupo fecha', async () => {
    await montar(DIRETOR);
    await clicar(grupo('Operação'));
    await clicar(painel().querySelector<HTMLElement>('.titulo-do-painel')!);
    expect(aberto()).toBe(true);
    await clicar(tela.querySelector<HTMLElement>('main.conteudo')!);
    expect(aberto()).toBe(false);

    await clicar(grupo('Operação'));
    expect(aberto()).toBe(true);
    await clicar(grupo('Operação'));
    expect(aberto()).toBe(false);
  });

  it('CA-4/RN-3: com "Operação" aberto, clicar em "Plataforma" fecha um e abre o outro', async () => {
    await montar(EQUIPE_MOVIA);
    await clicar(grupo('Operação'));
    await clicar(grupo('Plataforma'));
    expect(grupo('Operação').getAttribute('aria-expanded')).toBe('false');
    expect(grupo('Plataforma').getAttribute('aria-expanded')).toBe('true');
    expect(painel().querySelector('.titulo-do-painel')!.textContent!.trim()).toBe('Plataforma');
    expect(subitens().map((e) => e.textContent!.trim())).toEqual(['Clientes', 'Perfis', 'Admins do sistema']);
    expect(tela.querySelectorAll('#painel-do-grupo').length).toBe(1);
  });

  it('CA-5/RN-4: Enter em "Operação" leva o foco a "Escala do dia"; seta para baixo vai a "Fadiga"; Tab fecha', async () => {
    await montar(DIRETOR);
    grupo('Operação').focus();
    await clicar(grupo('Operação'), true);
    expect(document.activeElement).toBe(subitem('Escala do dia'));
    await tecla(subitem('Escala do dia'), 'ArrowDown');
    expect(document.activeElement).toBe(subitem('Fadiga'));
    await tecla(subitem('Fadiga'), 'ArrowUp');
    expect(document.activeElement).toBe(subitem('Escala do dia'));
    await tecla(subitem('Escala do dia'), 'ArrowUp');
    expect(document.activeElement).toBe(subitem('Ocorrências'));

    const tab = await tecla(subitem('Ocorrências'), 'Tab');
    expect(tab.defaultPrevented).toBe(true);
    expect(aberto()).toBe(false);
    // O foco segue para o item do menu depois do grupo.
    expect((document.activeElement as HTMLElement).getAttribute('href')).toBe('/viagens');
  });

  it('CA-5/RN-4: Shift+Tab sai do painel de volta ao grupo; o clique do mouse não move o foco', async () => {
    await montar(DIRETOR);
    await clicar(grupo('Operação'), true);
    await tecla(subitem('Escala do dia'), 'Tab', true);
    expect(aberto()).toBe(false);
    expect(document.activeElement).toBe(grupo('Operação'));

    (document.activeElement as HTMLElement).blur();
    await clicar(grupo('Operação'));
    expect(subitens()).not.toContain(document.activeElement);
  });

  it('CA-6/RN-5: em /fadiga, "Operação" fica destacado e, aberto o painel, "Fadiga" aparece marcado', async () => {
    await montar(DIRETOR, '/fadiga');
    expect(grupo('Operação').classList).toContain('com-atual');
    expect(aberto()).toBe(false);
    await clicar(grupo('Operação'));
    expect(subitem('Fadiga').classList).toContain('atual');
    expect(subitem('Fadiga').getAttribute('aria-current')).toBe('page');
    expect(subitem('Escala do dia').classList).not.toContain('atual');
  });

  it('RN-5: a seta do grupo não gira (aponta para a direita) e fechado o painel fica inerte para o teclado', async () => {
    await montar(DIRETOR);
    expect(grupo('Operação').querySelector('.seta')!.classList).not.toContain('girada');
    expect(painel().hasAttribute('inert')).toBe(true);
    expect(painel().getAttribute('aria-hidden')).toBe('true');
    await clicar(grupo('Operação'));
    expect(painel().hasAttribute('inert')).toBe(false);
    expect(painel().getAttribute('aria-hidden')).toBe('false');
  });
});
