import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';

import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { ListaDeViagens } from './lista-de-viagens';
import { PainelDaViagem } from './painel-da-viagem';
import {
  EntradaDoHistoricoDaViagem,
  ResumoDaViagem,
  Viagem,
  acoesDaViagem,
  faixaDeExcluida,
  fraseDaEntrada,
  linhasDaEntradaDaViagem,
  quemEQuandoNaViagem,
} from './viagem';
import { acessoDeTeste, permissoesDoPerfil } from '../nucleo/permissoes-de-teste';

/** O relógio da demo: terça, 06/10/2026, 06:40 em Brasília. */
const RELOGIO_DA_DEMO = { agora: () => new Date('2026-10-06T09:40:00Z') };
const HOJE = '2026-10-06';

function viagem(
  numero: string,
  data: string,
  status: ResumoDaViagem['status'],
  extra: Partial<ResumoDaViagem> = {},
): ResumoDaViagem {
  return {
    id: `v${data}-${numero}`,
    numero,
    codigo: `V-${data.replaceAll('-', '')}-${numero}`,
    data,
    saidaPrevista: '17:40',
    saidaReal: status === 'concluida' ? '17:42' : null,
    contratoId: 'ct9',
    contrato: 'CT-2025-009',
    clienteId: 'c9',
    cliente: 'Atlas Log',
    linhaId: 'l401',
    linha: '401',
    turno: '2º',
    sentido: 'ida',
    tipo: 'regular',
    veiculoId: 'o1016',
    veiculo: '1016',
    motoristaId: 'm1',
    motorista: 'Paulo Barbosa',
    passageirosEmbarcados: status === 'concluida' ? 12 : null,
    passageirosPrevistos: 14,
    status,
    atrasoMin: 0,
    acimaDaTolerancia: false,
    motivo: null,
    ...extra,
  };
}

const V053 = viagem('053', HOJE, 'programada', { tipo: 'extra' });
const V015 = viagem('015', HOJE, 'programada');
const V010 = viagem('010', HOJE, 'em_andamento');
const V007 = viagem('007', HOJE, 'concluida');
const LISTA_HOJE = [V007, V010, V015, V053];
const V003_ONTEM = viagem('003', '2026-10-05', 'concluida', { cliente: 'Mineração Pedra Alta' });
const V001_29 = viagem('001', '2026-09-29', 'concluida', { cliente: 'Laticínios Vertente' });
const V001_AMANHA = viagem('001', '2026-10-07', 'programada');

function detalhe(r: ResumoDaViagem, extra: Partial<Viagem> = {}): Viagem {
  return {
    resumo: r,
    linhaNome: 'Linha',
    toleranciaAtrasoMin: 10,
    chegadaPrevista: '18:20',
    chegadaReal: null,
    kmPrevisto: 10,
    kmInicial: null,
    kmFinal: null,
    kmRodado: null,
    observacao: null,
    trechos: [],
    pontos: [],
    exclusao: null,
    ...extra,
  };
}

const CANCELOU: EntradaDoHistoricoDaViagem = {
  ocorridoEm: '2026-10-06T09:45:00Z',
  autorNome: 'Sr. Lessa',
  operacao: 'cancelamento',
  alteracoes: [
    { campo: 'status', antes: 'programada', depois: 'cancelada' },
    { campo: 'motivo', antes: null, depois: 'Cliente cancelou' },
  ],
  motivo: 'Cliente cancelou',
  detalhe: null,
};

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Ações nas viagens: regras e textos (demanda 018b)', () => {
  it('RN-2 e RN-16: ações por situação e por perfil', () => {
    const d = (v: ResumoDaViagem, perfil = 'diretor') => acoesDaViagem(v, HOJE, permissoesDoPerfil(perfil));
    expect(d(V053)).toEqual({ cancelar: true, naoRealizada: true, excluir: 'marcada' });
    expect(d(V001_AMANHA)).toEqual({ cancelar: true, naoRealizada: false, excluir: 'marcada' });
    // CA-12: em andamento sem ação; concluída sem cancelar.
    expect(d(V010)).toEqual({ cancelar: false, naoRealizada: false, excluir: null });
    expect(d(V007)).toEqual({ cancelar: false, naoRealizada: true, excluir: 'aconteceu' });
    expect(d(viagem('009', HOJE, 'nao_realizada'))).toEqual({
      cancelar: false,
      naoRealizada: false,
      excluir: 'aconteceu',
    });
    expect(d(viagem('009', HOJE, 'cancelada'))).toEqual({
      cancelar: false,
      naoRealizada: false,
      excluir: null,
    });
    // CA-14: o tráfego não exclui a que já aconteceu; o administrativo não tem ação.
    expect(d(V003_ONTEM, 'trafego')).toEqual({
      cancelar: false,
      naoRealizada: true,
      excluir: null,
    });
    expect(d(V001_AMANHA, 'trafego').excluir).toBe('marcada');
    expect(d(V053, 'administrativo')).toEqual({
      cancelar: false,
      naoRealizada: false,
      excluir: null,
    });
    expect(d(V003_ONTEM, 'administrador').excluir).toBe('aconteceu');
  });

  it('RN-12: quem e quando, a frase da ação e as linhas "Campo: antes → depois"', () => {
    expect(quemEQuandoNaViagem(CANCELOU)).toBe('Sr. Lessa · 06/10/2026, 06:45');
    expect(fraseDaEntrada(CANCELOU)).toBe('Cancelou a viagem (Cliente cancelou)');
    expect(linhasDaEntradaDaViagem(CANCELOU)).toEqual([
      'Status: Programada → Cancelada',
      'Motivo: — → Cliente cancelou',
    ]);
    const desfez: EntradaDoHistoricoDaViagem = {
      ...CANCELOU,
      operacao: 'alteracao',
      motivo: null,
      detalhe: { acao: 'desfez_cancelamento' },
    };
    expect(fraseDaEntrada(desfez)).toBe('Desfez o cancelamento');
    const naoRealizada: EntradaDoHistoricoDaViagem = {
      ...CANCELOU,
      operacao: 'alteracao',
      motivo: 'Ônibus não saiu da garagem',
      detalhe: { acao: 'nao_realizada', medicao: 'medição de setembro/2026 já enviada' },
      alteracoes: [
        { campo: 'status', antes: 'concluida', depois: 'nao_realizada' },
        { campo: 'saidaReal', antes: '05:10', depois: null },
        { campo: 'kmFinal', antes: '778303', depois: null },
        { campo: 'atrasoMin', antes: '41', depois: '0' },
      ],
    };
    expect(fraseDaEntrada(naoRealizada)).toBe(
      'Marcou como não realizada (Ônibus não saiu da garagem) · medição de setembro/2026 já enviada',
    );
    expect(linhasDaEntradaDaViagem(naoRealizada)).toEqual([
      'Status: Concluída → Não realizada',
      'Saída real: 05:10 → —',
      'Km final: 778.303 km → —',
      'Atraso: 41 min → 0',
    ]);
    expect(
      fraseDaEntrada({ ...CANCELOU, operacao: 'exclusao', motivo: 'Lançada em duplicidade' }),
    ).toBe('Excluiu a viagem (Lançada em duplicidade)');
    expect(
      faixaDeExcluida({
        em: '2026-10-06T09:45:00Z',
        por: 'Sr. Lessa',
        motivo: 'Lançada em duplicidade',
      }),
    ).toBe('Excluída por Sr. Lessa em 06/10/2026, 06:45 — Lançada em duplicidade.');
  });

  it('CA-3: o aviso com "Desfazer" some depois de 10 segundos', () => {
    vi.useFakeTimers();
    try {
      TestBed.configureTestingModule({ providers: [provideRouter([])] });
      const avisos = TestBed.inject(AvisosService);
      avisos.mostrar({
        texto: 'Viagem 053 cancelada.',
        acao: { rotulo: 'Desfazer', executar: () => undefined },
      });
      vi.advanceTimersByTime(9_999);
      expect(avisos.atual()?.acao?.rotulo).toBe('Desfazer');
      vi.advanceTimersByTime(1);
      expect(avisos.atual()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Ações nas viagens na tela (demanda 018b)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil = 'diretor') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useValue: RELOGIO_DA_DEMO },
        provideRouter([
          {
            path: 'viagens',
            component: ListaDeViagens,
            children: [{ path: ':id', component: PainelDaViagem }],
          },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    tela = harness.routeNativeElement as HTMLElement;
  }

  async function atualizar() {
    for (let i = 0; i < 3; i++) {
      harness.detectChanges();
      await harness.fixture.whenStable();
      await Promise.resolve();
    }
    harness.detectChanges();
  }

  const linha = (numero: string) =>
    Array.from(tela.querySelectorAll('.linha.clicavel')).find(
      (l) => texto(l.querySelector('.numero')) === numero,
    )!;
  const modal = () => document.querySelector('mv-modal-da-viagem');
  const botaoNoModal = (rotulo: string) =>
    Array.from(modal()!.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    )!;
  const avisos = () => TestBed.inject(AvisosService);

  /**
   * 032a, RN-17: a linha não tem mais o "⋯"; as ações ficam no painel, que abre ao clicar na linha.
   * Devolve os botões de ação do painel.
   */
  async function acoesNoPainel(v: ResumoDaViagem): Promise<string[]> {
    expect(linha(v.numero).querySelector('.mais')).toBeNull();
    (linha(v.numero) as HTMLElement).click();
    await atualizar();
    http.expectOne(`/api/viagens/${v.id}`).flush(detalhe(v));
    http.expectOne(`/api/ocorrencias?viagem=${v.id}`).flush([]);
    http.expectOne(`/api/viagens/${v.id}/historico`).flush([]);
    await atualizar();
    return Array.from(tela.querySelectorAll('.painel .rodape button')).map(texto);
  }

  async function escolherNoPainel(v: ResumoDaViagem, rotulo: string) {
    await acoesNoPainel(v);
    const item = Array.from(
      tela.querySelectorAll<HTMLButtonElement>('.painel .rodape button'),
    ).find((b) => texto(b) === rotulo)!;
    item.click();
    await atualizar();
  }

  /** Depois de uma ação gravada, o painel aberto recarrega a viagem e o histórico (018b). */
  async function painelRecarregou(v: ResumoDaViagem) {
    http.expectOne(`/api/viagens/${v.id}`).flush(detalhe(v));
    http.expectOne(`/api/viagens/${v.id}/historico`).flush([]);
    await atualizar();
  }

  async function escrever(valor: string) {
    const campo = modal()!.querySelector<HTMLTextAreaElement | HTMLInputElement>(
      'textarea, input.outro',
    )!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  afterEach(() => {
    http.verify();
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });

  it('CA-1: as 4 ações da 053 no painel (032a: sem o "⋯"); cancelar com "Cliente cancelou", aviso com "Desfazer" e os indicadores', async () => {
    await abrir('/viagens?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(LISTA_HOJE);
    await atualizar();

    // 018d, RN-17: "Editar" primeiro.
    expect(await acoesNoPainel(V053)).toEqual([
      'Editar',
      'Cancelar viagem',
      'Marcar como não realizada',
      'Excluir',
    ]);
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.painel .rodape button'))
      .find((b) => texto(b) === 'Cancelar viagem')!
      .click();
    await atualizar();

    // 032b, RN-16: os textos do design, sem o resumo, com "Cliente cancelou" já marcado.
    expect(texto(modal()!.querySelector('h2'))).toBe('Cancelar a viagem 053 de 06/10?');
    expect(texto(modal())).toContain(
      'A viagem continua na lista como "cancelada" e sai da escala. Dá para desfazer logo depois.',
    );
    expect(modal()!.querySelector('.resumo')).toBeNull();
    expect(botaoNoModal('Cancelar viagem').disabled).toBe(false);
    botaoNoModal('Cliente cancelou').click();
    await atualizar();
    botaoNoModal('Cancelar viagem').click();
    const pedido = http.expectOne('/api/viagens/v2026-10-06-053/cancelar');
    expect(pedido.request.body).toEqual({ motivo: 'Cliente cancelou' });
    pedido.flush(null);
    await atualizar();

    expect(modal()).toBeNull();
    expect(avisos().atual()?.texto).toBe(
      'Viagem 053 cancelada · cliente cancelou · continua na lista',
    );
    expect(avisos().atual()?.acao?.rotulo).toBe('Desfazer');
    const cancelada = { ...V053, status: 'cancelada' as const, motivo: 'Cliente cancelou' };
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush([V007, V010, V015, cancelada]);
    await painelRecarregou(cancelada);
    // 032a, RN-10: a cancelada sai das contas e aparece no apoio de "Viagens hoje".
    expect(
      Array.from(tela.querySelectorAll('.indicador')).map((i) =>
        texto(i.querySelector('.valor-do-indicador')),
      ),
    ).toEqual(['3', '1', '1', '1', '0']);
    expect(texto(tela.querySelector('.apoio-do-indicador'))).toBe('ter 06/10 · 1 cancelada');
    expect(texto(linha('053').querySelector('.status-viagem'))).toBe('⊘cancelada');
    // A cancelada não tem traço no gráfico do dia (RN-17).
    expect(tela.querySelectorAll('.traco')).toHaveLength(3);

    // CA-3: "Desfazer" volta a viagem e a lista recarrega.
    avisos().atual()!.acao!.executar!();
    http.expectOne('/api/viagens/v2026-10-06-053/desfazer-cancelamento').flush(null);
    await atualizar();
    expect(avisos().atual()?.texto).toBe('Desfeito.');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(LISTA_HOJE);
    await painelRecarregou(V053);
    expect(texto(linha('053').querySelector('.status-viagem'))).toBe('○programada');
  });

  it('CA-2: em "Outro", sem texto, "Cancelar viagem" fica desabilitado', async () => {
    await abrir('/viagens?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(LISTA_HOJE);
    await atualizar();
    await escolherNoPainel(V053, 'Cancelar viagem');

    botaoNoModal('Outro').click();
    await atualizar();
    expect(botaoNoModal('Cancelar viagem').disabled).toBe(true);
    await escrever('   ');
    expect(botaoNoModal('Cancelar viagem').disabled).toBe(true);
    await escrever('Equipe de inventário remarcou');
    expect(botaoNoModal('Cancelar viagem').disabled).toBe(false);
    botaoNoModal('Voltar').click();
    await atualizar();
    expect(modal()).toBeNull();
  });

  it('CA-4: a 015 de hoje não realizada com o motivo, de 3 a 300 caracteres; os indicadores ganham a não realizada', async () => {
    await abrir('/viagens?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(LISTA_HOJE);
    await atualizar();
    await escolherNoPainel(V015, 'Marcar como não realizada');
    http.expectOne('/api/viagens/v2026-10-06-015/aviso-de-medicao').flush({ texto: null });
    await atualizar();

    expect(texto(modal()!.querySelector('h2'))).toBe('Marcar a viagem 015 como não realizada?');
    expect(texto(modal())).toContain('podem gerar glosa se o contrato prevê.');
    expect(texto(modal())).not.toContain('Os dados reais desta viagem');
    await escrever('ab');
    expect(botaoNoModal('Marcar como não realizada').disabled).toBe(true);
    await escrever('Motorista faltou sem aviso');
    botaoNoModal('Marcar como não realizada').click();
    const pedido = http.expectOne('/api/viagens/v2026-10-06-015/nao-realizada');
    expect(pedido.request.body).toEqual({
      motivo: 'Motorista faltou sem aviso',
      cienteDaMedicao: false,
    });
    pedido.flush(null);
    await atualizar();
    const naoRealizada = {
      ...V015,
      status: 'nao_realizada' as const,
      motivo: 'Motorista faltou sem aviso',
    };
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush([V007, V010, naoRealizada, V053]);
    await painelRecarregou(naoRealizada);
    // 032a: "1 não realizada" no apoio de "Concluídas" e o motivo na dica do triângulo.
    expect(Array.from(tela.querySelectorAll('.apoio-do-indicador')).map(texto)).toContain(
      '1 não realizada',
    );
    expect(linha('015').querySelector('.icone-problema')!.getAttribute('title')).toBe(
      'Motorista faltou sem aviso',
    );
    expect(tela.querySelectorAll('.traco.nao-realizada')).toHaveLength(1);
  });

  it('CA-5: na concluída, o modal avisa que os dados reais saem e ficam no histórico', async () => {
    await abrir('/viagens?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(LISTA_HOJE);
    await atualizar();
    await escolherNoPainel(V007, 'Marcar como não realizada');
    http.expectOne('/api/viagens/v2026-10-06-007/aviso-de-medicao').flush({ texto: null });
    await atualizar();
    expect(texto(modal())).toContain(
      'Os dados reais desta viagem (saída e chegada reais, passageiros embarcados, km inicial e final, e atraso) serão apagados da viagem e ficam guardados no histórico.',
    );
    botaoNoModal('Voltar').click();
    await atualizar();
  });

  it('CA-6: a 001 de amanhã, criada por engano: confirmação simples, sem motivo', async () => {
    await abrir('/viagens?aba=marcadas');
    http.expectOne('/api/viagens?aba=marcadas&excluidas=true').flush([V001_AMANHA]);
    await atualizar();
    await escolherNoPainel(V001_AMANHA, 'Excluir');
    http.expectOne('/api/viagens/v2026-10-07-001/aviso-de-medicao').flush({ texto: null });
    await atualizar();

    expect(texto(modal()!.querySelector('h2'))).toBe('Excluir a viagem 001 de 07/10?');
    expect(texto(modal())).toContain(
      'Use só para viagem criada por engano. Ela sai da lista e da escala.',
    );
    expect(modal()!.querySelector('.motivos')).toBeNull();
    botaoNoModal('Excluir').click();
    const pedido = http.expectOne('/api/viagens/v2026-10-07-001/excluir');
    expect(pedido.request.body).toEqual({ motivo: null, cienteDaMedicao: false });
    pedido.flush(null);
    await atualizar();
    expect(avisos().atual()?.texto).toBe('Viagem 001 de 07/10 excluída');
    // 032b, CA-12: a marcada excluída sai da lista, e o painel fecha.
    for (const pendente of http.match((r) => r.url.startsWith('/api/viagens'))) {
      pendente.flush(
        pendente.request.url === '/api/viagens/v2026-10-07-001' ? detalhe(V001_AMANHA) : [],
      );
    }
    await atualizar();
    expect(tela.querySelector('.painel')).toBeNull();
  });

  it('CA-7: a 003 de ontem com confirmação dupla; "Voltar" no passo 2 não exclui', async () => {
    await abrir('/viagens?aba=aconteceram');
    http.expectOne('/api/viagens?aba=aconteceram&excluidas=true').flush([V003_ONTEM]);
    await atualizar();
    await escolherNoPainel(V003_ONTEM, 'Excluir');
    http.expectOne('/api/viagens/v2026-10-05-003/aviso-de-medicao').flush({ texto: null });
    await atualizar();

    expect(texto(modal())).toContain('Prefere marcar como não realizada?');
    expect(botaoNoModal('Marcar como não realizada')).toBeDefined();
    expect(botaoNoModal('Continuar').disabled).toBe(true);
    botaoNoModal('Lançada em duplicidade').click();
    await atualizar();
    botaoNoModal('Continuar').click();
    await atualizar();
    expect(texto(modal()!.querySelector('h2'))).toBe('Tem certeza?');
    expect(Array.from(modal()!.querySelectorAll('.linha')).map(texto)).toEqual([
      'A viagem 003 sai da medição de outubro e dos relatórios do cliente.',
      'Fica registrado: excluída por Teste — lançada em duplicidade.',
    ]);
    botaoNoModal('Voltar').click();
    await atualizar();
    http.expectNone('/api/viagens/v2026-10-05-003/excluir');
    botaoNoModal('Continuar').click();
    await atualizar();
    botaoNoModal('Sim, excluir definitivamente').click();
    const pedido = http.expectOne('/api/viagens/v2026-10-05-003/excluir');
    expect(pedido.request.body).toEqual({
      motivo: 'Lançada em duplicidade',
      cienteDaMedicao: false,
    });
    pedido.flush(null);
    await atualizar();
    expect(avisos().atual()?.texto).toBe('Viagem 003 de 05/10 excluída · registrada no histórico');
    http.expectOne('/api/viagens?aba=aconteceram&excluidas=true').flush([]);
    await painelRecarregou(V003_ONTEM);
  });

  it('CA-8: no passo 1, "Marcar como não realizada" abre o modal da RN-6 para a mesma viagem', async () => {
    await abrir('/viagens?aba=aconteceram');
    http.expectOne('/api/viagens?aba=aconteceram&excluidas=true').flush([V003_ONTEM]);
    await atualizar();
    await escolherNoPainel(V003_ONTEM, 'Excluir');
    http.expectOne('/api/viagens/v2026-10-05-003/aviso-de-medicao').flush({ texto: null });
    await atualizar();

    botaoNoModal('Marcar como não realizada').click();
    await atualizar();
    http.expectOne('/api/viagens/v2026-10-05-003/aviso-de-medicao').flush({ texto: null });
    await atualizar();
    expect(texto(modal()!.querySelector('h2'))).toBe('Marcar a viagem 003 como não realizada?');
    http.expectNone('/api/viagens/v2026-10-05-003/excluir');
    botaoNoModal('Voltar').click();
    await atualizar();
  });

  it('CA-10: com a medição enviada, o aviso e "Estou ciente" antes de confirmar', async () => {
    await abrir('/viagens?aba=aconteceram&periodo=mes-anterior');
    http.expectOne('/api/viagens?aba=aconteceram&excluidas=true').flush([V001_29]);
    await atualizar();
    await escolherNoPainel(V001_29, 'Marcar como não realizada');
    http.expectOne('/api/viagens/v2026-09-29-001/aviso-de-medicao').flush({
      texto: 'Isso altera a medição de setembro/2026, já enviada à Laticínios Vertente.',
    });
    await atualizar();

    expect(texto(modal()!.querySelector('.aviso-medicao'))).toContain(
      'Isso altera a medição de setembro/2026, já enviada à Laticínios Vertente.',
    );
    await escrever('Ônibus quebrou');
    expect(botaoNoModal('Marcar como não realizada').disabled).toBe(true);
    modal()!.querySelector<HTMLInputElement>('.aviso-medicao input')!.click();
    await atualizar();
    botaoNoModal('Marcar como não realizada').click();
    const pedido = http.expectOne('/api/viagens/v2026-09-29-001/nao-realizada');
    expect(pedido.request.body).toEqual({ motivo: 'Ônibus quebrou', cienteDaMedicao: true });
    pedido.flush(null);
    await atualizar();
    http.expectOne('/api/viagens?aba=aconteceram&excluidas=true').flush([V001_29]);
    await painelRecarregou(V001_29);
  });

  it('CA-11: sem medição enviada, o modal não mostra o aviso', async () => {
    await abrir('/viagens?aba=aconteceram');
    http.expectOne('/api/viagens?aba=aconteceram&excluidas=true').flush([V003_ONTEM]);
    await atualizar();
    await escolherNoPainel(V003_ONTEM, 'Excluir');
    http.expectOne('/api/viagens/v2026-10-05-003/aviso-de-medicao').flush({ texto: null });
    await atualizar();
    expect(modal()!.querySelector('.aviso-medicao')).toBeNull();
    botaoNoModal('Voltar').click();
    await atualizar();
  });

  it('CA-12: a 010 em andamento não tem ação no painel; a 007 concluída não tem "Cancelar viagem"', async () => {
    await abrir('/viagens?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(LISTA_HOJE);
    await atualizar();
    expect(await acoesNoPainel(V010)).toEqual([]);
    // 032b, RN-8: "Editar" também na concluída (abre "Corrigir").
    expect(await acoesNoPainel(V007)).toEqual(['Editar', 'Marcar como não realizada', 'Excluir']);
  });

  it('CA-13 e CA-16: a API recusa ou falha, o modal continua aberto com a mensagem e o que foi preenchido', async () => {
    await abrir('/viagens?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(LISTA_HOJE);
    await atualizar();
    await escolherNoPainel(V053, 'Cancelar viagem');
    botaoNoModal('Feriado').click();
    await atualizar();

    botaoNoModal('Cancelar viagem').click();
    http
      .expectOne('/api/viagens/v2026-10-06-053/cancelar')
      .flush({}, { status: 0, statusText: 'sem conexão' });
    await atualizar();
    expect(texto(modal()!.querySelector('[role="alert"]'))).toBe(
      'Não foi possível salvar. Nada foi alterado. Tente de novo.',
    );
    expect(botaoNoModal('Feriado').getAttribute('aria-pressed')).toBe('true');

    botaoNoModal('Cancelar viagem').click();
    http.expectOne('/api/viagens/v2026-10-06-053/cancelar').flush(
      {
        title:
          'Esta viagem mudou enquanto você decidia (agora: Cancelada). Feche e abra de novo para ver a situação atual.',
      },
      { status: 409, statusText: 'Conflict' },
    );
    await atualizar();
    expect(texto(modal()!.querySelector('[role="alert"]'))).toContain('(agora: Cancelada)');
    botaoNoModal('Voltar').click();
    await atualizar();
  });

  it('CA-14: o tráfego não vê "Excluir" na 003 de ontem', async () => {
    await abrir('/viagens?aba=aconteceram', 'trafego');
    http.expectOne('/api/viagens?aba=aconteceram&excluidas=true').flush([V003_ONTEM]);
    await atualizar();
    expect(await acoesNoPainel(V003_ONTEM)).toEqual(['Editar', 'Marcar como não realizada']);
  });

  it('CA-14: o administrativo vê o painel e o histórico, sem botões de ação', async () => {
    await abrir('/viagens/v2026-10-06-053?aba=hoje', 'administrativo');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(LISTA_HOJE);
    http.expectOne('/api/viagens/v2026-10-06-053').flush(detalhe(V053));
    http.expectOne('/api/ocorrencias?viagem=v2026-10-06-053').flush([]);
    http.expectOne('/api/viagens/v2026-10-06-053/historico').flush([CANCELOU]);
    await atualizar();
    expect(linha('053').querySelector('.mais')).toBeNull();
    const painel = tela.querySelector('.painel')!;
    expect(painel.querySelector('.rodape')).toBeNull();
    expect(Array.from(painel.querySelectorAll('.historico .entrada > *')).map(texto)).toEqual([
      'Sr. Lessa · 06/10/2026, 06:45',
      'Cancelou a viagem (Cliente cancelou)',
      'Status: Programada → Cancelada',
      'Motivo: — → Cliente cancelou',
    ]);
  });

  it('RN-13: o painel mostra as mesmas ações no cabeçalho; CA-6: a excluída abre com a faixa e sem ações', async () => {
    await abrir('/viagens/v2026-10-06-053?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(LISTA_HOJE);
    http.expectOne('/api/viagens/v2026-10-06-053').flush(detalhe(V053));
    http.expectOne('/api/ocorrencias?viagem=v2026-10-06-053').flush([]);
    http.expectOne('/api/viagens/v2026-10-06-053/historico').flush([]);
    await atualizar();
    const painel = () => tela.querySelector('.painel')!;
    expect(Array.from(painel().querySelectorAll('.rodape button')).map(texto)).toEqual([
      'Editar',
      'Cancelar viagem',
      'Marcar como não realizada',
      'Excluir',
    ]);

    await harness.navigateByUrl('/viagens/v2026-10-07-001?aba=hoje');
    http.expectOne('/api/viagens/v2026-10-07-001').flush(
      detalhe(V001_AMANHA, {
        exclusao: { em: '2026-10-06T09:45:00Z', por: 'Sr. Lessa', motivo: 'Criada por engano' },
      }),
    );
    http.expectOne('/api/ocorrencias?viagem=v2026-10-07-001').flush([]);
    http
      .expectOne('/api/viagens/v2026-10-07-001/historico')
      .flush([{ ...CANCELOU, operacao: 'exclusao', alteracoes: [], motivo: 'Criada por engano' }]);
    await atualizar();
    // 032b, RN-3: a faixa da excluída vira a etapa "Viagem excluída" da linha do tempo.
    expect(texto(painel().querySelector('.etapa.ultima .descricao'))).toBe(
      'Excluída por Sr. Lessa em 06/10/2026, 06:45 — Criada por engano.',
    );
    expect(painel().querySelector('.rodape')).toBeNull();
    expect(texto(painel().querySelector('.historico'))).toContain(
      'Excluiu a viagem (Criada por engano)',
    );
  });

  it('CA-16: histórico carregando com esqueleto; erro com "Tentar de novo" sem derrubar o painel; vazio', async () => {
    await abrir('/viagens/v2026-10-06-053?aba=hoje');
    http.expectOne('/api/viagens?aba=hoje&excluidas=true').flush(LISTA_HOJE);
    http.expectOne('/api/viagens/v2026-10-06-053').flush(detalhe(V053));
    http.expectOne('/api/ocorrencias?viagem=v2026-10-06-053').flush([]);
    await atualizar();
    const historico = () => tela.querySelector('.painel .historico')!;
    expect(historico().querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(historico().querySelectorAll('.esqueleto').length).toBeGreaterThan(0);

    http
      .expectOne('/api/viagens/v2026-10-06-053/historico')
      .flush({}, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(texto(historico().querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar o histórico.',
    );
    expect(texto(tela.querySelector('.painel h2'))).toBe('Viagem 053');

    (historico().querySelector('.tentar') as HTMLElement).click();
    http.expectOne('/api/viagens/v2026-10-06-053/historico').flush([]);
    await atualizar();
    expect(texto(historico())).toContain('Nenhuma alteração registrada.');
  });
});
