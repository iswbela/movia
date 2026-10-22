import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { sessao } from '../manutencao/os-de-teste';
import { SessaoService } from '../nucleo/sessao';
import { Configuracoes } from './configuracoes';
import { Configuracoes as Dados, PaginaDoHistorico } from './configuracoes-api';

const MASSA: Dados = {
  empresa: { codigo: 'IML', nome: 'Irmãos Lessa', telefone: null, logo: null, versao: 0 },
  prazos: { criticoDias: 15, atencaoDias: 30, versao: 0 },
  preventiva: { km: 1000, dias: 15, versao: 0 },
};

const SEM_HISTORICO: PaginaDoHistorico = { itens: [], temMais: false };

describe('Configurações (035)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let rolou: (id: string) => void;
  let rolados: string[];

  async function abrir(url = '/configuracoes', perfil = 'administrador') {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'configuracoes', component: Configuracoes }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    rolados = [];
    rolou = (id) => rolados.push(id);
    Element.prototype.scrollIntoView = function (this: Element) {
      rolou(this.id);
    } as typeof Element.prototype.scrollIntoView;
    harness = await RouterTestingHarness.create(url);
  }

  async function carregar(dados: Dados = MASSA, historico: PaginaDoHistorico = SEM_HISTORICO) {
    http.expectOne('/api/configuracoes').flush(dados);
    await atualizar();
    http.expectOne((r) => r.url === '/api/configuracoes/historico').flush(historico);
    await atualizar();
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  const tela = () => harness.routeNativeElement as HTMLElement;
  const secao = (id: string) => tela().querySelector<HTMLElement>(`#secao-${id}`)!;
  const campos = (id: string) => Array.from(secao(id).querySelectorAll<HTMLInputElement>('input[type="text"], input[type="tel"]'));
  const botao = (raiz: HTMLElement, texto: string) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.trim() === texto)!;
  const erros = (id: string) => Array.from(secao(id).querySelectorAll('.erro-do-campo')).map((e) => e.textContent!.trim());

  async function digitar(campo: HTMLInputElement, valor: string) {
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-1: abre com os prazos e a preventiva da massa; os dados da empresa não estão mais aqui (046)', async () => {
    await abrir();
    await carregar();

    expect(tela().querySelector('h1')!.textContent).toBe('Configurações');
    expect(tela().querySelector('.subtitulo')!.textContent).toContain('Irmãos Lessa');
    expect(secao('empresa')).toBeNull();
    expect(tela().textContent).not.toContain('Dados da empresa');
    expect(campos('prazos').map((c) => c.value)).toEqual(['15', '30']);
    expect(secao('prazos').textContent).toContain('Crítico a partir de');
    expect(secao('prazos').textContent).toContain('Atenção a partir de');
    expect(campos('preventiva').map((c) => c.value)).toEqual(['1.000', '15']);
    expect(secao('preventiva').textContent).toContain('Próxima quando faltarem até');
    expect(tela().textContent).toContain('Nenhuma alteração registrada.');
    // Sem mudança, os "Salvar" ficam desabilitados.
    for (const s of ['prazos', 'preventiva']) {
      expect(botao(secao(s), 'Salvar').disabled).toBe(true);
    }
  });

  it('CA-1: ?secao=prazos rola até "Prazos dos documentos"', async () => {
    await abrir('/configuracoes?secao=prazos');
    await carregar();
    expect(rolados).toContain('secao-prazos');
  });

  it('CA-5: a explicação das faixas acompanha o que é digitado; os prazos inválidos são recusados', async () => {
    await abrir();
    await carregar();
    const [critico, atencao] = campos('prazos');
    const faixas = () => Array.from(secao('prazos').querySelectorAll('.faixa')).map((f) => f.textContent!.trim());
    expect(faixas()).toEqual([
      'Vencido — depois da validade.',
      'Crítico — vence em até 15 dias.',
      'Atenção — vence em até 30 dias.',
      'Planejamento — mais de 30 dias ou sem data.',
    ]);
    await digitar(critico, '7');
    await digitar(atencao, '20');
    expect(faixas()[1]).toBe('Crítico — vence em até 7 dias.');
    expect(faixas()[3]).toBe('Planejamento — mais de 20 dias ou sem data.');

    await digitar(critico, '30');
    botao(secao('prazos'), 'Salvar').click();
    await atualizar();
    expect(erros('prazos')).toEqual(['O prazo crítico precisa ser menor que o de atenção.']);
    await digitar(critico, '7');
    await digitar(atencao, '400');
    botao(secao('prazos'), 'Salvar').click();
    await atualizar();
    expect(erros('prazos')).toEqual(['Use um número de 0 a 365 dias.']);
    http.expectNone('/api/configuracoes/prazos');

    await digitar(atencao, '20');
    botao(secao('prazos'), 'Salvar').click();
    await atualizar();
    const req = http.expectOne('/api/configuracoes/prazos');
    expect(req.request.body).toEqual({ criticoDias: 7, atencaoDias: 20, versao: 0 });
    req.flush({ ...MASSA, prazos: { criticoDias: 7, atencaoDias: 20, versao: 1 } });
    await atualizar();
    http.expectOne((r) => r.url === '/api/configuracoes/historico').flush(SEM_HISTORICO);
  });

  it('CA-6: a regra da preventiva acompanha o que é digitado; 50 km e 0 dias são recusados', async () => {
    await abrir();
    await carregar();
    const [km, dias] = campos('preventiva');
    expect(secao('preventiva').textContent).toContain('Próxima — faltam até 1.000 km ou 15 dias.');
    await digitar(km, '400');
    expect(secao('preventiva').textContent).toContain('Próxima — faltam até 400 km ou 15 dias.');
    await digitar(km, '50');
    await digitar(dias, '0');
    botao(secao('preventiva'), 'Salvar').click();
    await atualizar();
    expect(erros('preventiva')).toEqual(['Use de 100 a 20.000 km.', 'Use de 1 a 90 dias.']);
    http.expectNone('/api/configuracoes/preventiva');
  });

  it('CA-7: os outros perfis veem "Acesso não autorizado" e a tela não chama a API', async () => {
    for (const perfil of ['diretor', 'administrativo', 'trafego', 'manutencao']) {
      TestBed.resetTestingModule();
      await abrir('/configuracoes', perfil);
      await atualizar();
      expect(tela().textContent).toContain('Acesso não autorizado');
      http.expectNone('/api/configuracoes');
    }
  });

  it('CA-9: o 409 de outra pessoa aparece na seção e os valores digitados continuam', async () => {
    await abrir();
    await carregar();
    const [critico, atencao] = campos('prazos');
    await digitar(critico, '10');
    await digitar(atencao, '40');
    botao(secao('prazos'), 'Salvar').click();
    await atualizar();
    http
      .expectOne('/api/configuracoes/prazos')
      .flush(
        { title: 'Estas configurações foram alteradas por outra pessoa. Atualize e tente de novo.' },
        { status: 409, statusText: 'Conflict' },
      );
    await atualizar();
    expect(secao('prazos').querySelector('.falha')!.textContent).toBe(
      'Estas configurações foram alteradas por outra pessoa. Atualize e tente de novo.',
    );
    expect(campos('prazos').map((c) => c.value)).toEqual(['10', '40']);
  });

  it('CA-10: esqueleto ao carregar, erro com "Tentar de novo", falha ao salvar mantém os valores', async () => {
    await abrir();
    await atualizar();
    expect(tela().querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(tela().querySelectorAll('.secao.esqueleto').length).toBe(2);

    http.expectOne('/api/configuracoes').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(tela().textContent).toContain('Não foi possível carregar as configurações.');
    botao(tela(), 'Tentar de novo').click();
    await carregar();
    expect(secao('prazos')).not.toBeNull();

    const [km] = campos('preventiva');
    await digitar(km, '500');
    botao(secao('preventiva'), 'Salvar').click();
    await atualizar();
    http.expectOne('/api/configuracoes/preventiva').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(secao('preventiva').querySelector('.falha')!.textContent).toBe(
      'Não foi possível salvar. Verifique sua conexão e tente de novo.',
    );
    expect(campos('preventiva')[0].value).toBe('500');
  });

  it('CA-10: as duas seções e o histórico ficam na ordem (046: lado a lado, com o histórico embaixo)', async () => {
    await abrir();
    await carregar();
    const titulos = Array.from(tela().querySelectorAll('.secoes > section h2')).map((h) => h.textContent);
    expect(titulos).toEqual([
      'Prazos dos documentos',
      'Manutenção preventiva',
      'Histórico de alterações',
    ]);
  });
});
