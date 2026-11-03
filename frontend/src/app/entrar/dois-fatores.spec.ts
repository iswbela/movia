import { HttpXsrfTokenExtractor, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { Sessao } from '../nucleo/sessao';
import { Entrar, chaveEmGrupos, recusaDoCodigo } from './entrar';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** A resposta de `POST /api/sessao/entrar` de quem cadastrou a verificação (SCRUM-7). */
const ESPERA_O_CODIGO: Sessao = {
  usuario: { nome: 'Marcela Bastos' },
  empresa: null,
  perfil: null,
  empresas: [],
  contato: null,
  informarCodigo: true,
};

const MARCELA_NA_LESSA: Sessao = {
  usuario: { nome: 'Marcela Bastos' },
  empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
  perfil: { codigo: 'administrador', rotulo: 'Administrador', acessaGestao: true },
  ...acessoDeTeste('administrador'),
  empresas: [],
  contato: null,
};

const CADASTRO = {
  chave: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
  endereco: 'otpauth://totp/Movia%3Amarcela?secret=JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP&issuer=Movia',
  qrCode: 'data:image/svg+xml;base64,PHN2Zy8+',
};

describe('Verificação em duas etapas no login (SCRUM-7)', () => {
  let fixture: ComponentFixture<Entrar>;
  let http: HttpTestingController;
  let router: Router;
  let tela: HTMLElement;

  async function montar(leitura: 'sem-sessao' | 'espera-o-codigo' = 'sem-sessao') {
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
    if (leitura === 'espera-o-codigo') {
      http
        .expectOne('/api/sessao')
        .flush(
          { title: 'Informe o código do aplicativo para continuar.', status: 403, informarCodigo: true },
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

  async function clicar(rotulo: string) {
    const alvo = Array.from(tela.querySelectorAll<HTMLElement>('button, a')).find(
      (e) => e.textContent?.trim() === rotulo,
    );
    expect(alvo, rotulo).toBeTruthy();
    alvo!.click();
    await atualizar();
  }

  async function entrarCom(resposta: Sessao) {
    await montar();
    digitar('mv-email', 'marcela.bastos@exemplo.com.br');
    digitar('mv-senha', 'Senha-de-teste-1');
    await enviar();
    http.expectOne('/api/sessao/entrar').flush(resposta);
    await atualizar();
  }

  const titulo = () => tela.querySelector('h2')!.textContent;
  const texto = () => (tela.textContent ?? '').replace(/\s+/g, ' ');

  afterEach(() => http?.verify());

  it('regras do código e chave em grupos', () => {
    expect(recusaDoCodigo('')).toBe('Informe o código.');
    expect(recusaDoCodigo('12345')).toBe('O código tem 6 dígitos.');
    expect(recusaDoCodigo('12a456')).toBe('O código tem 6 dígitos.');
    expect(recusaDoCodigo('123 456')).toBeNull();
    expect(chaveEmGrupos('ABCDEFGHIJ')).toBe('ABCD EFGH IJ');
  });

  describe('com a verificação cadastrada', () => {
    it('pede o código depois da senha e segue para a empresa', async () => {
      await entrarCom(ESPERA_O_CODIGO);
      expect(titulo()).toBe('Verificação em duas etapas');
      expect(texto()).toContain('Digite o código de 6 dígitos');

      digitar('mv-codigo', '123 456');
      await enviar();
      const pedido = http.expectOne('/api/sessao/codigo');
      expect(pedido.request.body).toEqual({ codigo: '123456' });
      pedido.flush(MARCELA_NA_LESSA);
      await atualizar();
      http.expectOne('/api/inicio').flush({ empresa: { codigo: 'IML', nome: 'Irmãos Lessa' } });
      await atualizar();
      expect(router.navigate).toHaveBeenCalledWith(['/inicio']);
    });

    it('não envia código incompleto', async () => {
      await entrarCom(ESPERA_O_CODIGO);
      digitar('mv-codigo', '123');
      await enviar();
      http.expectNone('/api/sessao/codigo');
      expect(texto()).toContain('O código tem 6 dígitos.');
    });

    it('código errado fica na tela com o erro no campo', async () => {
      await entrarCom(ESPERA_O_CODIGO);
      digitar('mv-codigo', '000000');
      await enviar();
      http.expectOne('/api/sessao/codigo').flush(
        { title: 'Código incorreto.', detail: 'Confira o código de 6 dígitos no aplicativo e tente de novo.' },
        { status: 422, statusText: 'Unprocessable Content' },
      );
      await atualizar();
      expect(titulo()).toBe('Verificação em duas etapas');
      expect(tela.querySelector('#mv-codigo-erro')!.textContent).toContain('Código incorreto.');
      expect(tela.querySelector<HTMLInputElement>('#mv-codigo')!.value).toBe('');
    });

    it('bloqueio por códigos errados volta ao login com o aviso', async () => {
      await entrarCom(ESPERA_O_CODIGO);
      digitar('mv-codigo', '000000');
      await enviar();
      http.expectOne('/api/sessao/codigo').flush(
        { title: 'Entrada bloqueada por tentativas.', detail: 'Tente de novo às 10:15.' },
        { status: 429, statusText: 'Too Many Requests' },
      );
      await atualizar();
      expect(titulo()).toBe('Bem-vindo(a) ao Movia');
      expect(texto()).toContain('Entrada bloqueada por tentativas.');
    });

    it('recarregar a página volta à tela do código', async () => {
      await montar('espera-o-codigo');
      expect(titulo()).toBe('Verificação em duas etapas');
    });

    it('"Sair" encerra a sessão e volta ao login', async () => {
      await entrarCom(ESPERA_O_CODIGO);
      await clicar('Sair');
      http.expectOne('/api/sessao/sair').flush(null);
      await atualizar();
      expect(titulo()).toBe('Bem-vindo(a) ao Movia');
    });
  });

  describe('sem a verificação cadastrada', () => {
    const COM_SUGESTAO: Sessao = { ...MARCELA_NA_LESSA, sugerirDoisFatores: true };

    it('sugere a verificação e "Agora não" segue para a empresa', async () => {
      await entrarCom(COM_SUGESTAO);
      expect(titulo()).toBe('Proteja sua conta');
      http.expectNone('/api/inicio');

      await clicar('Agora não');
      http.expectOne('/api/inicio').flush({ empresa: { codigo: 'IML', nome: 'Irmãos Lessa' } });
      await atualizar();
      expect(router.navigate).toHaveBeenCalledWith(['/inicio']);
    });

    it('"Ativar agora" mostra o QR code e a chave, e o primeiro código ativa e entra', async () => {
      await entrarCom(COM_SUGESTAO);
      await clicar('Ativar agora');
      http.expectOne('/api/sessao/dois-fatores/inicio').flush(CADASTRO);
      await atualizar();

      expect(titulo()).toBe('Ative a verificação');
      expect(tela.querySelector<HTMLImageElement>('.qr img')!.src).toBe(CADASTRO.qrCode);
      expect(tela.querySelector('.chave code')!.textContent).toBe('JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP');

      digitar('mv-codigo-cadastro', '654321');
      await enviar();
      const pedido = http.expectOne('/api/sessao/dois-fatores');
      expect(pedido.request.body).toEqual({ codigo: '654321' });
      pedido.flush(null, { status: 204, statusText: 'No Content' });
      await atualizar();
      http.expectOne('/api/inicio').flush({ empresa: { codigo: 'IML', nome: 'Irmãos Lessa' } });
      await atualizar();
      expect(router.navigate).toHaveBeenCalledWith(['/inicio']);
    });

    it('código errado no cadastro fica na tela', async () => {
      await entrarCom(COM_SUGESTAO);
      await clicar('Ativar agora');
      http.expectOne('/api/sessao/dois-fatores/inicio').flush(CADASTRO);
      await atualizar();
      digitar('mv-codigo-cadastro', '000000');
      await enviar();
      http.expectOne('/api/sessao/dois-fatores').flush(
        { title: 'Código incorreto.' },
        { status: 422, statusText: 'Unprocessable Content' },
      );
      await atualizar();
      expect(titulo()).toBe('Ative a verificação');
      expect(tela.querySelector('#mv-codigo-cadastro-erro')!.textContent).toContain('Código incorreto.');
      http.expectNone('/api/inicio');
    });

    it('com várias empresas, a sugestão vem antes da seleção', async () => {
      await entrarCom({
        ...COM_SUGESTAO,
        empresa: null,
        perfil: null,
        empresas: [
          { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
          { id: 'e2', codigo: 'HML', nome: 'Homologação' },
        ],
      });
      expect(titulo()).toBe('Proteja sua conta');
      await clicar('Agora não');
      expect(texto()).toContain('Homologação');
    });
  });
});
