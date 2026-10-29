import { DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EnvironmentInjector, runInInjectionContext } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  Route,
  Router,
  UrlTree,
  convertToParamMap,
  provideRouter,
} from '@angular/router';

import { routes } from '../app.routes';
import { MENU, menuDoAcesso } from '../casca/menu';
import { acessoDeTeste, acessoDoMenu } from '../nucleo/permissoes-de-teste';
import { SessaoService } from '../nucleo/sessao';
import { ListaDeUsuarios } from './lista-de-usuarios';
import { PainelDoUsuario } from './painel-do-usuario';
import { EmpresaParaCadastro, PessoaDaEmpresa } from './usuarios';

const HML = { id: 'e1', codigo: 'HML', nome: 'Homologação', ativo: true };
const IML = { id: 'e8', codigo: 'IML', nome: 'Irmãos Lessa', ativo: true };
const EVS = { id: 'e3', codigo: 'EVS', nome: 'Expresso Vale Sereno', ativo: true };
const CNV = { id: 'e7', codigo: 'CNV', nome: 'Caminhos do Norte Viagens', ativo: true };

function acesso(
  id: string,
  nome: string,
  perfil: string,
  cliente: typeof HML,
  extra: Partial<PessoaDaEmpresa> = {},
): PessoaDaEmpresa {
  return {
    id,
    nome,
    email: `${id}@exemplo.com.br`,
    perfil: perfil as PessoaDaEmpresa['perfil'],
    perfis: [perfil],
    voce: false,
    aguardandoPrimeiroAcesso: false,
    gerarSenha: 'liberado',
    ativo: true,
    desativadoEm: null,
    podeDesativar: true,
    tipo: 'acesso',
    cliente,
    tornarAdminMovia: true,
    retirarAdminMovia: false,
    ...extra,
  };
}

function adminMovia(id: string, nome: string, voce: boolean): PessoaDaEmpresa {
  return {
    id,
    nome,
    email: `${id}@exemplo.com.br`,
    perfil: null as unknown as PessoaDaEmpresa['perfil'],
    perfis: [],
    voce,
    aguardandoPrimeiroAcesso: false,
    gerarSenha: 'nao',
    ativo: true,
    desativadoEm: null,
    podeDesativar: false,
    tipo: 'admin_movia',
    cliente: null,
    tornarAdminMovia: false,
    retirarAdminMovia: !voce,
  };
}

/** O que a Equipe Movia vê estando na IML (CA-3): a HML, a Patrícia na EVS e os admins Movia. */
const TODOS: PessoaDaEmpresa[] = [
  acesso('u1', 'Sr. Lessa', 'diretor', HML),
  acesso('u2', 'Patrícia Moura', 'administrativo', HML),
  acesso('u2', 'Patrícia Moura', 'administrativo', EVS),
  acesso('u3', 'Júlio Ramos', 'trafego', HML),
  acesso('u4', 'Edson Pires', 'manutencao', HML),
  acesso('u5', 'Renata Duarte', 'cliente', HML),
  acesso('u7', 'Marcela Bastos', 'administrador', HML),
  adminMovia('u6', 'Equipe Movia', true),
  adminMovia('u9', 'Bruno Teles', false),
];

/** O que a Marcela vê na HML (CA-2): só a HML, sem as ações de admin Movia. */
const DA_HML: PessoaDaEmpresa[] = TODOS.filter((p) => p.cliente?.id === HML.id).map((p) => ({
  ...p,
  tornarAdminMovia: false,
}));

const texto = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
const botao = (raiz: ParentNode, rotulo: string) =>
  Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find(
    (b) => b.textContent!.trim() === rotulo,
  );

async function estabilizar(fixture: ComponentFixture<unknown>) {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('Usuários de todos os clientes e admins Movia (demanda 050c)', () => {
  let fixture: ComponentFixture<ListaDeUsuarios>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(quem: 'equipe' | 'marcela' | 'lessa', filtro?: string) {
    await TestBed.configureTestingModule({
      imports: [ListaDeUsuarios],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(filtro ? { filtro } : {}) } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    const perfil = quem === 'lessa' ? 'diretor' : 'administrador';
    http.expectOne('/api/sessao').flush({
      usuario: { nome: quem === 'equipe' ? 'Equipe Movia' : 'Marcela Bastos' },
      empresa: quem === 'equipe' ? IML : HML,
      perfil: {
        codigo: perfil,
        rotulo: quem === 'equipe' ? 'Admin Movia' : 'Administrador',
        acessaGestao: true,
      },
      ...acessoDeTeste(perfil, quem === 'equipe'),
      adminDoSistema: quem === 'equipe',
      empresas: [],
    });
    fixture = TestBed.createComponent(ListaDeUsuarios);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  async function responder(lista: PessoaDaEmpresa[], equipe = true) {
    http.expectOne('/api/usuarios').flush(lista);
    if (equipe) {
      http.expectOne('/api/usuarios/empresas').flush({
        escolhe: true,
        empresas: [CNV, EVS, HML, IML].map(({ id, codigo, nome }) => ({ id, codigo, nome })),
      });
    }
    await estabilizar(fixture);
  }

  const linhas = () => Array.from(tela.querySelectorAll<HTMLTableRowElement>('tbody tr'));
  const nomes = () =>
    linhas().map((tr) => tr.querySelector('td.nome')!.childNodes[0].textContent!.trim());
  const cabecalhos = () => Array.from(tela.querySelectorAll('thead th')).map((th) => texto(th));
  const marcar = async (chave: string, valores: string[]) => {
    (fixture.componentInstance as unknown as { marcar(c: string, v: string[]): void }).marcar(
      chave,
      valores,
    );
    await estabilizar(fixture);
  };
  const linhaDe = (nome: string, cliente: string) =>
    linhas().find((tr) => texto(tr).includes(nome) && texto(tr).includes(cliente))!;

  async function abrirMenu(linha: HTMLTableRowElement) {
    linha.querySelector<HTMLButtonElement>('button.mais')!.click();
    await estabilizar(fixture);
    return document.querySelector<HTMLElement>('.menu')!;
  }

  afterEach(() => {
    http.verify();
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });

  it('CA-1: o Sr. Lessa não vê "Usuários" no menu e vê "Acesso não autorizado"; a Marcela vê o item', async () => {
    expect(menuDoAcesso(acessoDoMenu('diretor'), MENU).map((i) => i.rotulo)).not.toContain(
      'Usuários',
    );
    expect(menuDoAcesso(acessoDoMenu('administrador'), MENU).map((i) => i.rotulo)).toContain(
      'Usuários',
    );
    await montar('lessa');
    await estabilizar(fixture);
    expect(tela.querySelector('h1')!.textContent).toBe('Acesso não autorizado');
    http.expectNone('/api/usuarios');
  });

  it('CA-2: a Marcela vê as 6 pessoas da HML, sem coluna Cliente, sem admin Movia e sem o chip "Admins Movia"', async () => {
    await montar('marcela');
    await responder(DA_HML, false);
    expect(nomes()).toHaveLength(6);
    expect(cabecalhos()).not.toContain(expect.stringContaining('Cliente'));
    expect(botao(tela, 'Admins Movia')).toBeUndefined();
    expect(texto(tela)).not.toContain('Admin Movia');
    expect(tela.querySelector('.total')!.textContent).toBe('6 acessos');
    tela.querySelector<HTMLButtonElement>('.botao-filtros')!.click();
    await estabilizar(fixture);
    expect(texto(tela.querySelector('.chips')!)).not.toContain('Cliente');
    const menu = await abrirMenu(linhas().find((tr) => texto(tr).includes('Júlio Ramos'))!);
    expect(texto(menu)).not.toContain('Tornar admin Movia');
  });

  it('CA-3: a Equipe Movia vê a HML, a Patrícia na EVS e a própria linha; Cliente = EVS deixa só a Patrícia', async () => {
    await montar('equipe');
    await responder(TODOS);
    expect(cabecalhos().some((c) => c.startsWith('Cliente'))).toBe(true);
    expect(nomes()).toHaveLength(9);
    // Padrão: Nome e depois Cliente.
    expect(nomes().filter((n) => n === 'Patrícia Moura')).toHaveLength(2);
    const patricias = linhas().filter((tr) => texto(tr).includes('Patrícia Moura'));
    expect(texto(patricias[0])).toContain('Expresso Vale Sereno');
    expect(texto(patricias[1])).toContain('Homologação');
    const minha = linhas().find((tr) => texto(tr).includes('Equipe Movia'))!;
    expect(texto(minha)).toContain('você');
    expect(texto(minha)).toContain('Todos os clientes');
    expect(texto(minha)).toContain('Admin Movia');

    await marcar('cliente', [EVS.id]);
    expect(nomes()).toEqual(['Patrícia Moura']);
    expect(tela.querySelector('.total')!.textContent).toBe('1 acesso de 9');
  });

  it('CA-4: o chip "Admins Movia" deixa só as linhas de admin Movia, e o endereço antigo o liga', async () => {
    await montar('equipe');
    await responder(TODOS);
    botao(tela, 'Admins Movia')!.click();
    await estabilizar(fixture);
    expect(nomes()).toEqual(['Bruno Teles', 'Equipe Movia']);
    expect(botao(tela, 'Admins Movia')!.getAttribute('aria-pressed')).toBe('true');
    expect(tela.querySelector('.total')!.textContent).toBe('2 acessos de 9');
  });

  it('CA-4 (RN-9): /usuarios?filtro=admins-movia abre com o chip ligado', async () => {
    await montar('equipe', 'admins-movia');
    await responder(TODOS);
    expect(nomes()).toEqual(['Bruno Teles', 'Equipe Movia']);
  });

  it('CA-4 (RN-9): /plataforma/admins leva a /usuarios?filtro=admins-movia', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const filhos = routes.flatMap((r) => [r, ...(r.children ?? [])]);
    const rota = filhos.find((r: Route) => r.path === 'plataforma/admins')!;
    expect(rota.loadComponent).toBeUndefined();
    const destino = runInInjectionContext(TestBed.inject(EnvironmentInjector), () =>
      (rota.redirectTo as () => UrlTree)(),
    );
    expect(TestBed.inject(Router).serializeUrl(destino)).toBe('/usuarios?filtro=admins-movia');
  });

  it('CA-6: "Tornar admin Movia" no Júlio pede confirmação e chama a API; a própria linha não tem "⋯"', async () => {
    await montar('equipe');
    await responder(TODOS);
    expect(
      linhas()
        .find((tr) => texto(tr).includes('Equipe Movia'))!
        .querySelector('button.mais'),
    ).toBeNull();

    const menu = await abrirMenu(linhaDe('Júlio Ramos', 'Homologação'));
    botao(menu, 'Tornar admin Movia')!.click();
    await estabilizar(fixture);
    const modal = document.querySelector<HTMLElement>('mv-modal-admin-movia')!;
    expect(texto(modal)).toContain('Tornar Júlio Ramos admin Movia?');
    expect(texto(modal)).toContain('Os vínculos ativos com clientes serão desativados.');
    botao(modal, 'Tornar admin Movia')!.click();
    await estabilizar(fixture);
    http
      .expectOne({ method: 'POST', url: '/api/plataforma/admins/u3/tornar' })
      .flush({ nome: 'Júlio Ramos' });
    await estabilizar(fixture);
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/usuarios').flush(TODOS);
    await estabilizar(fixture);
  });

  it('CA-6: "Retirar admin Movia" na linha de outro admin Movia', async () => {
    await montar('equipe');
    await responder(TODOS);
    const menu = await abrirMenu(linhas().find((tr) => texto(tr).includes('Bruno Teles'))!);
    expect(Array.from(menu.querySelectorAll('button')).map((b) => texto(b))).toEqual([
      'Retirar admin Movia',
    ]);
    botao(menu, 'Retirar admin Movia')!.click();
    await estabilizar(fixture);
    const modal = document.querySelector<HTMLElement>('mv-modal-admin-movia')!;
    expect(texto(modal)).toContain('Retirar Bruno Teles de admin Movia?');
    expect(texto(modal)).toContain('Os vínculos anteriores continuam desativados.');
    botao(modal, 'Retirar admin Movia')!.click();
    await estabilizar(fixture);
    http
      .expectOne({ method: 'POST', url: '/api/plataforma/admins/u9/retirar' })
      .flush({ nome: 'Bruno Teles' });
    await estabilizar(fixture);
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/usuarios').flush(TODOS.filter((p) => p.id !== 'u9'));
    await estabilizar(fixture);
  });

  it('SCRUM-6: o vínculo anterior de um admin Movia não oferece edição nem reativação', async () => {
    await montar('equipe');
    await responder([
      ...TODOS,
      acesso('u9', 'Bruno Teles', 'trafego', HML, {
        ativo: false,
        tornarAdminMovia: false,
        desativadoEm: '2026-10-29T12:00:00Z',
      }),
    ]);
    await marcar('situacao', ['desativado']);
    const linha = linhaDe('Bruno Teles', 'Homologação');
    expect(linha.querySelector('button.mais')).toBeNull();
    expect(linha.hasAttribute('tabindex')).toBe(false);
  });

  it('CA-8: desativar a Patrícia na EVS vale no cliente da linha', async () => {
    await montar('equipe');
    await responder(TODOS);
    const menu = await abrirMenu(linhaDe('Patrícia Moura', 'Expresso Vale Sereno'));
    botao(menu, 'Desativar acesso')!.click();
    await estabilizar(fixture);
    const modal = document.querySelector<HTMLElement>('mv-modal-desativar-acesso')!;
    expect(texto(modal)).toContain('Desativar o acesso de Patrícia Moura à Expresso Vale Sereno?');
    const motivo = modal.querySelector<HTMLInputElement>('input')!;
    motivo.value = 'Saiu da EVS';
    motivo.dispatchEvent(new Event('input'));
    await estabilizar(fixture);
    botao(modal, 'Desativar acesso')!.click();
    await estabilizar(fixture);
    const pedido = http.expectOne((r) => r.url === '/api/usuarios/u2/desativar');
    expect(pedido.request.params.get('empresa')).toBe(EVS.id);
    expect(pedido.request.body).toEqual({ motivo: 'Saiu da EVS' });
    pedido.flush({ nome: 'Patrícia Moura' });
    await estabilizar(fixture);
    await new Promise((r) => setTimeout(r));
    http.expectOne('/api/usuarios').flush(TODOS);
    await estabilizar(fixture);
  });

  it('CA-10: Cliente = Caminhos do Norte Viagens mostra "Ninguém tem acesso a este cliente ainda."', async () => {
    await montar('equipe');
    await responder(TODOS);
    await marcar('cliente', [CNV.id]);
    expect(texto(tela)).toContain('Ninguém tem acesso a este cliente ainda.');
    await marcar('cliente', []);
    await marcar('perfil', ['motorista']);
    expect(texto(tela)).toContain('Nenhum acesso com esses filtros');
  });

  it('CA-10: com a API fora do ar, o erro com "Tentar de novo"', async () => {
    await montar('equipe');
    http.expectOne('/api/usuarios').flush({}, { status: 503, statusText: 'Fora' });
    http.expectOne('/api/usuarios/empresas').flush({}, { status: 503, statusText: 'Fora' });
    await estabilizar(fixture);
    expect(botao(tela, 'Tentar de novo')).toBeDefined();
    expect(tela.querySelector('[aria-busy=true]')).toBeNull();
  });
});

describe('Painel "Novo usuário" com a caixa "Admin Movia" (demanda 050c)', () => {
  let fixture: ComponentFixture<PainelDoUsuario>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  const EMPRESAS: EmpresaParaCadastro[] = [CNV, EVS, HML, IML].map(({ id, codigo, nome }) => ({
    id,
    codigo,
    nome,
  }));

  async function montar(equipe: boolean) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PainelDoUsuario],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: equipe ? IML : HML,
      perfil: { codigo: 'administrador', rotulo: 'Administrador', acessaGestao: true },
      ...acessoDeTeste('administrador', equipe),
      adminDoSistema: equipe,
      empresas: [],
    });
    fixture = TestBed.createComponent(PainelDoUsuario);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http
      .expectOne('/api/usuarios/empresas')
      .flush({ escolhe: equipe, empresas: equipe ? EMPRESAS : [EMPRESAS[2]] });
    await estabilizar(fixture);
  }

  async function digitar(placeholder: string, valor: string) {
    const campo = tela.querySelector<HTMLInputElement>(`input[placeholder="${placeholder}"]`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await estabilizar(fixture);
  }

  const caixa = () =>
    Array.from(tela.querySelectorAll('label')).find((l) =>
      texto(l).includes('Admin Movia (acesso a todos os clientes)'),
    );

  afterEach(() => http.verify());

  it('CA-5: com "Admin Movia" marcado, os clientes ficam desabilitados e o pedido leva só a marca', async () => {
    await montar(true);
    caixa()!.querySelector('input')!.click();
    await estabilizar(fixture);
    const secao = tela.querySelector<HTMLFieldSetElement>('fieldset.empresas')!;
    expect(secao.disabled).toBe(true);
    expect(texto(secao)).toContain('O admin Movia acessa todos os clientes, sem vínculo.');

    await digitar('Ex.: Rafael Toledo', 'Bruno Teles');
    await digitar('pessoa@empresa.com.br', 'bruno.teles@exemplo.com.br');
    botao(tela, 'Salvar usuário')!.click();
    await estabilizar(fixture);
    const pedido = http.expectOne({ method: 'POST', url: '/api/usuarios' });
    expect(pedido.request.body).toEqual({
      nome: 'Bruno Teles',
      email: 'bruno.teles@exemplo.com.br',
      acessos: [],
      adminMovia: true,
    });
    const resultado = {
      contaNova: true,
      nome: 'Bruno Teles',
      email: 'bruno.teles@exemplo.com.br',
      acessos: [],
      senhaProvisoria: 'Provisoria-123',
      adminMovia: true,
    };
    pedido.flush(resultado);
    expect(fechar).toHaveBeenCalledWith(resultado);
  });

  it('CA-7: a Marcela não vê a caixa "Admin Movia"', async () => {
    await montar(false);
    expect(caixa()).toBeUndefined();
  });
});
