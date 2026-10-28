import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { EspelhoDoPonto } from './espelho-do-ponto';
import { ListaDoPonto } from './lista-do-ponto';
import {
  Espelho,
  MesDoPonto,
  ResultadoDaImportacao,
  SituacaoDoMes,
  TotaisDoMotorista,
  incompletosNaFrase,
  nomeDaPlanilha,
  nomeDoAnexo,
  podeFecharPonto,
  podeReabrirPonto,
  seloDoFechamento,
} from './ponto-api';
import { acessoDeTeste, permissoesDoPerfil } from '../nucleo/permissoes-de-teste';

/** 26/10/2026 em São Paulo. */
const AGORA = new Date('2026-10-26T12:00:00Z');

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

function motorista(
  dados: Partial<TotaisDoMotorista> & Pick<TotaisDoMotorista, 'id' | 'nome'>,
): TotaisDoMotorista {
  return {
    cpf: '***.***.*41-07',
    dias: 20,
    trabalhado: 8000,
    extraUtil: 0,
    extraDomingo: 0,
    noturno: 0,
    incompletos: 0,
    foraDoPonto: 0,
    infracoes: 0,
    ...dados,
  };
}

const ABERTO: SituacaoDoMes = { fechado: false, fechadoEm: null, fechadoPor: null };
/** 05/10/2026 às 09:00 em São Paulo. */
const FECHADO: SituacaoDoMes = {
  fechado: true,
  fechadoEm: '2026-10-05T12:00:00Z',
  fechadoPor: 'Patrícia Moura',
};

const COM_INCOMPLETO: MesDoPonto = {
  mes: '2026-09',
  temBatidas: true,
  ultimaImportacao: null,
  regras: {
    jornadaDiaria: 480,
    extraUtil: 50,
    extraDomingo: 100,
    noturnoInicio: '22:00',
    noturnoFim: '05:00',
    horaNoturna: '52:30',
  },
  motoristas: [
    motorista({ id: 'm1', nome: 'Caio Barros', incompletos: 1 }),
    motorista({ id: 'm2', nome: 'Paulo Barbosa', infracoes: 3 }),
  ],
  situacao: ABERTO,
};

const SEM_PENDENCIA: MesDoPonto = {
  ...COM_INCOMPLETO,
  motoristas: [
    motorista({ id: 'm1', nome: 'Caio Barros' }),
    motorista({ id: 'm2', nome: 'Paulo Barbosa', infracoes: 3 }),
  ],
};

const FECHADO_EM_SETEMBRO: MesDoPonto = { ...SEM_PENDENCIA, situacao: FECHADO };

describe('Contas do fechamento do ponto (demanda 047d)', () => {
  it('o selo, o nome da planilha, a frase da RN-1 e quem fecha e reabre', () => {
    expect(seloDoFechamento(FECHADO)).toBe('Fechado em 05/10 por Patrícia Moura');
    expect(nomeDaPlanilha('2026-09', true)).toBe('ponto-2026-09.xlsx');
    expect(nomeDaPlanilha('2026-09', false)).toBe('ponto-2026-09-PREVIA.xlsx');
    expect(nomeDoAnexo('attachment; filename="ponto-2026-09-PREVIA.xlsx"')).toBe(
      'ponto-2026-09-PREVIA.xlsx',
    );
    expect(nomeDoAnexo(null)).toBeNull();
    expect(incompletosNaFrase(3)).toBe(
      'Ainda há 3 dias incompletos. Complete ou desconsidere antes de fechar.',
    );
    expect(incompletosNaFrase(1)).toBe(
      'Ainda há 1 dia incompleto. Complete ou desconsidere antes de fechar.',
    );
    expect(['administrador', 'administrativo', 'diretor'].filter((p) => podeFecharPonto(permissoesDoPerfil(p)))).toEqual([
      'administrador',
      'administrativo',
    ]);
    expect(['administrador', 'administrativo', 'diretor'].filter((p) => podeReabrirPonto(permissoesDoPerfil(p)))).toEqual([
      'administrador',
    ]);
  });
});

describe('Fechar o mês, reabrir e exportar (demanda 047d)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;

  async function abrir(url: string, perfil: string) {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useValue: { agora: () => AGORA } },
        provideRouter([
          { path: 'ponto', component: ListaDoPonto },
          { path: 'ponto/:motorista', component: EspelhoDoPonto },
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
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
    tela = harness.routeNativeElement as HTMLElement;
  }

  function texto(el: Element | null): string {
    return (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  }

  function botao(rotulo: string): HTMLButtonElement | undefined {
    return Array.from(document.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    );
  }

  function noModal(rotulo: string): HTMLButtonElement | undefined {
    return Array.from(document.querySelectorAll<HTMLButtonElement>('.modal button')).find(
      (b) => texto(b) === rotulo,
    );
  }

  async function abrirSetembro(perfil: string, dados: MesDoPonto) {
    await abrir('/ponto?mes=2026-09', perfil);
    http.expectOne('/api/ponto?mes=2026-09').flush(dados);
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-1: com dia incompleto, "Fechar o mês" mostra a mensagem da RN-1 com o número, sem chamar a API', async () => {
    await abrirSetembro('administrativo', COM_INCOMPLETO);
    expect(texto(tela.querySelector('.situacao-do-mes'))).toBe('Aberto para ajustes');
    botao('Fechar o mês')!.click();
    await atualizar();
    expect(texto(document.querySelector('.modal h2'))).toBe('Ainda não dá para fechar setembro');
    expect(texto(document.querySelector('.modal [role=alert]'))).toBe(
      'Ainda há 1 dia incompleto. Complete ou desconsidere antes de fechar.',
    );
    expect(texto(document.querySelector('.modal .corpo'))).toContain(
      'Infrações não impedem o fechamento',
    );
    noModal('Voltar')!.click();
    await atualizar();
    expect(document.querySelector('.modal')).toBeNull();
  });

  it('CA-2: sem pendência, fecha; os botões mudam, a importação desliga e aparece o selo', async () => {
    await abrirSetembro('administrativo', SEM_PENDENCIA);
    botao('Fechar o mês')!.click();
    await atualizar();
    expect(texto(document.querySelector('.modal h2'))).toBe('Fechar setembro de 2026?');
    expect(texto(document.querySelector('.modal .aviso-box.grave'))).toBe(
      'O mês tem 3 infrações. Elas vão para a planilha.',
    );
    noModal('Fechar o mês')!.click();
    const pedido = http.expectOne('/api/ponto/meses/2026-09/fechamento');
    expect(pedido.request.method).toBe('POST');
    pedido.flush(FECHADO);
    await atualizar();
    http.expectOne('/api/ponto?mes=2026-09').flush(FECHADO_EM_SETEMBRO);
    await atualizar();

    expect(document.querySelector('.modal')).toBeNull();
    expect(texto(tela.querySelector('.situacao-do-mes'))).toBe(
      'Fechado em 05/10 por Patrícia Moura',
    );
    expect(botao('Fechar o mês')).toBeUndefined();
    // CA-6: o administrativo fecha, mas não reabre.
    expect(botao('Reabrir mês')).toBeUndefined();
    expect(botao('Importar arquivo do relógio')!.disabled).toBe(true);
    expect(botao('Exportar planilha')).toBeDefined();
  });

  it('CA-1: se a API recusa (o mês mudou depois de carregado), mostra a mensagem dela', async () => {
    await abrirSetembro('administrador', SEM_PENDENCIA);
    botao('Fechar o mês')!.click();
    await atualizar();
    noModal('Fechar o mês')!.click();
    http
      .expectOne('/api/ponto/meses/2026-09/fechamento')
      .flush(
        { title: 'Ainda há 2 dias incompletos. Complete ou desconsidere antes de fechar.' },
        { status: 422, statusText: 'Unprocessable' },
      );
    await atualizar();
    expect(texto(document.querySelector('.modal h2'))).toBe('Ainda não dá para fechar setembro');
    expect(texto(document.querySelector('.modal [role=alert]'))).toBe(
      'Ainda há 2 dias incompletos. Complete ou desconsidere antes de fechar.',
    );
  });

  it('CA-4: reabrir sem motivo fica bloqueado; com motivo, reabre e volta a aceitar a importação', async () => {
    await abrirSetembro('administrador', FECHADO_EM_SETEMBRO);
    expect(botao('Fechar o mês')).toBeUndefined();
    botao('Reabrir mês')!.click();
    await atualizar();
    expect(texto(document.querySelector('.modal h2'))).toBe('Reabrir setembro de 2026');
    const reabrir = noModal('Reabrir')!;
    expect(reabrir.disabled).toBe(true);
    const motivo = document.querySelector<HTMLTextAreaElement>('#motivo-da-reabertura')!;
    motivo.value = '   ';
    motivo.dispatchEvent(new Event('input'));
    await atualizar();
    expect(reabrir.disabled).toBe(true);
    motivo.value = 'A contabilidade pediu a correção de um dia';
    motivo.dispatchEvent(new Event('input'));
    await atualizar();
    expect(reabrir.disabled).toBe(false);
    reabrir.click();
    const pedido = http.expectOne('/api/ponto/meses/2026-09/reabertura');
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({ motivo: 'A contabilidade pediu a correção de um dia' });
    pedido.flush(ABERTO);
    await atualizar();
    http.expectOne('/api/ponto?mes=2026-09').flush(SEM_PENDENCIA);
    await atualizar();
    expect(texto(tela.querySelector('.situacao-do-mes'))).toBe('Aberto para ajustes');
    expect(botao('Importar arquivo do relógio')!.disabled).toBe(false);
    expect(botao('Fechar o mês')).toBeDefined();
  });

  it('CA-5 e CA-6: o diretor só exporta; o mês aberto sai como prévia, com o nome do arquivo', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:planilha');
    URL.revokeObjectURL = vi.fn();
    const baixados: string[] = [];
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      baixados.push(this.download);
    });
    await abrirSetembro('diretor', COM_INCOMPLETO);
    expect(botao('Fechar o mês')).toBeUndefined();
    expect(botao('Reabrir mês')).toBeUndefined();
    expect(botao('Importar arquivo do relógio')).toBeUndefined();

    botao('Exportar planilha')!.click();
    await atualizar();
    expect(texto(document.querySelector('.modal .corpo'))).toContain(
      'Vai baixar ponto-2026-09-PREVIA.xlsx',
    );
    expect(texto(document.querySelector('.modal .aviso-box.aviso'))).toBe(
      'O mês ainda está aberto, então o arquivo sai como prévia.',
    );
    noModal('Baixar planilha')!.click();
    const pedido = http.expectOne('/api/ponto/meses/2026-09/planilha');
    expect(pedido.request.method).toBe('GET');
    expect(pedido.request.responseType).toBe('blob');
    pedido.flush(new Blob(['xlsx']), {
      headers: { 'Content-Disposition': 'attachment; filename="ponto-2026-09-PREVIA.xlsx"' },
    });
    await atualizar();
    expect(baixados).toEqual(['ponto-2026-09-PREVIA.xlsx']);
    expect(document.querySelector('.modal')).toBeNull();
    clique.mockRestore();
  });

  it('CA-5: no mês fechado, o arquivo sai sem "PREVIA"; o erro fica no modal', async () => {
    await abrirSetembro('administrativo', FECHADO_EM_SETEMBRO);
    botao('Exportar planilha')!.click();
    await atualizar();
    expect(texto(document.querySelector('.modal .corpo'))).toContain(
      'Vai baixar ponto-2026-09.xlsx',
    );
    expect(document.querySelector('.modal .aviso-box.aviso')).toBeNull();
    noModal('Baixar planilha')!.click();
    http
      .expectOne('/api/ponto/meses/2026-09/planilha')
      .flush(new Blob([]), { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(texto(document.querySelector('.modal [role=alert]'))).toContain(
      'Não foi possível concluir agora',
    );
  });

  it('CA-3: a prévia da importação conta as batidas em mês fechado', async () => {
    await abrirSetembro('administrador', SEM_PENDENCIA);
    botao('Importar arquivo do relógio')!.click();
    await atualizar();
    const entrada = document.querySelector<HTMLInputElement>('.modal input[type=file]')!;
    Object.defineProperty(entrada, 'files', {
      value: [new File(['afd'], 'AFD.txt', { type: 'text/plain' })],
    });
    entrada.dispatchEvent(new Event('change'));
    await atualizar();
    const previa: ResultadoDaImportacao = {
      arquivo: 'AFD.txt',
      lidas: 50,
      novas: 2,
      repetidas: 0,
      naoReconhecidas: 0,
      naoReconhecidos: [],
      emMesFechado: 48,
    };
    http.expectOne('/api/ponto/importacoes/previa').flush(previa);
    await atualizar();
    const contas = Array.from(document.querySelectorAll('.contas > div'));
    expect(texto(contas[3].querySelector('strong'))).toBe('48');
    expect(texto(contas[3].querySelector('span'))).toBe('em mês fechado');
    expect(texto(document.querySelector('.modal .corpo'))).toContain(
      'As batidas de mês fechado também não',
    );
    noModal('Importar 2 batidas')!.click();
    http.expectOne('/api/ponto/importacoes').flush(previa);
    await atualizar();
    expect(texto(document.querySelector('.modal [role=status]'))).toBe(
      'Importado. 2 batidas novas · 0 repetidas · 0 não reconhecidas · 48 em mês fechado.',
    );
    http.expectOne('/api/ponto?mes=2026-09').flush(SEM_PENDENCIA);
    await atualizar();
  });

  it('RN-2: o espelho do mês fechado mostra o selo no topo', async () => {
    const espelho: Espelho = {
      mes: '2026-09',
      regras: COM_INCOMPLETO.regras,
      totais: SEM_PENDENCIA.motoristas[0],
      dias: [],
      situacao: FECHADO,
    };
    await abrir('/ponto/m1?mes=2026-09', 'diretor');
    http.expectOne('/api/ponto/motoristas/m1?mes=2026-09').flush(espelho);
    await atualizar();
    expect(texto(tela.querySelector('.situacao-do-mes'))).toBe(
      'Fechado em 05/10 por Patrícia Moura',
    );
  });
});
