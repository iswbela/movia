import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { AvisosService } from '../compartilhado/avisos';
import { AcoesDaOs } from '../manutencao/acoes-da-os';
import { sessao } from '../manutencao/os-de-teste';
import { SessaoService } from '../nucleo/sessao';
import { Alertas } from './alertas';
import { Alerta, PainelDeAlertas } from './alertas-api';
import { AfastamentoFeito, PreviaDoAfastamento, SituacaoNoAlerta } from './afastar-api';

@Component({ template: '<h1>Outra tela</h1>' })
class Outra {}

const ROGERIO = 'm-rogerio';
const EXAME = 'Exame toxicológico — Rogério Campos';
const SITUACOES = `/api/escala/afastar-pelo-alerta?motoristas=${ROGERIO}`;
const PREVIA = `/api/escala/afastar-pelo-alerta/${ROGERIO}`;

function documento(
  severidade: Alerta['severidade'],
  texto: string,
  donoTipo: Alerta['donoTipo'],
  donoId: string,
  obrigatorio = true,
): Alerta {
  const [tipo, dono] = texto.split(' — ');
  return {
    severidade,
    categoria: 'documento',
    texto,
    prazo: 'venceu ontem',
    validade: '2026-10-05',
    donoTipo,
    donoId,
    complemento: null,
    detalhe: {
      tipoId: `t-${tipo}`,
      documentoId: `d-${donoId}`,
      tipo,
      obrigatorio,
      dono,
    } as unknown as Alerta['detalhe'],
  };
}

/** Rogério com o exame vencido e a CNH vencida (duas linhas dele), o 1011 e a Sabrina em Crítico. */
const PAINEL: PainelDeAlertas = {
  criticoDias: 15,
  atencaoDias: 30,
  alertas: [
    documento('vencido', 'Licença de fretamento — ônibus 1011', 'veiculo', 'v1011'),
    documento('vencido', EXAME, 'motorista', ROGERIO),
    documento('vencido', 'CNH — Rogério Campos', 'motorista', ROGERIO),
    documento('critico', 'CNH — Sabrina Silva', 'motorista', 'm-sabrina'),
  ],
};

const ANTES: SituacaoNoAlerta = {
  motoristaId: ROGERIO,
  contexto: 'Dirigindo agora na linha 103, chega às 06:50 · escalado de novo às 21:05',
  afastar: true,
  afastado: false,
};

const DEPOIS: SituacaoNoAlerta = {
  motoristaId: ROGERIO,
  contexto: 'Sai da escala às 06:50 · 1 viagem passou para Adriano Gomes',
  afastar: false,
  afastado: true,
};

const MODAL_DO_CA2: PreviaDoAfastamento = {
  motoristaId: ROGERIO,
  motorista: 'Rogério Campos',
  documento:
    'O exame toxicológico venceu em 05/10/2026. Volta para a escala quando o documento novo for anexado.',
  emViagem: { id: 'v012', numero: '012', linha: '103', chegada: '06:50' },
  viagens: [
    {
      id: 'v042',
      numero: '042',
      saida: '21:05',
      linha: '103',
      sentido: 'ida',
      turno: 'C',
      veiculoAtual: 'o1003',
      motoristaAtual: ROGERIO,
      substituto: { id: 'm-adriano', nome: 'Adriano Gomes' },
    },
  ],
  semSubstituto: null,
  nenhuma: null,
  mensagem:
    'após a chegada da viagem 012 (06:50), você fica afastado até regularizar a documentação e falar com o escritório. Você não faz mais a viagem 042 (21:05), linha 103.',
  substitutos: ['Adriano Gomes'],
  botao: 'Afastar e trocar a viagem',
  podeConfirmar: true,
};

const FEITO: AfastamentoFeito = {
  acoes: ['acao-troca', 'acao-afastamento'],
  aviso:
    'Rogério Campos sai da escala às 06:50. 1 viagem foi trocada, e a mensagem está pronta para enviar na Escala.',
  situacao: DEPOIS,
};

describe('Alertas: afastar a partir do alerta (044)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  async function abrir(perfil: string, situacoes: SituacaoNoAlerta[] | null = [ANTES]) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'alertas', component: Alertas },
          { path: 'escala', component: Outra },
          { path: 'motoristas/:id', component: Outra },
          { path: 'onibus/:id', component: Outra },
        ]),
        { provide: AcoesDaOs, useValue: { abrirNova: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    harness = await RouterTestingHarness.create('/alertas');
    http.match('/api/prazos/conferencia');
    http.expectOne('/api/alertas').flush(PAINEL);
    await atualizar();
    if (situacoes) {
      // A segunda chamada: só o Rogério, uma vez (a Sabrina não está em Vencido).
      http.expectOne(SITUACOES).flush(situacoes);
      await atualizar();
    }
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  afterEach(() => {
    TestBed.inject(AvisosService).fechar();
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });

  const tela = () => harness.routeNativeElement as HTMLElement;
  const linha = (texto: string) =>
    Array.from(tela().querySelectorAll<HTMLElement>('.alerta')).find(
      (l) => l.querySelector('.texto')!.textContent!.trim() === texto,
    )!;
  const botaoAfastar = () => linha(EXAME).querySelector<HTMLButtonElement>('button.afastar');
  const modal = () => document.querySelector<HTMLElement>('mv-modal-do-afastamento');
  const botaoDoModal = (rotulo: string) =>
    Array.from(modal()!.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent!.trim() === rotulo,
    )!;
  const principal = () => modal()!.querySelector<HTMLButtonElement>('button.principal')!;

  async function abrirOModal(previa: PreviaDoAfastamento | null = MODAL_DO_CA2) {
    const botao = botaoAfastar()!;
    botao.focus();
    botao.click();
    await atualizar();
    if (previa) {
      http.expectOne(PREVIA).flush(previa);
      await atualizar();
    }
    return botao;
  }

  async function confirmar(feito: AfastamentoFeito = FEITO) {
    principal().click();
    const pedido = http.expectOne((r) => r.method === 'POST' && r.url === PREVIA);
    pedido.flush(feito);
    await atualizar();
    await new Promise((r) => setTimeout(r));
    await atualizar();
    return pedido.request.body as unknown;
  }

  it('CA-1: o tráfego vê o contexto e "Afastar" só na primeira linha do Rogério; as outras linhas não mudam', async () => {
    await abrir('trafego');
    const exame = linha(EXAME);
    expect(exame.querySelector('.contexto-de-hoje')!.textContent!.trim()).toBe(ANTES.contexto);
    expect(botaoAfastar()!.textContent!.trim()).toBe('Afastar');
    expect(botaoAfastar()!.getAttribute('aria-label')).toBe('Afastar Rogério Campos');
    const acoes = Array.from(exame.querySelectorAll('.acoes-do-alerta > *')).map((e) =>
      e.textContent!.trim(),
    );
    expect(acoes).toEqual(['Ver motorista', 'Afastar']);
    // RN-1: a segunda linha dele, as dos outros e as de ônibus ficam como na 033a.
    for (const texto of [
      'CNH — Rogério Campos',
      'CNH — Sabrina Silva',
      'Licença de fretamento — ônibus 1011',
    ]) {
      expect(linha(texto).querySelector('.contexto-de-hoje')).toBeNull();
      expect(linha(texto).querySelector('button.afastar')).toBeNull();
    }
    expect(tela().querySelectorAll('.selo-afastado')).toHaveLength(0);
  });

  it('CA-1: a admin tem "Afastar" no lugar de "Anexar" na linha dele, e "Anexar" nas outras', async () => {
    await abrir('administrador');
    expect(botaoAfastar()).not.toBeNull();
    expect(linha(EXAME).querySelector('button.anexar')).toBeNull();
    expect(tela().querySelectorAll('button.anexar')).toHaveLength(3);
  });

  it('CA-1: o administrativo vê o contexto, sem "Afastar"', async () => {
    await abrir('administrativo', [{ ...ANTES, afastar: false }]);
    expect(linha(EXAME).querySelector('.contexto-de-hoje')!.textContent!.trim()).toBe(
      ANTES.contexto,
    );
    expect(tela().querySelectorAll('button.afastar')).toHaveLength(0);
  });

  it('CA-1 (estados): se a situação falha, a linha fica como na 033a', async () => {
    await abrir('administrador', null);
    http.expectOne(SITUACOES).flush(null, { status: 0, statusText: 'Sem conexão' });
    await atualizar();
    expect(botaoAfastar()).toBeNull();
    expect(linha(EXAME).querySelector('button.anexar')).not.toBeNull();
    expect(linha(EXAME).querySelector('.contexto-de-hoje')).toBeNull();
  });

  it('CA-2: o modal com o documento, a faixa laranja, a viagem 042 com Adriano Gomes, a mensagem e os botões', async () => {
    await abrir('trafego');
    await abrirOModal();
    const m = modal()!;
    expect(m.querySelector('h2')!.textContent!.trim()).toBe('Afastar Rogério Campos');
    expect(m.querySelector('.sub')!.textContent!.trim()).toBe(MODAL_DO_CA2.documento);
    expect(m.querySelector('.faixa')!.textContent!.replace(/\s+/g, ' ').trim()).toBe(
      'Rogério Campos está dirigindo agora na viagem 012 da linha 103, com chegada às 06:50. O afastamento vale depois da chegada, sem interromper a viagem.',
    );
    const titulos = Array.from(m.querySelectorAll('h3')).map((h) => h.textContent!.trim());
    expect(titulos).toEqual(['Viagens de hoje · 1', 'Mensagens prontas']);
    const viagem = m.querySelector('.viagens li')!;
    expect(viagem.querySelector('.quando')!.textContent!.trim()).toBe('Hoje 21:05');
    expect(viagem.querySelector('.descricao')!.textContent!.trim()).toBe(
      'Linha 103 · ida · turno C',
    );
    expect(viagem.querySelector('.pilula')!.textContent!.trim()).toBe('Adriano Gomes');
    const notas = Array.from(m.querySelectorAll('.nota')).map((n) =>
      n.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(notas).toEqual([
      'Sugestão da escala: quem pode dirigir e está livre no horário. Dá para trocar depois na Escala.',
      'Viagens de amanhã em diante não entram: enquanto o documento estiver vencido, a escala de cada dia mostra as viagens dele como conflito.',
      'Adriano Gomes recebe a viagem nova na mensagem da Escala. As mensagens saem em "Enviar alterações", como numa troca.',
    ]);
    const mensagem = m.querySelector('.mensagem')!.textContent!.replace(/\s+/g, ' ').trim();
    expect(mensagem).toContain('Para Rogério Campos:');
    expect(mensagem).toContain(
      'após a chegada da viagem 012 (06:50), você fica afastado até regularizar a documentação',
    );
    expect(mensagem).toContain('ocê não faz mais a viagem 042 (21:05), linha 103.');
    expect(botaoDoModal('Cancelar')).toBeDefined();
    expect(principal().textContent!.trim()).toBe('Afastar e trocar a viagem');
    expect(principal().disabled).toBe(false);
  });

  it('CA-2: Esc fecha sem gravar e o foco volta ao "Afastar"', async () => {
    await abrir('trafego');
    const botao = await abrirOModal();
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
    );
    await atualizar();
    await new Promise((r) => setTimeout(r));
    expect(modal()).toBeNull();
    http.expectNone((r) => r.method === 'POST');
    expect(document.activeElement).toBe(botao);
    expect(TestBed.inject(AvisosService).atual()).toBeNull();
  });

  it('CA-2: "×" e "Cancelar" fecham sem gravar', async () => {
    await abrir('trafego');
    await abrirOModal();
    modal()!.querySelector<HTMLButtonElement>('button.fechar')!.click();
    await atualizar();
    await new Promise((r) => setTimeout(r));
    expect(modal()).toBeNull();
    await abrirOModal();
    botaoDoModal('Cancelar').click();
    await atualizar();
    await new Promise((r) => setTimeout(r));
    expect(modal()).toBeNull();
    http.expectNone((r) => r.method === 'POST');
  });

  it('CA-3: confirmar manda o que o modal mostrava, fecha, mostra o aviso com "Desfazer" e muda a linha sem recarregar', async () => {
    await abrir('trafego');
    await abrirOModal();
    const corpo = await confirmar();
    expect(corpo).toEqual({
      emAndamento: 'v012',
      viagens: [
        { id: 'v042', veiculoAtual: 'o1003', motoristaAtual: ROGERIO, substituto: 'm-adriano' },
      ],
    });
    expect(modal()).toBeNull();
    const aviso = TestBed.inject(AvisosService).atual()!;
    expect(aviso.texto).toBe(FEITO.aviso);
    expect(aviso.acao!.rotulo).toBe('Desfazer');
    const exame = linha(EXAME);
    expect(exame.querySelector('.selo-afastado')!.textContent!.trim()).toBe(
      'Afastado após a chegada',
    );
    expect(exame.querySelector('.contexto-de-hoje')!.textContent!.trim()).toBe(DEPOIS.contexto);
    expect(
      Array.from(exame.querySelectorAll('.acoes-do-alerta > *')).map((e) => e.textContent!.trim()),
    ).toEqual(['Ver motorista']);
    http.expectNone('/api/alertas');
  });

  it('CA-3: para a admin, depois de afastar a linha volta ao "Anexar"', async () => {
    await abrir('administrador');
    await abrirOModal();
    await confirmar();
    expect(linha(EXAME).querySelector('button.anexar')).not.toBeNull();
    expect(botaoAfastar()).toBeNull();
  });

  it('CA-4: "Desfazer" pede a volta das duas ações e a linha volta ao contexto do CA-1 com "Afastar"', async () => {
    await abrir('trafego');
    await abrirOModal();
    await confirmar();
    TestBed.inject(AvisosService).atual()!.acao!.executar!();
    const pedido = http.expectOne(`${PREVIA}/desfazer`);
    expect(pedido.request.body).toEqual({ acoes: ['acao-troca', 'acao-afastamento'] });
    pedido.flush(ANTES);
    await atualizar();
    expect(TestBed.inject(AvisosService).atual()!.texto).toBe('Desfeito.');
    expect(linha(EXAME).querySelector('.selo-afastado')).toBeNull();
    expect(linha(EXAME).querySelector('.contexto-de-hoje')!.textContent!.trim()).toBe(
      ANTES.contexto,
    );
    expect(botaoAfastar()).not.toBeNull();
  });

  it('CA-4: depois do envio, "Desfazer" mostra a recusa com "Abrir a Escala" e a linha não muda', async () => {
    await abrir('trafego');
    await abrirOModal();
    await confirmar();
    TestBed.inject(AvisosService).atual()!.acao!.executar!();
    const titulo =
      'Não dá mais para desfazer: as alterações já foram enviadas ou mudaram. Ajuste na Escala.';
    http
      .expectOne(`${PREVIA}/desfazer`)
      .flush({ title: titulo }, { status: 409, statusText: 'conflito' });
    await atualizar();
    const aviso = TestBed.inject(AvisosService).atual()!;
    expect(aviso.texto).toBe(titulo);
    expect(aviso.acao).toEqual({ rotulo: 'Abrir a Escala', rota: ['/escala'] });
    http.expectOne(SITUACOES).flush([DEPOIS]);
    await atualizar();
    expect(linha(EXAME).querySelector('.selo-afastado')).not.toBeNull();
  });

  it('CA-7: só a viagem em andamento: "Nenhuma outra viagem hoje." e "Afastar após a chegada"', async () => {
    await abrir('trafego');
    await abrirOModal({
      ...MODAL_DO_CA2,
      viagens: [],
      nenhuma: 'Nenhuma outra viagem hoje.',
      substitutos: [],
      mensagem:
        'após a chegada da viagem 012 (06:50), você fica afastado até regularizar a documentação e falar com o escritório.',
      botao: 'Afastar após a chegada',
    });
    expect(modal()!.querySelector('.nenhuma')!.textContent!.trim()).toBe(
      'Nenhuma outra viagem hoje.',
    );
    expect(modal()!.querySelector('.viagens')).toBeNull();
    expect(principal().textContent!.trim()).toBe('Afastar após a chegada');
    expect(modal()!.textContent).not.toContain('Sugestão da escala');
  });

  it('CA-6: no caso (b), sem a faixa laranja e com "Trocar a viagem"', async () => {
    await abrir('trafego', [{ ...ANTES, contexto: 'Escalado hoje às 21:05' }]);
    expect(linha(EXAME).querySelector('.contexto-de-hoje')!.textContent!.trim()).toBe(
      'Escalado hoje às 21:05',
    );
    await abrirOModal({ ...MODAL_DO_CA2, emViagem: null, botao: 'Trocar a viagem' });
    expect(modal()!.querySelector('.faixa')).toBeNull();
    expect(principal().textContent!.trim()).toBe('Trocar a viagem');
  });

  it('CA-8: sem substituto, a pílula cinza, o texto com "Abrir a Escala" e o botão desabilitado', async () => {
    await abrir('trafego');
    await abrirOModal({
      ...MODAL_DO_CA2,
      viagens: [{ ...MODAL_DO_CA2.viagens[0], substituto: null }],
      semSubstituto: 'Nenhum motorista livre atende estas viagens. Troque pela Escala.',
      mensagem: null,
      substitutos: [],
      podeConfirmar: false,
    });
    const m = modal()!;
    const pilula = m.querySelector('.pilula')!;
    expect(pilula.textContent!.trim()).toBe('Sem substituto');
    expect(pilula.classList).toContain('sem');
    expect(m.querySelector('.sem-substituto')!.textContent).toContain(
      'Nenhum motorista livre atende estas viagens. Troque pela Escala.',
    );
    expect(m.querySelector<HTMLAnchorElement>('.sem-substituto a')!.getAttribute('href')).toBe(
      '/escala',
    );
    expect(m.querySelector('.mensagem')).toBeNull();
    expect(principal().disabled).toBe(true);
  });

  it('CA-9: 409 ao confirmar recalcula a prévia e avisa que a escala mudou', async () => {
    await abrir('trafego');
    await abrirOModal();
    principal().click();
    http
      .expectOne((r) => r.method === 'POST' && r.url === PREVIA)
      .flush(
        { title: 'A escala mudou enquanto você decidia. As trocas foram atualizadas.' },
        { status: 409, statusText: 'conflito' },
      );
    await atualizar();
    expect(modal()!.querySelector('.mudou')!.textContent!.trim()).toBe(
      'A escala mudou enquanto você decidia. As trocas foram atualizadas.',
    );
    http
      .expectOne(PREVIA)
      .flush({
        ...MODAL_DO_CA2,
        viagens: [],
        nenhuma: 'Nenhuma outra viagem hoje.',
        botao: 'Afastar após a chegada',
      });
    await atualizar();
    expect(principal().textContent!.trim()).toBe('Afastar após a chegada');
    expect(modal()!.querySelector('.mudou')).not.toBeNull();
  });

  it('CA-12: a prévia demorando mostra linhas-esqueleto; falhando, a mensagem e "Tentar de novo"', async () => {
    await abrir('trafego');
    await abrirOModal(null);
    expect(modal()!.querySelector('.esqueleto[aria-busy="true"]')).not.toBeNull();
    expect(principal().disabled).toBe(true);
    http.expectOne(PREVIA).flush(null, { status: 0, statusText: 'Sem conexão' });
    await atualizar();
    expect(modal()!.querySelector('.erro')!.textContent).toContain(
      'Não foi possível calcular as trocas. Verifique sua conexão e tente de novo.',
    );
    botaoDoModal('Tentar de novo').click();
    await atualizar();
    http.expectOne(PREVIA).flush(MODAL_DO_CA2);
    await atualizar();
    expect(modal()!.querySelector('.viagens')).not.toBeNull();
  });

  it('CA-12: a rede cai ao confirmar: o modal continua com a mensagem e a linha não muda', async () => {
    await abrir('trafego');
    await abrirOModal();
    principal().click();
    http
      .expectOne((r) => r.method === 'POST' && r.url === PREVIA)
      .flush(null, { status: 0, statusText: 'Sem conexão' });
    await atualizar();
    expect(modal()).not.toBeNull();
    expect(modal()!.querySelector('.falha')!.textContent!.trim()).toBe(
      'Não foi possível afastar agora. Verifique sua conexão e tente de novo.',
    );
    expect(principal().disabled).toBe(false);
    expect(linha(EXAME).querySelector('.selo-afastado')).toBeNull();
    expect(TestBed.inject(AvisosService).atual()).toBeNull();
  });

  it('CA-12: dois cliques seguidos no botão principal mandam uma confirmação só', async () => {
    await abrir('trafego');
    await abrirOModal();
    principal().click();
    harness.detectChanges();
    principal().click();
    expect(principal().disabled).toBe(true);
    expect(http.match((r) => r.method === 'POST' && r.url === PREVIA)).toHaveLength(1);
  });
});
