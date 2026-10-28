import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { SITUACAO_VAZIA } from '../documentos/documento';
import { resumoDosMotoristas } from '../inicio/painel-da-home';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDoMotorista } from './acoes-do-motorista';
import { ListaDeMotoristas } from './lista-de-motoristas';
import { EntradaDoHistorico, MotoristaDaLista, linhasDaEntrada } from './motorista';
import { CARGOS_DE_TESTE, CARGO_MECANICO, MOTORISTAS_DE_TESTE } from './motoristas-de-teste';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** Rui Teixeira, o mecânico dos dados de teste da 051a, sem CNH. */
const RUI: MotoristaDaLista = {
  id: 'rui',
  nome: 'Rui Teixeira',
  telefone: '31987654321',
  cnhCategoria: null,
  admissao: null,
  ativo: true,
  desativadoEm: null,
  motivoDesativacao: null,
  situacaoDocumental: SITUACAO_VAZIA,
  cargo: CARGO_MECANICO,
};

const COM_O_RUI = CARGOS_DE_TESTE.map((c) => (c.codigoPadrao === 'mecanico' ? { ...c, ativos: 1 } : c));

describe('Operadores com cargos na lista (demanda 051a)', () => {
  let fixture: ComponentFixture<ListaDeMotoristas>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(perfil: string, operadores: MotoristaDaLista[], cargos = CARGOS_DE_TESTE) {
    await TestBed.configureTestingModule({
      imports: [ListaDeMotoristas],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'HML', nome: 'Homologação' },
      perfil: { codigo: perfil, rotulo: perfil, acessaGestao: true }, ...acessoDeTeste(perfil),
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(ListaDeMotoristas);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/motoristas').flush(operadores);
    http.expectOne('/api/motoristas/cargos').flush(cargos);
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const overlay = () => document.querySelector('.cdk-overlay-container')!;
  const botao = (rotulo: string | RegExp, raiz: ParentNode = tela) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      typeof rotulo === 'string' ? b.textContent!.trim() === rotulo : rotulo.test(b.textContent!),
    )!;
  const nomes = () =>
    Array.from(tela.querySelectorAll('tbody td.nome')).map((td) => td.textContent!.trim());

  async function abrirChipCargo() {
    botao(/Filtros/).click();
    await atualizar();
    const chip = Array.from(tela.querySelectorAll('mv-chip-de-filtro')).find((c) =>
      c.textContent!.includes('Cargo'),
    )!;
    chip.querySelector<HTMLButtonElement>('button.chip')!.click();
    await atualizar();
  }

  const opcoes = () =>
    Array.from(overlay().querySelectorAll('label.opcao')).map(
      (l) =>
        `${l.querySelector('.rotulo-opcao')!.textContent!.trim()} (${l.querySelector('.quantidade')!.textContent!.trim()})`,
    );

  afterEach(() => http.verify());

  it('CA-2: coluna Cargo com "Motorista" em todos os da massa, e o chip com Motorista (31) e Mecânico (0)', async () => {
    await montar('diretor', MOTORISTAS_DE_TESTE);
    const cabecalhos = Array.from(tela.querySelectorAll('thead th')).map((th) =>
      th.textContent!.replace(/[↕↑↓]/g, '').trim(),
    );
    expect(cabecalhos.slice(0, 2)).toEqual(['Nome', 'Cargo']);
    const cargos = Array.from(tela.querySelectorAll('tbody td.cargo')).map((td) => td.textContent!.trim());
    expect(cargos.length).toBe(12);
    expect(new Set(cargos)).toEqual(new Set(['Motorista']));
    await abrirChipCargo();
    expect(opcoes()).toEqual(['Motorista (31)', 'Mecânico (0)']);
  });

  it('CA-7: filtrar Cargo = Mecânico mostra só o Rui, com "1 operador de 32"', async () => {
    await montar('diretor', [...MOTORISTAS_DE_TESTE, RUI], COM_O_RUI);
    await abrirChipCargo();
    expect(opcoes()).toEqual(['Motorista (31)', 'Mecânico (1)']);
    const mecanico = Array.from(overlay().querySelectorAll('label.opcao')).find(
      (l) => l.querySelector('.rotulo-opcao')!.textContent!.trim() === 'Mecânico',
    )!;
    mecanico.querySelector<HTMLInputElement>('input')!.click();
    await atualizar();
    botao('Pronto', overlay()).click();
    await atualizar();
    expect(nomes()).toEqual(['Rui Teixeira']);
    expect(tela.querySelector('.total')!.textContent).toBe('1 operador de 32');
    expect(tela.querySelector('.filtro-ativo')!.textContent!.trim()).toBe('Cargo: Mecânico×');
    // Sem CNH, a coluna mostra "—".
    expect(tela.querySelector('tbody td.categoria')!.textContent!.trim()).toBe('—');
  });

  it('RN-7: ordenar por Cargo', async () => {
    await montar('diretor', [...MOTORISTAS_DE_TESTE, RUI], COM_O_RUI);
    const cabecalho = Array.from(tela.querySelectorAll<HTMLElement>('th')).find((th) =>
      th.textContent!.trim().startsWith('Cargo'),
    )!;
    cabecalho.querySelector<HTMLButtonElement>('button')!.click();
    await atualizar();
    expect(nomes()[0]).toBe('Rui Teixeira');
    cabecalho.querySelector<HTMLButtonElement>('button')!.click();
    await atualizar();
    expect(nomes()[0]).toBe('Ademir Pereira');
  });

  it('CA-8: o tráfego vê a lista, sem o botão "Cargos"', async () => {
    await montar('trafego', MOTORISTAS_DE_TESTE);
    expect(tela.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
    expect(botao('Cargos')).toBeUndefined();
  });

  it('RN-4: a Marcela (Administrador) vê "Cargos"; o modal fechado com mudança recarrega a lista e os cargos', async () => {
    await montar('administrador', MOTORISTAS_DE_TESTE);
    const espiao = vi.spyOn(TestBed.inject(AcoesDoMotorista), 'cargos').mockResolvedValue(true);
    botao('Cargos').click();
    await atualizar();
    expect(espiao).toHaveBeenCalled();
    http.expectOne('/api/motoristas').flush(MOTORISTAS_DE_TESTE);
    http
      .expectOne('/api/motoristas/cargos')
      .flush([...CARGOS_DE_TESTE, { id: 'm', nome: 'Manobrista', padrao: false, codigoPadrao: null, ativos: 0 }]);
    await atualizar();
    await abrirChipCargo();
    expect(opcoes()).toEqual(['Motorista (31)', 'Mecânico (0)', 'Manobrista (0)']);
  });

  it('051b RN-3: o Rui aparece como "Ativo", fora do "não pode dirigir", e entra na lista sem filtro', async () => {
    const vencida = {
      indisponivel: true,
      vencidos: [{ tipo: 'CNH', validade: '2026-09-01' }],
      semData: [],
    };
    await montar('diretor', [...MOTORISTAS_DE_TESTE, { ...RUI, situacaoDocumental: vencida }], COM_O_RUI);
    const contadores = Array.from(tela.querySelectorAll('.contadores .contador')).map((c) =>
      c.textContent!.trim(),
    );
    expect(contadores.slice(0, 2)).toEqual(['32 operadores', '1 não pode dirigir']);
    const busca = tela.querySelector<HTMLInputElement>('input[type=search]')!;
    busca.value = 'rui';
    busca.dispatchEvent(new Event('input'));
    await atualizar();
    expect(nomes()).toEqual(['Rui Teixeira']);
    expect(tela.querySelector('tbody .situacao')!.textContent).toBe('●Ativo');
  });

  it('RN-2: os textos falam de operadores', async () => {
    await montar('administrador', []);
    expect(tela.querySelector('h1')!.textContent).toBe('Operadores');
    expect(tela.textContent).toContain('Nenhum operador cadastrado ainda.');
    expect(botao('Novo operador', tela.querySelector('.vazio')!)).toBeDefined();
  });
});

describe('Histórico do operador (demanda 051a, CA-11)', () => {
  it('a troca de cargo aparece como "Cargo: Mecânico → Manobrista"', () => {
    const entrada: EntradaDoHistorico = {
      ocorridoEm: '2026-10-28T10:00:00Z',
      autorNome: 'Marcela Bastos',
      operacao: 'alteracao',
      alteracoes: [{ campo: 'cargo', antes: 'Mecânico', depois: 'Manobrista', sensivel: false }],
      motivo: null,
    };
    expect(linhasDaEntrada(entrada)).toEqual(['Cargo: Mecânico → Manobrista']);
  });
});

describe('Início sem os outros cargos (demanda 051b, CA-6)', () => {
  it('o número de motoristas é o mesmo de antes do cadastro do Rui', () => {
    const antes = resumoDosMotoristas(MOTORISTAS_DE_TESTE);
    const depois = resumoDosMotoristas([...MOTORISTAS_DE_TESTE, RUI]);
    expect(depois).toEqual(antes);
    expect(depois.ativos).toBe(31);
  });
});
