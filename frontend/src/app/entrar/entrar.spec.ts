import { HttpXsrfTokenExtractor, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { Sessao, SessaoService } from '../nucleo/sessao';
import { AVISO_DE_SERVIDOR_INICIANDO_MS, Entrar } from './entrar';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

const DIRETOR: Sessao = {
  usuario: { nome: 'Sr. Lessa' },
  empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
  perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true }, ...acessoDeTeste('diretor'),
  empresas: [],
  contato: null,
};

describe('Entrar (login 1a)', () => {
  let fixture: ComponentFixture<Entrar>;
  let http: HttpTestingController;
  let router: Router;
  let tela: HTMLElement;

  async function montar(query: Record<string, string> = {}, responderLeitura = true) {
    await TestBed.configureTestingModule({
      imports: [Entrar],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        // O cookie XSRF-TOKEN já chegou com a leitura inicial da sessão.
        { provide: HttpXsrfTokenExtractor, useValue: { getToken: () => 'token' } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    fixture = TestBed.createComponent(Entrar);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    if (responderLeitura) {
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

  const texto = () => tela.textContent ?? '';

  afterEach(() => http.verify());

  it('CA-1/RN-19: mostra os textos do design', async () => {
    await montar();
    for (const t of [
      'Bem-vindo(a) ao Movia',
      'Entre na sua conta para continuar.',
      'E-mail',
      'Senha',
      'Lembrar de mim',
      'Esqueci minha senha',
      'Entrar',
      'Gestão para transporte de passageiros',
      'Gestão inteligente para empresas em movimento.',
      `© ${new Date().getFullYear()} Movia. Todos os direitos reservados.`,
    ]) {
      expect(texto()).toContain(t);
    }
  });

  it('CA-3: valida no envio, sem requisição, e a mensagem some ao corrigir', async () => {
    await montar();
    await enviar();
    expect(texto()).toContain('Informe seu e-mail.');
    expect(texto()).toContain('Informe sua senha.');
    http.expectNone('/api/sessao/entrar');

    digitar('mv-email', 'diretor.lessa@');
    digitar('mv-senha', 'x');
    await enviar();
    expect(texto()).toContain('Informe um e-mail válido.');
    http.expectNone('/api/sessao/entrar');

    digitar('mv-email', 'diretor.lessa@exemplo.com.br');
    await atualizar();
    expect(texto()).not.toContain('Informe um e-mail válido.');
  });

  it('CA-4: mostra e oculta a senha com rótulo acessível', async () => {
    await montar();
    const senha = tela.querySelector<HTMLInputElement>('#mv-senha')!;
    const olho = tela.querySelector<HTMLButtonElement>('.olho')!;
    expect(senha.type).toBe('password');
    expect(olho.getAttribute('aria-label')).toBe('Mostrar senha');
    olho.click();
    await atualizar();
    expect(senha.type).toBe('text');
    expect(olho.getAttribute('aria-label')).toBe('Ocultar senha');
  });

  it('CA-5: enquanto envia, mostra "Entrando…", bloqueia e não envia de novo', async () => {
    await montar();
    digitar('mv-email', 'diretor.lessa@exemplo.com.br');
    digitar('mv-senha', 'segredo');
    await enviar();
    expect(texto()).toContain('Entrando…');
    expect(tela.querySelector<HTMLInputElement>('#mv-email')!.disabled).toBe(true);
    expect(tela.querySelector<HTMLButtonElement>('button.entrar')!.disabled).toBe(true);
    await enviar();
    const req = http.expectOne('/api/sessao/entrar');
    expect(req.request.body).toEqual({ email: 'diretor.lessa@exemplo.com.br', senha: 'segredo', lembrar: true });
    req.flush({ title: 'E-mail ou senha incorretos.' }, { status: 401, statusText: 'Unauthorized' });
  });

  it('clique antes de a leitura inicial voltar: cancela a leitura e entra', async () => {
    await montar({}, false);
    const leitura = http.expectOne('/api/sessao');
    digitar('mv-email', 'diretor.lessa@exemplo.com.br');
    digitar('mv-senha', 'segredo');
    await enviar();

    expect(leitura.cancelled).toBe(true);
    http.expectOne('/api/sessao/entrar').flush(DIRETOR);
    await atualizar();
    http.expectOne('/api/inicio').flush({ empresa: { codigo: 'IML', nome: 'Irmãos Lessa' } });
    await atualizar();
    expect(router.navigate).toHaveBeenCalledWith(['/inicio']);
    expect(TestBed.inject(SessaoService).sessao()).toEqual(DIRETOR);
  });

  it('CA-6: senha incorreta mostra o alerta, marca a senha e mantém o e-mail', async () => {
    await montar();
    digitar('mv-email', 'diretor.lessa@exemplo.com.br');
    digitar('mv-senha', 'errada');
    await enviar();
    http
      .expectOne('/api/sessao/entrar')
      .flush(
        { title: 'E-mail ou senha incorretos.', detail: 'Verifique seus dados e tente novamente.' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await atualizar();
    expect(tela.querySelector('[role=alert]')!.textContent).toContain(
      'E-mail ou senha incorretos.Verifique seus dados e tente novamente.',
    );
    expect(tela.querySelector('#mv-senha')!.classList).toContain('com-erro');
    expect(tela.querySelector<HTMLInputElement>('#mv-email')!.value).toBe('diretor.lessa@exemplo.com.br');
  });

  it('CA-8: sem conexão mostra o alerta e libera os campos', async () => {
    await montar();
    digitar('mv-email', 'diretor.lessa@exemplo.com.br');
    digitar('mv-senha', 'segredo');
    await enviar();
    http.expectOne('/api/sessao/entrar').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(texto()).toContain('Não foi possível entrar agora.');
    expect(texto()).toContain('Verifique sua conexão e tente novamente.');
    expect(tela.querySelector<HTMLInputElement>('#mv-email')!.disabled).toBe(false);
    expect(tela.querySelector<HTMLInputElement>('#mv-senha')!.value).toBe('segredo');
  });

  it('com o servidor acordando, avisa que o Movia está iniciando e tira o aviso ao entrar', async () => {
    await montar();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      digitar('mv-email', 'diretor.lessa@exemplo.com.br');
      digitar('mv-senha', 'segredo');
      await enviar();
      expect(texto()).not.toContain('O Movia está iniciando.');
      vi.advanceTimersByTime(AVISO_DE_SERVIDOR_INICIANDO_MS);
      await atualizar();
      expect(tela.querySelector('[role=status]')!.textContent).toContain('O Movia está iniciando.');

      http.expectOne('/api/sessao/entrar').flush({ ...DIRETOR, empresa: null, empresas: [] });
      await atualizar();
      expect(texto()).not.toContain('O Movia está iniciando.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('504 da hospedagem: diz que o Movia ainda está iniciando', async () => {
    await montar();
    digitar('mv-email', 'diretor.lessa@exemplo.com.br');
    digitar('mv-senha', 'segredo');
    await enviar();
    http.expectOne('/api/sessao/entrar').flush('', { status: 504, statusText: 'Gateway Time-out' });
    await atualizar();
    expect(tela.querySelector('[role=alert]')!.textContent).toContain(
      'O Movia ainda está iniciando.Aguarde um minuto e tente de novo.',
    );
    expect(texto()).not.toContain('Verifique sua conexão');
    expect(tela.querySelector<HTMLInputElement>('#mv-email')!.disabled).toBe(false);
  });

  it('021 CA-16 e 021b CA-14: bloqueio por tentativas mostra o alerta da API, sem marcar a senha, e ele fica ao digitar', async () => {
    const bloqueio =
      'Tente novamente às 10:15 (horário de Brasília). ' +
      'Se esqueceu a senha, peça uma nova ao responsável da sua empresa.';
    await montar();
    digitar('mv-email', 'diretor.lessa@exemplo.com.br');
    digitar('mv-senha', 'errada');
    await enviar();
    http
      .expectOne('/api/sessao/entrar')
      .flush(
        { title: 'Muitas tentativas de entrada.', detail: bloqueio },
        { status: 429, statusText: 'Too Many Requests', headers: { 'Retry-After': '900' } },
      );
    await atualizar();

    const alerta = () => tela.querySelector('[role=alert]')?.textContent ?? '';
    const senha = tela.querySelector<HTMLInputElement>('#mv-senha')!;
    expect(alerta()).toContain('Muitas tentativas de entrada.' + bloqueio);
    expect(senha.classList).not.toContain('com-erro');
    expect(senha.getAttribute('aria-invalid')).toBe('false');
    expect(tela.querySelector<HTMLInputElement>('#mv-email')!.value).toBe('diretor.lessa@exemplo.com.br');
    expect(tela.querySelector<HTMLInputElement>('#mv-email')!.disabled).toBe(false);
    expect(tela.querySelector<HTMLButtonElement>('button.entrar')!.disabled).toBe(false);
    expect(texto()).not.toContain('Não foi possível entrar agora.');

    digitar('mv-email', 'diretor.lessa@exemplo.com.b');
    digitar('mv-senha', 'outra');
    await atualizar();
    expect(alerta()).toContain('Muitas tentativas de entrada.');

    await enviar();
    http
      .expectOne('/api/sessao/entrar')
      .flush(
        { title: 'E-mail ou senha incorretos.', detail: 'Verifique seus dados e tente novamente.' },
        { status: 401, statusText: 'Unauthorized' },
      );
    await atualizar();
    expect(alerta()).toContain('E-mail ou senha incorretos.');
    expect(senha.classList).toContain('com-erro');
  });

  it('CA-10: "Esqueci minha senha" mostra a mensagem sem requisição', async () => {
    await montar();
    tela.querySelector<HTMLAnchorElement>('.linha a')!.click();
    await atualizar();
    expect(texto()).toContain(
      'Para redefinir sua senha, fale com o responsável pela sua empresa ou com o suporte Movia.',
    );
  });

  it('CA-12/CA-20: com uma empresa, carrega "Irmãos Lessa" e vai ao Início sem modal', async () => {
    await montar();
    digitar('mv-email', 'diretor.lessa@exemplo.com.br');
    digitar('mv-senha', 'segredo');
    await enviar();
    http.expectOne('/api/sessao/entrar').flush(DIRETOR);
    await atualizar();
    expect(tela.querySelector('mv-selecao-de-empresa')).toBeNull();
    expect(texto()).toContain('Carregando Irmãos Lessa…');
    http.expectOne('/api/inicio').flush({ empresa: { codigo: 'IML', nome: 'Irmãos Lessa' } });
    await atualizar();
    expect(router.navigate).toHaveBeenCalledWith(['/inicio']);
  });

  it('CA-13: conta sem empresa mostra o alerta e continua no login', async () => {
    await montar();
    digitar('mv-email', 'semempresa@exemplo.com.br');
    digitar('mv-senha', 'segredo');
    await enviar();
    http
      .expectOne('/api/sessao/entrar')
      .flush(
        { title: 'Sua conta não tem acesso a nenhuma empresa.', detail: 'Fale com o suporte Movia.' },
        { status: 403, statusText: 'Forbidden' },
      );
    await atualizar();
    expect(texto()).toContain('Sua conta não tem acesso a nenhuma empresa.');
    expect(texto()).toContain('Fale com o suporte Movia.');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('CA-21: falha no carregamento oferece tentar de novo', async () => {
    await montar();
    digitar('mv-email', 'diretor.lessa@exemplo.com.br');
    digitar('mv-senha', 'segredo');
    await enviar();
    http.expectOne('/api/sessao/entrar').flush(DIRETOR);
    await atualizar();
    http.expectOne('/api/inicio').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(texto()).toContain('Não foi possível carregar Irmãos Lessa.');
    tela.querySelector<HTMLButtonElement>('mv-carregamento .principal')!.click();
    await atualizar();
    http.expectOne('/api/inicio').flush({ empresa: { codigo: 'IML', nome: 'Irmãos Lessa' } });
    await atualizar();
    expect(router.navigate).toHaveBeenCalledWith(['/inicio']);
  });

  it('CA-24: depois de a sessão terminar, avisa no login', async () => {
    await montar({ sessao: 'terminou' });
    expect(texto()).toContain('Sua sessão terminou. Entre novamente.');
  });

  it('CA-14/CA-18: com várias empresas abre o modal; "Sair" encerra e limpa os campos', async () => {
    await montar();
    digitar('mv-email', 'equipe.movia@exemplo.com.br');
    digitar('mv-senha', 'segredo');
    await enviar();
    http.expectOne('/api/sessao/entrar').flush({
      ...DIRETOR,
      empresa: null,
      perfil: null,
      empresas: [{ id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' }],
    });
    await atualizar();
    expect(tela.querySelector('mv-selecao-de-empresa')).not.toBeNull();
    tela.querySelector<HTMLButtonElement>('mv-selecao-de-empresa .sair')!.click();
    http.expectOne('/api/sessao/sair').flush(null, { status: 204, statusText: 'No Content' });
    await atualizar();
    expect(tela.querySelector('mv-selecao-de-empresa')).toBeNull();
    expect(tela.querySelector<HTMLInputElement>('#mv-email')!.value).toBe('');
    expect(tela.querySelector<HTMLInputElement>('#mv-senha')!.value).toBe('');
  });
});

describe('Entrar com sessão já aberta', () => {
  it('CA-25: quem já entrou numa empresa vai direto ao Início', async () => {
    await TestBed.configureTestingModule({
      imports: [Entrar],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Entrar);
    fixture.detectChanges();
    http.expectOne('/api/sessao').flush(DIRETOR);
    await fixture.whenStable();
    http.expectOne('/api/inicio').flush({ empresa: { codigo: 'IML', nome: 'Irmãos Lessa' } });
    await fixture.whenStable();
    expect(router.navigate).toHaveBeenCalledWith(['/inicio']);
    http.verify();
  });
});
