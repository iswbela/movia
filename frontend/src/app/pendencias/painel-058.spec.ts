import { DIALOG_DATA } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { GavetaDoAviso } from './gaveta-do-aviso';
import { PainelDaPendencia } from './painel-da-pendencia';
import { Pendencia } from './pendencia';

const AVISO: Pendencia = {
  id: 'p1',
  tipo: 'problema',
  origem: 'manual',
  categoria: 'outro',
  nomeDaCategoria: 'Outro',
  alvo: { tipo: 'veiculo', id: 'o1005', rotulo: 'ônibus 1005', tipoDoVeiculo: 'onibus', prefixo: '1005', ativo: true },
  impedeRodar: false,
  observacao: null,
  responsavel: { papel: 'administrador', pessoaId: null, pessoa: null, rotulo: 'Admin da empresa' },
  prazo: null,
  status: 'em_andamento',
  avisadaPor: 'Júlio Ramos',
  avisadaEm: '2026-10-27T23:31:00Z',
  versao: 0,
  podeAssumir: true,
};

/** Demanda 058: a gaveta do aviso no padrão das outras gavetas, com os estados dentro dela. */
describe('Gaveta do aviso formatada (058)', () => {
  let fixture: ComponentFixture<PainelDaPendencia>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PainelDaPendencia],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: DIALOG_DATA, useValue: { id: 'p1' } },
        { provide: GavetaDoAviso, useValue: { fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelDaPendencia);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  });

  afterEach(() => http.verify());

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const fecharNoCabecalho = () => tela.querySelector<HTMLButtonElement>('.cabecalho .topo button.fechar');

  async function carregar(p: Pendencia = AVISO) {
    http.expectOne('/api/pendencias/p1').flush(p);
    await atualizar();
    http.expectOne('/api/pendencias/p1/historico').flush({ itens: [], pagina: 0, total: 0, temMais: false });
    await atualizar();
  }

  it('CA-8/RN-6: cabeçalho com "Problema reportado", o título, os selos e o "×" dentro dele', async () => {
    await carregar();
    expect(limpo(tela.querySelector('.cabecalho .rotulo-da-gaveta'))).toBe('Problema reportado');
    expect(limpo(tela.querySelector('.cabecalho h2'))).toBe('Ônibus 1005 · Outro');
    expect(tela.querySelectorAll('.cabecalho .selos .selo-da-pendencia')).toHaveLength(2);
    expect(fecharNoCabecalho()!.getAttribute('aria-label')).toBe('Fechar');
  });

  it('CA-8/RN-6 e RN-1: seções com título, rótulo e valor em grade, e "Reportado por"', async () => {
    await carregar();
    const titulos = Array.from(tela.querySelectorAll('.corpo section h3')).map((h) => limpo(h));
    expect(titulos).toEqual(['O aviso', 'Quem cuida', 'Histórico']);
    expect(tela.querySelectorAll('.corpo dl.fatos').length).toBe(2);
    expect(limpo(tela.querySelector('.avisado'))).toBe('Reportado por Júlio Ramos · 27/10/2026, 20:31');
    expect(tela.textContent).not.toContain('avisado');
    expect(tela.querySelector('.corpo ol.linha-do-tempo')).not.toBeNull();
  });

  it('CA-8/RN-7: a faixa de ações no pé; "Dar como resolvido" é o vermelho e os outros, de contorno', async () => {
    await carregar();
    const faixa = tela.querySelector('.painel > .acoes-da-pendencia')!;
    const botoes = Array.from(faixa.querySelectorAll('button'));
    expect(botoes.map((b) => limpo(b))).toEqual([
      'Ver solução sugerida',
      'Trocar responsável',
      'Assumir',
      'Dar como resolvido',
      'Cancelar aviso',
    ]);
    expect(botoes.filter((b) => b.classList.contains('principal')).map((b) => limpo(b))).toEqual([
      'Dar como resolvido',
    ]);
  });

  it('CA-9/RN-5: carregando e com falha, o estado fica dentro da gaveta, com o "×"', async () => {
    expect(tela.querySelector('.painel .corpo[aria-busy="true"] .esqueleto')).not.toBeNull();
    expect(limpo(tela.querySelector('.rotulo-da-gaveta'))).toBe('Aviso');
    expect(fecharNoCabecalho()).not.toBeNull();

    http.expectOne('/api/pendencias/p1').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(limpo(tela.querySelector('.painel .corpo.estado h2'))).toBe('Não foi possível carregar o aviso.');
    expect(limpo(tela.querySelector('.painel .corpo.estado button'))).toBe('Tentar de novo');
    expect(fecharNoCabecalho()).not.toBeNull();
  });

  it('CA-10/RN-5: sem permissão e não encontrado, dentro da gaveta', async () => {
    http.expectOne('/api/pendencias/p1').flush(null, { status: 403, statusText: 'Forbidden' });
    await atualizar();
    expect(limpo(tela.querySelector('.painel .corpo.estado h2'))).toBe('Acesso não autorizado');
    expect(fecharNoCabecalho()).not.toBeNull();
  });

  it('RN-2: o "×" fecha pela gaveta, que volta à tela de origem', async () => {
    await carregar();
    fecharNoCabecalho()!.click();
    expect(fechar).toHaveBeenCalled();
  });
});
