import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { SITUACAO_VAZIA } from '../documentos/documento';
import { SessaoService } from '../nucleo/sessao';
import { FichaDoOnibus } from './ficha-do-onibus';
import { FROTA_DE_TESTE } from './frota-de-teste';
import { EntradaDoHistorico, Onibus } from './onibus';
import { responderProblemas } from './problemas-de-teste';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-07T14:32:00-03:00');
  }
}

const O1009: Onibus = { ...FROTA_DE_TESTE[8], versao: 0 };
const O1007: Onibus = { ...FROTA_DE_TESTE[6], versao: 0 };

function entradas(n: number): EntradaDoHistorico[] {
  return Array.from({ length: n }, (_, i) => ({
    ocorridoEm: '2026-10-07T17:32:00Z',
    autorNome: 'Marcela Bastos',
    autorAdminDoSistema: false,
    operacao: 'alteracao',
    alteracoes: [{ campo: 'kmAtual', antes: String(778_310 + i), depois: String(778_311 + i), sensivel: false }],
    motivo: null,
  }));
}

describe('Ficha do ônibus (demanda 006)', () => {
  let fixture: ComponentFixture<FichaDoOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let pedidoDaFicha: TestRequest;

  async function montar(perfil: string, id = O1009.id) {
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
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: perfil, rotulo: perfil, acessaGestao: true }, ...acessoDeTeste(perfil),
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(FichaDoOnibus);
    fixture.componentRef.setInput('id', id);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    pedidoDaFicha = http.expectOne(`/api/onibus/${id}`);
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function responderHistorico(itens: EntradaDoHistorico[], temMais = false, pagina = 0) {
    http
      .expectOne((r) => r.url === `/api/onibus/${O1009.id}/historico` && r.params.get('pagina') === String(pagina))
      .flush({ itens, pagina, total: itens.length, temMais });
  }

  const texto = () => (tela.textContent ?? '').replace(/\s+/g, ' ');

  /** A aba Documentos (011a) carrega junto; nos testes da 006 ela responde vazia. */
  afterEach(() => {
    http
      .match((r) => r.url.endsWith('/documentos'))
      .forEach((r) => r.flush({ linhas: [], situacao: SITUACAO_VAZIA }));
    responderProblemas(http);
    http.verify();
  });

  it('CA-5: caminho, identidade, linha de resumo, quadro e dados do 1009', async () => {
    await montar('diretor');
    pedidoDaFicha.flush(O1009);
    await atualizar();
    responderHistorico([]);
    await atualizar();

    // 042 (RN-6): a migalha sem "Cadastros".
    expect(texto().replace(/\s/g, '')).toContain('Ônibus›1009');
    expect(texto()).not.toContain('Cadastros');
    expect(texto()).toContain('Ônibus · Mercedes-Benz OF-1721 / Caio Apache Vip');
    expect(tela.querySelector('h1')!.textContent).toBe('1009');
    expect(tela.querySelector('.placa')!.textContent).toBe('HDP0R23');
    expect(texto()).toContain('2017 (9 anos) · 46 lugares · 778.310 km');
    // 037b, RN-5: o quadro diz se o ônibus está pronto; os textos "Na frota, …" deixaram de existir.
    expect(texto()).toContain('Pronto para rodar');
    expect(texto()).not.toContain('Na frota');
    const dados = Object.fromEntries(
      Array.from(tela.querySelectorAll('.dados > div')).map((d) => [d.querySelector('dt')!.textContent, d.querySelector('dd')!.textContent]),
    );
    expect(dados).toMatchObject({ 'Ar-condicionado': 'Com', Acessibilidade: 'Sem elevador', 'Km atual': '778.310 km' });
  });

  it('CA-5: o 1007 tem elevador', async () => {
    await montar('diretor', O1007.id);
    pedidoDaFicha.flush(O1007);
    await atualizar();
    http.expectOne((r) => r.url === `/api/onibus/${O1007.id}/historico`).flush({ itens: [], pagina: 0, total: 0, temMais: false });
    await atualizar();
    expect(texto()).toContain('Com elevador');
  });

  it('CA-6: id que não existe mostra "Ônibus não encontrado."', async () => {
    await montar('diretor');
    pedidoDaFicha.flush({ title: 'Ônibus não encontrado.' }, { status: 404, statusText: 'Not Found' });
    await atualizar();
    expect(texto()).toContain('Ônibus não encontrado.');
    expect(texto()).toContain('Voltar para a frota');
  });

  it('CA-7: esqueleto enquanto carrega e erro com "Tentar de novo"', async () => {
    await montar('diretor');
    await atualizar();
    expect(tela.querySelector('[aria-busy=true]')).not.toBeNull();
    pedidoDaFicha.error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(texto()).toContain('Não foi possível carregar o ônibus. Verifique sua conexão e tente de novo.');
    Array.from(tela.querySelectorAll('button')).find((b) => b.textContent!.includes('Tentar de novo'))!.click();
    http.expectOne(`/api/onibus/${O1009.id}`).flush(O1009);
    await atualizar();
    responderHistorico([]);
    await atualizar();
    expect(tela.querySelector('h1')!.textContent).toBe('1009');
  });

  it('CA-21 (quadro): o desativado mostra data e motivo', async () => {
    await montar('diretor');
    pedidoDaFicha.flush({ ...O1009, ativo: false, desativadoEm: '2026-10-07T17:32:00Z', motivoDesativacao: 'vendido' });
    await atualizar();
    responderHistorico([]);
    await atualizar();
    expect(texto()).toContain('Desativado em 07/10/2026 — vendido. Saiu da escala; a ficha e o histórico continuam aqui.');
  });

  it('CA-25: histórico de 10 em 10, do mais novo, com "Ver mais antigas"', async () => {
    await montar('diretor');
    pedidoDaFicha.flush(O1009);
    await atualizar();
    responderHistorico(entradas(10), true);
    await atualizar();
    expect(tela.querySelectorAll('.historico .entrada').length).toBe(10);
    expect(tela.querySelector('.historico .quem')!.textContent).toBe('Marcela Bastos · 07/10/2026, 14:32');
    expect(tela.querySelector('.historico .o-que')!.textContent).toBe('Km atual: 778.310 → 778.311');

    Array.from(tela.querySelectorAll('button')).find((b) => b.textContent!.includes('Ver mais antigas'))!.click();
    await atualizar();
    responderHistorico(
      [
        {
          ocorridoEm: '2026-10-07T17:00:00Z',
          autorNome: 'Marcela Bastos',
          autorAdminDoSistema: false,
          operacao: 'criacao',
          alteracoes: [],
          motivo: null,
        },
      ],
      false,
      1,
    );
    await atualizar();
    const linhas = Array.from(tela.querySelectorAll('.historico .o-que')).map((b) => b.textContent);
    expect(linhas).toHaveLength(11);
    expect(linhas.at(-1)).toBe('Cadastrou o ônibus');
    expect(texto()).not.toContain('Ver mais antigas');
  });

  it('CA-26: histórico vazio', async () => {
    await montar('diretor');
    pedidoDaFicha.flush(O1009);
    await atualizar();
    responderHistorico([]);
    await atualizar();
    expect(texto()).toContain('Nenhuma alteração registrada desde o cadastro.');
  });

  it('CA-27: erro só no histórico não derruba a ficha', async () => {
    await montar('diretor');
    pedidoDaFicha.flush(O1009);
    await atualizar();
    http.expectOne((r) => r.url.endsWith('/historico')).flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(tela.querySelector('h1')!.textContent).toBe('1009');
    expect(texto()).toContain('Não foi possível carregar o histórico.');
  });

  it('CA-29: quem só consulta não vê "Editar" nem o "⋯"', async () => {
    await montar('trafego');
    pedidoDaFicha.flush(O1009);
    await atualizar();
    responderHistorico([]);
    await atualizar();
    expect(texto()).not.toContain('Editar');
    expect(tela.querySelector('.mais')).toBeNull();
  });

  it('RN-10 e RN-27: o admin vê "Editar" no ativo; no desativado, só o "⋯" com "Reativar"', async () => {
    await montar('administrador');
    pedidoDaFicha.flush({ ...O1009, ativo: false, desativadoEm: '2026-10-07T17:32:00Z', motivoDesativacao: 'sucata' });
    await atualizar();
    responderHistorico([]);
    await atualizar();
    expect(tela.querySelector('.editar')).toBeNull();
    tela.querySelector<HTMLButtonElement>('.mais')!.click();
    await atualizar();
    expect(document.querySelector('.cdk-overlay-container .menu')!.textContent).toContain('Reativar');
  });

  it('007 CA-13 e P-2: a entrada do admin do sistema mostra só o nome, como as demais', async () => {
    await montar('diretor');
    pedidoDaFicha.flush(O1009);
    await atualizar();
    const [marcela, equipe] = entradas(2);
    responderHistorico([marcela, { ...equipe, autorNome: 'Equipe Movia', autorAdminDoSistema: true }]);
    await atualizar();
    const quem = Array.from(tela.querySelectorAll('.historico .quem')).map((q) => q.textContent);
    expect(quem).toEqual(['Marcela Bastos · 07/10/2026, 14:32', 'Equipe Movia · 07/10/2026, 14:32']);
  });
});
