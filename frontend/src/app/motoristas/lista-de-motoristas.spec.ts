import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { SITUACAO_VAZIA } from '../documentos/documento';
import { Sessao, SessaoService } from '../nucleo/sessao';
import { ListaDeMotoristas } from './lista-de-motoristas';
import { MotoristaDaLista } from './motorista';
import { CARGOS_DE_TESTE, MOTORISTAS_DE_TESTE } from './motoristas-de-teste';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

function sessao(codigo: string): Sessao {
  return {
    usuario: { nome: 'Usuário' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

describe('Lista de motoristas (demanda 013a)', () => {
  let fixture: ComponentFixture<ListaDeMotoristas>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let pedido: TestRequest;
  let router: Router;

  async function configurar(perfil = 'diretor') {
    await TestBed.configureTestingModule({
      imports: [ListaDeMotoristas],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
  }

  async function abrirTela(motoristas: MotoristaDaLista[] | 'erro' | 'pendente' = MOTORISTAS_DE_TESTE) {
    fixture = TestBed.createComponent(ListaDeMotoristas);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    pedido = http.expectOne('/api/motoristas');
    const cargos = http.expectOne('/api/motoristas/cargos');
    if (motoristas === 'erro') {
      pedido.error(new ProgressEvent('error'), { status: 0 });
    } else if (motoristas !== 'pendente') {
      pedido.flush(motoristas);
      cargos.flush(CARGOS_DE_TESTE);
    }
    await atualizar();
  }

  async function montar(motoristas: MotoristaDaLista[] | 'erro' | 'pendente' = MOTORISTAS_DE_TESTE) {
    await configurar();
    await abrirTela(motoristas);
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => tela.textContent ?? '';
  const nomes = () =>
    Array.from(tela.querySelectorAll('tbody td.nome')).map((td) => td.textContent!.trim());
  const contadores = () =>
    Array.from(tela.querySelectorAll('.contadores .contador')).map((b) => b.textContent!.trim());
  const botao = (rotulo: string | RegExp, raiz: ParentNode = tela) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      typeof rotulo === 'string' ? b.textContent!.trim() === rotulo : rotulo.test(b.textContent!),
    )!;
  const overlay = () => document.querySelector('.cdk-overlay-container')!;
  const cabecalho = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLElement>('th')).find((th) =>
      th.textContent!.trim().startsWith(rotulo),
    )!;

  async function buscarPor(termo: string) {
    const campo = tela.querySelector<HTMLInputElement>('input[type=search]')!;
    campo.value = termo;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  async function ordenarPor(rotulo: string) {
    cabecalho(rotulo).querySelector('button')!.click();
    await atualizar();
  }

  async function filtrarCnh(categoria: 'D' | 'E') {
    botao(/Filtros/).click();
    await atualizar();
    tela.querySelector<HTMLButtonElement>('mv-chip-de-filtro button.chip')!.click();
    await atualizar();
    const opcao = Array.from(overlay().querySelectorAll('label.opcao')).find(
      (l) => l.querySelector('.rotulo-opcao')!.textContent!.trim() === categoria,
    )!;
    opcao.querySelector<HTMLInputElement>('input')!.click();
    await atualizar();
    botao('Pronto', overlay()).click();
    await atualizar();
  }

  async function proximaPagina() {
    botao('Próxima ›').click();
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-4: contadores, total, primeira página em ordem de nome e rodapé', async () => {
    await montar();
    // 051a (RN-2): o cabeçalho volta a ser "Cadastros · Operadores", como o do Ponto (a 042 tirou o
    // "Cadastros · " do subtítulo de Motoristas).
    expect(tela.querySelector('.subtitulo')!.textContent!.trim()).toBe('Cadastros · Operadores');
    expect(tela.querySelector('h1')!.textContent).toBe('Operadores');
    expect(texto()).not.toContain('dados de exemplo');
    // 011b: o contador "não podem dirigir" vem logo depois de "motoristas" (Rogério Campos).
    expect(contadores()).toEqual(['31 operadores', '1 não pode dirigir', '23 com CNH D', '8 com CNH E']);
    expect(tela.querySelector('h2')!.textContent).toBe('Operadores cadastrados');
    expect(tela.querySelector('.total')!.textContent).toBe('31 operadores');
    expect(nomes()).toEqual([
      'Ademir Pereira',
      'Adriano Gomes',
      'Anderson Rodrigues',
      'Bruno Carvalho',
      'Caio Barros',
      'Cícero Valadares',
      'Elaine Fonseca',
      'Fernando Martins',
      'Gustavo Araújo',
      'Hélio Correia',
      'Joaquim Nascimento',
      'José Rezende',
    ]);
    expect(texto()).toContain('Mostrando 1–12 de 31');
    expect(texto()).toContain('Página 1 de 3');
  });

  it('CA-5/RN-16: linha de Rogério Campos com telefone, categoria e admissão, sem CPF nem CNH', async () => {
    await montar();
    await buscarPor('rogerio');
    const celulas = Array.from(tela.querySelectorAll('tbody tr td')).map((td) =>
      td.textContent!.trim(),
    );
    expect(celulas).toEqual(['Rogério Campos', 'Motorista', '(31) 90000-1009', 'D', '24/09/2012', '■Não pode dirigirexame toxicológico venceu em 05/10', '⋯']);
    expect(
      Array.from(tela.querySelectorAll('thead th')).map((th) =>
        th.textContent!.replace(/[↕↑↓]/g, '').trim(),
      ),
    ).toEqual(['Nome', 'Cargo', 'Telefone', 'CNH', 'Admissão', 'Situação', 'Ações']);
    expect(texto()).not.toMatch(/CPF|\*\*\*/);
  });

  it('RN-16: telefone fixo com 10 dígitos e admissão vazia', async () => {
    await montar([
      { id: 'x', nome: 'Pessoa de Teste', telefone: '3133334444', cnhCategoria: 'E', admissao: null, ativo: true, desativadoEm: null, motivoDesativacao: null, situacaoDocumental: SITUACAO_VAZIA },
    ]);
    const celulas = Array.from(tela.querySelectorAll('tbody tr td')).map((td) =>
      td.textContent!.trim(),
    );
    expect(celulas.slice(0, 5)).toEqual(['Pessoa de Teste', '—', '(31) 3333-4444', 'E', '—']);
    expect(contadores()[0]).toBe('1 operador');
  });

  it('CA-6: busca por nome sem acento e por telefone, com contadores atualizados', async () => {
    await montar();
    await buscarPor('jose');
    expect(nomes()).toEqual(['José Rezende']);
    await buscarPor('FERNAND');
    expect(nomes()).toEqual(['Fernando Martins', 'Leandro Fernandes']);
    expect(contadores()).toEqual(['2 operadores', '0 não podem dirigir', '2 com CNH D', '0 com CNH E']);
    await buscarPor('1009');
    expect(nomes()).toEqual(['Rogério Campos']);
    await buscarPor('(31) 90000-1009');
    expect(nomes()).toEqual(['Rogério Campos']);
    await buscarPor('xyz');
    expect(texto()).toContain('Nenhum operador com esses filtros');
    botao('Limpar filtros', tela.querySelector('.sem-resultado')!).click();
    await atualizar();
    expect(tela.querySelector<HTMLInputElement>('input[type=search]')!.value).toBe('');
    expect(tela.querySelector('.total')!.textContent).toBe('31 operadores');
  });

  it('CA-7: filtro CNH pelo chip e pelos contadores', async () => {
    await montar();
    botao(/Filtros/).click();
    await atualizar();
    tela.querySelector<HTMLButtonElement>('mv-chip-de-filtro button.chip')!.click();
    await atualizar();
    expect(
      Array.from(overlay().querySelectorAll('label.opcao')).map(
        (l) =>
          `${l.querySelector('.rotulo-opcao')!.textContent!.trim()} ${l.querySelector('.quantidade')!.textContent!.trim()}`,
      ),
    ).toEqual(['D 23', 'E 8']);
    botao('Pronto', overlay()).click();
    await atualizar();
    botao(/Filtros/).click();
    await atualizar();

    await filtrarCnh('E');
    expect(nomes()).toEqual([
      'Caio Barros',
      'Cícero Valadares',
      'Elaine Fonseca',
      'Gustavo Araújo',
      'Márcio Costa',
      'Sabrina Silva',
      'Thiago Santos',
      'Valdir Machado',
    ]);
    expect(tela.querySelector('.total')!.textContent).toBe('8 operadores de 31');
    expect(tela.querySelector('.selo-filtros')!.textContent).toBe('1');
    expect(tela.querySelector('.filtro-ativo')!.textContent!.trim()).toBe('CNH: E×');

    tela.querySelector<HTMLButtonElement>('.filtro-ativo')!.click();
    await atualizar();
    botao('23 com CNH D').click();
    await atualizar();
    expect(botao('23 com CNH D').classList).toContain('ativo');
    expect(botao('23 com CNH D').getAttribute('aria-pressed')).toBe('true');
    expect(nomes()).toHaveLength(12);
    expect(tela.querySelector('.total')!.textContent).toBe('23 operadores de 31');
    botao('23 operadores').click();
    await atualizar();
    expect(tela.querySelector('.total')!.textContent).toBe('31 operadores');
  });

  it('CA-8: ordem com acento, por admissão (vazias no fim) e por CNH', async () => {
    await montar();
    await proximaPagina();
    expect(nomes().slice(3, 5)).toEqual(['Márcio Costa', 'Marcos Nogueira']);

    await ordenarPor('Admissão');
    expect(nomes().slice(0, 4)).toEqual([
      'Ricardo Vieira',
      'Thiago Santos',
      'Gustavo Araújo',
      'Rafael Freitas',
    ]);
    expect(texto()).toContain('Página 1 de 3');

    await ordenarPor('Admissão');
    expect(nomes()[0]).toBe('Caio Barros');
    expect(cabecalho('Admissão').getAttribute('aria-sort')).toBe('descending');
    expect(cabecalho('Admissão').textContent).toContain('↓');

    await ordenarPor('CNH');
    await ordenarPor('CNH');
    expect(nomes().slice(0, 9)).toEqual([
      'Caio Barros',
      'Cícero Valadares',
      'Elaine Fonseca',
      'Gustavo Araújo',
      'Márcio Costa',
      'Sabrina Silva',
      'Thiago Santos',
      'Valdir Machado',
      'Ademir Pereira',
    ]);
  });

  it('RN-17: admissão vazia fica no fim nas duas direções', async () => {
    await montar([
      { id: 'a', nome: 'Ana Sem Data', telefone: '31900000001', cnhCategoria: 'D', admissao: null, ativo: true, desativadoEm: null, motivoDesativacao: null, situacaoDocumental: SITUACAO_VAZIA },
      { id: 'b', nome: 'Bia', telefone: '31900000002', cnhCategoria: 'D', admissao: '2020-01-01', ativo: true, desativadoEm: null, motivoDesativacao: null, situacaoDocumental: SITUACAO_VAZIA },
      { id: 'c', nome: 'Cida', telefone: '31900000003', cnhCategoria: 'D', admissao: '2021-01-01', ativo: true, desativadoEm: null, motivoDesativacao: null, situacaoDocumental: SITUACAO_VAZIA },
    ]);
    await ordenarPor('Admissão');
    expect(nomes()).toEqual(['Bia', 'Cida', 'Ana Sem Data']);
    await ordenarPor('Admissão');
    expect(nomes()).toEqual(['Cida', 'Bia', 'Ana Sem Data']);
  });

  it('CA-9: última página e volta à página 1 ao filtrar', async () => {
    await montar();
    await proximaPagina();
    await proximaPagina();
    expect(nomes()).toEqual([
      'Ronaldo Cavalcante',
      'Sabrina Silva',
      'Sérgio Quintino',
      'Thiago Santos',
      'Valdir Machado',
      'Vinícius Lima',
      'Wellington Teixeira',
    ]);
    expect(texto()).toContain('Mostrando 25–31 de 31');
    expect(texto()).toContain('Página 3 de 3');
    expect(botao('Próxima ›').disabled).toBe(true);
    botao('8 com CNH E').click();
    await atualizar();
    expect(texto()).toContain('Página 1 de 1');
  });

  it('CA-10: abre a ficha pela linha, pelo Enter e pelo "⋯", e o "Voltar" encontra a lista igual', async () => {
    await configurar();
    await abrirTela();
    await filtrarCnh('D');
    await ordenarPor('Admissão');
    await proximaPagina();
    expect(nomes()[0]).toBe('Hélio Correia');
    const helio = MOTORISTAS_DE_TESTE.find((m) => m.nome === 'Hélio Correia')!;

    tela.querySelector<HTMLElement>('tbody tr')!.click();
    expect(router.navigate).toHaveBeenLastCalledWith(['/operadores', helio.id]);

    tela.querySelector<HTMLElement>('tbody tr')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(router.navigate).toHaveBeenCalledTimes(2);

    const mais = tela.querySelector<HTMLButtonElement>('tbody tr .mais')!;
    mais.click();
    await atualizar();
    expect(router.navigate).toHaveBeenCalledTimes(2);
    const itens = Array.from(overlay().querySelectorAll<HTMLButtonElement>('[cdkmenuitem]'));
    expect(itens.map((b) => b.textContent!.trim())).toEqual(['Ver ficha']);
    itens[0].click();
    expect(router.navigate).toHaveBeenLastCalledWith(['/operadores', helio.id]);

    // "Voltar": a lista é montada de novo e encontra a mesma busca, filtro, ordem e página.
    fixture.destroy();
    await abrirTela();
    expect(nomes()[0]).toBe('Hélio Correia');
    expect(tela.querySelector('.filtro-ativo')!.textContent!.trim()).toBe('CNH: D×');
    expect(cabecalho('Admissão').getAttribute('aria-sort')).toBe('ascending');
    expect(texto()).toContain('Página 2 de 2');
  });

  it('CA-11: empresa sem motoristas mostra o cartão vazio, sem contadores, busca nem botão', async () => {
    await montar([]);
    expect(texto()).toContain('Nenhum operador cadastrado ainda.');
    expect(tela.querySelector('.icone-vazio svg')).not.toBeNull();
    expect(tela.querySelector('.contadores')).toBeNull();
    expect(tela.querySelector('input[type=search]')).toBeNull();
    expect(texto()).not.toContain('Vamos montar esta parte juntos');
    expect(texto()).not.toContain('Ver cadastro de ônibus');
    expect(texto()).not.toContain('Novo operador');
  });

  it('CA-12: esqueleto enquanto carrega; erro com "Tentar de novo", que repete a carga', async () => {
    await montar('pendente');
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(tela.querySelectorAll('.linha-esqueleto').length).toBeGreaterThan(0);
    pedido.error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(texto()).toContain(
      'Não foi possível carregar os operadores. Verifique sua conexão e tente de novo.',
    );
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne('/api/motoristas').flush(MOTORISTAS_DE_TESTE);
    http.expectOne('/api/motoristas/cargos').flush(CARGOS_DE_TESTE);
    await atualizar();
    expect(contadores()[0]).toBe('31 operadores');
  });

  it('CA-2: manutenção que chega por link direto vê "sem permissão" e a lista não é pedida', async () => {
    await configurar('manutencao');
    fixture = TestBed.createComponent(ListaDeMotoristas);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
    http.expectNone('/api/motoristas');
    expect(texto()).toContain('Seu perfil não tem permissão para acessar esta área.');
    expect(tela.querySelector('table')).toBeNull();
  });

  it('RN-11: tráfego vê a lista', async () => {
    await configurar('trafego');
    await abrirTela();
    expect(contadores()[0]).toBe('31 operadores');
  });

  // ===== Demanda 013b =====

  const comLeandroDesativado = () =>
    MOTORISTAS_DE_TESTE.map((m) =>
      m.nome === 'Leandro Fernandes'
        ? { ...m, ativo: false, desativadoEm: '2026-10-08T13:20:00Z', motivoDesativacao: 'Saiu da empresa' }
        : m,
    );

  async function marcarSituacao(...rotulos: string[]) {
    if (!tela.querySelector('mv-chip-de-filtro')) {
      botao(/Filtros/).click();
      await atualizar();
    }
    const chip = Array.from(tela.querySelectorAll('mv-chip-de-filtro')).find((c) =>
      c.textContent!.includes('Situação'),
    )!;
    chip.querySelector<HTMLButtonElement>('button.chip')!.click();
    await atualizar();
    for (const rotulo of rotulos) {
      const opcao = Array.from(overlay().querySelectorAll('label.opcao')).find(
        (l) => l.querySelector('.rotulo-opcao')!.textContent!.trim() === rotulo,
      )!;
      opcao.querySelector<HTMLInputElement>('input')!.click();
      await atualizar();
    }
    botao('Pronto', overlay()).click();
    await atualizar();
  }

  async function itensDoMenu(nome: string) {
    const linha = Array.from(tela.querySelectorAll('tbody tr')).find(
      (tr) => tr.querySelector('.nome')!.textContent!.trim() === nome,
    )!;
    linha.querySelector<HTMLButtonElement>('.mais')!.click();
    await atualizar();
    const itens = Array.from(overlay().querySelectorAll<HTMLButtonElement>('[cdkmenuitem]')).map((b) =>
      b.textContent!.trim(),
    );
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    (overlay().querySelector('[cdkmenu]') as HTMLElement | null)?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await atualizar();
    return itens;
  }

  it('013b CA-1: desativado fica fora sem o filtro; com "Desativados", aparece esmaecido, com a nota', async () => {
    await montar(comLeandroDesativado());
    expect(contadores()).toEqual(['30 operadores', '1 não pode dirigir', '22 com CNH D', '8 com CNH E']);
    expect(tela.querySelector('.total')!.textContent).toBe('30 operadores');
    await buscarPor('leandro');
    expect(texto()).toContain('Nenhum operador com esses filtros');
    await buscarPor('');
    expect(tela.querySelector('tbody tr .situacao')!.textContent).toBe('✓Pode dirigir');

    await marcarSituacao('Desativados');
    expect(nomes()).toEqual(['Leandro Fernandes']);
    const linha = tela.querySelector('tbody tr')!;
    expect(linha.classList).toContain('desativado');
    expect(linha.querySelector('.situacao')!.textContent).toBe('–Desativado');
    expect(linha.querySelector('.nota')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'saiu da empresa em 08/10',
    );

    // 011b: "Ativos" virou "Pode dirigir" e "Não pode dirigir".
    await marcarSituacao('Pode dirigir', 'Não pode dirigir');
    expect(tela.querySelector('.total')!.textContent).toBe('31 operadores de 31');
    expect(texto()).toContain('Mostrando 1–12 de 31');
  });

  it('013b CA-2: o "⋯" do admin tem Editar e Desativar (ativo) ou Reativar (desativado); o do diretor, só "Ver ficha"', async () => {
    await configurar('administrador');
    await abrirTela(comLeandroDesativado());
    expect(await itensDoMenu('Hélio Correia')).toEqual(['Ver ficha', 'Editar', 'Desativar']);
    await marcarSituacao('Desativados');
    expect(await itensDoMenu('Leandro Fernandes')).toEqual(['Ver ficha', 'Reativar']);
  });

  it('013b CA-2/CA-26: diretor não vê "Novo motorista" e o "⋯" só tem "Ver ficha"', async () => {
    await configurar('diretor');
    await abrirTela(comLeandroDesativado());
    expect(texto()).not.toContain('Novo operador');
    expect(await itensDoMenu('Hélio Correia')).toEqual(['Ver ficha']);
  });

  it('013b CA-3: empresa sem motoristas mostra "Novo motorista" só para o administrador', async () => {
    await configurar('administrador');
    await abrirTela([]);
    expect(texto()).toContain('Nenhum operador cadastrado ainda.');
    expect(botao('Novo operador', tela.querySelector('.vazio')!)).toBeDefined();
    fixture.destroy();
    TestBed.resetTestingModule();
    await configurar('diretor');
    await abrirTela([]);
    expect(texto()).toContain('Nenhum operador cadastrado ainda.');
    expect(texto()).not.toContain('Novo operador');
  });

  it('013b CA-4: "Novo motorista" no cabeçalho abre o painel', async () => {
    await configurar('administrador');
    await abrirTela();
    botao(/Novo operador/, tela.querySelector('.cabecalho')!).click();
    await atualizar();
    http.expectOne('/api/motoristas/cargos').flush(CARGOS_DE_TESTE);
    expect(document.querySelector('#mv-titulo-painel')!.textContent).toBe('Novo operador');
    (document.querySelector('mv-painel-do-motorista button.fechar') as HTMLButtonElement).click();
    await atualizar();
  });
});
