import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Sessao, SessaoService } from '../nucleo/sessao';
import { Casca } from './casca';
import { barraDoAcesso, maisDoAcesso } from './menu';
import { acessoDeTeste, acessoDoMenu } from '../nucleo/permissoes-de-teste';

@Component({ template: '<h1>Tela</h1>' })
class TelaFalsa {}

function sessao(codigo: string): Sessao {
  return {
    usuario: { nome: 'Sr. Lessa' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

const rotulos = (itens: { rotulo: string }[]) => itens.map((i) => i.rotulo);

describe('Barra inferior do celular (PROMPT-DESIGN §6; demanda 004, P-2)', () => {
  it('o diretor vê Início · Escala · Alertas · Viagens, e "Mais" leva o resto do menu (042 CA-3: os quatro itens soltos)', () => {
    expect(rotulos(barraDoAcesso(acessoDoMenu('diretor')))).toEqual(['Início', 'Escala', 'Alertas', 'Viagens']);
    const mais = maisDoAcesso(acessoDoMenu('diretor'));
    expect(rotulos(mais)).toEqual([
      'Operação',
      'Mapa',
      'Ônibus',
      'Manutenção',
      'Operadores',
      'Ponto',
      'Clientes e linhas',
      'Financeiro',
      'Relatórios',
    ]);
    expect(mais.filter((i) => ['Ônibus', 'Manutenção', 'Operadores', 'Clientes e linhas'].includes(i.rotulo)).every((i) => !i.filhos)).toBe(true);
    // A Escala já está na barra: no grupo Operação sobram a Fadiga (045) e as Ocorrências.
    expect(rotulos([...mais[0].filhos!])).toEqual(['Fadiga', 'Ocorrências']);
  });

  it('respeita os perfis: a manutenção não vê Escala nem Viagens, nem na barra nem em "Mais"', () => {
    expect(rotulos(barraDoAcesso(acessoDoMenu('manutencao')))).toEqual(['Início', 'Alertas']);
    const mais = maisDoAcesso(acessoDoMenu('manutencao'));
    expect(rotulos(mais)).toEqual(['Operação', 'Ônibus', 'Manutenção']);
  });

  it('o tráfego não vê o Financeiro em "Mais"', () => {
    expect(rotulos(barraDoAcesso(acessoDoMenu('trafego')))).toEqual(['Início', 'Escala', 'Alertas', 'Viagens']);
    expect(rotulos(maisDoAcesso(acessoDoMenu('trafego')))).not.toContain('Financeiro');
  });

  describe('na casca', () => {
    let fixture: ComponentFixture<Casca>;
    let http: HttpTestingController;
    let router: Router;
    let tela: HTMLElement;

    async function montar(perfil = 'diretor', url = '/inicio') {
      await TestBed.configureTestingModule({
        imports: [Casca],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          provideRouter([
            { path: 'inicio', component: TelaFalsa },
            { path: 'escala', component: TelaFalsa },
            { path: 'alertas', component: TelaFalsa },
            { path: 'viagens', component: TelaFalsa },
            { path: 'mapa', component: TelaFalsa },
            { path: 'ocorrencias', component: TelaFalsa },
          ]),
        ],
      }).compileComponents();
      http = TestBed.inject(HttpTestingController);
      router = TestBed.inject(Router);
      TestBed.inject(SessaoService).carregar().subscribe();
      http.expectOne('/api/sessao').flush(sessao(perfil));
      await router.navigateByUrl(url);
      fixture = TestBed.createComponent(Casca);
      tela = fixture.nativeElement as HTMLElement;
      await atualizar();
      responderSino();
    }

    async function atualizar() {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    }

    function responderSino() {
      for (const r of http.match('/api/alertas/total')) {
        r.flush({ total: 3 });
      }
    }

    const barra = () => tela.querySelector<HTMLElement>('.barra-inferior')!;
    const abas = () => Array.from(barra().querySelectorAll<HTMLElement>('.aba-inferior'));
    const botaoMais = () => abas().find((a) => a.textContent!.trim() === 'Mais')!;

    afterEach(() => {
      responderSino();
      http.verify();
    });

    it('mostra as abas da barra com o link de cada tela e marca a página aberta', async () => {
      await montar();
      expect(abas().map((a) => a.textContent!.trim())).toEqual([
        'Início',
        'Escala',
        'Alertas',
        'Viagens',
        'Mais',
      ]);
      expect(
        abas()
          .slice(0, 4)
          .map((a) => a.getAttribute('href')),
      ).toEqual(['/inicio', '/escala', '/alertas', '/viagens']);
      expect(abas()[0].getAttribute('aria-current')).toBe('page');
      expect(botaoMais().classList).not.toContain('atual');
    });

    it('a barra navega: tocar em Escala abre a Escala', async () => {
      await montar();
      abas()[1].click();
      await atualizar();
      responderSino();
      expect(router.url).toBe('/escala');
      expect(abas()[1].getAttribute('aria-current')).toBe('page');
    });

    it('"Mais" abre a gaveta com o resto do menu e fecha ao navegar', async () => {
      await montar();
      expect(tela.querySelector('.gaveta-mais')).toBeNull();
      botaoMais().click();
      await atualizar();
      expect(botaoMais().getAttribute('aria-expanded')).toBe('true');
      const gaveta = tela.querySelector<HTMLElement>('.gaveta-mais')!;
      expect(gaveta.getAttribute('role')).toBe('dialog');
      const itens = Array.from(gaveta.querySelectorAll<HTMLElement>('.item-mais')).map((e) =>
        e.textContent!.replace(/\s+/g, ' ').trim(),
      );
      expect(itens).toContain('Mapa');
      expect(itens).toContain('Ocorrências');
      // 042 CA-3: os quatro itens novos soltos, sem o grupo "Cadastros".
      expect(itens).toEqual(expect.arrayContaining(['Ônibus', 'Manutenção', 'Operadores', 'Clientes e linhas']));
      expect(gaveta.textContent).not.toContain('Cadastros');
      // Configurações é só do administrador (035, RN-1).
      expect(itens.some((i) => i.includes('Configurações'))).toBe(false);
      expect(itens).not.toContain('Escala do dia');

      Array.from(gaveta.querySelectorAll<HTMLElement>('.item-mais'))
        .find((e) => e.textContent!.trim() === 'Mapa')!
        .click();
      await atualizar();
      responderSino();
      expect(router.url).toBe('/mapa');
      expect(tela.querySelector('.gaveta-mais')).toBeNull();
      // A tela aberta não está na barra: "Mais" fica marcado.
      expect(botaoMais().classList).toContain('atual');
    });

    it('"Mais" fecha pelo ×, pelo véu e pelo Esc', async () => {
      await montar();
      botaoMais().click();
      await atualizar();
      tela.querySelector<HTMLButtonElement>('.fechar-mais')!.click();
      await atualizar();
      expect(tela.querySelector('.gaveta-mais')).toBeNull();

      botaoMais().click();
      await atualizar();
      tela.querySelector<HTMLElement>('.veu-mais')!.click();
      await atualizar();
      expect(tela.querySelector('.gaveta-mais')).toBeNull();

      botaoMais().click();
      await atualizar();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await atualizar();
      expect(tela.querySelector('.gaveta-mais')).toBeNull();
      expect(botaoMais().getAttribute('aria-expanded')).toBe('false');
    });

    it('para a manutenção, a barra tem só Início, Alertas e Mais', async () => {
      await montar('manutencao');
      expect(abas().map((a) => a.textContent!.trim())).toEqual(['Início', 'Alertas', 'Mais']);
    });

    it('o topo compacto do celular mostra o selo da empresa', async () => {
      await montar();
      expect(tela.querySelector('.topo-empresa .topo-selo')!.textContent).toBe('IML');
    });
  });
});
