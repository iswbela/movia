import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { SITUACAO_VAZIA } from '../documentos/documento';
import { Sessao, SessaoService } from '../nucleo/sessao';
import { FichaDoMotorista } from './ficha-do-motorista';
import { EntradaDoHistorico, DadosDaFicha as Ficha, PaginaDoHistorico } from './motorista';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

const ID = '9607d0b6-0e22-5623-97a7-b44a42f3c448';

/** Rogério Campos como a API da ficha devolve (013a, "Dados de teste"). */
const ROGERIO: Ficha = {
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
  situacaoDocumental: SITUACAO_VAZIA,
  versao: 0,
};

const SEM_HISTORICO: PaginaDoHistorico = { itens: [], pagina: 0, total: 0, temMais: false };
const HISTORICO_URL = `/api/motoristas/${ID}/historico`;

function sessao(codigo: string): Sessao {
  return {
    usuario: { nome: 'Usuário' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

describe('Ficha do motorista (demandas 013a e 013b)', () => {
  let fixture: ComponentFixture<FichaDoMotorista>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let pedido: TestRequest;
  let router: Router;

  async function montar(
    perfil = 'diretor',
    resposta: Ficha | 404 | 'erro' | 'pendente' = ROGERIO,
    historico: PaginaDoHistorico | 'erro' = SEM_HISTORICO,
  ) {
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
    http.expectOne('/api/sessao').flush(sessao(perfil));
    fixture = TestBed.createComponent(FichaDoMotorista);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    if (perfil === 'manutencao') {
      await atualizar();
      return;
    }
    pedido = http.expectOne(`/api/motoristas/${ID}`);
    if (resposta === 404) {
      pedido.flush({ title: 'Motorista não encontrado.' }, { status: 404, statusText: 'Not Found' });
    } else if (resposta === 'erro') {
      pedido.error(new ProgressEvent('error'), { status: 0 });
    } else if (resposta !== 'pendente') {
      pedido.flush(resposta);
      responderHistorico(historico);
    }
    await atualizar();
  }

  function responderHistorico(historico: PaginaDoHistorico | 'erro', pagina = 0) {
    const req = http.expectOne((r) => r.url === HISTORICO_URL && r.params.get('pagina') === String(pagina));
    if (historico === 'erro') {
      req.error(new ProgressEvent('error'), { status: 0 });
    } else {
      req.flush(historico);
    }
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => tela.textContent!.replace(/\s+/g, ' ');
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent!.trim() === rotulo,
    )!;
  const porNome = (nome: string) => tela.querySelector<HTMLButtonElement>(`button[aria-label="${nome}"]`);
  const dado = (rotulo: string) =>
    Array.from(tela.querySelectorAll('.dados > div'))
      .find((d) => d.querySelector('dt')!.textContent!.trim() === rotulo)!
      .querySelector('dd')!
      .textContent!.replace(/\s+/g, ' ')
      .trim();

  /** A aba Documentos (011b) carrega junto; nos testes da 013 ela responde vazia. */
  afterEach(() => {
    http
      .match((r) => r.url.endsWith('/documentos'))
      .forEach((r) => r.flush({ linhas: [], situacao: SITUACAO_VAZIA }));
    http.verify();
  });

  it('CA-13: caminho, bloco principal, quadro neutro e dados com CPF e CNH mascarados', async () => {
    await montar();
    const caminho = Array.from(tela.querySelector('.caminho')!.children).map((e) => e.textContent!.trim());
    // 042 CA-6: a migalha sem "Cadastros".
    expect(caminho.join(' ')).toBe('Motoristas › Rogério Campos');
    expect(tela.querySelector('.caminho b')!.getAttribute('aria-current')).toBe('page');
    expect(tela.querySelector('.identidade .rotulo')!.textContent).toBe('Motorista');
    expect(tela.querySelector('h1')!.textContent).toBe('Rogério Campos');
    expect(tela.querySelector('.linha')!.textContent).toBe('CNH categoria D · admissão em 24/09/2012');
    expect(tela.querySelector('.quadro')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      // 011b: o quadro mostra o estado calculado pelos documentos (substitui o texto da 013a, RN-23).
      '✓Pode dirigir: documentos obrigatórios em dia.',
    );
    expect(Array.from(tela.querySelectorAll('.dados dt')).map((d) => d.textContent!.trim())).toEqual([
      'Nome',
      'CPF',
      'Telefone',
      'Número da CNH',
      'Categoria da CNH',
      'Admissão',
    ]);
    expect(dado('Nome')).toBe('Rogério Campos');
    expect(dado('CPF')).toBe('***.339.907-** Mostrar');
    expect(dado('Telefone')).toBe('(31) 90000-1009');
    expect(dado('Número da CNH')).toBe('*******4535 Mostrar');
    expect(dado('Categoria da CNH')).toBe('D');
    expect(dado('Admissão')).toBe('24/09/2012');
    // 011b: "Pode dirigir" passa a aparecer; "Não pode ser escalado" foi trocado por "Não pode dirigir" (P-1).
    for (const proibido of ['Não pode ser escalado', 'toxicológico vencido', 'férias', 'Editar']) {
      expect(texto()).not.toContain(proibido);
    }
    expect(tela.querySelector('[role=tablist]')).toBeNull();
  });

  it('RN-22: sem admissão, a linha não fala de admissão e o dado mostra "—"', async () => {
    await montar('diretor', { ...ROGERIO, admissao: null });
    expect(tela.querySelector('.linha')!.textContent).toBe('CNH categoria D');
    expect(dado('Admissão')).toBe('—');
  });

  it('CA-14: id inexistente mostra "Motorista não encontrado." com "Voltar para motoristas"', async () => {
    await montar('diretor', 404);
    expect(texto()).toContain('Motorista não encontrado.');
    botao('Voltar para motoristas').click();
    expect(router.navigate).toHaveBeenCalledWith(['/motoristas']);
  });

  it('CA-15: esqueleto enquanto carrega; erro com "Tentar de novo", que repete a carga', async () => {
    await montar('diretor', 'pendente');
    expect(tela.querySelector('[aria-busy="true"]')).not.toBeNull();
    pedido.error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(texto()).toContain(
      'Não foi possível carregar o motorista. Verifique sua conexão e tente de novo.',
    );
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne(`/api/motoristas/${ID}`).flush(ROGERIO);
    responderHistorico(SEM_HISTORICO);
    await atualizar();
    expect(tela.querySelector('h1')!.textContent).toBe('Rogério Campos');
  });

  it('CA-16: "Mostrar" pede o CPF ao servidor, "Ocultar" só esconde, e mostrar de novo é outra leitura', async () => {
    await montar('diretor');
    porNome('Mostrar CPF')!.click();
    await atualizar();
    const leitura = http.expectOne(`/api/motoristas/${ID}/mostrar/cpf`);
    expect(leitura.request.method).toBe('POST');
    leitura.flush({ valor: '00933990731' });
    await atualizar();
    expect(dado('CPF')).toBe('009.339.907-31 Ocultar');
    expect(porNome('Ocultar CPF')).not.toBeNull();

    porNome('Ocultar CPF')!.click();
    await atualizar();
    http.expectNone(`/api/motoristas/${ID}/mostrar/cpf`);
    expect(dado('CPF')).toBe('***.339.907-** Mostrar');

    porNome('Mostrar CPF')!.click();
    await atualizar();
    http.expectOne(`/api/motoristas/${ID}/mostrar/cpf`).flush({ valor: '00933990731' });
    await atualizar();
    expect(dado('CPF')).toBe('009.339.907-31 Ocultar');
  });

  it('QA 013b D-1: depois de recarregar (ex.: CPF trocado na edição), o valor mostrado volta à máscara', async () => {
    await montar('diretor');
    porNome('Mostrar CPF')!.click();
    await atualizar();
    http.expectOne(`/api/motoristas/${ID}/mostrar/cpf`).flush({ valor: '00933990731' });
    await atualizar();
    expect(dado('CPF')).toBe('009.339.907-31 Ocultar');

    fixture.componentInstance['carregar']();
    http.expectOne(`/api/motoristas/${ID}`).flush({ ...ROGERIO, cpfMascarado: '***.654.987-**', versao: 1 });
    responderHistorico(SEM_HISTORICO);
    await atualizar();
    expect(dado('CPF')).toBe('***.654.987-** Mostrar');
  });

  it('CA-17: administrativo mostra o número da CNH', async () => {
    await montar('administrativo');
    porNome('Mostrar número da CNH')!.click();
    await atualizar();
    http.expectOne(`/api/motoristas/${ID}/mostrar/cnh`).flush({ valor: '00000094535' });
    await atualizar();
    expect(dado('Número da CNH')).toBe('00000094535 Ocultar');
    expect(dado('CPF')).toBe('***.339.907-** Mostrar');
  });

  it('CA-18: tráfego vê os dados mascarados e o telefone, e também pode mostrar', async () => {
    await montar('trafego');
    expect(dado('CPF')).toBe('***.339.907-** Mostrar');
    expect(dado('Número da CNH')).toBe('*******4535 Mostrar');
    expect(dado('Telefone')).toBe('(31) 90000-1009');
    porNome('Mostrar CPF')!.click();
    await atualizar();
    http.expectOne(`/api/motoristas/${ID}/mostrar/cpf`).flush({ valor: '00933990731' });
    await atualizar();
    expect(dado('CPF')).toBe('009.339.907-31 Ocultar');
  });

  it('CA-19: se o "Mostrar" falha, o campo continua mascarado e aparece o aviso', async () => {
    await montar('administrador');
    porNome('Mostrar CPF')!.click();
    await atualizar();
    http
      .expectOne(`/api/motoristas/${ID}/mostrar/cpf`)
      .flush({ title: 'Erro' }, { status: 500, statusText: 'Server Error' });
    await atualizar();
    expect(dado('CPF')).toBe('***.339.907-** Mostrar');
    expect(texto()).toContain('Não foi possível mostrar agora. Tente de novo.');
  });

  it('CA-2: manutenção que chega por link direto vê "sem permissão" e a ficha não é pedida', async () => {
    await montar('manutencao');
    http.expectNone(`/api/motoristas/${ID}`);
    expect(texto()).toContain('Seu perfil não tem permissão para acessar esta área.');
  });

  it('RN-19: "Voltar" e o caminho voltam para a lista', async () => {
    await montar();
    botao('Voltar').click();
    expect(router.navigate).toHaveBeenCalledWith(['/motoristas']);
  });

  // ===== Demanda 013b =====

  const entrada = (parcial: Partial<EntradaDoHistorico>): EntradaDoHistorico => ({
    ocorridoEm: '2026-10-08T13:20:00Z',
    autorNome: 'Equipe Movia',
    operacao: 'alteracao',
    alteracoes: [],
    motivo: null,
    ...parcial,
  });
  const historicoNaTela = () =>
    Array.from(tela.querySelectorAll('.historico .entrada')).map((e) =>
      Array.from(e.querySelectorAll('.quem, .o-que')).map((x) => x.textContent!.trim()),
    );
  const LEANDRO: Ficha = {
    ...ROGERIO,
    nome: 'Leandro Fernandes',
    ativo: false,
    desativadoEm: '2026-10-08T13:20:00Z',
    motivoDesativacao: 'Saiu da empresa',
  };

  it('013b RN-5 e 011b RN-3: chip "Pode dirigir" no alto; desativado mostra o chip e o quadro cinza', async () => {
    await montar('diretor');
    expect(tela.querySelector('.topo .situacao')!.textContent).toBe('✓Pode dirigir');
    fixture.destroy();
    TestBed.resetTestingModule();
    await montar('diretor', LEANDRO);
    expect(tela.querySelector('.topo .situacao')!.textContent).toBe('–Desativado');
    expect(tela.querySelector('.quadro')!.classList).toContain('desativado');
    expect(tela.querySelector('.quadro')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      '–Desativado em 08/10/2026 — saiu da empresa. Não entra na escala; a ficha e o histórico continuam aqui.',
    );
  });

  it('013b RN-6/CA-16: o admin vê "Editar" e o "⋯" no ativo; no desativado, só "⋯" com "Reativar" e o "Mostrar" continua', async () => {
    await montar('administrador');
    expect(botao('Editar')).toBeDefined();
    porNome('Mais ações')!.click();
    await atualizar();
    const menu = () =>
      Array.from(document.querySelectorAll<HTMLButtonElement>('.cdk-overlay-container [cdkmenuitem]')).map((b) =>
        b.textContent!.trim(),
      );
    expect(menu()).toEqual(['Desativar']);
    fixture.destroy();
    TestBed.resetTestingModule();
    await montar('administrador', LEANDRO);
    expect(botao('Editar')).toBeUndefined();
    porNome('Mais ações')!.click();
    await atualizar();
    expect(menu()).toEqual(['Reativar']);
    expect(porNome('Mostrar CPF')).not.toBeNull();
  });

  it('013b CA-26: diretor, administrativo e tráfego não veem "Editar" nem o "⋯" da ficha', async () => {
    for (const perfil of ['diretor', 'administrativo', 'trafego']) {
      await montar(perfil);
      expect(botao('Editar')).toBeUndefined();
      expect(porNome('Mais ações')).toBeNull();
      expect(texto()).toContain('Histórico de alterações');
      fixture.destroy();
      TestBed.resetTestingModule();
    }
  });

  it('013b CA-12: textos das entradas, do mais recente para o mais antigo', async () => {
    await montar('diretor', ROGERIO, {
      itens: [
        entrada({
          alteracoes: [
            { campo: 'telefone', antes: '31900001025', depois: '31987651025', sensivel: false },
            { campo: 'cnhCategoria', antes: 'D', depois: 'E', sensivel: false },
            { campo: 'cpf', antes: null, depois: null, sensivel: true },
            { campo: 'admissao', antes: null, depois: '2026-10-01', sensivel: false },
          ],
        }),
        entrada({ operacao: 'reativacao' }),
        entrada({ operacao: 'desativacao', motivo: 'Saiu da empresa' }),
        entrada({ operacao: 'criacao' }),
      ],
      pagina: 0,
      total: 4,
      temMais: false,
    });
    expect(tela.querySelector('.historico h2')!.textContent).toBe('Histórico de alterações');
    expect(historicoNaTela()).toEqual([
      [
        'Equipe Movia · 08/10/2026, 10:20',
        'Telefone: (31) 90000-1025 → (31) 98765-1025',
        'Categoria da CNH: D → E',
        'CPF: valor alterado',
        'Admissão: — → 01/10/2026',
      ],
      ['Equipe Movia · 08/10/2026, 10:20', 'Reativou o cadastro'],
      ['Equipe Movia · 08/10/2026, 10:20', 'Desativou o cadastro (saiu da empresa)'],
      ['Equipe Movia · 08/10/2026, 10:20', 'Fez o cadastro'],
    ]);
    expect(texto()).not.toContain('Ver mais antigas');
  });

  it('013b CA-22: 10 por vez, com "Ver mais antigas" enquanto houver mais', async () => {
    const alteracoes = Array.from({ length: 10 }, (_, i) =>
      entrada({ alteracoes: [{ campo: 'nome', antes: `N${i + 1}`, depois: `N${i + 2}`, sensivel: false }] }),
    );
    await montar('diretor', ROGERIO, { itens: alteracoes, pagina: 0, total: 12, temMais: true });
    expect(historicoNaTela()).toHaveLength(10);
    botao('Ver mais antigas').click();
    await atualizar();
    responderHistorico(
      {
        itens: [entrada({ alteracoes: [{ campo: 'nome', antes: 'N0', depois: 'N1', sensivel: false }] }), entrada({ operacao: 'criacao' })],
        pagina: 1,
        total: 12,
        temMais: false,
      },
      1,
    );
    await atualizar();
    expect(historicoNaTela()).toHaveLength(12);
    expect(historicoNaTela()[11][1]).toBe('Fez o cadastro');
    expect(botao('Ver mais antigas')).toBeUndefined();
  });

  it('013b CA-23: sem nenhuma entrada, "Nenhuma alteração registrada desde o cadastro."', async () => {
    await montar('diretor');
    expect(tela.querySelector('.historico')!.textContent).toContain(
      'Nenhuma alteração registrada desde o cadastro.',
    );
  });

  it('013b CA-24: erro só no histórico não derruba a ficha, e "Tentar de novo" repete', async () => {
    await montar('diretor', ROGERIO, 'erro');
    expect(tela.querySelector('h1')!.textContent).toBe('Rogério Campos');
    expect(tela.querySelector('.historico')!.textContent).toContain('Não foi possível carregar o histórico.');
    botao('Tentar de novo').click();
    await atualizar();
    responderHistorico({ itens: [entrada({ operacao: 'criacao' })], pagina: 0, total: 1, temMais: false });
    await atualizar();
    expect(historicoNaTela()).toEqual([['Equipe Movia · 08/10/2026, 10:20', 'Fez o cadastro']]);
  });
});
