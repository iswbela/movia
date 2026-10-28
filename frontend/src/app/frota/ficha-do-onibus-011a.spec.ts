import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { AbaDeDocumentos, LinhaDeDocumento } from '../documentos/documento';
import { SessaoService } from '../nucleo/sessao';
import { FichaDoOnibus } from './ficha-do-onibus';
import { FROTA_DE_TESTE, SITUACAO_DO_1011 } from './frota-de-teste';
import { Onibus } from './onibus';
import { responderProblemas } from './problemas-de-teste';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T10:00:00-03:00');
  }
}

const O1011: Onibus = { ...FROTA_DE_TESTE[10], versao: 0 };
const O1009: Onibus = { ...FROTA_DE_TESTE[8], versao: 0 };
const TIPOS = ['CRLV', 'Seguro APP/RC', 'Licença de fretamento', 'Aferição do cronotacógrafo'];

function linha(tipo: string, parcial: Partial<LinhaDeDocumento> = {}): LinhaDeDocumento {
  return {
    tipoId: `t-${tipo}`,
    tipo,
    obrigatorio: true,
    aberturaRegistrada: tipo === 'CRLV',
    documentoId: `d-${tipo}`,
    validade: '2027-04-01',
    situacao: 'EM_DIA',
    diasParaVencer: 177,
    temArquivo: false,
    arquivoNome: null,
    ...parcial,
  };
}

const ABA_DO_1011: AbaDeDocumentos = {
  linhas: TIPOS.map((t) =>
    t === 'Licença de fretamento'
      ? linha(t, { validade: '2026-09-30', situacao: 'VENCIDO', diasParaVencer: -6 })
      : linha(t),
  ),
  situacao: SITUACAO_DO_1011,
};

/** O 1019 cadastrado depois do seed, sem nenhum documento (CA-7). */
const O1019: Onibus = {
  ...O1009,
  id: 'b1019',
  prefixo: '1019',
  placa: 'ABC1D23',
  situacaoDocumental: { indisponivel: false, vencidos: [], semData: TIPOS },
};
const ABA_DO_1019: AbaDeDocumentos = {
  linhas: TIPOS.map((t) =>
    linha(t, { documentoId: null, validade: null, situacao: 'SEM_DATA', diasParaVencer: null }),
  ),
  situacao: O1019.situacaoDocumental,
};

describe('Ficha do ônibus com documentos (demanda 011a)', () => {
  let fixture: ComponentFixture<FichaDoOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let router: Router;

  async function montar(
    onibus: Onibus,
    opcoes: { aba?: string; documentos?: AbaDeDocumentos | 'erro'; perfil?: string } = {},
  ) {
    await TestBed.configureTestingModule({
      imports: [FichaDoOnibus],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Relogio, useClass: RelogioDaDemo },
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
    fixture = TestBed.createComponent(FichaDoOnibus);
    fixture.componentRef.setInput('id', onibus.id);
    fixture.componentRef.setInput('aba', opcoes.aba);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(`/api/onibus/${onibus.id}`).flush(onibus);
    await atualizar();
    http
      .expectOne((r) => r.url === `/api/onibus/${onibus.id}/historico`)
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    const docs = http.expectOne(`/api/onibus/${onibus.id}/documentos`);
    if (opcoes.documentos === 'erro') {
      docs.flush({}, { status: 500, statusText: 'erro' });
    } else {
      docs.flush(opcoes.documentos ?? ABA_DO_1011);
    }
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => (tela.textContent ?? '').replace(/\s+/g, ' ');
  const abas = () =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.abas .aba')).map((b) =>
      b.textContent!.replace(/\s+/g, ' ').trim(),
    );
  const aba = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.abas .aba')).find((b) =>
      b.textContent!.includes(rotulo),
    )!;

  afterEach(() => {
    responderProblemas(http);
    http.verify();
  });

  it('CA-9: o 1011 tem o chip "■ Parado (documento)" e o quadro vermelho', async () => {
    await montar(O1011);
    expect(tela.querySelector('.topo .situacao')!.textContent!.trim()).toBe('■Parado (documento)');
    expect(tela.querySelector('.topo .situacao')!.classList).toContain('parado');
    const quadro = tela.querySelector('.quadro')!;
    expect(quadro.classList).toContain('parado');
    expect(quadro.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      '■Parado por documento vencido: licença de fretamento (venceu em 30/09/2026). Não pode entrar na escala.',
    );
    expect(texto()).not.toMatch(/Pronto para rodar|Em viagem|Na oficina/);
  });

  it('CA-9 (037b): o 1009 sem pendência fica "✓ Pronto para rodar" com o quadro verde; sem "Na frota"', async () => {
    const aba1009: AbaDeDocumentos = {
      linhas: TIPOS.map((t) => linha(t)),
      situacao: { indisponivel: false, vencidos: [], semData: [] },
    };
    await montar(O1009, { documentos: aba1009 });
    expect(tela.querySelector('.topo .situacao')!.textContent!.trim()).toBe('✓Pronto para rodar');
    expect(tela.querySelector('.quadro')!.classList).toContain('pronto');
    expect(texto()).toContain('Pronto para rodar');
    expect(texto()).not.toContain('Na frota');
    // RN-13: sem selo quando todos estão em dia.
    expect(tela.querySelector('.selo')).toBeNull();
  });

  it('RN-13 e CA-5: barra com Resumo, Documentos, Problemas e consertos, Viagens e Custos (042); selo "1" vermelho no 1011', async () => {
    await montar(O1011);
    expect(abas()).toEqual(['Resumo', 'Documentos 1 fora de em dia', 'Problemas e consertos', 'Viagens', 'Custos']);
    const selo = tela.querySelector('.selo')!;
    expect(selo.classList).toContain('vencido');
    expect(aba('Resumo').classList).toContain('atual');
    expect(aba('Resumo').getAttribute('aria-current')).toBe('page');
  });

  it('CA-7: sem documentos, selo "4" laranja e quadro de aviso', async () => {
    await montar(O1019, { documentos: ABA_DO_1019 });
    const selo = tela.querySelector('.selo')!;
    expect(selo.textContent!.trim()).toContain('4');
    expect(selo.classList).not.toContain('vencido');
    // 037b, CA-10: o texto do pronto, um ponto e o que falta, no tom de aviso.
    expect(tela.querySelector('.topo .situacao')!.textContent!.trim()).toBe('✓Pronto para rodar');
    expect(tela.querySelector('.quadro')!.classList).toContain('aviso');
    expect(texto()).toContain(
      'Pronto para rodar — reserva livre agora. Falta informar a validade de: CRLV, seguro APP/RC, licença de fretamento e aferição do cronotacógrafo.',
    );
  });

  it('CA-6: com ?aba=documentos a ficha abre na aba Documentos; "Resumo" muda o endereço', async () => {
    await montar(O1011, { aba: 'documentos' });
    expect(aba('Documentos').classList).toContain('atual');
    expect(tela.querySelector('mv-aba-documentos')).not.toBeNull();
    expect(tela.querySelector('.historico')).toBeNull();
    expect(texto()).toContain('vencido há 6 dias');

    aba('Resumo').click();
    expect(router.navigate).toHaveBeenCalledWith(['/onibus', O1011.id], {
      queryParams: {},
    });

    fixture.componentRef.setInput('aba', undefined);
    await atualizar();
    expect(tela.querySelector('.historico')).not.toBeNull();
    expect(tela.querySelector('mv-aba-documentos')).toBeNull();
  });

  it('CA-6: clicar em "Documentos" vai para ?aba=documentos', async () => {
    await montar(O1011);
    aba('Documentos').click();
    expect(router.navigate).toHaveBeenCalledWith(['/onibus', O1011.id], {
      queryParams: { aba: 'documentos' },
    });
  });

  it('CA-8: erro só nos documentos não derruba o Resumo', async () => {
    await montar(O1011, { documentos: 'erro', aba: 'documentos' });
    expect(texto()).toContain(
      'Não foi possível carregar os documentos. Verifique sua conexão e tente de novo.',
    );

    fixture.componentRef.setInput('aba', undefined);
    await atualizar();
    // Sem a resposta da aba, o quadro usa a situação que veio na ficha.
    expect(texto()).toContain('Parado por documento vencido');
    expect(tela.querySelector('.historico')).not.toBeNull();
  });

  it('CA-12: desativado fica "– Desativado", com o quadro da 006, mesmo com a licença vencida', async () => {
    const desativado: Onibus = {
      ...O1011,
      ativo: false,
      desativadoEm: '2026-10-06T13:00:00Z',
      motivoDesativacao: 'sucata',
    };
    await montar(desativado);
    expect(tela.querySelector('.topo .situacao')!.textContent!.trim()).toBe('–Desativado');
    expect(tela.querySelector('.quadro')!.classList).toContain('desativado');
    expect(texto()).toContain('Desativado em 06/10/2026 — sucata. Saiu da escala');
    expect(texto()).not.toContain('Parado por documento');

    aba('Documentos').click();
    fixture.componentRef.setInput('aba', 'documentos');
    await atualizar();
    expect(texto()).toContain('vencido há 6 dias');
    expect(texto()).not.toContain('Anexar renovado');
  });

  it('CA-23: quem só consulta vê a aba sem "Informar" nem "Anexar renovado"', async () => {
    await montar(O1011, { aba: 'documentos', perfil: 'diretor' });
    expect(tela.querySelectorAll('mv-aba-documentos tbody tr').length).toBe(4);
    expect(texto()).not.toContain('Anexar renovado');
    expect(texto()).not.toContain('Informar');
  });

  it('RN-22: depois de salvar, a ficha, o histórico e os documentos carregam de novo', async () => {
    await montar(O1011, { aba: 'documentos' });
    fixture.componentInstance['aoRegistrar']();
    http
      .expectOne(`/api/onibus/${O1011.id}`)
      .flush({ ...O1011, situacaoDocumental: { indisponivel: false, vencidos: [], semData: [] } });
    await atualizar();
    http
      .expectOne((r) => r.url === `/api/onibus/${O1011.id}/historico`)
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    http.expectOne(`/api/onibus/${O1011.id}/documentos`).flush({
      linhas: TIPOS.map((t) => linha(t)),
      situacao: { indisponivel: false, vencidos: [], semData: [] },
    });
    await atualizar();
    expect(tela.querySelector('.topo .situacao')!.textContent!.trim()).toBe('✓Pronto para rodar');
    expect(tela.querySelector('.selo')).toBeNull();
  });
});
