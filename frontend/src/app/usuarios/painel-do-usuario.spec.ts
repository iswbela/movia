import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SessaoService } from '../nucleo/sessao';
import { ModalUsuarioCadastrado } from './modal-usuario-cadastrado';
import { PainelDoUsuario } from './painel-do-usuario';
import {
  CodigoDoPerfil,
  EmpresaParaCadastro,
  ROTULO_DO_PERFIL,
  ResultadoDoCadastro,
} from './usuarios';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

const IML: EmpresaParaCadastro = { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' };
const SETE: EmpresaParaCadastro[] = [
  { id: 'e7', codigo: 'CNV', nome: 'Caminhos do Norte Viagens' },
  { id: 'e3', codigo: 'EVS', nome: 'Expresso Vale Sereno' },
  { id: 'e5', codigo: 'FPC', nome: 'Fretamentos Pedra Clara' },
  IML,
  { id: 'e4', codigo: 'RQT', nome: 'Rota Quaresmeira' },
  { id: 'e6', codigo: 'TLG', nome: 'Translago Fretamento' },
  { id: 'e2', codigo: 'VIP', nome: 'Viação Ipê Dourado' },
];

describe('Painel "Novo usuário" (demanda 008)', () => {
  let fixture: ComponentFixture<PainelDoUsuario>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(empresas: EmpresaParaCadastro[], escolhe = empresas.length > 1) {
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
      empresa: IML,
      perfil: { codigo: 'administrador', rotulo: 'Administrador', acessaGestao: true }, ...acessoDeTeste('administrador'),
      empresas: [],
    });
    fixture = TestBed.createComponent(PainelDoUsuario);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/usuarios/empresas').flush({ escolhe, empresas });
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const campo = (rotulo: string) =>
    Array.from(tela.querySelectorAll('label.campo')).find(
      (l) => l.childNodes[0].textContent!.trim() === rotulo,
    )!;
  const erro = (rotulo: string) =>
    campo(rotulo).querySelector('.erro')?.textContent?.trim() ?? null;
  const linha = (nome: string) =>
    Array.from(tela.querySelectorAll<HTMLLIElement>('li.empresa')).find((li) =>
      li.textContent!.includes(nome),
    )!;
  const texto = () => (tela.textContent ?? '').replace(/\s+/g, ' ');

  async function digitar(rotulo: string, valor: string) {
    const input = campo(rotulo).querySelector('input')!;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    await atualizar();
  }

  async function escolherPerfil(nome: string, perfil: string) {
    escolherNasCaixas(linha(nome).querySelector('.perfis')!, perfil);
    await atualizar();
  }

  async function marcar(nome: string, marcado: boolean) {
    const caixa = linha(nome).querySelector<HTMLInputElement>('input[type=checkbox]')!;
    caixa.checked = marcado;
    caixa.dispatchEvent(new Event('change'));
    await atualizar();
  }

  async function salvar() {
    tela.querySelector('form')!.dispatchEvent(new Event('submit'));
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-7: admin da empresa vê uma linha só, sem caixa, sem perfil escolhido e com os 5 perfis', async () => {
    await montar([IML]);
    expect(tela.querySelector('h2')!.textContent).toBe('Novo usuário');
    expect(tela.querySelectorAll('li.empresa')).toHaveLength(1);
    expect(linha('Irmãos Lessa').textContent).toContain('IML');
    expect(
      Array.from(tela.querySelectorAll('input[type=checkbox]')).filter((c) => !c.closest('.perfis')),
    ).toHaveLength(0);
    expect(tela.querySelector('input[type=search]')).toBeNull();
    const opcoes = Array.from(linha('Irmãos Lessa').querySelectorAll('.opcao-de-perfil')).map((o) =>
      o.textContent!.trim(),
    );
    expect(opcoes).toEqual([
      'Administrador',
      'Diretor',
      'Administrativo',
      'Tráfego',
      'Manutenção',
    ]);
    expect(marcadosNasCaixas(linha('Irmãos Lessa').querySelector('.perfis')!)).toBe('');
  });

  it('CA-8: salva nome e e-mail normalizados e fecha com o resultado', async () => {
    await montar([IML]);
    await digitar('Nome', ' Rafael Toledo ');
    await digitar('E-mail', ' Rafael.Toledo@Exemplo.com.br ');
    await escolherPerfil('Irmãos Lessa', 'trafego');
    await salvar();
    const req = http.expectOne('/api/usuarios');
    expect(req.request.body).toEqual({
      nome: 'Rafael Toledo',
      email: 'rafael.toledo@exemplo.com.br',
      acessos: [{ empresaId: 'e1', perfil: 'trafego', perfis: ['trafego'] }],
    });
    const resultado: ResultadoDoCadastro = {
      contaNova: true,
      nome: 'Rafael Toledo',
      email: 'rafael.toledo@exemplo.com.br',
      acessos: [{ empresaId: 'e1', codigo: 'IML', nome: 'Irmãos Lessa', perfil: 'trafego' }],
      senhaProvisoria: 'Ab3Cd4Ef5Gh6',
    };
    req.flush(resultado, { status: 201, statusText: 'Created' });
    expect(fechar).toHaveBeenCalledWith(resultado);
  });

  it('CA-9: obrigatórios e e-mail inválido, sem requisição', async () => {
    await montar([IML]);
    await salvar();
    expect(erro('Nome')).toBe('Informe o nome');
    expect(erro('E-mail')).toBe('Informe o e-mail');
    expect(linha('Irmãos Lessa').querySelector('.erro')!.textContent).toBe('Escolha pelo menos um perfil');
    expect(texto()).toContain('Corrija os campos marcados para continuar.');
    await digitar('E-mail', 'rafael@');
    expect(erro('E-mail')).toBe('Informe um e-mail válido.');
    http.expectNone('/api/usuarios');
  });

  it('CA-12: admin do sistema vê as 7 empresas em ordem, com a da sessão marcada, e busca "pedra"', async () => {
    await montar(SETE);
    const nomes = Array.from(tela.querySelectorAll('li.empresa .nome-da-empresa')).map(
      (n) => n.textContent,
    );
    expect(nomes).toEqual(SETE.map((e) => e.nome));
    expect(
      linha('Irmãos Lessa').querySelector<HTMLInputElement>('input[type=checkbox]')!.checked,
    ).toBe(true);
    expect(linha('Expresso Vale Sereno').querySelector('.perfis')).toBeNull();

    const busca = tela.querySelector<HTMLInputElement>('input[type=search]')!;
    busca.value = 'pedra';
    busca.dispatchEvent(new Event('input'));
    await atualizar();
    expect(
      Array.from(tela.querySelectorAll('li.empresa')).map(
        (li) =>
          `${li.querySelector('.selo')!.textContent!.trim()} · ${li.querySelector('.nome-da-empresa')!.textContent!.trim()}`,
      ),
    ).toEqual(['FPC · Fretamentos Pedra Clara']);
    busca.value = '';
    busca.dispatchEvent(new Event('input'));
    await atualizar();

    await digitar('Nome', 'Bruna Quintela');
    await digitar('E-mail', 'bruna.quintela@exemplo.com.br');
    await escolherPerfil('Irmãos Lessa', 'manutencao');
    await marcar('Expresso Vale Sereno', true);
    await escolherPerfil('Expresso Vale Sereno', 'administrador');
    await marcar('Viação Ipê Dourado', true);
    await escolherPerfil('Viação Ipê Dourado', 'trafego');
    await salvar();
    expect(http.expectOne('/api/usuarios').request.body.acessos).toEqual([
      { empresaId: 'e1', perfil: 'manutencao', perfis: ['manutencao'] },
      { empresaId: 'e3', perfil: 'administrador', perfis: ['administrador'] },
      { empresaId: 'e2', perfil: 'trafego', perfis: ['trafego'] },
    ]);
  });

  it('CA-13: sem empresa marcada e empresa marcada sem perfil', async () => {
    await montar(SETE);
    await digitar('Nome', 'Bruna');
    await digitar('E-mail', 'bruna@exemplo.com.br');
    await marcar('Irmãos Lessa', false);
    await salvar();
    expect(texto()).toContain('Escolha pelo menos uma empresa');
    await marcar('Rota Quaresmeira', true);
    await salvar();
    expect(linha('Rota Quaresmeira').querySelector('.erro')!.textContent).toBe('Escolha pelo menos um perfil');
    http.expectNone('/api/usuarios');
  });

  it('CA-16 e CA-20: erro da API na linha da empresa; "Salvando…" sem segundo envio; falha de rede', async () => {
    await montar([IML]);
    await digitar('Nome', 'Júlio');
    await digitar('E-mail', 'julio.ramos@exemplo.com.br');
    await escolherPerfil('Irmãos Lessa', 'diretor');
    await salvar();
    expect(texto()).toContain('Salvando…');
    await salvar();
    http.expectOne('/api/usuarios').flush(
      {
        title: 'Corrija os campos marcados para continuar.',
        erros: { 'acesso.e1': 'Este e-mail já tem acesso à Irmãos Lessa.' },
      },
      { status: 422, statusText: 'Unprocessable' },
    );
    await atualizar();
    expect(linha('Irmãos Lessa').querySelector('.erro')!.textContent).toBe(
      'Este e-mail já tem acesso à Irmãos Lessa.',
    );

    await digitar('E-mail', 'rafael@exemplo.com.br');
    await salvar();
    http.expectOne('/api/usuarios').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(texto()).toContain(
      'Não foi possível salvar agora. Verifique sua conexão e tente de novo.',
    );
    expect(campo('E-mail').querySelector('input')!.value).toBe('rafael@exemplo.com.br');
    expect(fechar).not.toHaveBeenCalled();
  });
});

describe('Modal "Usuário cadastrado" (demanda 008)', () => {
  it('RN-16: mostra pessoa, empresas, senha e "Copiar" que muda para "Copiada"', async () => {
    const resultado: ResultadoDoCadastro = {
      contaNova: true,
      nome: 'Rafael Toledo',
      email: 'rafael.toledo@exemplo.com.br',
      acessos: [{ empresaId: 'e1', codigo: 'IML', nome: 'Irmãos Lessa', perfil: 'trafego' }],
      senhaProvisoria: 'Ab3Cd4Ef5Gh6',
    };
    const escrever = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: escrever },
      configurable: true,
    });
    await TestBed.configureTestingModule({
      imports: [ModalUsuarioCadastrado],
      providers: [
        { provide: DIALOG_DATA, useValue: resultado },
        { provide: DialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ModalUsuarioCadastrado);
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    const texto = (tela.textContent ?? '').replace(/\s+/g, ' ');

    expect(texto).toContain('Rafael Toledo');
    expect(texto).toContain('rafael.toledo@exemplo.com.br');
    expect(texto).toContain('IML · Irmãos Lessa — Tráfego');
    expect(tela.querySelector('code')!.textContent).toBe('Ab3Cd4Ef5Gh6');
    expect(texto).toContain('Anote ou copie agora: esta senha não aparece de novo.');

    tela.querySelector<HTMLButtonElement>('.copiar')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(escrever).toHaveBeenCalledWith('Ab3Cd4Ef5Gh6');
    expect(tela.querySelector('.copiar')!.textContent!.trim()).toBe('Copiada');
  });
});

/** Escolhe um perfil só nas caixas da empresa (050b): desmarca os outros e marca este, como o seletor de antes. */
function escolherNasCaixas(grupo: Element, perfil: string): void {
  const caixas = Array.from(grupo.querySelectorAll<HTMLInputElement>('input[type=checkbox]'));
  for (const caixa of caixas) {
    const deste = caixa.getAttribute('aria-label')!.startsWith(`${ROTULO_DO_PERFIL[perfil as CodigoDoPerfil]} em `);
    if (caixa.checked !== deste && !caixa.disabled) {
      caixa.checked = deste;
      caixa.dispatchEvent(new Event('change'));
    }
  }
}

/** Os códigos marcados nas caixas da empresa, separados por vírgula ('' = nenhum). */
function marcadosNasCaixas(grupo: Element): string {
  return Array.from(grupo.querySelectorAll<HTMLInputElement>('input[type=checkbox]'))
    .filter((c) => c.checked)
    .map((c) => {
      const rotulo = c.getAttribute('aria-label')!.split(' em ')[0];
      return Object.entries(ROTULO_DO_PERFIL).find(([, r]) => r === rotulo)![0];
    })
    .join(',');
}
