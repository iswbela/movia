import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AvisosService } from '../compartilhado/avisos';
import { sessao } from '../manutencao/os-de-teste';
import { SessaoService } from '../nucleo/sessao';
import { Configuracoes } from './configuracoes';
import { Configuracoes as Dados, PaginaDoHistorico, secaoDaEntrada } from './configuracoes-api';
import { sairDasConfiguracoes } from './sair-das-configuracoes';

@Component({ template: '<h1>Ônibus</h1>' })
class OnibusFalso {}

const MASSA: Dados = {
  empresa: { codigo: 'IML', nome: 'Irmãos Lessa', telefone: null, logo: null, versao: 0 },
  prazos: { criticoDias: 15, atencaoDias: 30, versao: 0 },
  preventiva: { km: 1000, dias: 15, versao: 0 },
  jornada: {
    jornadaDiaria: 480,
    jornadaSemanal: 2640,
    extraUtil: 50,
    extraDomingo: 100,
    noturnoInicio: 1320,
    noturnoFim: 300,
    horaNoturna: 3150,
    adicionalNoturno: 20,
    direcaoContinua: 240,
    pausaDaDirecao: 30,
    intervaloMinimo: 60,
    jornadaComIntervalo: 360,
    extraMaxima: 120,
    versao: 0,
  },
};

const SEM_HISTORICO: PaginaDoHistorico = { itens: [], temMais: false };

describe('Configurações (035; redesenho da 056)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let router: Router;

  async function abrir(url = '/configuracoes', perfil = 'administrador') {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: 'configuracoes',
            component: Configuracoes,
            canDeactivate: [sairDasConfiguracoes],
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
          },
          { path: 'onibus', component: OnibusFalso },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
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

  /** Vai a outra seção pela lista (056 RN-3), como um clique no link. */
  async function irPara(rotulo: string) {
    item(rotulo).click();
    await atualizar();
    await harness.fixture.whenStable();
    await atualizar();
  }

  const tela = () => harness.routeNativeElement as HTMLElement;
  const secao = (id: string) => tela().querySelector<HTMLElement>(`#secao-${id}`)!;
  const campos = (id: string) => Array.from(secao(id).querySelectorAll<HTMLInputElement>('input[type="text"]'));
  const botao = (raiz: HTMLElement | Document, texto: string) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.trim() === texto)!;
  const erros = (id: string) => Array.from(secao(id).querySelectorAll('.erro-do-campo')).map((e) => e.textContent!.trim());
  const itens = () => Array.from(tela().querySelectorAll<HTMLAnchorElement>('.lista-de-secoes .item-secao'));
  const item = (rotulo: string) => itens().find((a) => a.textContent!.includes(rotulo))!;
  const secoesNaTela = () => Array.from(tela().querySelectorAll('section.secao h2')).map((h) => h.textContent!.trim());
  const estadoDoPe = (id: string) => secao(id).querySelector('.estado-da-gravacao')!.textContent!.trim();
  const dialogo = () => document.querySelector<HTMLElement>('mv-confirmar-descarte');

  async function digitar(campo: HTMLInputElement, valor: string) {
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  /** Com a pergunta aberta, a navegação fica pendente: aqui só passa o tempo, sem esperar a tela estabilizar. */
  async function semEsperar() {
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r));
      harness.detectChanges();
    }
  }

  /** Clica no item da lista quando a navegação vai parar na pergunta. */
  async function pedirPara(rotulo: string) {
    item(rotulo).click();
    await semEsperar();
  }

  /** Responde ao diálogo de descarte e deixa a navegação terminar. */
  async function responder(texto: 'Continuar editando' | 'Descartar') {
    botao(dialogo()!, texto).click();
    await atualizar();
    await harness.fixture.whenStable();
    await atualizar();
  }

  afterEach(() => {
    http.verify();
    document.querySelector('.cdk-overlay-container')?.replaceChildren();
  });

  it('035 CA-1 (056 CA-2): abre com Prazos; a preventiva da massa na seção dela; os dados da empresa não estão aqui (046)', async () => {
    await abrir();
    await carregar();

    expect(tela().querySelector('h1')!.textContent).toBe('Configurações');
    expect(tela().querySelector('.subtitulo')!.textContent).toContain('Irmãos Lessa');
    expect(secao('empresa')).toBeNull();
    expect(tela().textContent).not.toContain('Dados da empresa');
    expect(campos('prazos').map((c) => c.value)).toEqual(['15', '30']);
    expect(secao('prazos').textContent).toContain('Crítico a partir de');
    expect(secao('prazos').textContent).toContain('Atenção a partir de');
    expect(botao(secao('prazos'), 'Salvar').disabled).toBe(true);

    await irPara('Manutenção preventiva');
    expect(campos('preventiva').map((c) => c.value)).toEqual(['1.000', '15']);
    expect(secao('preventiva').textContent).toContain('Próxima quando faltarem até');
    expect(botao(secao('preventiva'), 'Salvar').disabled).toBe(true);

    await irPara('Histórico de alterações');
    expect(tela().textContent).toContain('Nenhuma alteração registrada.');
  });

  it('056 CA-2/RN-3: a lista das 4 seções, cada uma com a frase; só a escolhida aparece e vai para o endereço', async () => {
    await abrir();
    await carregar();
    expect(itens().map((a) => a.querySelector('.titulo-do-item')!.textContent!.trim())).toEqual([
      'Prazos dos documentos',
      'Manutenção preventiva',
      'Jornada dos motoristas',
      'Histórico de alterações',
    ]);
    expect(itens().every((a) => a.querySelector('.frase-do-item')!.textContent!.trim().length > 0)).toBe(true);
    expect(item('Prazos dos documentos').getAttribute('aria-current')).toBe('page');
    expect(secoesNaTela()).toEqual(['Prazos dos documentos']);

    expect(item('Jornada dos motoristas').getAttribute('href')).toBe('/configuracoes?secao=jornada');
    await irPara('Jornada dos motoristas');
    expect(router.url).toBe('/configuracoes?secao=jornada');
    expect(secoesNaTela()).toEqual(['Jornada dos motoristas']);
    expect(item('Jornada dos motoristas').getAttribute('aria-current')).toBe('page');
    expect(item('Prazos dos documentos').getAttribute('aria-current')).toBeNull();
  });

  it('056 CA-2: /configuracoes?secao=preventiva abre direto a Preventiva', async () => {
    await abrir('/configuracoes?secao=preventiva');
    await carregar();
    expect(secoesNaTela()).toEqual(['Manutenção preventiva']);
  });

  it('056 RN-4: cada seção tem a explicação; a Jornada fica em grupos com subtítulo, sem mudar nenhum campo', async () => {
    await abrir('/configuracoes?secao=jornada');
    await carregar();
    expect(secao('jornada').querySelector('.explicacao')!.textContent).toContain('Usadas no Ponto');
    expect(Array.from(secao('jornada').querySelectorAll('legend')).map((l) => l.textContent!.trim())).toEqual([
      'Limites da jornada',
      'Horas extras',
      'Horário noturno',
      'Limites que viram infração',
    ]);
    // Cada campo tem o rótulo ligado ao campo e a ajuda curta.
    for (const c of campos('jornada')) {
      expect(tela().querySelector(`label[for="${c.id}"]`)).not.toBeNull();
      expect(tela().querySelector(`#${c.getAttribute('aria-describedby')}`)!.textContent!.trim().length).toBeGreaterThan(0);
    }
  });

  it('047a (RN-5): a jornada dos motoristas abre com os padrões, recusa valor inválido e salva só o que mudou', async () => {
    await abrir('/configuracoes?secao=jornada');
    await carregar();
    expect(secao('jornada').querySelector('h2')!.textContent).toBe('Jornada dos motoristas');
    const c = campos('jornada');
    // 047c: depois das oito regras, os cinco limites das infrações.
    expect(c.map((x) => x.value)).toEqual([
      '08:00',
      '44:00',
      '50',
      '100',
      '22:00',
      '05:00',
      '52:30',
      '20',
      '04:00',
      '00:30',
      '01:00',
      '06:00',
      '02:00',
    ]);
    expect(botao(secao('jornada'), 'Salvar').disabled).toBe(true);

    await digitar(c[0], '13:00');
    await digitar(c[5], '22:00');
    botao(secao('jornada'), 'Salvar').click();
    await atualizar();
    expect(erros('jornada')).toEqual(['Use de 01:00 a 12:00.', 'O início e o fim do noturno precisam ser diferentes.']);

    await digitar(c[0], '07:20');
    await digitar(c[5], '05:00');
    await digitar(c[2], '60');
    botao(secao('jornada'), 'Salvar').click();
    const pedido = http.expectOne('/api/configuracoes/jornada');
    expect(pedido.request.method).toBe('PUT');
    expect(pedido.request.body).toEqual({
      jornadaDiaria: 440,
      jornadaSemanal: 2640,
      extraUtil: 60,
      extraDomingo: 100,
      noturnoInicio: 1320,
      noturnoFim: 300,
      horaNoturna: 3150,
      adicionalNoturno: 20,
      direcaoContinua: 240,
      pausaDaDirecao: 30,
      intervaloMinimo: 60,
      jornadaComIntervalo: 360,
      extraMaxima: 120,
      versao: 0,
    });
    pedido.flush({ ...MASSA, jornada: { ...MASSA.jornada, jornadaDiaria: 440, extraUtil: 60, versao: 1 } });
    await atualizar();
    http.expectOne((r) => r.url === '/api/configuracoes/historico').flush(SEM_HISTORICO);
    await atualizar();
    expect(campos('jornada')[0].value).toBe('07:20');
    expect(botao(secao('jornada'), 'Salvar').disabled).toBe(true);
  });

  it('047c: os limites das infrações, na mesma seção, validam e vão no mesmo pedido', async () => {
    await abrir('/configuracoes?secao=jornada');
    await carregar();
    expect(secao('jornada').textContent).toContain('Limites que viram infração no Ponto.');
    const c = campos('jornada');
    await digitar(c[8], '00:30');
    await digitar(c[9], '00:00');
    await digitar(c[12], '13:00');
    botao(secao('jornada'), 'Salvar').click();
    await atualizar();
    expect(erros('jornada')).toEqual(['Use de 01:00 a 12:00.', 'Use de 00:05 a 04:00.', 'Use de 00:00 a 12:00.']);

    await digitar(c[8], '03:30');
    await digitar(c[9], '00:30');
    await digitar(c[12], '01:30');
    botao(secao('jornada'), 'Salvar').click();
    const pedido = http.expectOne('/api/configuracoes/jornada');
    expect(pedido.request.body).toMatchObject({ direcaoContinua: 210, pausaDaDirecao: 30, extraMaxima: 90, versao: 0 });
    pedido.flush({ ...MASSA, jornada: { ...MASSA.jornada, direcaoContinua: 210, extraMaxima: 90, versao: 1 } });
    await atualizar();
    http.expectOne((r) => r.url === '/api/configuracoes/historico').flush(SEM_HISTORICO);
    await atualizar();
    expect(campos('jornada')[8].value).toBe('03:30');
  });

  it('035 CA-1: ?secao=prazos abre os Prazos', async () => {
    await abrir('/configuracoes?secao=prazos');
    await carregar();
    expect(secoesNaTela()).toEqual(['Prazos dos documentos']);
  });

  it('035 CA-5 (056 CA-5): a explicação das faixas acompanha o que é digitado; os prazos inválidos são recusados', async () => {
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
    // O erro fica sob o campo, no lugar da ajuda, e o campo fica marcado.
    expect(critico.getAttribute('aria-invalid')).toBe('true');
    expect(tela().querySelector('#ajuda-critico')!.classList).toContain('erro-do-campo');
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

  it('035 CA-6: a regra da preventiva acompanha o que é digitado; 50 km e 0 dias são recusados', async () => {
    await abrir('/configuracoes?secao=preventiva');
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

  it('035 CA-7 (056 CA-8): os outros perfis veem "Acesso não autorizado" e a tela não chama a API', async () => {
    for (const perfil of ['diretor', 'administrativo', 'trafego', 'manutencao']) {
      TestBed.resetTestingModule();
      await abrir('/configuracoes', perfil);
      await atualizar();
      expect(tela().textContent).toContain('Acesso não autorizado');
      http.expectNone('/api/configuracoes');
    }
  });

  it('056 CA-8: a API respondendo 403 mostra "Acesso não autorizado"', async () => {
    await abrir();
    http.expectOne('/api/configuracoes').flush({}, { status: 403, statusText: 'Forbidden' });
    await atualizar();
    expect(tela().textContent).toContain('Acesso não autorizado');
  });

  it('035 CA-9 (056 CA-5/RN-5): o 409 de outra pessoa aparece com "Recarregar", e os valores digitados continuam', async () => {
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
    expect(secao('prazos').querySelector('.falha span')!.textContent).toBe(
      'Estas configurações foram alteradas por outra pessoa. Atualize e tente de novo.',
    );
    expect(campos('prazos').map((c) => c.value)).toEqual(['10', '40']);

    // "Recarregar" lê de novo as configurações.
    botao(secao('prazos'), 'Recarregar').click();
    await atualizar();
    await carregar({ ...MASSA, prazos: { criticoDias: 12, atencaoDias: 30, versao: 1 } });
    expect(campos('prazos').map((c) => c.value)).toEqual(['12', '30']);
  });

  it('035 CA-10 (056 RN-9): esqueleto da lista e da seção ao carregar, erro com "Tentar de novo", falha ao salvar mantém os valores', async () => {
    await abrir('/configuracoes?secao=preventiva');
    await atualizar();
    expect(tela().querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(tela().querySelectorAll('.lista-de-secoes.esqueleto').length).toBe(1);
    expect(tela().querySelectorAll('.secao.esqueleto').length).toBe(1);

    http.expectOne('/api/configuracoes').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(tela().textContent).toContain('Não foi possível carregar as configurações.');
    botao(tela(), 'Tentar de novo').click();
    await carregar();
    expect(secao('preventiva')).not.toBeNull();

    const [km] = campos('preventiva');
    await digitar(km, '500');
    botao(secao('preventiva'), 'Salvar').click();
    await atualizar();
    http.expectOne('/api/configuracoes/preventiva').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(secao('preventiva').querySelector('.falha span')!.textContent).toBe(
      'Não foi possível salvar. Verifique sua conexão e tente de novo.',
    );
    expect(botao(secao('preventiva'), 'Recarregar')).toBeUndefined();
    expect(campos('preventiva')[0].value).toBe('500');
  });

  it('056 CA-3/RN-5: com mudança, "Alterações não salvas" e os botões habilitados; ao salvar, "Salvando…", o aviso e tudo volta', async () => {
    await abrir();
    await carregar();
    const avisos = TestBed.inject(AvisosService);
    expect(estadoDoPe('prazos')).toBe('Nenhuma alteração');
    expect(botao(secao('prazos'), 'Descartar').disabled).toBe(true);
    expect(botao(secao('prazos'), 'Salvar').disabled).toBe(true);

    await digitar(campos('prazos')[0], '10');
    expect(estadoDoPe('prazos')).toBe('Alterações não salvas');
    expect(botao(secao('prazos'), 'Descartar').disabled).toBe(false);
    expect(botao(secao('prazos'), 'Salvar').disabled).toBe(false);
    // O ponto de "não salva" na lista.
    expect(item('Prazos dos documentos').textContent).toContain('(alterações não salvas)');

    botao(secao('prazos'), 'Salvar').click();
    await atualizar();
    expect(botao(secao('prazos'), 'Salvando…').disabled).toBe(true);
    expect(estadoDoPe('prazos')).toBe('Salvando…');
    http.expectOne('/api/configuracoes/prazos').flush({ ...MASSA, prazos: { criticoDias: 10, atencaoDias: 30, versao: 1 } });
    await atualizar();
    http.expectOne((r) => r.url === '/api/configuracoes/historico').flush(SEM_HISTORICO);
    await atualizar();
    expect(avisos.atual()!.texto).toBe('Prazos dos documentos salva.');
    expect(estadoDoPe('prazos')).toBe('Nenhuma alteração');
    expect(botao(secao('prazos'), 'Salvar').disabled).toBe(true);
    expect(botao(secao('prazos'), 'Descartar').disabled).toBe(true);
    expect(campos('prazos')[0].value).toBe('10');
  });

  it('056 CA-4/RN-5: "Descartar" volta aos valores salvos', async () => {
    await abrir();
    await carregar();
    await digitar(campos('prazos')[0], '10');
    botao(secao('prazos'), 'Descartar').click();
    await atualizar();
    expect(campos('prazos')[0].value).toBe('15');
    expect(estadoDoPe('prazos')).toBe('Nenhuma alteração');
  });

  it('056 CA-4/RN-6: trocar de seção com mudança pergunta; "Continuar editando" fica com o valor; "Descartar" troca', async () => {
    await abrir();
    await carregar();
    await digitar(campos('prazos')[0], '10');

    await pedirPara('Manutenção preventiva');
    expect(dialogo()!.textContent).toContain('Descartar as alterações de Prazos dos documentos?');
    await responder('Continuar editando');
    expect(router.url).toBe('/configuracoes');
    expect(secoesNaTela()).toEqual(['Prazos dos documentos']);
    expect(campos('prazos')[0].value).toBe('10');

    await pedirPara('Manutenção preventiva');
    await responder('Descartar');
    expect(router.url).toBe('/configuracoes?secao=preventiva');
    expect(secoesNaTela()).toEqual(['Manutenção preventiva']);

    // De volta aos Prazos, o valor salvo, sem perguntar.
    await irPara('Prazos dos documentos');
    expect(dialogo()).toBeNull();
    expect(campos('prazos')[0].value).toBe('15');
  });

  it('056 CA-4/RN-6: ir para outra tela do menu com mudança também pergunta', async () => {
    await abrir();
    await carregar();
    await digitar(campos('prazos')[1], '45');
    const navegacao = router.navigateByUrl('/onibus');
    await semEsperar();
    expect(dialogo()!.textContent).toContain('Descartar as alterações de Prazos dos documentos?');
    botao(dialogo()!, 'Continuar editando').click();
    expect(await navegacao).toBe(false);
    expect(router.url).toBe('/configuracoes');

    const outra = router.navigateByUrl('/onibus');
    await semEsperar();
    botao(dialogo()!, 'Descartar').click();
    expect(await outra).toBe(true);
    expect(router.url).toBe('/onibus');
  });

  it('056 RN-6: sem mudança, trocar de seção não pergunta; fechar a aba com mudança pede o aviso do navegador', async () => {
    await abrir();
    await carregar();
    await irPara('Histórico de alterações');
    expect(dialogo()).toBeNull();
    await irPara('Prazos dos documentos');

    const semMudanca = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(semMudanca);
    expect(semMudanca.defaultPrevented).toBe(false);

    await digitar(campos('prazos')[0], '10');
    const comMudanca = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(comMudanca);
    expect(comMudanca.defaultPrevented).toBe(true);
  });

  it('056 CA-6/RN-7: o Histórico vira seção: a seção de cada entrada, o autor, quando e o antes → depois', async () => {
    await abrir('/configuracoes?secao=historico');
    await carregar(MASSA, {
      itens: [
        { quando: '2026-10-27T17:32:00Z', autor: 'Marcela Bastos', linhas: ['Crítico a partir de: 15 → 10 dias'] },
        { quando: '2026-10-20T12:10:00Z', autor: 'Marcela Bastos', linhas: ['Jornada diária: 08:00 → 07:20'] },
        { quando: '2026-10-15T20:45:00Z', autor: 'Equipe Movia', linhas: ['Logo: removido'] },
      ],
      temMais: true,
    });
    expect(secoesNaTela()).toEqual(['Histórico de alterações']);
    const entradas = Array.from(secao('historico').querySelectorAll('.entrada'));
    expect(entradas[0].querySelector('.secao-da-entrada')!.textContent).toBe('Prazos dos documentos');
    expect(entradas[0].querySelector('.quem')!.textContent).toBe('Marcela Bastos · 27/10/2026, 14:32');
    expect(entradas[0].querySelector('.o-que')!.textContent).toBe('Crítico a partir de: 15 → 10 dias');
    expect(entradas[1].querySelector('.secao-da-entrada')!.textContent).toBe('Jornada dos motoristas');
    expect(entradas[2].querySelector('.secao-da-entrada')!.textContent).toBe('Dados da empresa');

    // A mesma paginação da 035.
    botao(secao('historico'), 'Ver mais antigas').click();
    const pagina = http.expectOne((r) => r.url === '/api/configuracoes/historico');
    expect(pagina.request.params.get('pagina')).toBe('1');
    pagina.flush(SEM_HISTORICO);
  });

  it('056 RN-7: a seção da entrada vem da primeira linha', () => {
    expect(secaoDaEntrada(['Atenção a partir de: 30 → 20 dias'])).toBe('Prazos dos documentos');
    expect(secaoDaEntrada(['Preventiva próxima: 1.000 → 400 km', 'Preventiva próxima: 15 → 10 dias'])).toBe(
      'Manutenção preventiva',
    );
    expect(secaoDaEntrada(['Nome: Irmãos Lessa → Irmãos Lessa Transportes'])).toBe('Dados da empresa');
    expect(secaoDaEntrada(['Extra máxima no dia: 02:00 → 01:30'])).toBe('Jornada dos motoristas');
  });

  it('056 CA-7/RN-3: sem seção no endereço, a página marca "sem-secao" (no celular, a lista); com seção, "Voltar" leva à lista', async () => {
    await abrir();
    await carregar();
    expect(tela().querySelector('.pagina')!.classList).toContain('sem-secao');
    await irPara('Jornada dos motoristas');
    expect(tela().querySelector('.pagina')!.classList).toContain('com-secao');
    const voltar = tela().querySelector<HTMLAnchorElement>('a.voltar')!;
    expect(voltar.textContent!.trim()).toBe('Voltar');
    expect(voltar.getAttribute('href')).toBe('/configuracoes');
    // O pé com os botões fica na seção, fixo no pé da tela ao rolar (CSS).
    expect(secao('jornada').querySelector('.rodape-da-secao button[type="submit"]')).not.toBeNull();
  });
});
