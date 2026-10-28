import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { ListaDeViagens } from './lista-de-viagens';
import { PainelDaViagem } from './painel-da-viagem';
import {
  EntradaDoHistoricoDaViagem,
  ResumoDaViagem,
  edicaoDaViagem,
  fraseDaEntrada,
  linhasDaEntradaDaViagem,
  podeCriarViagem,
} from './viagem';
import { acessoDeTeste, permissoesDoPerfil } from '../nucleo/permissoes-de-teste';

/** O relógio da demo: terça, 06/10/2026, 06:40 em Brasília. */
const RELOGIO_DA_DEMO = { agora: () => new Date('2026-10-06T09:40:00Z') };
const HOJE = '2026-10-06';
const AMANHA = '2026-10-07';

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
    saidaPrevista: '18:05',
    chegadaPrevista: '18:30',
    saidaReal: status === 'concluida' ? '05:12' : null,
    contratoId: 'ct9',
    contrato: 'CT-2025-009',
    clienteId: 'c9',
    cliente: 'Atlas Log',
    linhaId: 'l402',
    linha: '402',
    turno: 'ADM',
    sentido: 'volta',
    tipo: 'regular',
    veiculoId: 'o1016',
    veiculo: '1016',
    motoristaId: 'mPaulo',
    motorista: 'Paulo Barbosa',
    passageirosEmbarcados: status === 'concluida' ? 30 : null,
    passageirosPrevistos: 13,
    status,
    atrasoMin: 0,
    acimaDaTolerancia: false,
    motivo: null,
    ...extra,
  } as ResumoDaViagem;
}

const V037 = viagem('037', AMANHA, 'programada');
const V004 = viagem('004', HOJE, 'concluida', {
  saidaPrevista: '05:10',
  linhaId: 'l102',
  linha: '102',
  cliente: 'Mineração Pedra Alta',
  atrasoMin: 14,
  acimaDaTolerancia: true,
});

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

describe('Criar, editar e corrigir: regras e textos (demanda 018d)', () => {
  it('RN-6, RN-8, RN-11 e RN-15: "Editar" na marcada, "Corrigir" na concluída, nada nas outras', () => {
    expect(edicaoDaViagem(V037, HOJE, permissoesDoPerfil('trafego'))).toBe('editar');
    expect(edicaoDaViagem(viagem('053', HOJE, 'programada'), HOJE, permissoesDoPerfil('diretor'))).toBe('editar');
    expect(edicaoDaViagem(V004, HOJE, permissoesDoPerfil('administrador'))).toBe('corrigir');
    // CA-11: em andamento, não realizada, cancelada e programada de ontem.
    expect(edicaoDaViagem(viagem('010', HOJE, 'em_andamento'), HOJE, permissoesDoPerfil('diretor'))).toBeNull();
    expect(edicaoDaViagem(viagem('015', HOJE, 'nao_realizada'), HOJE, permissoesDoPerfil('diretor'))).toBeNull();
    expect(edicaoDaViagem(viagem('053', HOJE, 'cancelada'), HOJE, permissoesDoPerfil('diretor'))).toBeNull();
    expect(edicaoDaViagem(viagem('020', '2026-10-05', 'programada'), HOJE, permissoesDoPerfil('diretor'))).toBeNull();
    // CA-12: o administrativo só vê.
    expect(edicaoDaViagem(V037, HOJE, permissoesDoPerfil('administrativo'))).toBeNull();
    expect(podeCriarViagem(permissoesDoPerfil('administrativo'))).toBe(false);
    expect(podeCriarViagem(permissoesDoPerfil('manutencao'))).toBe(false);
    expect(['administrador', 'diretor', 'trafego'].every((p) => podeCriarViagem(permissoesDoPerfil(p)))).toBe(true);
  });

  it('RN-12: "Criou a viagem", "Alterou a viagem" com Motorista e "Corrigiu a viagem (motivo)"', () => {
    const base: EntradaDoHistoricoDaViagem = {
      ocorridoEm: '2026-10-06T09:45:00Z',
      autorNome: 'Júlio Ramos',
      operacao: 'criacao',
      alteracoes: [
        { campo: 'tipo', antes: null, depois: 'extra' },
        { campo: 'data', antes: null, depois: AMANHA },
        { campo: 'sentido', antes: null, depois: 'volta' },
      ],
      motivo: null,
      detalhe: { acao: 'criacao' },
    };
    expect(fraseDaEntrada(base)).toBe('Criou a viagem');
    expect(linhasDaEntradaDaViagem(base)).toEqual([
      'Tipo: — → Extra',
      'Data: — → 07/10/2026',
      'Sentido: — → Volta',
    ]);
    const alterou = {
      ...base,
      operacao: 'alteracao',
      alteracoes: [{ campo: 'motorista', antes: 'Paulo Barbosa', depois: 'Anderson Rodrigues' }],
      detalhe: { acao: 'edicao' },
    };
    expect(fraseDaEntrada(alterou)).toBe('Alterou a viagem');
    expect(linhasDaEntradaDaViagem(alterou)).toEqual([
      'Motorista: Paulo Barbosa → Anderson Rodrigues',
    ]);
    const corrigiu = {
      ...base,
      operacao: 'alteracao',
      motivo: 'Horário anotado errado pelo motorista',
      alteracoes: [
        { campo: 'chegadaReal', antes: '06:04', depois: '05:58' },
        { campo: 'atrasoMin', antes: '14', depois: '8' },
      ],
      detalhe: { acao: 'correcao' },
    };
    expect(fraseDaEntrada(corrigiu)).toBe(
      'Corrigiu a viagem (Horário anotado errado pelo motorista)',
    );
    expect(linhasDaEntradaDaViagem(corrigiu)).toEqual([
      'Chegada real: 06:04 → 05:58',
      'Atraso: 14 min → 8 min',
    ]);
  });
});

// 032b: os testes do painel "Nova viagem", "Editar" e "Corrigir" e dos avisos de criar e editar passaram para
// viagens-032b.spec.ts, com os painéis, os cartões de sugestão e os textos do design 1b.

describe('Lista e painel com criar, editar e corrigir (demanda 018d)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil: string) {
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

  afterEach(() => {
    http.verify();
    document.querySelectorAll('.cdk-overlay-container').forEach((c) => (c.innerHTML = ''));
  });

  const linha = (numero: string) =>
    Array.from(tela.querySelectorAll('.linha.clicavel')).find(
      (l) => texto(l.querySelector('.numero')) === numero,
    )!;

  it('CA-2 e CA-5: "Nova viagem" para o tráfego; a nova com o selo "nova" e "Motorista a definir" (032a)', async () => {
    await abrir('/viagens?aba=marcadas', 'trafego');
    const nova = viagem('053', AMANHA, 'programada', {
      tipo: 'extra',
      nova: true,
      motorista: null,
      motoristaId: null,
    });
    http.expectOne('/api/viagens?aba=marcadas&excluidas=true').flush([V037, nova]);
    await atualizar();
    expect(Array.from(tela.querySelectorAll('.cabecalho button')).map(texto)).toContain(
      'Nova viagem',
    );
    const l053 = linha('053');
    // 032a, RN-16: "nova" em minúscula abaixo do nº, e a extra no turno, sem o selo "Extra".
    expect(texto(l053.querySelector('.selo-nova'))).toBe('nova');
    expect(texto(l053.querySelector('.turno'))).toBe('ADM · volta · extra');
    expect(texto(l053.querySelector('.selo-a-definir'))).toBe('Motorista a definir');
    expect(linha('037').querySelector('.selo-nova')).toBeNull();
  });

  it('CA-12: o administrativo não vê "Nova viagem"; a linha não tem o "⋯" (032a, RN-17)', async () => {
    await abrir('/viagens?aba=marcadas', 'administrativo');
    http.expectOne('/api/viagens?aba=marcadas&excluidas=true').flush([V037]);
    await atualizar();
    expect(Array.from(tela.querySelectorAll('.cabecalho button')).map(texto)).not.toContain(
      'Nova viagem',
    );
    expect(linha('037').querySelector('.mais')).toBeNull();
  });
});
