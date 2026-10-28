import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PainelDeLancamento, diaPadrao } from './painel-de-lancamento';
import { DiaDetalhado, Lancado, LancamentoNaTela } from './ponto-api';

const CAIO = { id: 'caio', nome: 'Caio Barros', cpf: '***.***.*92-28' };

function batida(hora: string, minuto: number): LancamentoNaTela {
  return {
    chave: `B:${hora}`,
    hora,
    minuto,
    origem: 'relogio',
    nsr: 101,
    autor: null,
    motivo: null,
    feitoEm: null,
    situacao: 'valida',
    corrigidaPara: null,
    riscadaPor: null,
    motivoDoRisco: null,
    desfazer: null,
  };
}

/** O dia incompleto de 05/09 do Caio (047b, CA-1): três batidas do relógio. */
const DIA_INCOMPLETO = {
  motorista: 'caio',
  nome: 'Caio Barros',
  lancamentos: [batida('05:45', 345), batida('13:50', 830), batida('18:10', 1090)],
  historico: [],
  podeAjustar: true,
} as unknown as DiaDetalhado;

describe('Painel "Lançar ponto" (demanda 052)', () => {
  let fixture: ComponentFixture<PainelDeLancamento>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let lancou: Lancado | null;
  let fechou: boolean;

  async function montar(mes = '2026-09', hoje = '2026-10-06') {
    lancou = null;
    fechou = false;
    await TestBed.configureTestingModule({
      imports: [PainelDeLancamento],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelDeLancamento);
    fixture.componentRef.setInput('mes', mes);
    fixture.componentRef.setInput('hoje', hoje);
    fixture.componentInstance.lancou.subscribe((r) => (lancou = r));
    fixture.componentInstance.fechar.subscribe(() => (fechou = true));
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => tela.textContent!.replace(/\s+/g, ' ');
  const erros = () => Array.from(tela.querySelectorAll('.erro')).map((e) => e.textContent!.trim());
  const botao = (rotulo: string | RegExp) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      typeof rotulo === 'string' ? b.textContent!.trim() === rotulo : rotulo.test(b.textContent!),
    )!;
  const horas = () => Array.from(tela.querySelectorAll<HTMLInputElement>('input[type=time]'));

  async function digitar(campo: HTMLInputElement | HTMLSelectElement, valor: string, evento = 'input') {
    campo.value = valor;
    campo.dispatchEvent(new Event(evento));
    await atualizar();
  }

  async function escolherOCaio(dia: string, doDia: DiaDetalhado = { ...DIA_INCOMPLETO, lancamentos: [] }) {
    await digitar(tela.querySelector<HTMLInputElement>('#lc-motorista')!, 'caio');
    await new Promise((r) => setTimeout(r, 250));
    http.expectOne((r) => r.url === '/api/ponto/lancamentos/motoristas' && r.params.get('busca') === 'caio').flush([
      CAIO,
    ]);
    await atualizar();
    botao(/Caio Barros/).click();
    await atualizar();
    http.expectOne(`/api/ponto/motoristas/caio/dias/2026-09-05`).flush(doDia);
    await atualizar();
    if (dia !== '05/09/2026') {
      await digitar(tela.querySelector<HTMLInputElement>('#lc-dia')!, dia);
      http.expectOne((r) => r.url.startsWith('/api/ponto/motoristas/caio/dias/')).flush({ ...doDia, lancamentos: [] });
      await atualizar();
    }
  }

  afterEach(() => http.verify());

  it('RN-2: abre com 4 linhas vazias, o dia 1 do mês mostrado e "Lançar 0 batidas"; o dia padrão do mês atual é hoje', async () => {
    await montar();
    expect(horas()).toHaveLength(4);
    expect(tela.querySelector<HTMLInputElement>('#lc-dia')!.value).toBe('01/09/2026');
    expect(botao(/Lançar \d+ batidas?/).textContent!.trim()).toBe('Lançar 0 batidas');
    expect(diaPadrao('2026-10', '2026-10-06')).toBe('2026-10-06');
    expect(diaPadrao('2026-09', '2026-10-06')).toBe('2026-09-01');
    botao('+ Incluir horário').click();
    await atualizar();
    expect(horas()).toHaveLength(5);
    botao('Cancelar').click();
    expect(fechou).toBe(true);
  });

  it('CA-4: sem motorista, sem motivo e sem horário, as mensagens aparecem e nada é enviado', async () => {
    await montar();
    await digitar(tela.querySelector<HTMLInputElement>('#lc-dia')!, '07/10/2026');
    botao(/Lançar/).click();
    await atualizar();
    expect(erros()).toEqual([
      'Escolha o motorista.',
      'Não dá para lançar ponto de um dia que ainda não chegou.',
      'Informe pelo menos um horário.',
      'Escolha o motivo.',
    ]);
    await digitar(tela.querySelector<HTMLSelectElement>('#lc-motivo')!, 'Outro', 'change');
    expect(erros()).toContain('Descreva o motivo.');
    http.expectNone('/api/ponto/lancamentos');
  });

  it('CA-1 e RN-5: lança 4 batidas com "Papeleta"; "Lançando…" e um clique só', async () => {
    await montar();
    await digitar(tela.querySelector<HTMLInputElement>('#lc-dia')!, '05/09/2026');
    await escolherOCaio('05/09/2026');
    for (const [i, h] of ['07:00', '11:00', '12:00', '16:00'].entries()) {
      await digitar(horas()[i], h);
    }
    await digitar(tela.querySelector<HTMLSelectElement>('#lc-motivo')!, 'Papeleta', 'change');
    expect(botao(/Lançar/).textContent!.trim()).toBe('Lançar 4 batidas');
    botao(/Lançar/).click();
    await atualizar();
    expect(botao(/Lançando/).textContent!.trim()).toBe('Lançando…');
    botao(/Lançando/).click();
    const pedido = http.expectOne((r) => r.method === 'POST' && r.url === '/api/ponto/lancamentos');
    expect(pedido.request.body).toEqual({
      motoristaId: 'caio',
      dia: '2026-09-05',
      batidas: ['07:00', '11:00', '12:00', '16:00'].map((hora) => ({ hora, diaSeguinte: false })),
      motivo: 'Papeleta',
      texto: null,
    });
    const r: Lancado = { motoristaId: 'caio', nome: 'Caio Barros', dia: '2026-09-05', batidas: 4 };
    pedido.flush(r);
    await atualizar();
    expect(lancou).toEqual(r);
  });

  it('CA-3: mostra as batidas do dia e recusa na linha o horário igual a uma delas', async () => {
    await montar();
    await digitar(tela.querySelector<HTMLInputElement>('#lc-dia')!, '05/09/2026');
    await escolherOCaio('05/09/2026', DIA_INCOMPLETO);
    expect(texto()).toContain('As batidas lançadas aqui se somam a estas.');
    expect(Array.from(tela.querySelectorAll('.lista-bt .hora')).map((h) => h.textContent!.trim())).toEqual([
      '05:45',
      '13:50',
      '18:10',
    ]);
    await digitar(horas()[0], '13:50');
    expect(erros()).toContain('Já há uma batida às 13:50 neste dia.');
    await digitar(horas()[0], '09:00');
    await digitar(horas()[1], '09:00');
    expect(erros()).toContain('Este horário já está no lançamento.');
  });

  it('RN-5: sem conexão, o painel continua com o que foi digitado e avisa', async () => {
    await montar();
    await digitar(tela.querySelector<HTMLInputElement>('#lc-dia')!, '05/09/2026');
    await escolherOCaio('05/09/2026');
    await digitar(horas()[0], '07:00');
    await digitar(tela.querySelector<HTMLSelectElement>('#lc-motivo')!, 'Papeleta', 'change');
    botao(/Lançar/).click();
    await atualizar();
    http
      .expectOne((r) => r.method === 'POST')
      .error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(texto()).toContain('Não foi possível lançar agora. Verifique sua conexão e tente de novo.');
    expect(horas()[0].value).toBe('07:00');
    expect(lancou).toBeNull();
  });

  it('CA-8: a busca vem do servidor (só motoristas); o erro do servidor aparece no campo', async () => {
    await montar();
    await digitar(tela.querySelector<HTMLInputElement>('#lc-motorista')!, 'Rui');
    await new Promise((r) => setTimeout(r, 250));
    http.expectOne((r) => r.url === '/api/ponto/lancamentos/motoristas').flush([]);
    await atualizar();
    expect(texto()).toContain('Nenhum motorista com esse nome ou CPF.');
  });
});
