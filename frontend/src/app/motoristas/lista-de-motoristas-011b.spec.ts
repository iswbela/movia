import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import { SessaoService } from '../nucleo/sessao';
import { EstadoDaListaDeMotoristas } from './estado-da-lista';
import { ListaDeMotoristas } from './lista-de-motoristas';
import { MotoristaDaLista } from './motorista';
import { CARGOS_DE_TESTE, MOTORISTAS_DE_TESTE } from './motoristas-de-teste';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** CA-8: Rogério Campos desativado com o motivo "Outros", ainda com o exame vencido. */
const COM_ROGERIO_DESATIVADO: MotoristaDaLista[] = MOTORISTAS_DE_TESTE.map((m) =>
  m.nome === 'Rogério Campos'
    ? { ...m, ativo: false, desativadoEm: '2026-10-06T13:00:00Z', motivoDesativacao: 'Outros' }
    : m,
);

/** Dois que não podem dirigir: Sabrina Silva com a CNH vencida e um curso vencido antes. */
const COM_DOIS_BLOQUEADOS: MotoristaDaLista[] = MOTORISTAS_DE_TESTE.map((m) =>
  m.nome === 'Sabrina Silva'
    ? {
        ...m,
        situacaoDocumental: {
          indisponivel: true,
          vencidos: [
            { tipo: 'Curso de transporte coletivo', validade: '2026-09-01' },
            { tipo: 'CNH', validade: '2026-09-20' },
          ],
          semData: [],
        },
      }
    : m,
);

describe('Lista de motoristas com "Pode dirigir" (demanda 011b)', () => {
  let fixture: ComponentFixture<ListaDeMotoristas>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(motoristas: MotoristaDaLista[] = MOTORISTAS_DE_TESTE) {
    await TestBed.configureTestingModule({
      imports: [ListaDeMotoristas],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: 'trafego', rotulo: 'Tráfego', acessaGestao: true }, ...acessoDeTeste('trafego'),
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(ListaDeMotoristas);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/motoristas').flush(motoristas);
    http.expectOne('/api/motoristas/cargos').flush(CARGOS_DE_TESTE);
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => (tela.textContent ?? '').replace(/\s+/g, ' ');
  const nomes = () =>
    Array.from(tela.querySelectorAll('tbody td.nome')).map((td) => td.textContent!.trim());
  const contadores = () =>
    Array.from(tela.querySelectorAll('.contadores .contador')).map((b) => b.textContent!.trim());
  const contadorDeBloqueados = () => tela.querySelector<HTMLButtonElement>('.contador.parados')!;
  /** Busca o motorista pelo nome (a lista é paginada por nome) e devolve a linha dele. */
  async function linha(nome: string) {
    TestBed.inject(EstadoDaListaDeMotoristas).busca.set(nome);
    await atualizar();
    return Array.from(tela.querySelectorAll<HTMLTableRowElement>('tbody tr')).find(
      (tr) => tr.querySelector('.nome')!.textContent!.trim() === nome,
    )!;
  }
  const opcoesDaSituacao = (): OpcaoComContagem[] =>
    fixture.componentInstance['chips']().find((c) => c.chave === 'situacao')!.opcoes;

  afterEach(() => {
    const estado = TestBed.inject(EstadoDaListaDeMotoristas);
    estado.selecao.set({});
    estado.busca.set('');
    estado.ordem.set({ coluna: 'nome', direcao: 'asc' });
    estado.pagina.set(0);
    http.verify();
  });

  it('CA-7: contador vermelho, chip e nota de Rogério Campos; os demais "Pode dirigir"', async () => {
    await montar();
    expect(contadores()).toEqual([
      '31 operadores',
      '1 não pode dirigir',
      '23 com CNH D',
      '8 com CNH E',
    ]);
    expect(contadorDeBloqueados().classList).toContain('com-parado');
    expect(tela.querySelectorAll('tbody .situacao.pode, tbody .situacao.parado').length).toBe(12);
    const rogerio = await linha('Rogério Campos');
    expect(rogerio.querySelector('.situacao.parado')!.textContent!.trim()).toBe(
      '■Não pode dirigir',
    );
    expect(rogerio.querySelector('.nota.parado')!.textContent!.trim()).toBe(
      'exame toxicológico venceu em 05/10',
    );
    expect((await linha('Hélio Correia')).querySelector('.situacao')!.textContent!.trim()).toBe(
      '✓Pode dirigir',
    );
  });

  it('CA-7: clicar no contador mostra só Rogério Campos, com contorno e chip; clicar de novo tira', async () => {
    await montar();
    contadorDeBloqueados().click();
    await atualizar();
    expect(nomes()).toEqual(['Rogério Campos']);
    expect(contadorDeBloqueados().classList).toContain('ativo');
    expect(texto()).toContain('Situação: Não pode dirigir');

    contadorDeBloqueados().click();
    await atualizar();
    expect(nomes().length).toBe(12);
  });

  it('CA-7: clicar em "motoristas" também tira o filtro', async () => {
    await montar();
    contadorDeBloqueados().click();
    await atualizar();
    tela.querySelector<HTMLButtonElement>('.contador.todos')!.click();
    await atualizar();
    expect(TestBed.inject(EstadoDaListaDeMotoristas).selecao()['situacao']).toEqual([]);
    expect(nomes().length).toBe(12);
  });

  it('CA-7: o filtro Situação mostra "Pode dirigir 30", "Não pode dirigir 1" e "Desativados 0"', async () => {
    await montar();
    expect(opcoesDaSituacao().map((o) => `${o.rotulo} ${o.quantidade}`)).toEqual([
      'Pode dirigir 30',
      'Não pode dirigir 1',
      // 051b (RN-3): os ativos de outros cargos têm opção própria.
      'Ativos de outros cargos 0',
      'Desativados 0',
    ]);
  });

  it('CA-7 e RN-4: ordenar por Situação crescente traz quem não pode dirigir primeiro e o desativado por último', async () => {
    await montar(
      COM_DOIS_BLOQUEADOS.map((m) =>
        m.nome === 'Hélio Correia'
          ? {
              ...m,
              ativo: false,
              desativadoEm: '2026-10-06T13:00:00Z',
              motivoDesativacao: 'Outros',
            }
          : m,
      ),
    );
    const estado = TestBed.inject(EstadoDaListaDeMotoristas);
    estado.selecao.set({ situacao: ['pode', 'nao-pode', 'desativado'] });
    estado.ordem.set({ coluna: 'situacao', direcao: 'asc' });
    await atualizar();
    expect(nomes().slice(0, 2).sort()).toEqual(['Rogério Campos', 'Sabrina Silva']);
    estado.pagina.set(2);
    await atualizar();
    expect(nomes().at(-1)).toBe('Hélio Correia');
  });

  it('RN-4: com dois vencidos, a nota mostra o mais antigo e "e mais 1"', async () => {
    await montar(COM_DOIS_BLOQUEADOS);
    expect(contadores()[1]).toBe('2 não podem dirigir');
    expect((await linha('Sabrina Silva')).querySelector('.nota.parado')!.textContent!.trim()).toBe(
      'curso de transporte coletivo venceu em 01/09 e mais 1',
    );
  });

  it('CA-8: desativado fica "Desativado", fora do contador, que fica cinza com "0 não podem dirigir"', async () => {
    await montar(COM_ROGERIO_DESATIVADO);
    expect(contadores().slice(0, 2)).toEqual(['30 operadores', '0 não podem dirigir']);
    expect(contadorDeBloqueados().classList).not.toContain('com-parado');

    TestBed.inject(EstadoDaListaDeMotoristas).selecao.set({ situacao: ['desativado'] });
    await atualizar();
    expect(nomes()).toEqual(['Rogério Campos']);
    expect((await linha('Rogério Campos')).querySelector('.situacao')!.textContent!.trim()).toBe(
      '–Desativado',
    );
  });
});
