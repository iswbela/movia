import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';
import { AcoesDeUsuarios } from './acoes-de-usuarios';
import { ListaDeUsuarios } from './lista-de-usuarios';
import { DICA_SO_PELO_SUPORTE, PessoaDaEmpresa } from './usuarios';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/**
 * As 6 pessoas da Irmãos Lessa no seed, vistas pela Marcela (CA-3 da 008). A Patrícia, com acesso a
 * outra empresa, só recebe nova senha pela equipe Movia (CA-11 da 009).
 */
const LESSA: PessoaDaEmpresa[] = [
  {
    id: 'u4',
    nome: 'Edson Pires',
    email: 'edson.pires@exemplo.com.br',
    perfil: 'manutencao',
    voce: false,
    aguardandoPrimeiroAcesso: false,
    gerarSenha: 'liberado',
    ativo: true,
    desativadoEm: null,
    podeDesativar: true,
  },
  {
    id: 'u3',
    nome: 'Júlio Ramos',
    email: 'julio.ramos@exemplo.com.br',
    perfil: 'trafego',
    voce: false,
    aguardandoPrimeiroAcesso: false,
    gerarSenha: 'liberado',
    ativo: true,
    desativadoEm: null,
    podeDesativar: true,
  },
  {
    id: 'u7',
    nome: 'Marcela Bastos',
    email: 'marcela.bastos@exemplo.com.br',
    perfil: 'administrador',
    voce: true,
    aguardandoPrimeiroAcesso: false,
    gerarSenha: 'nao',
    ativo: true,
    desativadoEm: null,
    podeDesativar: false,
  },
  {
    id: 'u2',
    nome: 'Patrícia Moura',
    email: 'patricia.moura@exemplo.com.br',
    perfil: 'administrativo',
    voce: false,
    aguardandoPrimeiroAcesso: false,
    gerarSenha: 'suporte',
    ativo: true,
    desativadoEm: null,
    podeDesativar: true,
  },
  {
    id: 'u5',
    nome: 'Renata Duarte',
    email: 'renata.duarte@exemplo.com.br',
    perfil: 'cliente',
    voce: false,
    aguardandoPrimeiroAcesso: false,
    gerarSenha: 'liberado',
    ativo: true,
    desativadoEm: null,
    podeDesativar: true,
  },
  {
    id: 'u1',
    nome: 'Sr. Lessa',
    email: 'diretor.lessa@exemplo.com.br',
    perfil: 'diretor',
    voce: false,
    aguardandoPrimeiroAcesso: false,
    gerarSenha: 'liberado',
    ativo: true,
    desativadoEm: null,
    podeDesativar: true,
  },
];

describe('Lista de usuários (demanda 008)', () => {
  let fixture: ComponentFixture<ListaDeUsuarios>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(perfil: string) {
    await TestBed.configureTestingModule({
      imports: [ListaDeUsuarios],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: perfil, rotulo: perfil, acessaGestao: true }, ...acessoDeTeste(perfil),
      empresas: [],
    });
    fixture = TestBed.createComponent(ListaDeUsuarios);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function digitarBusca(texto: string) {
    const busca = tela.querySelector<HTMLInputElement>('input[type=search]')!;
    busca.value = texto;
    busca.dispatchEvent(new Event('input'));
    await atualizar();
  }

  const nomes = () =>
    Array.from(tela.querySelectorAll('tbody td.nome')).map((td) =>
      td.childNodes[0].textContent!.trim(),
    );
  const texto = () => (tela.textContent ?? '').replace(/\s+/g, ' ');

  afterEach(() => http.verify());

  it('CA-2: quem não é administrador vê "Acesso não autorizado" e nada é pedido à API', async () => {
    await montar('diretor');
    await atualizar();
    expect(tela.querySelector('h1')!.textContent).toBe('Acesso não autorizado');
    expect(texto()).toContain('Seu perfil não tem permissão para acessar esta área.');
    expect(texto()).toContain('fale com o suporte Movia');
    http.expectNone('/api/usuarios');
  });

  it('CA-3 (050c RN-5): "6 acessos", em ordem de nome, com o perfil e o selo "você"', async () => {
    await montar('administrador');
    http.expectOne('/api/usuarios').flush(LESSA);
    await atualizar();
    // 042 (RN-6): o subtítulo sem "Cadastros · ".
    expect(tela.querySelector('.subtitulo')!.textContent!.trim()).toBe('Usuários');
    expect(texto()).not.toContain('Cadastros');
    expect(tela.querySelector('h1')!.textContent).toBe('Quem acessa o Movia');
    expect(tela.querySelector('.total')!.textContent).toBe('6 acessos');
    expect(nomes()).toEqual([
      'Edson Pires',
      'Júlio Ramos',
      'Marcela Bastos',
      'Patrícia Moura',
      'Renata Duarte',
      'Sr. Lessa',
    ]);
    const marcela = Array.from(tela.querySelectorAll('tbody tr'))[2];
    expect(marcela.querySelector('.voce')!.textContent).toBe('você');
    expect(marcela.textContent).toContain('Administrador');
    expect(texto()).toContain('Novo usuário');
  });

  it('CA-4: busca sem acento e maiúsculas, filtro de perfil, total "de 6" e ordenação por perfil', async () => {
    await montar('administrador');
    http.expectOne('/api/usuarios').flush(LESSA);
    await atualizar();

    await digitarBusca('lessa');
    expect(nomes()).toEqual(['Sr. Lessa']);
    await digitarBusca('PATRICIA');
    expect(nomes()).toEqual(['Patrícia Moura']);
    await digitarBusca('xyz');
    expect(texto()).toContain('Nenhum acesso com esses filtros');
    await digitarBusca('');

    (fixture.componentInstance as unknown as { marcar(c: string, v: string[]): void }).marcar(
      'perfil',
      ['trafego', 'manutencao'],
    );
    await atualizar();
    expect(nomes()).toEqual(['Edson Pires', 'Júlio Ramos']);
    expect(tela.querySelector('.total')!.textContent).toBe('2 acessos de 6');

    (fixture.componentInstance as unknown as { limparTudo(): void }).limparTudo();
    await atualizar();
    Array.from(tela.querySelectorAll<HTMLButtonElement>('th button'))
      .find((b) => b.textContent!.includes('Perfis'))!
      .click();
    await atualizar();
    expect(nomes()[0]).toBe('Marcela Bastos');
  });

  it('CA-5: empresa sem ninguém mostra a mensagem com "Novo usuário"', async () => {
    await montar('administrador');
    http.expectOne('/api/usuarios').flush([]);
    await atualizar();
    expect(texto()).toContain('Ninguém tem acesso a esta empresa ainda.');
    expect(tela.querySelector('.estado .botao')!.textContent!.trim()).toBe('Novo usuário');
  });

  it('CA-6: esqueleto enquanto carrega; erro com "Tentar de novo" que repete a carga', async () => {
    await montar('administrador');
    expect(tela.querySelector('[aria-busy=true]')).not.toBeNull();
    http.expectOne('/api/usuarios').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(texto()).toContain(
      'Não foi possível carregar os usuários. Verifique sua conexão e tente de novo.',
    );
    Array.from(tela.querySelectorAll('button'))
      .find((b) => b.textContent!.includes('Tentar de novo'))!
      .click();
    http.expectOne('/api/usuarios').flush(LESSA);
    await atualizar();
    expect(nomes()).toHaveLength(6);
  });

  it('RN-17: depois de cadastrar, a lista é recarregada', async () => {
    await montar('administrador');
    http.expectOne('/api/usuarios').flush(LESSA);
    await atualizar();
    vi.spyOn(TestBed.inject(AcoesDeUsuarios), 'novo').mockResolvedValue(true);
    Array.from(tela.querySelectorAll('button'))
      .find((b) => b.textContent!.trim() === 'Novo usuário')!
      .click();
    await atualizar();
    http
      .expectOne('/api/usuarios')
      .flush([...LESSA, { ...LESSA[0], id: 'u9', nome: 'Rafael Toledo', perfil: 'trafego' }]);
    await atualizar();
    expect(tela.querySelector('.total')!.textContent).toBe('7 acessos');
  });

  describe('nova senha provisória (demanda 009)', () => {
    async function abrirMenuDe(nome: string) {
      const linha = Array.from(tela.querySelectorAll('tbody tr')).find((tr) =>
        tr.textContent!.includes(nome),
      )!;
      linha.querySelector<HTMLButtonElement>('button.mais')!.click();
      await atualizar();
      return document.querySelector<HTMLElement>('.menu')!;
    }

    function itemDoMenu(menu: HTMLElement) {
      return Array.from(menu.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
        b.textContent!.includes('Gerar nova senha provisória'),
      );
    }

    it('CA-8: a linha de quem não fez o primeiro acesso mostra "Aguardando primeiro acesso"', async () => {
      await montar('administrador');
      http
        .expectOne('/api/usuarios')
        .flush([
          ...LESSA,
          { ...LESSA[1], id: 'u9', nome: 'Rafael Toledo', aguardandoPrimeiroAcesso: true },
        ]);
      await atualizar();
      const linhas = Array.from(tela.querySelectorAll('tbody tr'));
      const rafael = linhas.find((tr) => tr.textContent!.includes('Rafael Toledo'))!;
      expect(rafael.querySelector('.aguardando')!.textContent!.trim()).toBe(
        'Aguardando primeiro acesso',
      );
      expect(rafael.querySelector('.aguardando svg')).not.toBeNull();
      expect(tela.querySelectorAll('.aguardando')).toHaveLength(1);
    });

    it('CA-9: "Gerar nova senha provisória" no menu do Edson; ao gerar, a lista recarrega com o selo', async () => {
      await montar('administrador');
      http.expectOne('/api/usuarios').flush(LESSA);
      await atualizar();
      const gerar = vi.spyOn(TestBed.inject(AcoesDeUsuarios), 'gerarSenha').mockResolvedValue(true);
      const item = itemDoMenu(await abrirMenuDe('Edson Pires'))!;
      expect(item.getAttribute('aria-disabled')).not.toBe('true');
      item.click();
      await atualizar();
      expect(gerar).toHaveBeenCalledWith(LESSA[0]);
      http.expectOne('/api/usuarios').flush([{ ...LESSA[0], aguardandoPrimeiroAcesso: true }]);
      await atualizar();
      expect(tela.querySelector('tbody tr .aguardando')).not.toBeNull();
    });

    it('CA-10: cancelado na confirmação, a lista não é recarregada', async () => {
      await montar('administrador');
      http.expectOne('/api/usuarios').flush(LESSA);
      await atualizar();
      vi.spyOn(TestBed.inject(AcoesDeUsuarios), 'gerarSenha').mockResolvedValue(false);
      itemDoMenu(await abrirMenuDe('Edson Pires'))!.click();
      await atualizar();
      http.expectNone('/api/usuarios');
    });

    it('CA-11: para a Patrícia o item está desabilitado, com a dica, sem citar outra empresa', async () => {
      await montar('administrador');
      http.expectOne('/api/usuarios').flush(LESSA);
      await atualizar();
      const gerar = vi.spyOn(TestBed.inject(AcoesDeUsuarios), 'gerarSenha');
      const menu = await abrirMenuDe('Patrícia Moura');
      const item = itemDoMenu(menu)!;
      expect(item.getAttribute('aria-disabled')).toBe('true');
      expect(item.getAttribute('title')).toBe(DICA_SO_PELO_SUPORTE);
      expect(item.querySelector('.dica')!.textContent).toBe(
        'Peça a nova senha desta pessoa ao suporte Movia.',
      );
      expect(menu.textContent).not.toMatch(/Vale Sereno|outra empresa/);
      item.click();
      await atualizar();
      expect(gerar).not.toHaveBeenCalled();
    });

    it('CA-12: o menu da própria Marcela não tem o item (com a 010, o menu tem só "Editar")', async () => {
      await montar('administrador');
      http.expectOne('/api/usuarios').flush(LESSA);
      await atualizar();
      const menu = await abrirMenuDe('Marcela Bastos');
      expect(itemDoMenu(menu)).toBeUndefined();
      expect(Array.from(menu.querySelectorAll('button')).map((b) => b.textContent!.trim())).toEqual(
        ['Editar'],
      );
    });
  });
});
