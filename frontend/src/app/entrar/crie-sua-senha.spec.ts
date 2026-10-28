import { HttpXsrfTokenExtractor, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { Sessao, SessaoService } from '../nucleo/sessao';
import { Entrar, recusaDaSenha } from './entrar';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** A resposta de `POST /api/sessao/entrar` com a senha provisória (009, RN-1). */
const RESTRITA: Sessao = {
  usuario: { nome: 'Rafael Toledo' },
  empresa: null,
  perfil: null,
  empresas: [],
  contato: null,
  criarSenha: true,
};

const RAFAEL_NA_LESSA: Sessao = {
  usuario: { nome: 'Rafael Toledo' },
  empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
  perfil: { codigo: 'trafego', rotulo: 'Tráfego', acessaGestao: true }, ...acessoDeTeste('trafego'),
  empresas: [],
  contato: null,
  criarSenha: false,
};

describe('Crie sua senha (demanda 009)', () => {
  let fixture: ComponentFixture<Entrar>;
  let http: HttpTestingController;
  let router: Router;
  let tela: HTMLElement;

  async function montar(leitura: 'sem-sessao' | 'restrita' = 'sem-sessao') {
    await TestBed.configureTestingModule({
      imports: [Entrar],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: HttpXsrfTokenExtractor, useValue: { getToken: () => 'token' } },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap({}) } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(Entrar);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    if (leitura === 'restrita') {
      http
        .expectOne('/api/sessao')
        .flush(
          { title: 'Crie sua senha para continuar.', status: 403, criarSenha: true },
          { status: 403, statusText: 'Forbidden' },
        );
    } else {
      http.expectOne('/api/sessao').flush(null, { status: 401, statusText: 'Unauthorized' });
    }
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function digitar(id: string, valor: string) {
    const campo = tela.querySelector<HTMLInputElement>(`#${id}`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
  }

  async function enviar() {
    tela.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await atualizar();
  }

  /** Entra com a senha provisória e chega à tela "Crie sua senha". */
  async function entrarComProvisoria() {
    await montar();
    digitar('mv-email', 'rafael.toledo@exemplo.com.br');
    digitar('mv-senha', 'Ab3Cd4Ef5Gh6');
    await enviar();
    http.expectOne('/api/sessao/entrar').flush(RESTRITA);
    await atualizar();
  }

  async function salvar(nova: string, repeticao: string) {
    digitar('mv-nova-senha', nova);
    digitar('mv-repeticao', repeticao);
    await enviar();
  }

  const texto = () => (tela.textContent ?? '').replace(/\s+/g, ' ');

  afterEach(() => http.verify());

  it('CA-1/RN-2: depois da senha provisória mostra "Crie sua senha", e não o Início', async () => {
    await entrarComProvisoria();
    expect(tela.querySelector('h2')!.textContent).toBe('Crie sua senha');
    for (const t of [
      'Você entrou com uma senha provisória. Para continuar, crie uma senha só sua.',
      'Nova senha',
      'Repita a nova senha',
      'Pelo menos 8 caracteres, com letras e números.',
      'Salvar e entrar',
      'Sair',
    ]) {
      expect(texto()).toContain(t);
    }
    // O mesmo layout do login 1a: o painel da foto e o formulário.
    expect(tela.querySelector('.hero')).not.toBeNull();
    expect(tela.querySelector('.painel .formulario')).not.toBeNull();
    expect(tela.querySelector('#mv-email')).toBeNull();
    expect(router.navigate).not.toHaveBeenCalled();
    http.expectNone('/api/inicio');
  });

  it('CA-1: ao recarregar a página com a sessão restrita, volta para "Crie sua senha"', async () => {
    await montar('restrita');
    expect(tela.querySelector('h2')!.textContent).toBe('Crie sua senha');
    expect(TestBed.inject(SessaoService).temEmpresa()).toBe(false);
  });

  it('RN-2: cada campo mostra e oculta a senha', async () => {
    await entrarComProvisoria();
    const olhos = tela.querySelectorAll<HTMLButtonElement>('.olho');
    expect(olhos).toHaveLength(2);
    const repeticao = tela.querySelector<HTMLInputElement>('#mv-repeticao')!;
    expect(repeticao.type).toBe('password');
    olhos[1].click();
    await atualizar();
    expect(repeticao.type).toBe('text');
    expect(olhos[1].getAttribute('aria-label')).toBe('Ocultar senha');
    expect(tela.querySelector<HTMLInputElement>('#mv-nova-senha')!.type).toBe('password');
  });

  it('CA-2: cada regra mostra a mensagem da RN-3, e nada é enviado', async () => {
    await entrarComProvisoria();
    const casos: [string, string, string, string][] = [
      ['', '', 'mv-nova-senha-erro', 'Informe a nova senha'],
      [
        'abc123',
        'abc123',
        'mv-nova-senha-erro',
        'Use pelo menos 8 caracteres, com letras e números.',
      ],
      [
        'abcdefgh',
        'abcdefgh',
        'mv-nova-senha-erro',
        'Use pelo menos 8 caracteres, com letras e números.',
      ],
      ['frota2026', 'frota2025', 'mv-repeticao-erro', 'As senhas não são iguais.'],
      [
        'a1'.repeat(64) + 'x',
        'a1'.repeat(64) + 'x',
        'mv-nova-senha-erro',
        'Use no máximo 128 caracteres.',
      ],
    ];
    for (const [nova, repeticao, onde, mensagem] of casos) {
      await salvar(nova, repeticao);
      expect(tela.querySelector(`#${onde}`)!.textContent).toContain(mensagem);
      http.expectNone('/api/sessao/senha');
    }
  });

  it('CA-2: a recusa da API (igual à provisória) aparece no campo da nova senha', async () => {
    await entrarComProvisoria();
    await salvar('Ab3Cd4Ef5Gh6', 'Ab3Cd4Ef5Gh6');
    http
      .expectOne('/api/sessao/senha')
      .flush(
        { title: 'A nova senha precisa ser diferente da provisória.', status: 422 },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    await atualizar();
    expect(tela.querySelector('#mv-nova-senha-erro')!.textContent).toContain(
      'A nova senha precisa ser diferente da provisória.',
    );
    expect(tela.querySelector('h2')!.textContent).toBe('Crie sua senha');
  });

  it('CA-3/RN-5: "Salvando…" enquanto espera; com uma empresa, entra direto', async () => {
    await entrarComProvisoria();
    await salvar('frota2026', 'frota2026');
    expect(texto()).toContain('Salvando…');
    expect(tela.querySelector<HTMLButtonElement>('button.entrar')!.disabled).toBe(true);
    await enviar();
    const req = http.expectOne('/api/sessao/senha');
    expect(req.request.body).toEqual({ novaSenha: 'frota2026', repeticao: 'frota2026' });
    req.flush(RAFAEL_NA_LESSA);
    await atualizar();
    expect(texto()).toContain('Carregando Irmãos Lessa…');
    http.expectOne('/api/inicio').flush({ empresa: { codigo: 'IML', nome: 'Irmãos Lessa' } });
    await atualizar();
    expect(router.navigate).toHaveBeenCalledWith(['/inicio']);
    expect(TestBed.inject(SessaoService).sessao()).toEqual(RAFAEL_NA_LESSA);
  });

  it('CA-4: com várias empresas, abre o modal de seleção', async () => {
    await entrarComProvisoria();
    await salvar('frota2026', 'frota2026');
    http.expectOne('/api/sessao/senha').flush({
      ...RESTRITA,
      usuario: { nome: 'Bruna Quintela' },
      criarSenha: false,
      empresas: [
        { id: 'e3', codigo: 'EVS', nome: 'Expresso Vale Sereno' },
        { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
        { id: 'e4', codigo: 'VID', nome: 'Viação Ipê Dourado' },
      ],
    });
    await atualizar();
    const modal = tela.querySelector('mv-selecao-de-empresa')!;
    expect(modal).not.toBeNull();
    for (const nome of ['Expresso Vale Sereno', 'Irmãos Lessa', 'Viação Ipê Dourado']) {
      expect(modal.textContent).toContain(nome);
    }
  });

  it('CA-5: "Sair" encerra a sessão e volta ao login', async () => {
    await entrarComProvisoria();
    digitar('mv-nova-senha', 'frota2026');
    tela.querySelector<HTMLAnchorElement>('a.sair')!.click();
    http.expectOne('/api/sessao/sair').flush(null, { status: 204, statusText: 'No Content' });
    await atualizar();
    expect(tela.querySelector('h2')!.textContent).toBe('Bem-vindo(a) ao Movia');
    expect(tela.querySelector<HTMLInputElement>('#mv-email')!.value).toBe('');
    expect(TestBed.inject(SessaoService).sessao()).toBeNull();
  });

  it('CA-6: sem conexão ao salvar, os campos continuam e aparece a mensagem', async () => {
    await entrarComProvisoria();
    await salvar('frota2026', 'frota2026');
    http.expectOne('/api/sessao/senha').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(texto()).toContain(
      'Não foi possível salvar agora. Verifique sua conexão e tente de novo.',
    );
    expect(tela.querySelector<HTMLInputElement>('#mv-nova-senha')!.value).toBe('frota2026');
    expect(tela.querySelector<HTMLInputElement>('#mv-repeticao')!.value).toBe('frota2026');
    expect(tela.querySelector<HTMLInputElement>('#mv-nova-senha')!.disabled).toBe(false);
    expect(texto()).toContain('Salvar e entrar');
  });

  it('sessão encerrada ao salvar (nova senha provisória gerada no meio): volta ao login com o aviso', async () => {
    await entrarComProvisoria();
    await salvar('frota2026', 'frota2026');
    http
      .expectOne('/api/sessao/senha')
      .flush({ title: 'Sua sessão terminou.' }, { status: 401, statusText: 'Unauthorized' });
    await atualizar();
    expect(tela.querySelector('h2')!.textContent).toBe('Bem-vindo(a) ao Movia');
    expect(texto()).toContain('Sua sessão terminou. Entre novamente.');
  });
});

describe('Regras da nova senha (009, RN-3)', () => {
  it('as mesmas da API, na mesma ordem', () => {
    expect(recusaDaSenha('', '')?.mensagem).toBe('Informe a nova senha');
    expect(recusaDaSenha('12345678', '12345678')?.mensagem).toBe(
      'Use pelo menos 8 caracteres, com letras e números.',
    );
    expect(recusaDaSenha('ônibus 2026', 'ônibus 2026')).toBeNull();
    expect(recusaDaSenha('a1'.repeat(64), 'a1'.repeat(64))).toBeNull();
    expect(recusaDaSenha('frota2026', '')).toEqual({
      campo: 'repeticao',
      mensagem: 'As senhas não são iguais.',
    });
  });
});
