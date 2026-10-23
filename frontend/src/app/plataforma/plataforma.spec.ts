import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { sessao } from '../manutencao/os-de-teste';
import { SessaoService } from '../nucleo/sessao';
import { AdminsDoSistema } from './admins-do-sistema';
import { FichaDoCliente } from './ficha-do-cliente';
import { ListaDeClientes } from './lista-de-clientes';
import { AdminDoSistema, Cliente, errosDoCliente, siglaDigitada } from './plataforma-api';

const IML: Cliente = {
  id: 'e1',
  sigla: 'IML',
  nome: 'Irmãos Lessa',
  telefone: null,
  logo: null,
  ativo: true,
  versao: 0,
};

const VIP: Cliente = { ...IML, id: 'e2', sigla: 'VIP', nome: 'Viação Ipê Dourado', telefone: '3133334444' };

describe('Plataforma (046)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  async function abrir(url: string, adminDoSistema = true) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'plataforma/clientes', component: ListaDeClientes },
          { path: 'plataforma/clientes/:id', component: FichaDoCliente },
          { path: 'plataforma/admins', component: AdminsDoSistema },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({ ...sessao('administrador'), adminDoSistema });
    harness = await RouterTestingHarness.create(url);
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  const tela = () => harness.routeNativeElement as HTMLElement;
  const botao = (texto: string) =>
    Array.from(tela().querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.trim() === texto)!;
  const campo = (rotulo: string) =>
    Array.from(tela().querySelectorAll<HTMLLabelElement>('label.campo'))
      .find((l) => l.querySelector('.rotulo')!.textContent!.trim() === rotulo)!
      .querySelector<HTMLInputElement | HTMLSelectElement>('input, select')!;
  const erros = () => Array.from(tela().querySelectorAll('.erro-do-campo')).map((e) => e.textContent!.trim());

  async function digitar(c: HTMLInputElement | HTMLSelectElement, valor: string) {
    c.value = valor;
    c.dispatchEvent(new Event(c instanceof HTMLSelectElement ? 'change' : 'input'));
    await atualizar();
  }

  afterEach(() => http.verify());

  it('o admin da empresa, sem a marca, vê "Acesso não autorizado" e nada é pedido à API', async () => {
    await abrir('/plataforma/clientes', false);
    await atualizar();
    expect(tela().textContent).toContain('Acesso não autorizado');
    http.expectNone('/api/plataforma/clientes');
  });

  it('a lista mostra sigla, nome, telefone e situação, com o selo quando não há logo', async () => {
    await abrir('/plataforma/clientes');
    http.expectOne('/api/plataforma/clientes').flush([IML, { ...VIP, ativo: false }]);
    await atualizar();
    const linhas = Array.from(tela().querySelectorAll('tbody tr'));
    expect(linhas).toHaveLength(2);
    expect(linhas[0].textContent).toContain('Irmãos Lessa');
    expect(linhas[0].textContent).toContain('você está aqui');
    expect(linhas[0].querySelector('.selo')!.textContent).toBe('IML');
    expect(linhas[1].textContent).toContain('(31) 3333-4444');
    expect(linhas[1].textContent).toContain('Inativo');
    expect(tela().querySelector('a.botao')!.getAttribute('href')).toBe('/plataforma/clientes/novo');
  });

  it('cadastra um cliente novo com nome, sigla, telefone e logo, e recusa campos inválidos sem chamar a API', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:previa');
    URL.revokeObjectURL = vi.fn();
    await abrir('/plataforma/clientes/novo');
    await atualizar();
    expect(tela().querySelector('h1')!.textContent).toBe('Novo cliente');
    expect(tela().textContent).not.toContain('Vincular usuário');

    await digitar(campo('Nome') as HTMLInputElement, ' ');
    await digitar(campo('Sigla') as HTMLInputElement, 'v1');
    await digitar(campo('Telefone para dúvidas') as HTMLInputElement, '313333444');
    botao('Cadastrar cliente').click();
    await atualizar();
    expect(erros()).toEqual(['Informe o nome do cliente.', 'Use 3 letras, sem acento.', 'Informe o telefone com DDD.']);
    http.expectNone('/api/plataforma/clientes');

    await digitar(campo('Nome') as HTMLInputElement, 'Viação Serra Azul');
    await digitar(campo('Sigla') as HTMLInputElement, 'vsa');
    expect((campo('Sigla') as HTMLInputElement).value).toBe('VSA');
    await digitar(campo('Telefone para dúvidas') as HTMLInputElement, '31999990000');
    const arquivo = tela().querySelector<HTMLInputElement>('input[type="file"]')!;
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1])], 'logo.png', {
      type: 'image/png',
    });
    Object.defineProperty(arquivo, 'files', { value: [png], configurable: true });
    arquivo.dispatchEvent(new Event('change'));
    await new Promise((r) => setTimeout(r, 0));
    await atualizar();
    expect(tela().querySelector('.logo-previa img')!.getAttribute('src')).toBe('blob:previa');

    botao('Cadastrar cliente').click();
    await atualizar();
    const req = http.expectOne('/api/plataforma/clientes');
    expect(req.request.method).toBe('POST');
    const corpo = req.request.body as FormData;
    expect(JSON.parse(await (corpo.get('dados') as Blob).text())).toEqual({
      nome: 'Viação Serra Azul',
      sigla: 'VSA',
      telefone: '(31) 99999-0000',
    });
    expect((corpo.get('arquivo') as File).name).toBe('logo.png');
    req.flush({ ...VIP, id: 'e9', sigla: 'VSA', nome: 'Viação Serra Azul', logo: 'l1' });
    await atualizar();
    // Vai para o cadastro do cliente criado, que carrega os dados e os usuários.
    http.expectOne('/api/plataforma/clientes/e9').flush({ ...VIP, id: 'e9', sigla: 'VSA', nome: 'Viação Serra Azul' });
    await atualizar();
    http.expectOne('/api/plataforma/clientes/e9/usuarios').flush([]);
    await atualizar();
    expect(tela().querySelector('h1')!.textContent).toBe('Viação Serra Azul');
    expect(tela().textContent).toContain('Ninguém acessa este cliente ainda.');
  });

  it('edita o cliente da sessão: o menu recebe nome, sigla e logo novos; remover o logo pede confirmação', async () => {
    await abrir('/plataforma/clientes/e1');
    http.expectOne('/api/plataforma/clientes/e1').flush({ ...IML, logo: 'l1' });
    await atualizar();
    http.expectOne('/api/plataforma/clientes/e1/usuarios').flush([]);
    await atualizar();
    expect(botao('Salvar').disabled).toBe(true);
    expect(tela().querySelector('.logo-previa img')!.getAttribute('src')).toBe(
      '/api/plataforma/clientes/e1/logo?v=l1',
    );

    await digitar(campo('Nome') as HTMLInputElement, 'Irmãos Lessa Transportes');
    await digitar(campo('Sigla') as HTMLInputElement, 'ILT');
    botao('Remover logo').click();
    await atualizar();
    expect(tela().querySelector('[role="alertdialog"]')!.textContent).toContain(
      'Remover o logo? O menu volta a mostrar a sigla do cliente.',
    );
    botao('Remover').click();
    await atualizar();
    expect(tela().querySelector('.logo-previa .selo')!.textContent).toBe('ILT');
    botao('Salvar').click();
    await atualizar();
    const req = http.expectOne('/api/plataforma/clientes/e1');
    const dados = JSON.parse(await ((req.request.body as FormData).get('dados') as Blob).text());
    expect(dados).toEqual({ nome: 'Irmãos Lessa Transportes', sigla: 'ILT', telefone: '', logo: 'remover', versao: 0 });
    req.flush({ ...IML, nome: 'Irmãos Lessa Transportes', sigla: 'ILT', versao: 1 });
    await atualizar();
    const s = TestBed.inject(SessaoService).sessao()!;
    expect(s.empresa).toEqual({ id: 'e1', codigo: 'ILT', nome: 'Irmãos Lessa Transportes' });
    expect(s.logo).toBeNull();
    expect(botao('Salvar').disabled).toBe(true);
  });

  it('vincula um usuário ao cliente e mostra a senha provisória da conta nova', async () => {
    await abrir('/plataforma/clientes/e2');
    http.expectOne('/api/plataforma/clientes/e2').flush(VIP);
    await atualizar();
    http.expectOne('/api/plataforma/clientes/e2/usuarios').flush([
      { id: 'u1', nome: 'Ana Souza', email: 'ana@exemplo.com.br', perfil: 'diretor', ativo: true, aguardandoPrimeiroAcesso: false },
    ]);
    await atualizar();
    expect(tela().querySelector('tbody')!.textContent).toContain('Ana Souza');

    botao('Vincular usuário').click();
    await atualizar();
    expect(erros()).toEqual(['Informe o nome', 'Informe o e-mail', 'Escolha o perfil']);
    http.expectNone('/api/plataforma/clientes/e2/usuarios');

    const vincular = tela().querySelector<HTMLFormElement>('form.vincular')!;
    const [nome, email] = Array.from(vincular.querySelectorAll<HTMLInputElement>('input'));
    await digitar(nome, 'Renata Duarte');
    await digitar(email, 'renata@exemplo.com.br');
    await digitar(vincular.querySelector('select')!, 'trafego');
    botao('Vincular usuário').click();
    await atualizar();
    const req = http.expectOne((r) => r.method === 'POST' && r.url === '/api/plataforma/clientes/e2/usuarios');
    expect(req.request.body).toEqual({ nome: 'Renata Duarte', email: 'renata@exemplo.com.br', perfil: 'trafego' });
    req.flush({
      contaNova: true,
      nome: 'Renata Duarte',
      email: 'renata@exemplo.com.br',
      acessos: [{ empresaId: 'e2', codigo: 'VIP', nome: 'Viação Ipê Dourado', perfil: 'trafego' }],
      senhaProvisoria: 'Provisoria-123',
    });
    await atualizar();
    http.expectOne('/api/plataforma/clientes/e2/usuarios').flush([]);
    await atualizar();
    expect(document.querySelector('mv-modal-usuario-cadastrado')!.textContent).toContain('Provisoria-123');
    expect(nome.value).toBe('');
  });

  it('admins do sistema: lista, a própria linha sem "Retirar", cadastra e retira com confirmação', async () => {
    const admins: AdminDoSistema[] = [
      { id: 'a1', nome: 'Equipe Movia', email: 'equipe@exemplo.com.br', voce: true, ativo: true, aguardandoPrimeiroAcesso: false, desde: null },
      { id: 'a2', nome: 'Beatriz Nova', email: 'bia@exemplo.com.br', voce: false, ativo: true, aguardandoPrimeiroAcesso: true, desde: '2026-10-22T12:00:00Z' },
    ];
    await abrir('/plataforma/admins');
    http.expectOne('/api/plataforma/admins').flush(admins);
    await atualizar();
    const linhas = Array.from(tela().querySelectorAll('tbody tr'));
    expect(linhas[0].textContent).toContain('você');
    expect(linhas[0].querySelector('button')).toBeNull();
    expect(linhas[1].textContent).toContain('Aguardando primeiro acesso');
    expect(linhas[1].textContent).toContain('22/10/2026, 09:00');

    await digitar(campo('Nome') as HTMLInputElement, 'Carlos Lima');
    await digitar(campo('E-mail') as HTMLInputElement, 'carlos@exemplo.com.br');
    botao('Cadastrar admin').click();
    await atualizar();
    const cadastro = http.expectOne((r) => r.method === 'POST' && r.url === '/api/plataforma/admins');
    expect(cadastro.request.body).toEqual({ nome: 'Carlos Lima', email: 'carlos@exemplo.com.br' });
    cadastro.flush({ contaNova: false, nome: 'Carlos Lima', email: 'carlos@exemplo.com.br', senhaProvisoria: null });
    await atualizar();
    http.expectOne('/api/plataforma/admins').flush(admins);
    await atualizar();

    botao('Retirar marca').click();
    await atualizar();
    botao('Retirar').click();
    await atualizar();
    http.expectOne('/api/plataforma/admins/a2/retirar').flush({ nome: 'Beatriz Nova' });
    await atualizar();
    http.expectOne('/api/plataforma/admins').flush([admins[0]]);
    await atualizar();
    expect(tela().querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('a sigla digitada vira 3 letras maiúsculas; os erros usam as mensagens do servidor', () => {
    expect(siglaDigitada('v1p-x')).toBe('VPX');
    expect(errosDoCliente({ nome: 'A', sigla: 'AB', telefone: '' })).toEqual({
      nome: 'Use pelo menos 2 caracteres.',
      sigla: 'Use 3 letras, sem acento.',
    });
    expect(errosDoCliente({ nome: 'Viação', sigla: 'VIA', telefone: '(31) 3333-4444' })).toEqual({});
  });
});
