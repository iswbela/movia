import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { SITUACAO_VAZIA, SituacaoDocumental } from '../documentos/documento';
import { SessaoService } from '../nucleo/sessao';
import { FichaDoMotorista } from './ficha-do-motorista';
import { DadosDaFicha } from './motorista';
import { CARGO_MECANICO, CARGO_MOTORISTA } from './motoristas-de-teste';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

const ID = 'rui';

/** Uma CNH vencida: para o Motorista, "Não pode dirigir"; para o mecânico, nada (051b, RN-3). */
const CNH_VENCIDA: SituacaoDocumental = {
  indisponivel: true,
  vencidos: [{ tipo: 'CNH', validade: '2026-09-01' }],
  semData: [],
};

/** Rui Teixeira, o mecânico da 051a, sem CNH. */
const RUI: DadosDaFicha = {
  id: ID,
  nome: 'Rui Teixeira',
  cpfMascarado: '***.982.247-**',
  telefone: '31987654321',
  cnhNumeroMascarado: null,
  cnhCategoria: null,
  admissao: null,
  ativo: true,
  desativadoEm: null,
  motivoDesativacao: null,
  situacaoDocumental: SITUACAO_VAZIA,
  versao: 0,
  cargo: CARGO_MECANICO,
};

describe('Ficha de um operador que não é Motorista (demanda 051b)', () => {
  let fixture: ComponentFixture<FichaDoMotorista>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(ficha: DadosDaFicha) {
    await TestBed.configureTestingModule({
      imports: [FichaDoMotorista],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: ID }) } },
        },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'HML', nome: 'Homologação' },
      perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true }, ...acessoDeTeste('diretor'),
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(FichaDoMotorista);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(`/api/motoristas/${ID}`).flush(ficha);
    http
      .expectOne((r) => r.url === `/api/motoristas/${ID}/historico`)
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    await atualizar();
    http
      .match((r) => r.url.endsWith('/documentos'))
      .forEach((r) => r.flush({ linhas: [], situacao: ficha.situacaoDocumental }));
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const botoes = () =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).map((b) => b.textContent!.trim());

  afterEach(() => http.verify());

  it('CA-4: a ficha do Rui não mostra o quadro "pode dirigir", e a aba Documentos continua', async () => {
    await montar(RUI);
    expect(tela.querySelector('.quadro')).toBeNull();
    expect(tela.querySelector('.topo .situacao')!.textContent).toBe('●Ativo');
    expect(tela.textContent).not.toContain('Pode dirigir');
    expect(tela.querySelector('.identidade .rotulo')!.textContent).toBe('Mecânico');
    expect(botoes()).toContain('Documentos');
    expect(botoes()).not.toContain('Avisar um problema');
    // 051b (RN-1): o aviso de problema escolhe só motoristas, e a ficha não oferece o do mecânico.
    expect(botoes()).not.toContain('Reportar um problema');
  });

  it('RN-3: mesmo com documento vencido, o mecânico não fica "Não pode dirigir"; o Motorista fica', async () => {
    await montar({ ...RUI, situacaoDocumental: CNH_VENCIDA });
    expect(tela.textContent).not.toContain('Não pode dirigir');
    expect(tela.querySelector('.topo .situacao')!.textContent).toBe('●Ativo');

    TestBed.resetTestingModule();
    await montar({ ...RUI, cargo: CARGO_MOTORISTA, situacaoDocumental: CNH_VENCIDA });
    expect(tela.querySelector('.topo .situacao')!.textContent).toBe('■Não pode dirigir');
    expect(tela.querySelector('.quadro')).not.toBeNull();
  });
});
