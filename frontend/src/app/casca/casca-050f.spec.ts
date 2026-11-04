import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { OpcaoDeEmpresa, Sessao, SessaoService } from '../nucleo/sessao';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';
import { Casca } from './casca';

@Component({ template: '<h1>Início</h1>' })
class InicioFalso {}

const HML: OpcaoDeEmpresa = { id: 'hml', codigo: 'HML', nome: 'Homologação' };
const EVS: OpcaoDeEmpresa = { id: 'evs', codigo: 'EVS', nome: 'Expresso Vale Sereno' };

function sessao(empresa: OpcaoDeEmpresa, trocarCliente: boolean): Sessao {
  return {
    usuario: { nome: 'Patrícia Moura' },
    empresa,
    perfil: { codigo: 'administrativo', rotulo: 'Administrativo', acessaGestao: true },
    ...acessoDeTeste('administrativo'),
    empresas: [],
    contato: null,
    trocarCliente,
  };
}

describe('050f: escolher e trocar de cliente pelo menu do nome', () => {
  let fixture: ComponentFixture<Casca>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let abrirOInicio: ReturnType<typeof vi.fn<() => void>>;

  async function montar(s: Sessao) {
    await TestBed.configureTestingModule({
      imports: [Casca],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'inicio', component: InicioFalso }]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(s);
    await TestBed.inject(Router).navigateByUrl('/inicio');
    fixture = TestBed.createComponent(Casca);
    tela = fixture.nativeElement as HTMLElement;
    abrirOInicio = vi.fn<() => void>();
    (fixture.componentInstance as unknown as { abrirOInicio: () => void }).abrirOInicio = abrirOInicio;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function abrirMenu() {
    tela.querySelector<HTMLButtonElement>('.usuario')!.click();
    await atualizar();
  }

  const trocar = () => document.querySelector<HTMLButtonElement>('.menu-trocar');
  const modal = () => tela.querySelector<HTMLElement>('mv-selecao-de-empresa [role="dialog"]');

  async function abrirTroca() {
    await abrirMenu();
    trocar()!.click();
    await atualizar();
    http.expectOne('/api/sessao/empresas').flush([EVS, HML]);
    await atualizar();
  }

  async function escolher(cliente: OpcaoDeEmpresa) {
    const item = Array.from(modal()!.querySelectorAll<HTMLElement>('label.item')).find((e) =>
      e.textContent!.includes(cliente.nome),
    )!;
    item.querySelector<HTMLInputElement>('input')!.click();
    await atualizar();
    modal()!.querySelector<HTMLButtonElement>('.acessar')!.click();
    await atualizar();
  }

  afterEach(() => {
    document.querySelectorAll('.cdk-overlay-container').forEach((e) => (e.innerHTML = ''));
  });

  it('CA-1: com um cliente só, o menu mostra o bloco "Cliente" e não oferece a troca', async () => {
    await montar(sessao(HML, false));
    await abrirMenu();
    const bloco = document.querySelector('.menu-empresa')!;
    expect(bloco.querySelector('.menu-rotulo')!.textContent).toBe('Cliente');
    expect(bloco.querySelector('.menu-cliente-selo')!.textContent).toBe('HML');
    expect(bloco.textContent).toContain('HML · Homologação');
    expect(trocar()).toBeNull();
  });

  it('RN-3: com mais de um cliente, "Trocar de cliente" vem logo abaixo do cliente atual, antes de "Sair"', async () => {
    await montar(sessao(HML, true));
    await abrirMenu();
    const itens = Array.from(document.querySelectorAll('.menu-usuario > *')).map((e) => e.className);
    expect(itens[0]).toContain('menu-empresa');
    expect(itens[1]).toContain('menu-trocar');
    expect(itens[itens.length - 1]).toContain('menu-sair');
    expect(trocar()!.textContent!.trim()).toBe('Trocar de cliente');
  });

  it('CA-4 (RN-4): o modal abre com a lista, o cliente atual marcado "Atual" e sem ação', async () => {
    await montar(sessao(HML, true));
    await abrirTroca();
    expect(modal()!.textContent).toContain('Selecione o cliente');
    const atual = modal()!.querySelector('.item.atual')!;
    expect(atual.textContent).toContain('Homologação');
    expect(atual.querySelector('.selo-atual')!.textContent).toBe('Atual');
    expect(atual.querySelector('input')).toBeNull();
    expect(modal()!.querySelectorAll('label.item').length).toBe(1);
    expect(modal()!.querySelector('.sair')!.textContent).toBe('Cancelar');
  });

  it('CA-6: "Cancelar" ou Esc fecham sem trocar', async () => {
    await montar(sessao(HML, true));
    await abrirTroca();
    modal()!.querySelector<HTMLButtonElement>('.sair')!.click();
    await atualizar();
    expect(modal()).toBeNull();

    await abrirTroca();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await atualizar();
    expect(modal()).toBeNull();
    http.expectNone('/api/sessao/empresa');
    expect(TestBed.inject(SessaoService).sessao()!.empresa!.id).toBe('hml');
  });

  it('CA-4 (RN-5): escolher a EVS troca a sessão, mostra "Carregando Expresso Vale Sereno…" e abre o Início', async () => {
    await montar(sessao(HML, true));
    await abrirTroca();
    await escolher(EVS);
    const pedido = http.expectOne('/api/sessao/empresa');
    expect(pedido.request.body).toEqual({ empresaId: 'evs' });
    pedido.flush(sessao(EVS, true));
    await atualizar();

    expect(modal()).toBeNull();
    expect(tela.querySelector('mv-carregamento')!.textContent).toContain('Carregando Expresso Vale Sereno…');
    expect(abrirOInicio).not.toHaveBeenCalled();
    http.expectOne('/api/inicio').flush({ empresa: { codigo: 'EVS', nome: 'Expresso Vale Sereno' } });
    await atualizar();
    expect(abrirOInicio).toHaveBeenCalledTimes(1);
  });

  it('CA-7 (RN-6): cliente recusado avisa no modal, relê a lista e continua no atual', async () => {
    await montar(sessao(HML, true));
    await abrirTroca();
    await escolher(EVS);
    http
      .expectOne('/api/sessao/empresa')
      .flush({ title: 'Você não tem acesso a esta empresa.' }, { status: 403, statusText: 'Forbidden' });
    await atualizar();

    expect(modal()!.querySelector('[role="alert"]')!.textContent).toContain('Você não tem acesso a esta empresa.');
    http.expectOne('/api/sessao/empresas').flush([HML]);
    http.expectOne('/api/sessao').flush(sessao(HML, false));
    await atualizar();
    expect(modal()!.textContent).not.toContain('Expresso Vale Sereno');
    expect(TestBed.inject(SessaoService).sessao()!.empresa!.id).toBe('hml');
    expect(tela.querySelector('mv-carregamento')).toBeNull();
  });
});
