import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDeUsuarios } from './acoes-de-usuarios';
import { ListaDeUsuarios } from './lista-de-usuarios';
import { ModalDesativarAcesso } from './modal-desativar-acesso';
import { PainelEditarUsuario } from './painel-editar-usuario';
import {
  EntradaDoHistorico,
  PaginaDoHistorico,
  PainelDeEdicao,
  PessoaDaEmpresa,
  linhasDaEntrada,
  ROTULO_DO_PERFIL,
  CodigoDoPerfil,
} from './usuarios';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** 08/10/2026, 15:00 em São Paulo, o relógio dos CAs. */
const AS_15H = '2026-10-08T18:00:00Z';

function pessoa(
  id: string,
  nome: string,
  perfil: PessoaDaEmpresa['perfil'],
  extra: Partial<PessoaDaEmpresa> = {},
): PessoaDaEmpresa {
  return {
    id,
    nome,
    email: `${id}@exemplo.com.br`,
    perfil,
    voce: false,
    aguardandoPrimeiroAcesso: false,
    gerarSenha: 'liberado',
    ativo: true,
    desativadoEm: null,
    podeDesativar: true,
    ...extra,
  };
}

/** As 6 pessoas do seed, com o Edson desativado em 08/10/2026 (CA-1). */
const EDSON_DESATIVADO = pessoa('u4', 'Edson Pires', 'manutencao', {
  ativo: false,
  desativadoEm: AS_15H,
  gerarSenha: 'nao',
});
const JULIO = pessoa('u3', 'Júlio Ramos', 'trafego');
const LESSA: PessoaDaEmpresa[] = [
  EDSON_DESATIVADO,
  JULIO,
  pessoa('u7', 'Marcela Bastos', 'administrador', {
    voce: true,
    gerarSenha: 'nao',
    podeDesativar: false,
  }),
  pessoa('u2', 'Patrícia Moura', 'administrativo', { gerarSenha: 'suporte' }),
  pessoa('u5', 'Renata Duarte', 'cliente'),
  pessoa('u1', 'Sr. Lessa', 'diretor'),
];

const texto = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();

const botao = (tela: ParentNode, rotulo: string) =>
  Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
    (b) => b.textContent!.trim() === rotulo,
  );

async function estabilizar(fixture: ComponentFixture<unknown>) {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('Usuários: lista com situação e menu "⋯" (demanda 010)', () => {
  let fixture: ComponentFixture<ListaDeUsuarios>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar() {
    await TestBed.configureTestingModule({
      imports: [ListaDeUsuarios],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Marcela Bastos' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: 'administrador', rotulo: 'Administrador', acessaGestao: true }, ...acessoDeTeste('administrador'),
      empresas: [],
    });
    fixture = TestBed.createComponent(ListaDeUsuarios);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/usuarios').flush(LESSA);
    await estabilizar(fixture);
  }

  const linhas = () => Array.from(tela.querySelectorAll<HTMLTableRowElement>('tbody tr'));
  const nomes = () =>
    linhas().map((tr) => tr.querySelector('td.nome')!.childNodes[0].textContent!.trim());
  const linhaDe = (nome: string) => linhas().find((tr) => tr.textContent!.includes(nome))!;
  const marcar = async (chave: string, valores: string[]) => {
    (fixture.componentInstance as unknown as { marcar(c: string, v: string[]): void }).marcar(
      chave,
      valores,
    );
    await estabilizar(fixture);
  };

  async function abrirMenuDe(nome: string) {
    linhaDe(nome).querySelector<HTMLButtonElement>('button.mais')!.click();
    await estabilizar(fixture);
    return document.querySelector<HTMLElement>('.menu')!;
  }

  const itens = (menu: HTMLElement) =>
    Array.from(menu.querySelectorAll('button')).map((b) => b.childNodes[0].textContent!.trim());

  afterEach(() => http.verify());

  it('CA-1: sem filtros, o Edson desativado não aparece e o total é "5 acessos"', async () => {
    await montar();
    expect(nomes()).not.toContain('Edson Pires');
    expect(tela.querySelector('.total')!.textContent).toBe('5 acessos');
    expect(Array.from(tela.querySelectorAll('thead th')).map((th) => texto(th))).toContain(
      'Situação↕',
    );
    expect(linhaDe('Júlio Ramos').querySelector('.situacao.frota')!.textContent!.trim()).toBe(
      '●Ativo',
    );
  });

  it('CA-1: com Situação = Desativados, só o Edson, esmaecido, com "– Desativado" e "desde 08/10/2026"', async () => {
    await montar();
    await marcar('situacao', ['desativado']);
    expect(nomes()).toEqual(['Edson Pires']);
    const edson = linhaDe('Edson Pires');
    expect(edson.classList).toContain('desativado');
    expect(edson.querySelector('.situacao.desativado')!.textContent!.trim()).toBe('–Desativado');
    expect(texto(edson.querySelector('.nota')!)).toBe('desde 08/10/2026');
    await marcar('situacao', ['ativo', 'desativado']);
    expect(nomes()).toHaveLength(6);
  });

  it('RN-2: ordenar por Situação põe Ativo antes de Desativado', async () => {
    await montar();
    await marcar('situacao', ['ativo', 'desativado']);
    botao(tela, 'Situação↕')!.click();
    await estabilizar(fixture);
    expect(nomes().at(-1)).toBe('Edson Pires');
  });

  it('CA-2: o "⋯" do Júlio tem "Editar", "Gerar nova senha provisória" e "Desativar acesso"', async () => {
    await montar();
    expect(itens(await abrirMenuDe('Júlio Ramos'))).toEqual([
      'Editar',
      'Gerar nova senha provisória',
      'Desativar acesso',
    ]);
  });

  it('CA-2: o "⋯" do Edson desativado tem só "Reativar acesso"', async () => {
    await montar();
    await marcar('situacao', ['desativado']);
    expect(itens(await abrirMenuDe('Edson Pires'))).toEqual(['Reativar acesso']);
  });

  it('CA-2: o "⋯" da própria Marcela não tem "Desativar acesso"', async () => {
    await montar();
    expect(itens(await abrirMenuDe('Marcela Bastos'))).toEqual(['Editar']);
  });

  it('RN-4: clicar na linha de quem está ativo abre "Editar"; na do desativado, não', async () => {
    await montar();
    const editar = vi.spyOn(TestBed.inject(AcoesDeUsuarios), 'editar').mockResolvedValue(false);
    linhaDe('Júlio Ramos').click();
    expect(editar).toHaveBeenCalledWith(JULIO);
    await marcar('situacao', ['desativado']);
    linhaDe('Edson Pires').click();
    expect(editar).toHaveBeenCalledTimes(1);
    // Abrir o "⋯" não abre o painel.
    await abrirMenuDe('Edson Pires');
    expect(editar).toHaveBeenCalledTimes(1);
  });

  it('CA-3: com mudança salva, a lista é atualizada', async () => {
    await montar();
    vi.spyOn(TestBed.inject(AcoesDeUsuarios), 'editar').mockResolvedValue(true);
    const menu = await abrirMenuDe('Júlio Ramos');
    botao(menu, 'Editar')!.click();
    await estabilizar(fixture);
    http
      .expectOne('/api/usuarios')
      .flush(LESSA.map((p) => (p.id === 'u3' ? { ...p, perfil: 'manutencao' as const } : p)));
    await estabilizar(fixture);
    expect(texto(linhaDe('Júlio Ramos'))).toContain('Manutenção');
  });

  it('CA-11 e CA-14: desativar e reativar recarregam a lista', async () => {
    await montar();
    const acoes = TestBed.inject(AcoesDeUsuarios);
    const desativar = vi.spyOn(acoes, 'desativar').mockResolvedValue(true);
    const reativar = vi.spyOn(acoes, 'reativar').mockResolvedValue(true);
    botao(await abrirMenuDe('Júlio Ramos'), 'Desativar acesso')!.click();
    await estabilizar(fixture);
    expect(desativar).toHaveBeenCalledWith(JULIO);
    http.expectOne('/api/usuarios').flush(LESSA);
    await estabilizar(fixture);
    await marcar('situacao', ['desativado']);
    botao(await abrirMenuDe('Edson Pires'), 'Reativar acesso')!.click();
    await estabilizar(fixture);
    expect(reativar).toHaveBeenCalledWith(EDSON_DESATIVADO);
    http.expectOne('/api/usuarios').flush(LESSA);
  });
});

describe('Usuários: avisos das ações (demanda 010)', () => {
  let abertos: { componente: unknown; config: { data?: unknown } | undefined }[];
  let resultados: Subject<unknown>[];
  let http: HttpTestingController;

  beforeEach(() => {
    abertos = [];
    resultados = [];
    const dialogoFalso = {
      open: (componente: unknown, config?: { data?: unknown }) => {
        abertos.push({ componente, config });
        const fechado = new Subject<unknown>();
        resultados.push(fechado);
        return { closed: fechado };
      },
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Dialog, useValue: dialogoFalso },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  const aviso = () => TestBed.inject(AvisosService).atual()?.texto;

  async function editarCom(resultado: unknown) {
    const promessa = TestBed.inject(AcoesDeUsuarios).editar(JULIO);
    expect(abertos[0].componente).toBe(PainelEditarUsuario);
    resultados[0].next(resultado);
    resultados[0].complete();
    return promessa;
  }

  it('CA-3: "Alterações de Júlio Ramos salvas e registradas no histórico (1 mudança)."', async () => {
    expect(await editarCom({ mudancas: 1, nome: 'Júlio Ramos' })).toBe(true);
    expect(aviso()).toBe(
      'Alterações de Júlio Ramos salvas e registradas no histórico (1 mudança).',
    );
  });

  it('RN-11: com várias mudanças, "(N mudanças)."', async () => {
    await editarCom({ mudancas: 2, nome: 'Júlio Ramos' });
    expect(aviso()).toBe(
      'Alterações de Júlio Ramos salvas e registradas no histórico (2 mudanças).',
    );
  });

  it('CA-6: sem mudança, "Nada mudou em Júlio Ramos." e a lista não recarrega', async () => {
    expect(await editarCom({ mudancas: 0, nome: 'Júlio Ramos' })).toBe(false);
    expect(aviso()).toBe('Nada mudou em Júlio Ramos.');
  });

  it('RN-5: "Cancelar" ou Esc fecham o painel sem aviso', async () => {
    expect(await editarCom(undefined)).toBe(false);
    expect(aviso()).toBeUndefined();
  });

  it('CA-11: ao desativar, "O acesso de Edson Pires foi desativado."', async () => {
    const edson = { ...JULIO, id: 'u4', nome: 'Edson Pires' };
    const promessa = TestBed.inject(AcoesDeUsuarios).desativar(edson);
    expect(abertos[0].componente).toBe(ModalDesativarAcesso);
    expect(abertos[0].config?.data).toEqual({ pessoa: edson, empresa: 'esta empresa', empresaId: null });
    resultados[0].next('Edson Pires');
    resultados[0].complete();
    expect(await promessa).toBe(true);
    expect(aviso()).toBe('O acesso de Edson Pires foi desativado.');
  });

  it('CA-14: ao reativar, "O acesso de Edson Pires foi reativado."; o 409 aparece no aviso', async () => {
    const acoes = TestBed.inject(AcoesDeUsuarios);
    const promessa = acoes.reativar(EDSON_DESATIVADO);
    const req = http.expectOne('/api/usuarios/u4/reativar');
    expect(req.request.method).toBe('POST');
    req.flush({ nome: 'Edson Pires' });
    expect(await promessa).toBe(true);
    expect(aviso()).toBe('O acesso de Edson Pires foi reativado.');

    const deNovo = acoes.reativar(EDSON_DESATIVADO);
    http
      .expectOne('/api/usuarios/u4/reativar')
      .flush({ title: 'Este acesso já está ativo.' }, { status: 409, statusText: 'Conflict' });
    expect(await deNovo).toBe(false);
    expect(aviso()).toBe('Este acesso já está ativo.');
  });
});

describe('Usuários: modal "Desativar acesso" (demanda 010)', () => {
  let http: HttpTestingController;
  let fechar: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<ModalDesativarAcesso>;
  let tela: HTMLElement;

  beforeEach(() => {
    fechar = vi.fn();
    TestBed.configureTestingModule({
      imports: [ModalDesativarAcesso],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: DIALOG_DATA,
          useValue: {
            pessoa: { ...JULIO, id: 'u4', nome: 'Edson Pires' },
            empresa: 'Irmãos Lessa',
          },
        },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalDesativarAcesso);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function digitar(motivo: string) {
    const campo = tela.querySelector<HTMLInputElement>('input')!;
    campo.value = motivo;
    campo.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  it('RN-12: título, texto e o campo "Motivo"', () => {
    expect(texto(tela.querySelector('h2')!)).toBe(
      'Desativar o acesso de Edson Pires à Irmãos Lessa?',
    );
    expect(texto(tela)).toContain(
      'A pessoa deixa de entrar nesta empresa. O cadastro e o histórico continuam, e o acesso pode ser reativado.',
    );
    expect(texto(tela.querySelector('label')!)).toBe('Motivo');
    expect(tela.querySelector('input')!.getAttribute('maxlength')).toBe('200');
  });

  it('CA-12: "Desativar acesso" desabilitado sem motivo e só com espaços', () => {
    expect(botao(tela, 'Desativar acesso')!.disabled).toBe(true);
    digitar('   ');
    expect(botao(tela, 'Desativar acesso')!.disabled).toBe(true);
    botao(tela, 'Desativar acesso')!.click();
    http.expectNone('/api/usuarios/u4/desativar');
    digitar('Saiu da empresa');
    expect(botao(tela, 'Desativar acesso')!.disabled).toBe(false);
  });

  it('CA-11: confirma com o motivo e fecha com o nome', () => {
    digitar(' Saiu da empresa ');
    botao(tela, 'Desativar acesso')!.click();
    const req = http.expectOne('/api/usuarios/u4/desativar');
    expect(req.request.body).toEqual({ motivo: 'Saiu da empresa' });
    req.flush({ nome: 'Edson Pires' });
    expect(fechar).toHaveBeenCalledWith('Edson Pires');
  });

  it('CA-12: a recusa da API aparece no modal, sem fechar', () => {
    digitar('Saiu da empresa');
    botao(tela, 'Desativar acesso')!.click();
    http
      .expectOne('/api/usuarios/u4/desativar')
      .flush({ title: 'Este acesso já está desativado.' }, { status: 409, statusText: 'Conflict' });
    fixture.detectChanges();
    expect(texto(tela.querySelector('[role=alert]')!)).toBe('Este acesso já está desativado.');
    expect(fechar).not.toHaveBeenCalled();
  });

  it('"Cancelar" fecha sem chamar a API', () => {
    botao(tela, 'Cancelar')!.click();
    expect(fechar).toHaveBeenCalledWith();
  });
});

describe('Usuários: painel "Editar" (demanda 010)', () => {
  let http: HttpTestingController;
  let fechar: ReturnType<typeof vi.fn>;
  let fixture: ComponentFixture<PainelEditarUsuario>;
  let tela: HTMLElement;

  const PAINEL_DA_MARCELA: PainelDeEdicao = {
    id: 'u3',
    nome: 'Júlio Ramos',
    email: 'julio.ramos@exemplo.com.br',
    versao: 4,
    nomeEditavel: true,
    perfilEditavel: true,
    escolhe: false,
    acessos: [
      {
        empresaId: 'e1',
        codigo: 'IML',
        nome: 'Irmãos Lessa',
        situacao: 'ativo',
        perfil: 'trafego',
        versao: 2,
      },
    ],
  };

  const PAINEL_DA_EQUIPE: PainelDeEdicao = {
    ...PAINEL_DA_MARCELA,
    escolhe: true,
    acessos: [
      {
        empresaId: 'e2',
        codigo: 'EVS',
        nome: 'Expresso Vale Sereno',
        situacao: 'desativado',
        perfil: 'trafego',
        versao: 1,
      },
      PAINEL_DA_MARCELA.acessos[0],
      {
        empresaId: 'e3',
        codigo: 'TLF',
        nome: 'Translago Fretamento',
        situacao: 'sem_acesso',
        perfil: null,
        versao: null,
      },
    ],
  };

  const VAZIO: PaginaDoHistorico = { itens: [], pagina: 0, total: 0, temMais: false };

  async function montar(
    painel: PainelDeEdicao | null,
    historico: PaginaDoHistorico | null = VAZIO,
  ) {
    fechar = vi.fn();
    TestBed.configureTestingModule({
      imports: [PainelEditarUsuario],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIALOG_DATA, useValue: JULIO },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelEditarUsuario);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    if (painel) {
      http.expectOne('/api/usuarios/u3').flush(painel);
    }
    if (historico) {
      http.expectOne((r) => r.url === '/api/usuarios/u3/historico').flush(historico);
    }
    await estabilizar(fixture);
  }

  afterEach(() => http.verify());

  const campo = (rotulo: string) =>
    Array.from(tela.querySelectorAll('.campo')).find(
      (c) => c.querySelector('label')!.textContent!.trim() === rotulo,
    )!;
  const grupo = (empresa: string) => tela.querySelector(`[aria-label="Perfis em ${empresa}"]`)!;
  const select = (empresa: string) => ({ value: marcadosNasCaixas(grupo(empresa)) });

  function escolher(empresa: string, perfil: string) {
    escolherNasCaixas(grupo(empresa), perfil);
    fixture.detectChanges();
  }

  function salvar() {
    botao(tela, 'Salvar alterações')!.click();
    fixture.detectChanges();
  }

  it('RN-5 e CA-7: título, nome editável, e-mail só para leitura com a dica', async () => {
    await montar(PAINEL_DA_MARCELA);
    expect(texto(tela.querySelector('h2')!)).toBe('Editar Júlio Ramos');
    expect(campo('Nome').querySelector('input')!.readOnly).toBe(false);
    const email = campo('E-mail').querySelector('input')!;
    expect(email.readOnly).toBe(true);
    expect(email.value).toBe('julio.ramos@exemplo.com.br');
    expect(texto(campo('E-mail'))).toContain('O e-mail não muda por aqui.');
    expect(botao(tela, 'Cancelar')).toBeDefined();
  });

  it('CA-9: para a Marcela, só a linha da Irmãos Lessa, sem caixa nem busca', async () => {
    await montar(PAINEL_DA_MARCELA);
    expect(tela.querySelectorAll('li.empresa')).toHaveLength(1);
    expect(
      Array.from(tela.querySelectorAll('input[type=checkbox]')).filter((c) => !c.closest('.perfis')),
    ).toHaveLength(0);
    expect(tela.querySelector('input[type=search]')).toBeNull();
  });

  it('CA-3: troca o perfil de Tráfego para Manutenção e envia as versões; "Salvando…" sem segunda requisição', async () => {
    await montar(PAINEL_DA_MARCELA);
    expect(select('Irmãos Lessa').value).toBe('trafego');
    escolher('Irmãos Lessa', 'manutencao');
    salvar();
    const req = http.expectOne('/api/usuarios/u3');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({
      versao: 4,
      nome: 'Júlio Ramos',
      acessos: [{ empresaId: 'e1', perfil: 'manutencao', perfis: ['manutencao'], versao: 2 }],
    });
    expect(botao(tela, 'Salvando…')!.disabled).toBe(true);
    botao(tela, 'Salvando…')!.click();
    http.expectNone('/api/usuarios/u3');
    req.flush({ mudancas: 1, nome: 'Júlio Ramos' });
    expect(fechar).toHaveBeenCalledWith({ mudancas: 1, nome: 'Júlio Ramos' });
  });

  it('CA-4: muda o nome e envia o nome novo', async () => {
    await montar(PAINEL_DA_MARCELA);
    const nome = campo('Nome').querySelector('input')!;
    nome.value = ' Júlio Ramos da Silva ';
    nome.dispatchEvent(new Event('input'));
    salvar();
    const req = http.expectOne('/api/usuarios/u3');
    expect(req.request.body.nome).toBe('Júlio Ramos da Silva');
    req.flush({ mudancas: 1, nome: 'Júlio Ramos da Silva' });
  });

  it('RN-10: nome vazio mostra "Informe o nome" e não envia', async () => {
    await montar(PAINEL_DA_MARCELA);
    const nome = campo('Nome').querySelector('input')!;
    nome.value = '  ';
    nome.dispatchEvent(new Event('input'));
    salvar();
    http.expectNone('/api/usuarios/u3');
    expect(texto(campo('Nome'))).toContain('Informe o nome');
  });

  it('CA-5: nome só para leitura com a dica do suporte, sem citar outra empresa', async () => {
    await montar({ ...PAINEL_DA_MARCELA, nome: 'Patrícia Moura', nomeEditavel: false });
    const nome = campo('Nome').querySelector('input')!;
    expect(nome.readOnly).toBe(true);
    expect(nome.value).toBe('Patrícia Moura');
    expect(texto(campo('Nome'))).toContain(
      'Para mudar o nome desta pessoa, fale com o suporte Movia.',
    );
    expect(texto(tela)).not.toMatch(/Vale Sereno|outra empresa/);
    expect(tela.querySelectorAll('li.empresa')).toHaveLength(1);
  });

  it('CA-7: no próprio painel, o perfil aparece sem a troca', async () => {
    await montar({ ...PAINEL_DA_MARCELA, perfilEditavel: false });
    expect(tela.querySelector('.perfis')).toBeNull();
    expect(texto(tela.querySelector('.perfil-fixo')!)).toBe('Tráfego');
  });

  it('CA-5 e CA-8: a equipe Movia vê as empresas, com "Acesso desativado", e dá acesso à Translago como Diretor', async () => {
    await montar(PAINEL_DA_EQUIPE);
    const empresas = Array.from(tela.querySelectorAll('li.empresa'));
    expect(empresas.map((li) => texto(li.querySelector('.nome-da-empresa')!))).toEqual([
      'Expresso Vale Sereno',
      'Irmãos Lessa',
      'Translago Fretamento',
    ]);
    const [vale, lessa, translago] = empresas.map((li) =>
      li.querySelector<HTMLInputElement>('input[type=checkbox]')!,
    );
    expect(texto(empresas[0])).toContain('Acesso desativado');
    expect(vale.disabled).toBe(true);
    expect(lessa.checked).toBe(true);
    expect(lessa.disabled).toBe(true);
    expect(translago.checked).toBe(false);
    expect(tela.querySelector('input[type=search]')).not.toBeNull();

    translago.click();
    fixture.detectChanges();
    salvar();
    http.expectNone('/api/usuarios/u3');
    expect(texto(tela)).toContain('Escolha pelo menos um perfil');
    escolher('Translago Fretamento', 'diretor');
    salvar();
    const req = http.expectOne('/api/usuarios/u3');
    expect(req.request.body.acessos).toEqual([
      { empresaId: 'e1', perfil: 'trafego', perfis: ['trafego'], versao: 2 },
      { empresaId: 'e3', perfil: 'diretor', perfis: ['diretor'], versao: null },
    ]);
    req.flush({ mudancas: 1, nome: 'Júlio Ramos' });
  });

  it('CA-10: a edição simultânea mostra a mensagem e o painel continua aberto', async () => {
    await montar(PAINEL_DA_MARCELA);
    escolher('Irmãos Lessa', 'diretor');
    salvar();
    http.expectOne('/api/usuarios/u3').flush(
      {
        title:
          'Este usuário foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.',
      },
      { status: 409, statusText: 'Conflict' },
    );
    fixture.detectChanges();
    expect(texto(tela.querySelector('.aviso')!)).toBe(
      'Este usuário foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.',
    );
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-19: sem conexão, o painel continua aberto com os dados e a mensagem', async () => {
    await montar(PAINEL_DA_MARCELA);
    escolher('Irmãos Lessa', 'manutencao');
    salvar();
    http.expectOne('/api/usuarios/u3').error(new ProgressEvent('error'), { status: 0 });
    fixture.detectChanges();
    expect(texto(tela.querySelector('.aviso')!)).toBe(
      'Não foi possível salvar agora. Verifique sua conexão e tente de novo.',
    );
    expect(select('Irmãos Lessa').value).toBe('manutencao');
    expect(botao(tela, 'Salvar alterações')!.disabled).toBe(false);
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-18: sem entradas, "Nenhuma alteração registrada desde o cadastro."', async () => {
    await montar(PAINEL_DA_MARCELA);
    expect(texto(tela.querySelector('.historico')!)).toContain(
      'Nenhuma alteração registrada desde o cadastro.',
    );
  });

  it('CA-18: carregando, e erro com "Tentar de novo" sem travar o resto do painel', async () => {
    await montar(PAINEL_DA_MARCELA, null);
    expect(tela.querySelector('.historico [aria-busy=true]')).not.toBeNull();
    http
      .expectOne((r) => r.url === '/api/usuarios/u3/historico')
      .error(new ProgressEvent('error'), { status: 0 });
    await estabilizar(fixture);
    expect(texto(tela.querySelector('.historico')!)).toContain(
      'Não foi possível carregar o histórico.',
    );
    escolher('Irmãos Lessa', 'manutencao');
    expect(botao(tela, 'Salvar alterações')!.disabled).toBe(false);
    botao(tela.querySelector('.historico')!, 'Tentar de novo')!.click();
    http.expectOne((r) => r.url === '/api/usuarios/u3/historico').flush(VAZIO);
    await estabilizar(fixture);
    expect(texto(tela.querySelector('.historico')!)).toContain(
      'Nenhuma alteração registrada desde o cadastro.',
    );
  });

  it('CA-3 e RN-18: entradas com o autor só pelo nome, 10 por vez com "Ver mais antigas"', async () => {
    const entrada: EntradaDoHistorico = {
      ocorridoEm: AS_15H,
      autorNome: 'Marcela Bastos',
      operacao: 'alteracao',
      alteracoes: [{ campo: 'perfil', antes: 'trafego', depois: 'manutencao', sensivel: false }],
      motivo: null,
      detalhe: null,
    };
    await montar(PAINEL_DA_MARCELA, {
      itens: Array.from({ length: 10 }, () => entrada),
      pagina: 0,
      total: 11,
      temMais: true,
    });
    const primeira = tela.querySelector('.historico .entrada')!;
    expect(texto(primeira.querySelector('.quem')!)).toBe('Marcela Bastos · 08/10/2026, 15:00');
    expect(texto(primeira.querySelector('.o-que')!)).toBe('Perfil: Tráfego → Manutenção');
    botao(tela, 'Ver mais antigas')!.click();
    const req = http.expectOne((r) => r.url === '/api/usuarios/u3/historico');
    expect(req.request.params.get('pagina')).toBe('1');
    req.flush({ itens: [entrada], pagina: 1, total: 11, temMais: false });
    await estabilizar(fixture);
    expect(tela.querySelectorAll('.historico .entrada')).toHaveLength(11);
    expect(botao(tela, 'Ver mais antigas')).toBeUndefined();
  });

  it('RN-5: falha ao carregar o painel mostra "Tentar de novo"', async () => {
    await montar(null);
    http.expectOne('/api/usuarios/u3').error(new ProgressEvent('error'), { status: 0 });
    await estabilizar(fixture);
    expect(texto(tela)).toContain('Não foi possível carregar os dados desta pessoa.');
    expect(botao(tela, 'Salvar alterações')!.disabled).toBe(true);
    botao(tela.querySelector('.corpo')!, 'Tentar de novo')!.click();
    http.expectOne('/api/usuarios/u3').flush(PAINEL_DA_MARCELA);
  });
});

describe('Usuários: textos do histórico (demanda 010, RN-17)', () => {
  const base: EntradaDoHistorico = {
    ocorridoEm: AS_15H,
    autorNome: 'Equipe Movia',
    operacao: 'alteracao',
    alteracoes: [],
    motivo: null,
    detalhe: null,
  };

  it('troca de perfil, de nome e as duas juntas', () => {
    expect(
      linhasDaEntrada({
        ...base,
        alteracoes: [
          { campo: 'nome', antes: 'Edson Pires', depois: 'Edson Pires da Silva', sensivel: false },
          { campo: 'perfil', antes: 'trafego', depois: 'manutencao', sensivel: false },
        ],
      }),
    ).toEqual(['Nome: Edson Pires → Edson Pires da Silva', 'Perfil: Tráfego → Manutenção']);
  });

  it('acesso a uma empresa nova, desativação e reativação', () => {
    expect(
      linhasDaEntrada({
        ...base,
        operacao: 'criacao',
        detalhe: { evento: 'deu acesso a um usuário que já tinha conta', perfil: 'diretor' },
      }),
    ).toEqual(['Deu acesso com o perfil Diretor']);
    expect(
      linhasDaEntrada({ ...base, operacao: 'desativacao', motivo: 'Saiu da empresa' }),
    ).toEqual(['Desativou o acesso (motivo: Saiu da empresa)']);
    expect(linhasDaEntrada({ ...base, operacao: 'reativacao' })).toEqual(['Reativou o acesso']);
  });

  it('as entradas da 008 e da 009, sem a senha', () => {
    expect(
      linhasDaEntrada({
        ...base,
        operacao: 'criacao',
        detalhe: { evento: 'cadastrou o usuário', perfil: 'trafego', conta: 'nova' },
      }),
    ).toEqual(['Cadastrou o usuário com o perfil Tráfego']);
    expect(
      linhasDaEntrada({ ...base, detalhe: { evento: 'gerou nova senha provisória' } }),
    ).toEqual(['Gerou nova senha provisória']);
    expect(linhasDaEntrada({ ...base, detalhe: { evento: 'criou a própria senha' } })).toEqual([
      'Criou a própria senha',
    ]);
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
