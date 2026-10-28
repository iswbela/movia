import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { AvisarUmProblema } from './avisar-um-problema';
import { DadosDoAviso, ModalAvisar } from './modal-avisar';
import { ModalDaSolucao } from './modal-da-solucao';
import { OpcaoDeAlvo, Pendencia, podeAvisar } from './pendencia';
import { Apto, Mensagem, Opcao, Solucao, ViagemAfetada } from './solucao';
import {
  fraseDaTarefa,
  linhaDoAlvo,
  mensagemFinal,
  porHorario,
  quemCuida,
  textoDoTrocar,
} from './textos-do-aviso';
import { acessoDeTeste, permissoesDoPerfil } from '../nucleo/permissoes-de-teste';

/** 06/10/2026, 06:40 em São Paulo, como na massa. */
const AGORA = new Date('2026-10-06T06:40:00-03:00');

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return AGORA;
  }
}

const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

const MARCADA: Opcao = { mostrar: true, disponivel: true, marcada: true };
const LIVRE: Opcao = { mostrar: true, disponivel: true, marcada: false };
const ESCONDIDA: Opcao = { mostrar: false, disponivel: false, marcada: false };

function sessao(codigo: string, nome = 'Sr. Lessa') {
  return {
    usuario: { nome },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

/** Os alvos do passo 2 como a API devolve às 06:40 (seed da IML). */
function onibus(
  prefixo: string,
  tipo: string,
  proxima: string | null,
  linha: string | null,
  cliente: string | null,
  situacao: string | null = null,
): OpcaoDeAlvo {
  const nome = tipo === 'onibus' ? 'ônibus' : tipo;
  return {
    tipo: 'veiculo',
    id: 'v' + prefixo,
    rotulo: `${nome} ${prefixo}`,
    tipoDoVeiculo: tipo,
    temViagemHoje: !!linha,
    prefixo,
    proximaSaida: proxima,
    linha,
    cliente,
    situacao,
  };
}

function motorista(
  nome: string,
  proxima: string | null,
  linha: string | null,
  cliente: string | null,
  situacao: string | null = null,
): OpcaoDeAlvo {
  return {
    tipo: 'motorista',
    id: 'm-' + nome,
    rotulo: nome,
    tipoDoVeiculo: null,
    temViagemHoje: !!linha,
    prefixo: null,
    proximaSaida: proxima,
    linha,
    cliente,
    situacao,
  };
}

const ALVOS: OpcaoDeAlvo[] = [
  onibus('1001', 'onibus', '12:35', '101', 'Mineração Pedra Alta'),
  onibus('1002', 'onibus', '12:45', '102', 'Mineração Pedra Alta'),
  onibus('1003', 'onibus', '13:05', '103', 'Mineração Pedra Alta'),
  onibus('1009', 'onibus', '14:10', '302', 'Metalúrgica Ferrovale'),
  onibus('1010', 'onibus', null, null, null, 'reserva · na garagem'),
  onibus('1011', 'onibus', null, null, null, 'parado — licença de fretamento vencida'),
  onibus('1012', 'micro', '07:05', '401', 'Atlas Log — Centro de Distribuição'),
  onibus('1013', 'micro', '12:40', '201', 'Laticínios Vertente'),
  onibus('1014', 'micro', '12:35', '202', 'Laticínios Vertente'),
  onibus('1015', 'micro', null, null, null, 'na oficina (OS-0238)'),
  onibus('1016', 'van', '07:25', '402', 'Atlas Log — Centro de Distribuição'),
  onibus('1017', 'onibus', '07:05', '501', 'Hospital Vida Plena'),
  motorista('Thiago Santos', '07:05', '401', 'Atlas Log — Centro de Distribuição'),
  motorista('Adriano Gomes', null, null, null, 'sem viagem hoje · CNH D'),
  motorista('Kátia Dias', null, '201', 'Laticínios Vertente'),
];

function viagem(
  numero: string,
  saida: string,
  quem: string,
  veiculo: string,
  linha: string,
  sentido: string,
  substituto: { id: string; rotulo: string; nome: string } | null,
  extra: Partial<ViagemAfetada> = {},
): ViagemAfetada {
  return {
    id: 'via' + numero,
    numero,
    saida,
    chegada: null,
    linha,
    contrato: 'CT',
    cliente: 'Cliente',
    veiculoId: 'v' + veiculo,
    veiculo,
    motoristaId: 'm-' + quem,
    motorista: quem,
    substituto: substituto ? { ...substituto, motivo: null } : null,
    sentido,
    nomeDaLinha: 'Linha ' + linha,
    ...extra,
  };
}

function mensagem(para: string, texto: string): Mensagem {
  return { para, telefone: '(31) 90000-0000', texto, whatsapp: 'https://wa.me/5531900000000' };
}

const BASE: Omit<Solucao, 'afetadas'> = {
  campo: 'veiculo',
  emAndamento: [],
  avisos: [],
  nenhuma: null,
  consertoRapido: null,
  prazoSugerido: null,
  substituto: null,
  motivo: null,
  semSubstituto: null,
  trocar: ESCONDIDA,
  avisarMotoristas: ESCONDIDA,
  avisarCliente: ESCONDIDA,
  abrirConserto: ESCONDIDA,
  mensagensAosMotoristas: [],
  mensagensAoCliente: [],
  consertoAberto: null,
  calculadaAs: '06:40',
  referencia: null,
  alertas: [],
  aptos: [],
};

const V1012 = { id: 'v1012', rotulo: '1012', nome: 'micro 1012' };

/** Cenário B da 016c: pneu furado no 1014, conserto rápido até 12:05. */
const SOLUCAO_B: Solucao = {
  ...BASE,
  afetadas: [
    viagem('019', '12:35', 'Leandro Fernandes', '1014', '202', 'ida', V1012, {
      nomeDoVeiculo: 'micro 1014',
    }),
    viagem('025', '13:25', 'Robson Bittencourt', '1014', '202', 'volta', V1012),
    viagem('045', '21:45', 'Leandro Fernandes', '1014', '202', 'volta', V1012),
  ],
  consertoRapido: 'Nenhuma viagem afetada se resolvido até 12:05',
  prazoSugerido: '2026-10-06T12:05',
  substituto: 'Usar o micro 1012 nas 3 viagens',
  motivo: '30 lugares, 2022. Atende ao contrato e está livre nos 3 horários.',
  trocar: LIVRE,
  avisarMotoristas: LIVRE,
  avisarCliente: LIVRE,
  abrirConserto: LIVRE,
  mensagensAosMotoristas: [
    mensagem('Leandro Fernandes', '*Irmãos Lessa — escala de hoje (06/10) alterada*\nLeandro: …'),
    mensagem('Robson Bittencourt', '*Irmãos Lessa — escala de hoje (06/10) alterada*\nRobson: …'),
  ],
  mensagensAoCliente: [mensagem('Marcelo Antunes, Laticínios Vertente', 'Olá, Marcelo. …')],
  referencia: { linha: '202', cliente: 'Laticínios Vertente' },
};

const V1007 = { id: 'v1007', rotulo: '1007', nome: 'ônibus 1007' };
const V1010 = { id: 'v1010', rotulo: '1010', nome: 'ônibus 1010' };

function apto(
  sub: { id: string; rotulo: string; nome: string },
  motivo: string,
  previa: string,
): Apto {
  return {
    substituto: { ...sub, motivo },
    texto: `Usar o ${sub.nome} nas 3 viagens`,
    mensagensAosMotoristas: [
      mensagem('Bruno Carvalho', `*Cabeçalho*\nBruno: veículo agora é o *${sub.rotulo}*`),
      mensagem('Vinícius Lima', `*Cabeçalho*\nVinícius: veículo agora é o *${sub.rotulo}*`),
    ],
    mensagensAoCliente: [mensagem('Sílvia Rangel, Metalúrgica Ferrovale', previa)],
  };
}

/** A solução do aviso do 1009 (seed da 016c), com dois aptos da 015b. */
const SOLUCAO_1009: Solucao = {
  ...BASE,
  afetadas: [
    '031|14:10|Bruno Carvalho|ida',
    '034|15:05|Vinícius Lima|volta',
    '051|23:53|Bruno Carvalho|volta',
  ].map((t) => {
    const [n, h, m, s] = t.split('|');
    return viagem(n, h, m, '1009', '302', s, V1007, {
      nomeDoVeiculo: 'ônibus 1009',
      nomeDaLinha: 'Contagem (Cidade Industrial) → Ferrovale',
    });
  }),
  substituto: 'Usar o ônibus 1007 nas 3 viagens',
  motivo: '46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.',
  trocar: MARCADA,
  avisarMotoristas: MARCADA,
  avisarCliente: MARCADA,
  mensagensAosMotoristas: [],
  mensagensAoCliente: [],
  consertoAberto: {
    id: 'os0241',
    numero: 'OS-0241',
    status: 'em_diagnostico',
    texto: 'Conserto já aberto: OS-0241 (em diagnóstico).',
  },
  referencia: { linha: '302', cliente: 'Metalúrgica Ferrovale' },
  aptos: [
    apto(
      V1007,
      '46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.',
      'Olá, Sílvia. … ônibus 1007.',
    ),
    apto(
      V1010,
      '46 lugares, 2024. Atende ao contrato e está livre nos 3 horários.',
      'Olá, Sílvia. … ônibus 1010.',
    ),
  ],
};

/** Cenário C da 016c: ar-condicionado do 1003, que roda. */
const SOLUCAO_C: Solucao = {
  ...BASE,
  afetadas: [
    viagem('022', '13:05', 'Joaquim Nascimento', '1003', '103', 'ida', V1010),
    viagem('028', '14:05', 'José Rezende', '1003', '103', 'volta', V1010),
    viagem('042', '21:05', 'Rogério Campos', '1003', '103', 'ida', V1010),
    viagem('048', '22:05', 'Joaquim Nascimento', '1003', '103', 'volta', V1010),
  ],
  avisos: ['O contrato CT-2024-007 (Mineração Pedra Alta) exige ar-condicionado.'],
  emAndamento: ['Em andamento: 012 (chega às 06:50). Não dá para trocar no meio do trajeto.'],
  alertas: [
    'A viagem 042 (21:05) também tem um alerta: Rogério Campos está com o exame toxicológico vencido.',
  ],
  substituto: 'Usar o ônibus 1010 nas 4 viagens',
  motivo: '46 lugares, 2024.',
  trocar: MARCADA,
  avisarMotoristas: MARCADA,
  avisarCliente: MARCADA,
  referencia: { linha: '103', cliente: 'Mineração Pedra Alta' },
};

const ADRIANO = { id: 'm-adriano', rotulo: 'Adriano Gomes', nome: 'Adriano Gomes' };

/** Cenário A da 016c: Thiago Santos faltou. */
const SOLUCAO_A: Solucao = {
  ...BASE,
  campo: 'motorista',
  afetadas: [
    viagem('015', '07:05', 'Thiago Santos', '1012', '401', 'ida', ADRIANO),
    viagem('036', '18:05', 'Thiago Santos', '1012', '401', 'volta', ADRIANO),
  ],
  substituto: 'Usar o motorista Adriano Gomes nas 2 viagens',
  motivo: 'Folguista: pode dirigir e está livre o dia todo.',
  trocar: MARCADA,
  avisarMotoristas: MARCADA,
  avisarCliente: MARCADA,
  mensagensAosMotoristas: [mensagem('Adriano Gomes', '*Cabeçalho*\nAdriano Gomes: você assume…')],
  mensagensAoCliente: [
    mensagem('Diego Furtado, Atlas Log — Centro de Distribuição', 'Olá, Diego. …'),
  ],
  referencia: { linha: '401', cliente: 'Atlas Log — Centro de Distribuição' },
};

const AVISO_1009: Pendencia = {
  id: 'p1009',
  tipo: 'problema',
  origem: 'manual',
  categoria: 'quebrou',
  nomeDaCategoria: 'Quebrou / não liga',
  alvo: {
    tipo: 'veiculo',
    id: 'v1009',
    rotulo: 'ônibus 1009',
    tipoDoVeiculo: 'onibus',
    prefixo: '1009',
    ativo: true,
  },
  impedeRodar: true,
  observacao: null,
  responsavel: {
    papel: 'trafego',
    pessoaId: 'u-julio',
    pessoa: 'Júlio Ramos',
    rotulo: 'Tráfego · Júlio Ramos',
  },
  prazo: null,
  status: 'em_andamento',
  avisadaPor: 'Júlio Ramos',
  avisadaEm: '2026-10-06T08:29:00Z',
  versao: 0,
  podeAssumir: true,
};

// --- apoio da tela ---

let http: HttpTestingController;
let tela: HTMLElement;
let fechar: ReturnType<typeof vi.fn>;
let atualizar: () => Promise<void>;

function configurar(perfil: string, dados: unknown, nome = 'Sr. Lessa') {
  fechar = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: Relogio, useClass: RelogioDaDemo },
      { provide: DIALOG_DATA, useValue: dados },
      { provide: DialogRef, useValue: { close: fechar } },
    ],
  });
  http = TestBed.inject(HttpTestingController);
  TestBed.inject(SessaoService).carregar().subscribe();
  http.expectOne('/api/sessao').flush(sessao(perfil, nome));
}

async function montarModal(perfil = 'diretor', dados: DadosDoAviso = {}) {
  configurar(perfil, dados);
  const fixture: ComponentFixture<ModalAvisar> = TestBed.createComponent(ModalAvisar);
  tela = fixture.nativeElement as HTMLElement;
  atualizar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await atualizar();
}

async function montarPainel(perfil = 'diretor', pendencia = AVISO_1009) {
  configurar(perfil, pendencia);
  const fixture: ComponentFixture<ModalDaSolucao> = TestBed.createComponent(ModalDaSolucao);
  tela = fixture.nativeElement as HTMLElement;
  atualizar = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await atualizar();
}

const textos = (seletor: string) => Array.from(tela.querySelectorAll(seletor)).map((e) => limpo(e));
const botao = (texto: string) =>
  Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) => limpo(b) === texto);

async function clicar(texto: string) {
  const b = botao(texto);
  expect(b, texto).toBeTruthy();
  b!.click();
  await atualizar();
}

async function categoria(nome: string) {
  Array.from(tela.querySelectorAll<HTMLButtonElement>('.categoria'))
    .find((c) => limpo(c.querySelector('.nome-da-categoria')) === nome)!
    .click();
  await atualizar();
}

async function alvo(nome: string) {
  const b = Array.from(tela.querySelectorAll<HTMLButtonElement>('.alvo')).find(
    (a) => limpo(a.querySelector('.nome-do-alvo')) === nome,
  );
  expect(b, nome).toBeTruthy();
  b!.click();
  await atualizar();
}

async function responder(resposta: 'Sim' | 'Não') {
  Array.from(tela.querySelectorAll<HTMLButtonElement>('.resposta'))
    .find((r) => limpo(r.querySelector('b')) === resposta)!
    .click();
  await atualizar();
}

async function digitar(seletor: string, valor: string) {
  const campo = tela.querySelector<HTMLInputElement>(seletor)!;
  campo.value = valor;
  campo.dispatchEvent(new Event('input'));
  await atualizar();
}

/** "Ver solução sugerida" e as respostas da API: sem aviso repetido e com a solução dada. */
async function verSolucao(s: Solucao) {
  await clicar('Ver solução sugerida');
  http
    .expectOne((r) => r.url === '/api/pendencias/repetido')
    .flush(null, { status: 204, statusText: 'No Content' });
  http.expectOne((r) => r.url === '/api/solucao').flush(s);
  await atualizar();
}

/** As linhas de "O que fazer": título, apoio e se está marcada e apagada. */
function linhasDoQueFazer() {
  return Array.from(tela.querySelectorAll('.o-que-fazer .opcao-da-solucao')).map((o) => {
    const input = o.querySelector('input') as HTMLInputElement;
    return {
      titulo: limpo(o.querySelector('.titulo-da-opcao')),
      apoio: limpo(o.querySelector('.apoio')),
      marcada: input.checked,
      apagada: input.disabled,
    };
  });
}

function linha(titulo: string) {
  return linhasDoQueFazer().find((l) => l.titulo === titulo);
}

async function marcar(titulo: string) {
  const o = Array.from(tela.querySelectorAll('.o-que-fazer .opcao-da-solucao')).find(
    (x) => limpo(x.querySelector('.titulo-da-opcao')) === titulo,
  )!;
  (o.querySelector('input') as HTMLInputElement).click();
  await atualizar();
}

afterEach(() => {
  try {
    http?.verify();
  } finally {
    TestBed.resetTestingModule();
  }
});

// --- Textos (RN-3, RN-7, RN-8 e RN-10) ---

describe('Textos do "Reportar um problema" (041)', () => {
  it('RN-3: a linha da lista e a ordem por horário, quem não sai mais no fim', () => {
    expect(linhaDoAlvo(ALVOS[8])).toEqual({
      nome: 'Micro 1014',
      descricao: 'linha 202 · Laticínios Vertente',
      direita: 'próx. 12:35',
      proxima: true,
    });
    expect(
      linhaDoAlvo(onibus('1003', 'onibus', null, '103', 'Mineração Pedra Alta')).descricao,
    ).toBe('linha 103 · sem mais viagens hoje');
    expect(linhaDoAlvo(ALVOS[4]).descricao).toBe('reserva · na garagem');
    expect(linhaDoAlvo(ALVOS[13])).toEqual({
      nome: 'Adriano Gomes',
      descricao: 'sem viagem hoje · CNH D',
      direita: 'livre',
      proxima: false,
    });
    expect(linhaDoAlvo(ALVOS[14]).direita).toBe('sem mais viagens');
    expect(porHorario(ALVOS.filter((o) => o.tipo === 'motorista')).map((o) => o.rotulo)).toEqual([
      'Thiago Santos',
      'Adriano Gomes',
      'Kátia Dias',
    ]);
  });

  it('RN-8: a frase da tarefa de cada categoria', () => {
    const micro = { tipo: 'veiculo' as const, id: 'v', rotulo: 'micro 1014' };
    const onibus1009 = { tipo: 'veiculo' as const, id: 'v', rotulo: 'ônibus 1009' };
    const thiago = { tipo: 'motorista' as const, id: 'm', rotulo: 'Thiago Santos' };
    expect(fraseDaTarefa('pneu_furado', micro, true)).toBe('Trocar o pneu do micro 1014');
    expect(fraseDaTarefa('quebrou', onibus1009, true)).toBe('Consertar o ônibus 1009 (não liga)');
    expect(fraseDaTarefa('quebrou', onibus1009, false)).toBe('Verificar o defeito do ônibus 1009');
    expect(fraseDaTarefa('ar_condicionado', { ...onibus1009, rotulo: 'ônibus 1003' }, false)).toBe(
      'Consertar o ar-condicionado do ônibus 1003',
    );
    expect(fraseDaTarefa('abastecer', micro, true)).toBe('Abastecer o micro 1014');
    expect(fraseDaTarefa('acidente', { ...onibus1009, rotulo: 'ônibus 1004' }, true)).toBe(
      'Registrar o acidente do ônibus 1004: boletim, seguro e fotos',
    );
    expect(fraseDaTarefa('outro', { ...onibus1009, rotulo: 'ônibus 1004' }, true)).toBe(
      'Verificar o problema do ônibus 1004',
    );
    expect(fraseDaTarefa('motorista_faltou', thiago, true)).toBe(
      'Registrar a falta de Thiago Santos e falar com ele',
    );
    expect(fraseDaTarefa('acidente', thiago, true)).toBe(
      'Falar com Thiago Santos sobre o acidente',
    );
    expect(fraseDaTarefa('outro', thiago, true)).toBe('Verificar o problema com Thiago Santos');
  });

  it('RN-7: a linha de apoio de "Trocar"', () => {
    expect(textoDoTrocar(SOLUCAO_1009, 0)).toBe('1009 → 1007 nas 3 viagens, a partir das 14:10');
    expect(textoDoTrocar(SOLUCAO_1009, 1)).toBe('1009 → 1010 nas 3 viagens, a partir das 14:10');
    expect(textoDoTrocar(SOLUCAO_A, 0)).toBe(
      'Thiago Santos → Adriano Gomes nas viagens 015 (07:05) e 036 (18:05)',
    );
    expect(textoDoTrocar({ ...SOLUCAO_A, afetadas: SOLUCAO_A.afetadas.slice(0, 1) }, 0)).toBe(
      'Thiago Santos → Adriano Gomes na viagem 015 (07:05)',
    );
    expect(textoDoTrocar({ ...BASE, afetadas: [] }, 0)).toBe(
      'Nada a trocar — nenhuma viagem afetada',
    );
    expect(
      textoDoTrocar({ ...SOLUCAO_C, substituto: null, semSubstituto: 'Nenhum ônibus livre…' }, 0),
    ).toBe('Sem substituto livre agora — o tráfego precisa escalar alguém');
  });

  it('RN-7: quem cuida', () => {
    expect(
      quemCuida({ eu: true, papel: null, pessoaId: null, prazo: null }, 'Sr. Lessa', null),
    ).toBe('Sr. Lessa (você)');
    expect(
      quemCuida({ eu: false, papel: 'trafego', pessoaId: 'u', prazo: null }, 'x', 'Júlio Ramos'),
    ).toBe('Júlio Ramos, tráfego');
    expect(
      quemCuida({ eu: false, papel: 'manutencao', pessoaId: null, prazo: null }, 'x', null),
    ).toBe('qualquer pessoa da Oficina');
  });

  it('RN-10: a mensagem final só com as partes que aconteceram', () => {
    const quem = {
      eu: false,
      papel: 'trafego' as const,
      pessoaId: null,
      prazo: '2026-10-06T15:00',
    };
    expect(
      mensagemFinal({
        campo: 'veiculo',
        substituto: SOLUCAO_1009.aptos![0].substituto,
        trocadas: SOLUCAO_1009.afetadas,
        mensagens: 3,
        os: 'OS-0242',
        quemCuida: quem,
        agora: AGORA,
      }),
    ).toBe(
      '✓ Pronto — Ônibus 1007 assume a linha 302 · 3 mensagens enviadas · conserto aberto (OS-0242) · pendência: Tráfego até 15:00',
    );
    expect(
      mensagemFinal({
        campo: 'motorista',
        substituto: SOLUCAO_A.afetadas[0].substituto,
        trocadas: SOLUCAO_A.afetadas.slice(0, 1),
        mensagens: 1,
        os: null,
        quemCuida: { ...quem, prazo: null },
        agora: AGORA,
      }),
    ).toBe(
      '✓ Pronto — Adriano Gomes assume a viagem 015 (07:05) · 1 mensagem enviada · pendência: Tráfego',
    );
  });
});

// --- O modal ---

describe('"Reportar um problema" igual ao design (041)', () => {
  it('CA-1: passo 1 com o topo, a barra, os 7 cartões com ícone e cor, e um toque avança', async () => {
    await montarModal();
    expect(limpo(tela.querySelector('.rotulo-do-modal'))).toBe('Reportar um problema · passo 1 de 3');
    expect(tela.querySelectorAll('.barra span')).toHaveLength(3);
    expect(tela.querySelectorAll('.barra span.feito')).toHaveLength(1);
    expect(limpo(tela.querySelector('h2'))).toBe('O que aconteceu?');
    expect(limpo(tela.querySelector('.sub'))).toBe(
      'Toque numa opção. O sistema cruza com a escala de hoje e sugere o que fazer.',
    );
    const cartoes = Array.from(tela.querySelectorAll('.categoria')).map((c) => [
      limpo(c.querySelector('.nome-da-categoria')),
      Array.from(c.querySelector('.icone-da-categoria')!.classList).find(
        (x) => x !== 'icone-da-categoria',
      ),
      !!c.querySelector('svg'),
    ]);
    expect(cartoes).toEqual([
      ['Pneu furado', 'laranja', true],
      ['Quebrou / não liga', 'vermelho', true],
      ['Ar-condicionado', 'azul', true],
      ['Motorista faltou', 'roxo', true],
      ['Acidente', 'vermelho', true],
      ['Precisa abastecer', 'verde', true],
      ['Outro', 'cinza', true],
    ]);
    expect(botao('Cancelar')).toBeTruthy();
    expect(botao('Continuar')!.disabled).toBe(true);
    expect(tela.textContent).not.toContain('Cenários da demo');

    await categoria('Pneu furado');
    expect(limpo(tela.querySelector('.rotulo-do-modal'))).toBe('Reportar um problema · passo 2 de 3');
    http.expectOne('/api/pendencias/alvos').flush(ALVOS);
  });

  it('CA-1: a manutenção vê 6 cartões, sem "Motorista faltou"', async () => {
    await montarModal('manutencao');
    expect(textos('.nome-da-categoria')).toHaveLength(6);
    expect(textos('.nome-da-categoria')).not.toContain('Motorista faltou');
  });

  it('CA-2: passo 2 por horário, até 8 linhas, a busca com as situações e o "✓ selecionado"', async () => {
    await montarModal();
    await categoria('Pneu furado');
    http.expectOne('/api/pendencias/alvos').flush(ALVOS);
    await atualizar();

    expect(limpo(tela.querySelector('.rotulo-do-modal'))).toBe('Reportar um problema · passo 2 de 3');
    expect(tela.querySelectorAll('.barra span.feito')).toHaveLength(2);
    expect(textos('.chip')).toEqual(['Pneu furado']);
    expect(limpo(tela.querySelector('h2'))).toBe('Com qual ônibus ou motorista?');
    expect(tela.querySelector<HTMLInputElement>('#mv-busca-alvo')!.placeholder).toBe(
      'Prefixo do ônibus ou nome do motorista',
    );
    expect(document.activeElement).toBe(tela.querySelector('#mv-busca-alvo'));
    expect(limpo(tela.querySelector('.titulo-da-lista'))).toBe(
      'Ônibus da escala de hoje · por horário',
    );
    expect(
      Array.from(tela.querySelectorAll('.alvo')).map(
        (a) => `${limpo(a.querySelector('.nome-do-alvo'))} ${limpo(a.querySelector('.direita'))}`,
      ),
    ).toEqual([
      'Micro 1012 próx. 07:05',
      'Ônibus 1017 próx. 07:05',
      'Van 1016 próx. 07:25',
      'Ônibus 1001 próx. 12:35',
      'Micro 1014 próx. 12:35',
      'Micro 1013 próx. 12:40',
      'Ônibus 1002 próx. 12:45',
      'Ônibus 1003 próx. 13:05',
    ]);
    const do1014 = tela.querySelectorAll('.alvo')[4];
    expect(limpo(do1014.querySelector('.descricao'))).toBe('linha 202 · Laticínios Vertente');
    expect(do1014.querySelector('.circulo svg')).toBeTruthy();

    await digitar('#mv-busca-alvo', '1010');
    expect(limpo(tela.querySelector('.titulo-da-lista'))).toBe('Resultados na escala de hoje');
    expect(textos('.alvo .descricao')).toEqual(['reserva · na garagem']);
    await digitar('#mv-busca-alvo', '1011');
    expect(textos('.alvo .descricao')).toEqual(['parado — licença de fretamento vencida']);
    await digitar('#mv-busca-alvo', '1015');
    expect(textos('.alvo .descricao')).toEqual(['na oficina (OS-0238)']);
    await digitar('#mv-busca-alvo', 'zzz');
    expect(limpo(tela.querySelector('.vazio'))).toBe(
      'Nada encontrado na escala de hoje. Confira o prefixo ou o nome.',
    );
    // Com busca, até 10 linhas.
    await digitar('#mv-busca-alvo', '10');
    expect(tela.querySelectorAll('.alvo')).toHaveLength(10);

    await digitar('#mv-busca-alvo', '');
    await alvo('Micro 1014');
    expect(limpo(tela.querySelector('.rotulo-do-modal'))).toBe('Reportar um problema · passo 3 de 3');
    await clicar('Voltar');
    const selecionado = Array.from(tela.querySelectorAll('.alvo')).find(
      (a) => limpo(a.querySelector('.nome-do-alvo')) === 'Micro 1014',
    )!;
    expect(limpo(selecionado.querySelector('.direita'))).toBe('✓ selecionado');
  });

  it('CA-2: em Acidente e Outro, ônibus e motoristas numa lista só, com o ícone separando', async () => {
    await montarModal();
    await categoria('Acidente');
    http.expectOne('/api/pendencias/alvos').flush(ALVOS);
    await atualizar();
    expect(limpo(tela.querySelector('.titulo-da-lista'))).toBe('Da escala de hoje · por horário');
    expect(textos('.nome-do-alvo').slice(0, 3)).toEqual([
      'Micro 1012',
      'Ônibus 1017',
      'Thiago Santos',
    ]);
    const thiago = tela.querySelectorAll('.alvo')[2];
    expect(thiago.querySelector('.circulo svg circle')).toBeTruthy();
  });

  it('CA-3: passo 3 com os chips, "Dá para rodar?", o botão apagado até a resposta e "Cruzando com a escala…"', async () => {
    await montarModal();
    await categoria('Pneu furado');
    http.expectOne('/api/pendencias/alvos').flush(ALVOS);
    await atualizar();
    await alvo('Micro 1014');

    expect(limpo(tela.querySelector('.rotulo-do-modal'))).toBe('Reportar um problema · passo 3 de 3');
    expect(textos('.chip')).toEqual(['Pneu furado', 'Micro 1014']);
    expect(limpo(tela.querySelector('h2'))).toBe('Dá para rodar?');
    expect(textos('.resposta')).toEqual(['Sim dá para rodar', 'Não precisa parar']);
    expect(limpo(tela.querySelector('.observacao'))).toBe('Observação (opcional)');
    expect(tela.querySelector<HTMLTextAreaElement>('#mv-observacao')!.placeholder).toBe(
      'Onde está, o que já foi feito, quem avisou…',
    );
    expect(tela.textContent).not.toContain('Adicionar foto');
    expect(botao('Ver solução sugerida')!.disabled).toBe(true);

    await responder('Não');
    expect(botao('Ver solução sugerida')!.disabled).toBe(false);
    await clicar('Ver solução sugerida');
    expect(botao('Cruzando com a escala…')!.disabled).toBe(true);
    http
      .expectOne((r) => r.url === '/api/pendencias/repetido')
      .flush(null, { status: 204, statusText: 'No Content' });
    http.expectOne((r) => r.url === '/api/solucao').flush(SOLUCAO_B);
    await atualizar();
    expect(limpo(tela.querySelector('h2'))).toBe('Solução sugerida');

    // "← Voltar" volta ao passo 3; o chip do alvo volta ao passo 2.
    await clicar('← Voltar');
    const chip = Array.from(tela.querySelectorAll<HTMLButtonElement>('.chip')).find(
      (c) => limpo(c) === 'Micro 1014',
    )!;
    chip.click();
    await atualizar();
    expect(limpo(tela.querySelector('h2'))).toBe('Com qual ônibus ou motorista?');
  });

  it('CA-3: "Motorista faltou" pede só o detalhe, com o botão ativo; "Outro" com motorista pergunta se pode dirigir', async () => {
    await montarModal();
    await categoria('Motorista faltou');
    http.expectOne('/api/pendencias/alvos').flush(ALVOS);
    await atualizar();
    expect(limpo(tela.querySelector('.titulo-da-lista'))).toBe(
      'Motoristas da escala de hoje · por horário',
    );
    await alvo('Thiago Santos');
    expect(limpo(tela.querySelector('h2'))).toBe('Mais algum detalhe?');
    expect(limpo(tela.querySelector('.quadro'))).toBe(
      'Sem motorista a viagem não sai. Na próxima tela o sistema sugere um substituto livre.',
    );
    expect(botao('Ver solução sugerida')!.disabled).toBe(false);

    await clicar('Voltar');
    await clicar('Voltar');
    await categoria('Outro');
    await alvo('Thiago Santos');
    expect(limpo(tela.querySelector('h2'))).toBe('Ele pode dirigir hoje?');
    expect(textos('.resposta')).toEqual(['Sim pode dirigir', 'Não não vai dirigir']);
  });

  it('RN-1: da ficha, o passo 2 é pulado e o topo vai do passo 1 ao 3', async () => {
    await montarModal('diretor', { alvo: { tipo: 'veiculo', id: 'v1014', rotulo: 'micro 1014' } });
    expect(limpo(tela.querySelector('.rotulo-do-modal'))).toBe('Reportar um problema · passo 1 de 3');
    await categoria('Pneu furado');
    expect(limpo(tela.querySelector('.rotulo-do-modal'))).toBe('Reportar um problema · passo 3 de 3');
    // O chip do alvo da ficha não volta ao passo 2.
    expect(tela.querySelector('span.chip')).toBeTruthy();
    await clicar('Voltar');
    expect(limpo(tela.querySelector('h2'))).toBe('O que aconteceu?');
    http.expectNone('/api/pendencias/alvos');
  });

  it('CA-4: cenário B, o conserto rápido com o ✓ verde, "Trocar" desmarcada que mostra a lista, e "Só registrar"', async () => {
    await montarModal('diretor', { alvo: { tipo: 'veiculo', id: 'v1014', rotulo: 'micro 1014' } });
    await categoria('Pneu furado');
    await responder('Não');
    await verSolucao(SOLUCAO_B);

    expect(limpo(tela.querySelector('.rotulo-do-modal'))).toBe(
      'Reportar um problema · cruzado com a escala de hoje às 06:40',
    );
    expect(limpo(tela.querySelector('h2'))).toBe('Solução sugerida');
    expect(limpo(tela.querySelector('.linha-do-alvo'))).toBe(
      'Pneu furado · Micro 1014 · linha 202 · Laticínios Vertente',
    );
    expect(limpo(tela.querySelector('.linha-do-alvo b'))).toBe('Pneu furado');
    expect(limpo(tela.querySelector('.conserto-rapido'))).toBe(
      'Nenhuma viagem afetada se o pneu for trocado até 12:05',
    );
    expect(limpo(tela.querySelector('.sem-impacto-apoio'))).toBe(
      'Próxima viagem do micro 1014: 12:35, linha 202 (Leandro Fernandes).',
    );
    expect(tela.querySelector('.afetadas')).toBeNull();
    expect(linha('Trocar nas viagens afetadas')).toEqual({
      titulo: 'Trocar nas viagens afetadas',
      apoio: '1014 → 1012 nas 3 viagens, a partir das 12:35',
      marcada: false,
      apagada: false,
    });
    expect(linha('Abrir o conserto na oficina')).toMatchObject({
      marcada: false,
      apoio: 'Corretiva · oficina Própria',
    });
    expect(linha('Abrir pendência')).toEqual({
      titulo: 'Abrir pendência',
      apoio: 'Trocar o pneu do micro 1014',
      marcada: true,
      apagada: true,
    });
    expect(limpo(tela.querySelector('.opcao[aria-checked="true"]'))).toBe('Oficina');
    expect(limpo(tela.querySelector('label[for="mv-prazo-hora"]'))).toBe('Prazo · hoje até');
    expect(tela.querySelector<HTMLInputElement>('#mv-prazo-hora')!.value).toBe('12:05');
    expect(limpo(tela.querySelector('.quem-cuida'))).toBe('qualquer pessoa da Oficina');

    await marcar('Trocar nas viagens afetadas');
    expect(textos('.afetadas .hora')).toEqual(['12:35', '13:25', '21:45']);
    expect(limpo(tela.querySelector('.afetadas li'))).toContain('Linha 202 · viagem 019 · ida');
    expect(limpo(tela.querySelector('.nome-do-substituto'))).toBe('Micro 1012');

    await clicar('Só registrar');
    const aviso = http.expectOne((r) => r.method === 'POST' && r.url === '/api/pendencias');
    expect(aviso.request.body).toMatchObject({ papel: 'manutencao', prazo: '2026-10-06T12:05' });
    aviso.flush({ ...AVISO_1009, id: 'p1014' });
    expect(fechar).toHaveBeenCalledWith({
      id: 'p1014',
      mensagem: 'Problema registrado. Fica nos alertas até alguém decidir.',
    });
  });

  it('CA-6: cenário C, o aviso laranja, as viagens, as notas e a tarefa do ar-condicionado', async () => {
    await montarModal('diretor', { alvo: { tipo: 'veiculo', id: 'v1003', rotulo: 'ônibus 1003' } });
    await categoria('Ar-condicionado');
    await responder('Sim');
    await verSolucao(SOLUCAO_C);

    expect(limpo(tela.querySelector('.aviso-do-contrato'))).toBe(
      'O contrato CT-2024-007 (Mineração Pedra Alta) exige ar-condicionado.',
    );
    expect(tela.querySelector('.aviso-do-contrato svg')).toBeTruthy();
    expect(
      Array.from(tela.querySelectorAll('.afetadas li')).map((l) =>
        limpo(l).replace(/^(\d\d:\d\d).*viagem (\d+).*$/, '$2 ($1)'),
      ),
    ).toEqual(['022 (13:05)', '028 (14:05)', '042 (21:05)', '048 (22:05)']);
    expect(textos('.nota')).toEqual([
      'Em andamento: 012 (chega às 06:50). Não dá para trocar no meio do trajeto.',
      'A viagem 042 (21:05) também tem um alerta: Rogério Campos está com o exame toxicológico vencido.',
    ]);
    expect(linha('Abrir pendência')!.apoio).toBe('Consertar o ar-condicionado do ônibus 1003');
  });

  it('CA-7: cenário A, Thiago Santos, o motorista substituto e "pendência: Eu" na mensagem final', async () => {
    await montarModal('trafego', {
      alvo: { tipo: 'motorista', id: 'm-thiago', rotulo: 'Thiago Santos' },
    });
    await categoria('Motorista faltou');
    await verSolucao(SOLUCAO_A);

    expect(limpo(tela.querySelector('.linha-do-alvo'))).toBe(
      'Motorista faltou · Thiago Santos · linha 401 · Atlas Log — Centro de Distribuição',
    );
    expect(textos('.afetadas .hora')).toEqual(['07:05', '18:05']);
    expect(limpo(tela.querySelector('.substituto .titulo-do-cartao'))).toBe(
      'Motorista substituto sugerido',
    );
    expect(limpo(tela.querySelector('.nome-do-substituto'))).toBe('Adriano Gomes');
    expect(linha('Trocar nas viagens afetadas')!.apoio).toBe(
      'Thiago Santos → Adriano Gomes nas viagens 015 (07:05) e 036 (18:05)',
    );
    expect(linha('Abrir pendência')!.apoio).toBe(
      'Registrar a falta de Thiago Santos e falar com ele',
    );
    expect(limpo(tela.querySelector('.opcao[aria-checked="true"]'))).toBe('Tráfego');

    await clicar('Eu');
    expect(limpo(tela.querySelector('.quem-cuida'))).toBe('Sr. Lessa (você)');
    await clicar('Resolver agora');
    const pedido = http.expectOne('/api/solucao/aplicar');
    expect(pedido.request.body.aviso).toMatchObject({
      eu: true,
      papel: null,
      motoristaId: 'm-thiago',
    });
    pedido.flush({ pendencia: 'pA', mensagem: 'Feito…', os: null, motoristas: [], clientes: [] });
    const fim = fechar.mock.calls[0][0] as { mensagem: string };
    expect(
      fim.mensagem.startsWith(
        '✓ Pronto — Adriano Gomes assume as viagens 015 (07:05) e 036 (18:05)',
      ),
    ).toBe(true);
    expect(fim.mensagem.endsWith('pendência: Eu')).toBe(true);
  });

  it('CA-8: acidente no 1004 vem com "Eu"; precisa abastecer no 1014, com o Tráfego', async () => {
    await montarModal('diretor', { alvo: { tipo: 'veiculo', id: 'v1004', rotulo: 'ônibus 1004' } });
    await categoria('Acidente');
    await responder('Não');
    await verSolucao({ ...BASE, afetadas: [], nenhuma: 'Nenhuma viagem de hoje é afetada.' });
    expect(limpo(tela.querySelector('.opcao[aria-checked="true"]'))).toBe('Eu');
    expect(limpo(tela.querySelector('.quem-cuida'))).toBe('Sr. Lessa (você)');
    expect(linha('Abrir pendência')!.apoio).toBe(
      'Registrar o acidente do ônibus 1004: boletim, seguro e fotos',
    );
    expect(limpo(tela.querySelector('.nenhuma'))).toBe('Nenhuma viagem de hoje é afetada.');
    expect(linha('Trocar nas viagens afetadas')).toMatchObject({
      apoio: 'Nada a trocar — nenhuma viagem afetada',
      apagada: true,
    });
    expect(limpo(tela.querySelector('.linha-do-alvo'))).toBe(
      'Acidente · Ônibus 1004 · sem viagem hoje',
    );

    TestBed.resetTestingModule();
    await montarModal('diretor', { alvo: { tipo: 'veiculo', id: 'v1014', rotulo: 'micro 1014' } });
    await categoria('Precisa abastecer');
    await responder('Não');
    await verSolucao({ ...SOLUCAO_B, consertoRapido: 'x' });
    expect(limpo(tela.querySelector('.opcao[aria-checked="true"]'))).toBe('Tráfego');
    expect(limpo(tela.querySelector('.conserto-rapido'))).toBe(
      'Nenhuma viagem afetada se for abastecido até 12:05',
    );
  });
});

describe('"Ver solução sugerida" do aviso do 1009 igual ao design (041)', () => {
  async function abrir(perfil = 'diretor', s: Solucao = SOLUCAO_1009) {
    await montarPainel(perfil);
    http.expectOne('/api/solucao/avisos/p1009').flush(s);
    await atualizar();
  }

  it('CA-5: sem os passos e sem "← Voltar", as viagens, o substituto, as prévias abertas, o conserto e o Tráfego do Júlio', async () => {
    await abrir();
    expect(tela.querySelector('.barra')).toBeNull();
    expect(botao('← Voltar')).toBeUndefined();
    expect(limpo(tela.querySelector('.linha-do-alvo'))).toBe(
      'Quebrou / não liga · Ônibus 1009 · linha 302 · Metalúrgica Ferrovale',
    );
    const primeira = tela.querySelector('.afetadas li')!;
    expect(limpo(primeira.querySelector('.hora'))).toBe('14:10');
    expect(limpo(primeira.querySelector('.onde span'))).toBe('Linha 302 · viagem 031 · ida');
    expect(limpo(primeira.querySelector('.quem'))).toBe(
      'Bruno Carvalho · Ônibus 1009 · Contagem (Cidade Industrial) → Ferrovale',
    );
    expect(textos('.afetadas .hora')).toEqual(['14:10', '15:05', '23:53']);
    expect(limpo(tela.querySelector('.substituto .titulo-do-cartao'))).toBe(
      'Veículo substituto sugerido',
    );
    expect(limpo(tela.querySelector('.nome-do-substituto'))).toBe('Ônibus 1007');
    expect(limpo(tela.querySelector('.substituto .motivo'))).toBe(
      '46 lugares, 2023. Atende ao contrato e está livre nos 3 horários.',
    );
    expect(linha('Trocar nas viagens afetadas')).toMatchObject({
      marcada: true,
      apoio: '1009 → 1007 nas 3 viagens, a partir das 14:10',
    });
    expect(linha('Avisar os motoristas pelo WhatsApp')).toMatchObject({
      marcada: true,
      apoio: 'Para Bruno Carvalho e Vinícius Lima',
    });
    expect(limpo(tela.querySelector('.previa-dos-motoristas .texto-da-previa'))).toContain(
      '*1007*',
    );
    expect(linha('Avisar o cliente')).toMatchObject({
      marcada: true,
      apoio: 'Para Sílvia Rangel · Metalúrgica Ferrovale',
    });
    expect(limpo(tela.querySelector('.previa-do-cliente .texto-da-previa'))).toBe(
      'Olá, Sílvia. … ônibus 1007.',
    );
    expect(limpo(tela.querySelector('.conserto-aberto'))).toBe(
      'Conserto já aberto: OS-0241 (em diagnóstico). Ver ordem de serviço',
    );
    expect(linha('Abrir pendência')!.apoio).toBe('Consertar o ônibus 1009 (não liga)');
    expect(limpo(tela.querySelector('.opcao[aria-checked="true"]'))).toBe('Tráfego');
    expect(limpo(tela.querySelector('.quem-cuida'))).toBe('Júlio Ramos, tráfego');
  });

  it('CA-5: "Ou usar" troca o substituto, o título, a linha de "Trocar" e as prévias; voltando, "Resolver agora" manda o 1007', async () => {
    await abrir();
    await clicar('Ou usar Ônibus 1010');
    expect(limpo(tela.querySelector('.substituto .titulo-do-cartao'))).toBe('Substituto escolhido');
    expect(limpo(tela.querySelector('.nome-do-substituto'))).toBe('Ônibus 1010');
    expect(linha('Trocar nas viagens afetadas')!.apoio).toBe(
      '1009 → 1010 nas 3 viagens, a partir das 14:10',
    );
    expect(limpo(tela.querySelector('.previa-do-cliente .texto-da-previa'))).toBe(
      'Olá, Sílvia. … ônibus 1010.',
    );

    await clicar('Voltar para Ônibus 1007 (sugestão)');
    expect(limpo(tela.querySelector('.substituto .titulo-do-cartao'))).toBe(
      'Veículo substituto sugerido',
    );
    await clicar('Resolver agora');
    const pedido = http.expectOne('/api/solucao/aplicar');
    expect(pedido.request.body.viagens.map((v: { substituto: string }) => v.substituto)).toEqual([
      'v1007',
      'v1007',
      'v1007',
    ]);
    pedido.flush({
      pendencia: 'p1009',
      mensagem: 'Feito…',
      os: null,
      motoristas: SOLUCAO_1009.aptos![0].mensagensAosMotoristas,
      clientes: SOLUCAO_1009.aptos![0].mensagensAoCliente,
    });
    await atualizar();
    expect(limpo(tela.querySelector('.feito'))).toBe(
      '✓ Pronto — Ônibus 1007 assume a linha 302 · 3 mensagens enviadas · pendência: Tráfego',
    );
  });

  it('CA-5: com o segundo apto escolhido, "Resolver agora" troca pelo 1010', async () => {
    await abrir();
    await clicar('Ou usar Ônibus 1010');
    await clicar('Resolver agora');
    const pedido = http.expectOne('/api/solucao/aplicar');
    expect(
      pedido.request.body.viagens.every((v: { substituto: string }) => v.substituto === 'v1010'),
    ).toBe(true);
    pedido.flush({ pendencia: 'p1009', mensagem: 'x', os: null, motoristas: [], clientes: [] });
    expect(fechar).toHaveBeenCalledWith({
      mensagem: '✓ Pronto — Ônibus 1010 assume a linha 302 · pendência: Tráfego',
      mudou: true,
    });
  });

  it('CA-9: o administrativo não vê "Trocar" nem "Avisar"; o resto segue o CA-5', async () => {
    await abrir('administrativo', {
      ...SOLUCAO_1009,
      trocar: ESCONDIDA,
      avisarMotoristas: ESCONDIDA,
      avisarCliente: ESCONDIDA,
    });
    expect(linhasDoQueFazer().map((l) => l.titulo)).toEqual(['Abrir pendência']);
    expect(textos('.afetadas .hora')).toEqual(['14:10', '15:05', '23:53']);
    expect(limpo(tela.querySelector('.nome-do-substituto'))).toBe('Ônibus 1007');
    expect(limpo(tela.querySelector('.conserto-aberto'))).toContain('OS-0241');
    expect(botao('Resolver agora')).toBeUndefined();
    expect(botao('Só registrar')).toBeTruthy();
  });

  it('CA-9: o cliente não tem o botão (016b)', () => {
    expect(podeAvisar(permissoesDoPerfil('cliente'))).toBe(false);
    expect(podeAvisar(permissoesDoPerfil('diretor'))).toBe(true);
  });

  it('RN-5: "Só registrar" no painel sem mudar quem cuida fecha com a mensagem, sem gravar', async () => {
    await abrir();
    await clicar('Só registrar');
    expect(fechar).toHaveBeenCalledWith({
      mensagem: 'Problema registrado. Fica nos alertas até alguém decidir.',
      mudou: false,
    });
  });
});

describe('Estados (041, CA-11)', () => {
  it('a busca lenta mostra linhas-esqueleto com círculo e duas linhas; a falha, "Tentar de novo"', async () => {
    await montarModal();
    await categoria('Pneu furado');
    const esqueletos = tela.querySelectorAll('.esqueleto-do-alvo');
    expect(esqueletos.length).toBeGreaterThan(0);
    expect(esqueletos[0].querySelector('.circulo')).toBeTruthy();
    expect(esqueletos[0].querySelectorAll('.esqueleto')).toHaveLength(2);
    http.expectOne('/api/pendencias/alvos').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(limpo(tela.querySelector('.estado p'))).toBe(
      'Não foi possível carregar os ônibus e motoristas.',
    );
    await clicar('Tentar de novo');
    http.expectOne('/api/pendencias/alvos').flush(ALVOS);
  });

  it('a solução lenta mostra os cartões e "O que fazer" em esqueleto, e "Só registrar" já funciona', async () => {
    await montarModal('diretor', { alvo: { tipo: 'veiculo', id: 'v1014', rotulo: 'micro 1014' } });
    await categoria('Pneu furado');
    await responder('Não');
    await clicar('Ver solução sugerida');
    http
      .expectOne((r) => r.url === '/api/pendencias/repetido')
      .flush(null, { status: 204, statusText: 'No Content' });
    const solucao = http.expectOne((r) => r.url === '/api/solucao');
    await new Promise((r) => setTimeout(r, 900));
    await atualizar();
    expect(tela.querySelectorAll('.cartoes .esqueleto').length).toBeGreaterThan(0);
    expect(tela.querySelectorAll('.o-que-fazer .esqueleto').length).toBeGreaterThan(0);
    await clicar('Só registrar');
    http
      .expectOne((r) => r.method === 'POST' && r.url === '/api/pendencias')
      .flush({ ...AVISO_1009, id: 'p1' });
    expect(fechar).toHaveBeenCalled();
    solucao.flush(SOLUCAO_B);
  });

  it('o cálculo que falha mostra a mensagem no cartão das viagens, com "Tentar de novo"', async () => {
    await montarPainel();
    http.expectOne('/api/solucao/avisos/p1009').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(limpo(tela.querySelector('.viagens .falha-da-solucao p'))).toBe(
      'Não foi possível calcular a solução agora.',
    );
    await clicar('Tentar de novo');
    http.expectOne('/api/solucao/avisos/p1009').flush(SOLUCAO_1009);
  });

  it('a rede que cai no "Resolver agora" mostra a mensagem em vermelho acima do rodapé e mantém as escolhas', async () => {
    await montarPainel();
    http.expectOne('/api/solucao/avisos/p1009').flush(SOLUCAO_1009);
    await atualizar();
    await marcar('Avisar o cliente');
    await clicar('Resolver agora');
    http
      .expectOne('/api/solucao/aplicar')
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    await atualizar();
    const falha = tela.querySelector('.falha')!;
    expect(limpo(falha)).toBe(
      'Não foi possível aplicar a solução agora. Verifique sua conexão e tente de novo.',
    );
    expect(falha.nextElementSibling?.classList).toContain('rodape');
    expect(linha('Avisar o cliente')!.marcada).toBe(false);
    expect(linha('Trocar nas viagens afetadas')!.marcada).toBe(true);
  });

  it('a escala mudada por outra pessoa aparece no lugar do aviso laranja', async () => {
    await montarPainel();
    http
      .expectOne('/api/solucao/avisos/p1009')
      .flush({ ...SOLUCAO_1009, avisos: ['Aviso do contrato.'] });
    await atualizar();
    await clicar('Resolver agora');
    http
      .expectOne('/api/solucao/aplicar')
      .flush(
        { title: 'A escala mudou. A solução foi atualizada.' },
        { status: 409, statusText: 'Conflict' },
      );
    await atualizar();
    http
      .expectOne('/api/solucao/avisos/p1009')
      .flush({ ...SOLUCAO_1009, avisos: ['Aviso do contrato.'] });
    await atualizar();
    expect(limpo(tela.querySelector('.aviso-laranja'))).toBe(
      'A escala mudou. A solução foi atualizada.',
    );
    expect(tela.querySelector('.aviso-do-contrato')).toBeNull();
    expect(tela.querySelector('.falha')).toBeNull();
  });
});

describe('Mensagem final (041, RN-10)', () => {
  it('aparece por 12 segundos com "Ver o aviso"', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    vi.spyOn(TestBed.inject(Dialog), 'open').mockReturnValue({
      closed: of({ id: 'p9', mensagem: '✓ Pronto — pendência: Oficina' }),
    } as never);
    const mostrar = vi.spyOn(TestBed.inject(AvisosService), 'mostrar');
    await TestBed.inject(AvisarUmProblema).abrir();
    expect(mostrar).toHaveBeenCalledWith({
      texto: '✓ Pronto — pendência: Oficina',
      acao: { rotulo: 'Ver o aviso', rota: ['/pendencias', 'p9'] },
      duracaoMs: 12_000,
    });
  });
});
