import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';
import { AcoesDeUsuarios } from './acoes-de-usuarios';
import { ListaDeUsuarios } from './lista-de-usuarios';
import { PessoaDaEmpresa } from './usuarios';

/** As 6 pessoas da Irmãos Lessa no seed, vistas pela Marcela (CA-3 da 008). */
const LESSA: PessoaDaEmpresa[] = [
  {
    id: 'u4',
    nome: 'Edson Pires',
    email: 'edson.pires@exemplo.com.br',
    perfil: 'manutencao',
    voce: false,
  },
  {
    id: 'u3',
    nome: 'Júlio Ramos',
    email: 'julio.ramos@exemplo.com.br',
    perfil: 'trafego',
    voce: false,
  },
  {
    id: 'u7',
    nome: 'Marcela Bastos',
    email: 'marcela.bastos@exemplo.com.br',
    perfil: 'administrador',
    voce: true,
  },
  {
    id: 'u2',
    nome: 'Patrícia Moura',
    email: 'patricia.moura@exemplo.com.br',
    perfil: 'administrativo',
    voce: false,
  },
  {
    id: 'u5',
    nome: 'Renata Duarte',
    email: 'renata.duarte@exemplo.com.br',
    perfil: 'cliente',
    voce: false,
  },
  {
    id: 'u1',
    nome: 'Sr. Lessa',
    email: 'diretor.lessa@exemplo.com.br',
    perfil: 'diretor',
    voce: false,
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
      perfil: { codigo: perfil, rotulo: perfil, acessaGestao: true },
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

  it('CA-3: "6 usuários", em ordem de nome, com o perfil e o selo "você"', async () => {
    await montar('administrador');
    http.expectOne('/api/usuarios').flush(LESSA);
    await atualizar();
    expect(texto()).toContain('Cadastros · Usuários');
    expect(tela.querySelector('h1')!.textContent).toBe('Quem acessa o Movia');
    expect(tela.querySelector('.total')!.textContent).toBe('6 usuários');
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
    expect(marcela.textContent).toContain('Admin da empresa');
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
    expect(texto()).toContain('Nenhum usuário com esses filtros');
    await digitarBusca('');

    (fixture.componentInstance as unknown as { marcar(c: string, v: string[]): void }).marcar(
      'perfil',
      ['trafego', 'manutencao'],
    );
    await atualizar();
    expect(nomes()).toEqual(['Edson Pires', 'Júlio Ramos']);
    expect(tela.querySelector('.total')!.textContent).toBe('2 usuários de 6');

    (fixture.componentInstance as unknown as { limparTudo(): void }).limparTudo();
    await atualizar();
    Array.from(tela.querySelectorAll<HTMLButtonElement>('th button'))
      .find((b) => b.textContent!.includes('Perfil'))!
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
    expect(tela.querySelector('.total')!.textContent).toBe('7 usuários');
  });
});
