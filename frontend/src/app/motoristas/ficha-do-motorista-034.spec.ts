import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { SITUACAO_VAZIA } from '../documentos/documento';
import { SessaoService } from '../nucleo/sessao';
import { FERIAS_DO_RAFAEL } from './ausencias-de-teste';
import { FichaDoMotorista } from './ficha-do-motorista';
import { DadosDaFicha, EntradaDoHistorico, linhasDaEntrada } from './motorista';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

const ID = 'b97519ed-086e-5145-a213-c6f3c4898aad';

const RAFAEL: DadosDaFicha = {
  id: ID,
  nome: 'Rafael Freitas',
  cpfMascarado: '***.000.000-**',
  telefone: '31900001031',
  cnhNumeroMascarado: '*******0031',
  cnhCategoria: 'D',
  admissao: '2010-10-02',
  ativo: true,
  desativadoEm: null,
  motivoDesativacao: null,
  versao: 0,
  situacaoDocumental: SITUACAO_VAZIA,
  ausenciaHoje: { tipo: 'ferias', fim: '2026-10-20', texto: 'Férias até 20/10/2026' },
};

describe('Ficha do motorista com as ausências (demanda 034)', () => {
  let fixture: ComponentFixture<FichaDoMotorista>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let router: Router;

  async function montar(ficha: DadosDaFicha, opcoes: { aba?: string; perfil?: string } = {}) {
    await TestBed.configureTestingModule({
      imports: [FichaDoMotorista],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ id: ID }) } } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: opcoes.perfil ?? 'diretor', rotulo: 'Diretor', acessaGestao: true }, ...acessoDeTeste(opcoes.perfil ?? 'diretor'),
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(FichaDoMotorista);
    fixture.componentRef.setInput('aba', opcoes.aba);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(`/api/motoristas/${ID}`).flush(ficha);
    await atualizar();
    http
      .expectOne((r) => r.url === `/api/motoristas/${ID}/historico`)
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    http.expectOne(`/api/motoristas/${ID}/documentos`).flush({ linhas: [], situacao: SITUACAO_VAZIA });
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const aba = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.abas .aba')).find((b) =>
      b.textContent!.includes(rotulo),
    )!;

  afterEach(() => http.verify());

  it('CA-1: o chip "Férias até 20/10/2026" no alto da ficha, com ícone e texto', async () => {
    await montar(RAFAEL);
    const chip = tela.querySelector('.topo .situacao.ausente')!;
    expect(texto(chip)).toBe('◐Férias até 20/10/2026');
    expect(chip.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('CA-1: sem ausência hoje, sem chip', async () => {
    await montar({ ...RAFAEL, ausenciaHoje: null });
    expect(tela.querySelector('.topo .situacao.ausente')).toBeNull();
  });

  it('CA-1: ?aba=ausencias abre direto na aba, com as férias em curso', async () => {
    await montar(RAFAEL, { aba: 'ausencias' });
    expect(aba('Ausências').classList).toContain('atual');
    http.expectOne(`/api/motoristas/${ID}/ausencias`).flush([FERIAS_DO_RAFAEL]);
    await atualizar();
    expect(texto(tela.querySelector('.ausencia'))).toContain(
      'Férias · 21/09/2026 a 20/10/2026 · 30 dias · Em curso',
    );
    expect(tela.querySelector('.historico')).toBeNull();
  });

  it('CA-1: o clique na aba leva ao endereço próprio', async () => {
    await montar(RAFAEL);
    aba('Ausências').click();
    expect(router.navigate).toHaveBeenCalledWith(['/operadores', ID], {
      queryParams: { aba: 'ausencias' },
    });
  });

  it('CA-9: o administrativo vê a aba sem "Registrar ausência"', async () => {
    await montar(RAFAEL, { aba: 'ausencias', perfil: 'administrativo' });
    http.expectOne(`/api/motoristas/${ID}/ausencias`).flush([FERIAS_DO_RAFAEL]);
    await atualizar();
    const rotulos = Array.from(tela.querySelectorAll('button')).map(texto);
    expect(rotulos).not.toContain('Registrar ausência');
    expect(rotulos).not.toContain('Editar');
  });

  it('CA-11: o erro da aba não derruba o resto da ficha', async () => {
    await montar(RAFAEL, { aba: 'ausencias' });
    http
      .expectOne(`/api/motoristas/${ID}/ausencias`)
      .flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar as ausências.',
    );
    expect(texto(tela.querySelector('.caminho'))).toContain('Rafael Freitas');
    expect(aba('Resumo')).toBeDefined();
  });
});

describe('Histórico do motorista com as ausências (034, RN-16)', () => {
  const entrada = (parcial: Partial<EntradaDoHistorico>): EntradaDoHistorico => ({
    ocorridoEm: '2026-10-06T09:41:00Z',
    autorNome: 'Júlio Ramos',
    operacao: 'alteracao',
    alteracoes: [],
    motivo: null,
    detalhe: null,
    ...parcial,
  });

  it('CA-2: "Registrou folga: 06/10/2026"', () => {
    expect(
      linhasDaEntrada(
        entrada({ detalhe: { acao: 'ausencia_registrada', resumo: 'Registrou folga: 06/10/2026' } }),
      ),
    ).toEqual(['Registrou folga: 06/10/2026']);
  });

  it('CA-6: a edição com uma linha por campo e o cancelamento com o motivo', () => {
    expect(
      linhasDaEntrada(
        entrada({
          detalhe: { acao: 'ausencia_alterada', resumo: 'Alterou as férias de 21/09/2026 a 20/10/2026' },
          alteracoes: [
            { campo: 'fim', antes: '20/10/2026', depois: '15/10/2026', sensivel: false },
            { campo: 'observacao', antes: null, depois: 'atestado', sensivel: false },
          ],
        }),
      ),
    ).toEqual([
      'Alterou as férias de 21/09/2026 a 20/10/2026',
      'Fim: 20/10/2026 → 15/10/2026',
      'Motivo ou observação: — → atestado',
    ]);
    expect(
      linhasDaEntrada(
        entrada({
          operacao: 'cancelamento',
          motivo: 'Trocou com Luiz Batista',
          detalhe: { acao: 'ausencia_cancelada', resumo: 'Cancelou a folga de 06/10/2026' },
        }),
      ),
    ).toEqual(['Cancelou a folga de 06/10/2026', 'Motivo: Trocou com Luiz Batista']);
  });
});
