import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Relogio } from '../compartilhado/relogio';
import { PainelDaPendencia } from './painel-da-pendencia';
import { EntradaDoHistorico, Pendencia, SituacaoDaFonte, linhasDoHistorico } from './pendencia';

/** 06/10/2026, 06:40 em São Paulo, como na massa. */
const AGORA = new Date('2026-10-06T06:40:00-03:00');

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return AGORA;
  }
}

/** O prazo do seguro do 1003, aberto pela conferência das 04:30 (017b, CA-7). */
const SEGURO: Pendencia = {
  id: 'pz1',
  tipo: 'prazo',
  origem: 'regra',
  categoria: 'documento',
  nomeDaCategoria: 'Documento',
  alvo: { tipo: 'veiculo', id: 'v1003', rotulo: 'ônibus 1003', tipoDoVeiculo: 'onibus', prefixo: '1003', ativo: true },
  impedeRodar: false,
  observacao: null,
  responsavel: { papel: 'administrativo', pessoaId: null, pessoa: null, rotulo: 'Escritório' },
  prazo: null,
  status: 'aberta',
  avisadaPor: null,
  avisadaEm: '2026-10-06T07:30:00Z',
  versao: 0,
  podeAssumir: true,
  ocorrencia: null,
  os: null,
  encerramento: null,
  solucaoAplicada: false,
  fonte: { categoria: 'documento', id: 'd1', nome: 'Seguro APP/RC', titulo: 'Seguro APP/RC — ônibus 1003' },
};

const ABERTURA: EntradaDoHistorico = {
  ocorridoEm: '2026-10-06T07:30:00Z',
  autorNome: 'Sistema',
  tarefa: 'Conferência de prazos',
  operacao: 'criacao',
  alteracoes: [
    { campo: 'categoria', antes: null, depois: 'documento' },
    { campo: 'prazoAberto', antes: null, depois: 'seguro APP/RC vence em 15/10/2026' },
    { campo: 'responsavel', antes: null, depois: 'Escritório' },
    { campo: 'status', antes: null, depois: 'aberta' },
  ],
};

const SITUACAO: SituacaoDaFonte = {
  naJanela: true,
  severidade: 'critico',
  prazo: 'vence em 9 dias',
  data: '2026-10-15',
  complemento: null,
  detalhe: null,
};

const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Textos do prazo no histórico (017b, RN-19)', () => {
  it('a abertura pelo sistema e o encerramento', () => {
    expect(linhasDoHistorico(ABERTURA, 'veiculo', AGORA)).toEqual([
      'Prazo aberto pelo sistema: seguro APP/RC vence em 15/10/2026 · quem cuida: Escritório',
    ]);
    const encerramento: EntradaDoHistorico = {
      ...ABERTURA,
      operacao: 'alteracao',
      alteracoes: [
        { campo: 'status', antes: 'aberta', depois: 'resolvida' },
        { campo: 'encerramento', antes: null, depois: 'Documento renovado: nova validade 30/09/2027.' },
      ],
    };
    expect(linhasDoHistorico(encerramento, 'veiculo', AGORA)).toEqual([
      'Status: Aberta → Resolvida',
      'Encerramento: Documento renovado: nova validade 30/09/2027.',
    ]);
  });
});

describe('Painel da pendência de prazo (017b)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(pendencia: Pendencia = SEGURO) {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'pendencias/:id', component: PainelDaPendencia }]),
        { provide: Relogio, useClass: RelogioDaDemo },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(`/pendencias/${pendencia.id}`);
    tela = harness.routeNativeElement as HTMLElement;
    await atualizar();
    http.expectOne(`/api/pendencias/${pendencia.id}`).flush(pendencia);
    await atualizar();
    http
      .expectOne(`/api/pendencias/${pendencia.id}/historico`)
      .flush({ itens: [ABERTURA], pagina: 0, total: 1, temMais: false });
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  const botoes = () => Array.from(tela.querySelectorAll('button')).map((b) => limpo(b));

  afterEach(() => http.verify());

  it('CA-7: título da linha, selo "Prazo", aberto pelo sistema, situação em laranja, "Ver veículo" e só trocar e assumir', async () => {
    await abrir();
    http.expectOne('/api/pendencias/pz1/situacao').flush(SITUACAO);
    await atualizar();

    expect(limpo(tela.querySelector('h2'))).toBe('Seguro APP/RC — ônibus 1003');
    expect(limpo(tela.querySelector('.rotulo-da-gaveta'))).toBe('Prazo');
    expect(limpo(tela.querySelector('.selo-da-pendencia.aberta'))).toContain('Aberta');
    expect(limpo(tela.querySelector('.selo-da-pendencia.do-prazo'))).toContain('Prazo');
    expect(tela.textContent).not.toContain('Não roda');
    expect(limpo(tela.querySelector('.avisado'))).toBe('Aberto pelo sistema · 06/10/2026, 04:30');
    const situacao = tela.querySelector('.situacao-agora')!;
    expect(limpo(situacao)).toBe('vence em 9 dias · 15/10/2026');
    expect(situacao.classList).toContain('critico');
    const ver = Array.from(tela.querySelectorAll('a')).find((a) => limpo(a) === 'Ver veículo')!;
    expect(ver.getAttribute('href')).toBe('/onibus/v1003?aba=documentos');
    expect(limpo(tela.querySelector('.responsavel'))).toBe('Escritório');
    expect(limpo(tela.querySelector('.prazo'))).toBe('sem prazo');
    expect(botoes()).toEqual(expect.arrayContaining(['Trocar responsável', 'Assumir']));
    expect(botoes()).not.toContain('Ver solução sugerida');
    expect(botoes()).not.toContain('Dar como resolvido');
    expect(botoes()).not.toContain('Cancelar aviso');
    // 058: o histórico é uma linha do tempo; o texto fica ao lado do ponto.
    const entrada = tela.querySelector('.entrada .texto')!;
    expect(Array.from(entrada.children).map((c) => limpo(c))).toEqual([
      'Sistema · Conferência de prazos · 06/10/2026, 04:30',
      'Prazo aberto pelo sistema: seguro APP/RC vence em 15/10/2026 · quem cuida: Escritório',
    ]);
  });

  it('CA-4: a fonte já saiu da janela, "Em dia agora", e a preventiva leva à OS aberta', async () => {
    await abrir({
      ...SEGURO,
      categoria: 'preventiva',
      nomeDaCategoria: 'Preventiva',
      alvo: { ...SEGURO.alvo, id: 'v1015', rotulo: 'micro 1015', tipoDoVeiculo: 'micro', prefixo: '1015' },
      responsavel: { papel: 'manutencao', pessoaId: null, pessoa: null, rotulo: 'Oficina' },
      fonte: { categoria: 'preventiva', id: 'i1', nome: 'Revisão de freios', titulo: 'Revisão de freios — micro 1015' },
    });
    http.expectOne('/api/pendencias/pz1/situacao').flush({
      naJanela: false,
      severidade: null,
      prazo: 'Em dia agora. Este prazo será encerrado na próxima conferência.',
      data: null,
      complemento: null,
      detalhe: null,
    });
    await atualizar();
    expect(limpo(tela.querySelector('.situacao-agora'))).toBe(
      'Em dia agora. Este prazo será encerrado na próxima conferência.',
    );
    const plano = Array.from(tela.querySelectorAll('a')).find((a) => limpo(a) === 'Ver plano')!;
    expect(plano.getAttribute('href')).toBe('/onibus/v1015?aba=problemas');
  });

  it('CA-3: o prazo encerrado pelo sistema mostra o texto, sem botões', async () => {
    await abrir({
      ...SEGURO,
      status: 'resolvida',
      encerramento: {
        por: 'Sistema',
        em: '2026-10-07T07:30:00Z',
        texto: 'Documento renovado: nova validade 30/09/2027.',
      },
    });
    http.expectOne('/api/pendencias/pz1/situacao').flush({ ...SITUACAO, naJanela: false, severidade: null });
    await atualizar();
    expect(limpo(tela.querySelector('.encerramento'))).toBe(
      'Encerrado pelo sistema · 07/10/2026, 04:30: Documento renovado: nova validade 30/09/2027.',
    );
    expect(botoes()).not.toContain('Trocar responsável');
    expect(botoes()).not.toContain('Assumir');
  });

  it('CA-15: a fonte não carrega, "Situação indisponível agora." e os botões continuam', async () => {
    await abrir();
    http.expectOne('/api/pendencias/pz1/situacao').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(limpo(tela.querySelector('.situacao-indisponivel'))).toBe('Situação indisponível agora.');
    const assumir = Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => limpo(b) === 'Assumir',
    )!;
    expect(assumir.disabled).toBe(false);
    assumir.click();
    await atualizar();
    http
      .expectOne('/api/pendencias/pz1/assumir')
      .flush({
        ...SEGURO,
        status: 'em_andamento',
        versao: 1,
        podeAssumir: false,
        responsavel: { papel: 'diretor', pessoaId: 'u1', pessoa: 'Sr. Lessa', rotulo: 'Diretor · Sr. Lessa' },
      });
    await atualizar();
    http.expectOne('/api/pendencias/pz1/historico').flush({ itens: [ABERTURA], pagina: 0, total: 1, temMais: false });
    await atualizar();
    expect(limpo(tela.querySelector('.responsavel'))).toBe('Diretor · Sr. Lessa');
  });
});
