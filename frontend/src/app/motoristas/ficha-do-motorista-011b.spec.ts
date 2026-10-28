import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { AbaDeDocumentos, LinhaDeDocumento, SITUACAO_VAZIA } from '../documentos/documento';
import { SessaoService } from '../nucleo/sessao';
import { FichaDoMotorista } from './ficha-do-motorista';
import { DadosDaFicha } from './motorista';
import { SITUACAO_DO_ROGERIO } from './motoristas-de-teste';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

const ID = '9607d0b6-0e22-5623-97a7-b44a42f3c448';
const TIPOS = ['CNH', 'Curso de transporte coletivo', 'Exame toxicológico'];

const ROGERIO: DadosDaFicha = {
  id: ID,
  nome: 'Rogério Campos',
  cpfMascarado: '***.339.907-**',
  telefone: '31900001009',
  cnhNumeroMascarado: '*******4535',
  cnhCategoria: 'D',
  admissao: '2012-09-24',
  ativo: true,
  desativadoEm: null,
  motivoDesativacao: null,
  versao: 0,
  situacaoDocumental: SITUACAO_DO_ROGERIO,
};

function linha(tipo: string, parcial: Partial<LinhaDeDocumento> = {}): LinhaDeDocumento {
  return {
    tipoId: `t-${tipo}`,
    tipo,
    obrigatorio: true,
    aberturaRegistrada: true,
    documentoId: `d-${tipo}`,
    validade: '2030-02-11',
    situacao: 'EM_DIA',
    diasParaVencer: 1224,
    temArquivo: false,
    arquivoNome: null,
    ...parcial,
  };
}

/** Os três documentos de Rogério Campos no seed (CA-2). */
const ABA_DO_ROGERIO: AbaDeDocumentos = {
  linhas: [
    linha('CNH'),
    linha('Curso de transporte coletivo', { validade: '2028-09-19', diasParaVencer: 714 }),
    linha('Exame toxicológico', {
      validade: '2026-10-05',
      situacao: 'VENCIDO',
      diasParaVencer: -1,
    }),
  ],
  situacao: SITUACAO_DO_ROGERIO,
};

/** Lívia Moreira, cadastrada no teste, sem documentos (CA-5). */
const LIVIA: DadosDaFicha = {
  ...ROGERIO,
  id: ID,
  nome: 'Lívia Moreira',
  situacaoDocumental: { indisponivel: false, vencidos: [], semData: TIPOS },
};
const ABA_DA_LIVIA: AbaDeDocumentos = {
  linhas: TIPOS.map((t) =>
    linha(t, { documentoId: null, validade: null, situacao: 'SEM_DATA', diasParaVencer: null }),
  ),
  situacao: LIVIA.situacaoDocumental,
};

describe('Ficha do motorista com documentos (demanda 011b)', () => {
  let fixture: ComponentFixture<FichaDoMotorista>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let router: Router;

  async function montar(
    ficha: DadosDaFicha,
    opcoes: { aba?: string; documentos?: AbaDeDocumentos | 'erro'; perfil?: string } = {},
  ) {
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
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: opcoes.perfil ?? 'administrador', rotulo: 'Admin', acessaGestao: true }, ...acessoDeTeste(opcoes.perfil ?? 'administrador'),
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
    const docs = http.expectOne(`/api/motoristas/${ID}/documentos`);
    if (opcoes.documentos === 'erro') {
      docs.flush({}, { status: 500, statusText: 'erro' });
    } else {
      docs.flush(opcoes.documentos ?? ABA_DO_ROGERIO);
    }
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => (tela.textContent ?? '').replace(/\s+/g, ' ');
  const aba = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.abas .aba')).find((b) =>
      b.textContent!.includes(rotulo),
    )!;
  const quadro = () => tela.querySelector('.quadro')!;

  afterEach(() => http.verify());

  it('CA-4: Rogério Campos tem o chip "■ Não pode dirigir" e o quadro vermelho', async () => {
    await montar(ROGERIO);
    expect(tela.querySelector('.topo .situacao')!.textContent!.trim()).toBe('■Não pode dirigir');
    expect(quadro().classList).toContain('parado');
    expect(quadro().textContent!.replace(/\s+/g, ' ').trim()).toBe(
      '■Não pode dirigir por documento vencido: exame toxicológico (venceu em 05/10/2026).',
    );
  });

  it('CA-4: com os obrigatórios em dia (crítico também), "✓ Pode dirigir" e o quadro neutro', async () => {
    const sabrina: DadosDaFicha = {
      ...ROGERIO,
      nome: 'Sabrina Silva',
      situacaoDocumental: SITUACAO_VAZIA,
    };
    await montar(sabrina, {
      documentos: {
        linhas: [
          linha('CNH', { validade: '2026-10-20', situacao: 'CRITICO', diasParaVencer: 14 }),
          linha('Curso de transporte coletivo'),
          linha('Exame toxicológico'),
        ],
        situacao: SITUACAO_VAZIA,
      },
    });
    expect(tela.querySelector('.topo .situacao')!.textContent!.trim()).toBe('✓Pode dirigir');
    expect(tela.querySelector('.topo .situacao')!.classList).toContain('pode');
    expect(quadro().classList).toContain('neutro');
    expect(texto()).toContain('Pode dirigir: documentos obrigatórios em dia.');
    const selo = tela.querySelector('.abas .selo')!;
    expect(selo.textContent).toContain('1');
    expect(selo.classList).not.toContain('vencido');
  });

  it('CA-2: barra com Resumo e Documentos (e Ausências, 034); selo "1" vermelho com o exame vencido', async () => {
    await montar(ROGERIO);
    expect(
      Array.from(tela.querySelectorAll('.abas .aba')).map((b) =>
        b.textContent!.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual(['Resumo', 'Documentos 1 fora de em dia', 'Ausências']);
    expect(tela.querySelector('.abas .selo')!.classList).toContain('vencido');
  });

  it('CA-5: sem documentos, selo "3" laranja, "Pode dirigir" e o quadro de aviso', async () => {
    await montar(LIVIA, { documentos: ABA_DA_LIVIA });
    expect(tela.querySelector('.abas .selo')!.textContent).toContain('3');
    expect(tela.querySelector('.topo .situacao')!.textContent!.trim()).toBe('✓Pode dirigir');
    expect(quadro().classList).toContain('aviso');
    expect(texto()).toContain(
      'Pode dirigir, mas falta informar a validade de: CNH, curso de transporte coletivo e exame toxicológico.',
    );
  });

  it('CA-2: com ?aba=documentos abre na aba, com as linhas na ordem e a nota do motorista', async () => {
    await montar(ROGERIO, { aba: 'documentos' });
    expect(aba('Documentos').classList).toContain('atual');
    expect(tela.querySelector('.historico')).toBeNull();
    expect(
      Array.from(tela.querySelectorAll('tbody .documento')).map((d) => d.textContent!.trim()),
    ).toEqual(TIPOS);
    expect(texto()).toContain('vencido há 1 dia');
    expect(texto()).toContain(
      'Anexar o documento renovado atualiza a validade. Documento obrigatório vencido tira o motorista da escala.',
    );

    aba('Resumo').click();
    expect(router.navigate).toHaveBeenCalledWith(['/operadores', ID], {
      queryParams: {},
    });
    aba('Documentos').click();
    expect(router.navigate).toHaveBeenCalledWith(['/operadores', ID], {
      queryParams: { aba: 'documentos' },
    });
  });

  it('CA-3: erro só nos documentos não derruba o Resumo, o "Mostrar" nem o histórico', async () => {
    await montar(ROGERIO, { documentos: 'erro', aba: 'documentos' });
    expect(texto()).toContain(
      'Não foi possível carregar os documentos. Verifique sua conexão e tente de novo.',
    );
    fixture.componentRef.setInput('aba', undefined);
    await atualizar();
    expect(texto()).toContain('Não pode dirigir por documento vencido');
    expect(tela.querySelector('button[aria-label="Mostrar CPF"]')).not.toBeNull();
    expect(tela.querySelector('.historico')).not.toBeNull();
  });

  it('CA-3: empresa sem tipos ativos de motorista', async () => {
    await montar(ROGERIO, {
      aba: 'documentos',
      documentos: { linhas: [], situacao: SITUACAO_VAZIA },
    });
    expect(texto()).toContain(
      'Nenhum tipo de documento configurado para motoristas nesta empresa.',
    );
  });

  it('CA-8: desativado fica "– Desativado", com o quadro da 013b, e a aba sem "Anexar renovado"', async () => {
    await montar(
      {
        ...ROGERIO,
        ativo: false,
        desativadoEm: '2026-10-06T13:00:00Z',
        motivoDesativacao: 'Outros',
      },
      { aba: 'documentos' },
    );
    expect(tela.querySelector('.topo .situacao')!.textContent!.trim()).toBe('–Desativado');
    expect(texto()).toContain('vencido há 1 dia');
    expect(texto()).not.toContain('Anexar renovado');
    fixture.componentRef.setInput('aba', undefined);
    await atualizar();
    expect(quadro().classList).toContain('desativado');
    expect(texto()).toContain('Desativado em 06/10/2026 — outros.');
  });

  it('CA-15: quem só consulta vê a aba sem "Informar" nem "Anexar renovado"', async () => {
    for (const perfil of ['diretor', 'administrativo', 'trafego']) {
      await montar(ROGERIO, { aba: 'documentos', perfil });
      expect(tela.querySelectorAll('tbody tr').length).toBe(3);
      expect(texto()).not.toContain('Anexar renovado');
      expect(texto()).not.toContain('Informar');
      http.verify();
      fixture.destroy();
      TestBed.resetTestingModule();
    }
    await montar(ROGERIO, { aba: 'documentos' });
    expect(texto()).toContain('Anexar renovado');
  });

  it('CA-9: depois de salvar, a ficha, o histórico e os documentos carregam de novo', async () => {
    await montar(ROGERIO, { aba: 'documentos' });
    fixture.componentInstance['aoRegistrar']();
    http
      .expectOne(`/api/motoristas/${ID}`)
      .flush({ ...ROGERIO, situacaoDocumental: SITUACAO_VAZIA });
    await atualizar();
    http
      .expectOne((r) => r.url === `/api/motoristas/${ID}/historico`)
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    http.expectOne(`/api/motoristas/${ID}/documentos`).flush({
      linhas: TIPOS.map((t) => linha(t)),
      situacao: SITUACAO_VAZIA,
    });
    await atualizar();
    expect(tela.querySelector('.topo .situacao')!.textContent!.trim()).toBe('✓Pode dirigir');
    expect(tela.querySelector('.abas .selo')).toBeNull();
  });
});
