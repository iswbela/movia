import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { OrdemDeServico, ResultadoDaConclusao } from './manutencao';
import { ModalConcluirOs } from './modal-concluir-os';
import { DadosDoModalDeMotivo, ModalMotivoOs } from './modal-motivo-os';
import { ITENS_DA_0238, OS_0235, OS_0238, os } from './os-de-teste';

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

describe('Modal "Concluir a OS" (demanda 024b)', () => {
  let fixture: ComponentFixture<ModalConcluirOs>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(dados: OrdemDeServico) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalConcluirOs],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalConcluirOs);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const campo = (id: string) => tela.querySelector<HTMLInputElement>(`#${id}`)!;
  const concluir = () =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      /Concluir OS|Concluindo/.test(texto(b)),
    )!;
  async function digitar(id: string, valor: string) {
    const c = campo(id);
    c.value = valor;
    c.dispatchEvent(new Event('input'));
    c.dispatchEvent(new Event('blur'));
    await atualizar();
  }
  const erroDo = (id: string) => texto(campo(id).closest('.campo')!.querySelector('.erro'));

  const DA_0238 = { ...OS_0238, itensDoPlano: ITENS_DA_0238 };

  afterEach(() => http.verify());

  it('CA-6: peças pré-preenchidas, mão de obra e km vazios, dica do km e os itens do plano', async () => {
    await montar(DA_0238);

    expect(texto(tela.querySelector('h2'))).toBe('Concluir a OS-0238');
    expect(campo('mv-pecas').value).toBe('1.840,00');
    expect(campo('mv-mao-de-obra').value).toBe('');
    expect(campo('mv-km').value).toBe('');
    expect(texto(tela)).toContain('Km atual no sistema: 333.629 km.');
    const itens = Array.from(tela.querySelectorAll('.itens li')).map((l) => texto(l));
    expect(itens).toEqual([
      'Revisão de freios · vencida há 150 km',
      'Lubrificação geral · faltam 6.000 km',
    ]);
  });

  it('CA-6: "Concluir OS" sem mão de obra e km mostra a mensagem geral, marca os campos e não envia', async () => {
    await montar(DA_0238);

    concluir().click();
    await atualizar();

    expect(texto(tela.querySelector('.geral'))).toBe(
      'Para concluir, informe custo de peças, mão de obra e o km do veículo.',
    );
    expect(campo('mv-mao-de-obra').getAttribute('aria-invalid')).toBe('true');
    expect(campo('mv-km').getAttribute('aria-invalid')).toBe('true');
    expect(campo('mv-pecas').getAttribute('aria-invalid')).toBe('false');
    http.expectNone('/api/manutencao/os/os-0238/concluir');

    Array.from(tela.querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => texto(b) === 'Cancelar')!
      .click();
    expect(fechar).toHaveBeenCalledWith();
  });

  it('CA-7: envia os valores digitados e fecha com o resultado', async () => {
    await montar(DA_0238);
    await digitar('mv-mao-de-obra', '600,00');
    await digitar('mv-km', '333629');
    expect(campo('mv-km').value).toBe('333.629');

    concluir().click();
    await atualizar();

    const pedido = http.expectOne('/api/manutencao/os/os-0238/concluir');
    expect(pedido.request.method).toBe('POST');
    expect(pedido.request.body).toEqual({
      de: 'em_execucao',
      custoPecas: 1840,
      custoMaoObra: 600,
      km: 333629,
      observacao: null,
    });
    const resultado: ResultadoDaConclusao = {
      os: { ...DA_0238, status: 'concluida' },
      voltouParaAFrota: true,
      itensAtualizados: ITENS_DA_0238,
    };
    pedido.flush(resultado);
    expect(fechar).toHaveBeenCalledWith({ tipo: 'concluida', resultado });
  });

  it('CA-10: km menor que o atual e valor negativo são recusados na tela; mão de obra 0,00 conclui', async () => {
    await montar(DA_0238);
    await digitar('mv-mao-de-obra', '600,00');
    await digitar('mv-km', '333.000');
    concluir().click();
    await atualizar();
    expect(erroDo('mv-km')).toBe('O km não pode ser menor que o km atual do ônibus (333.629 km).');

    await digitar('mv-km', '333.629');
    await digitar('mv-pecas', '-1,00');
    concluir().click();
    await atualizar();
    expect(erroDo('mv-pecas')).toBe('Informe um valor entre R$ 0,00 e R$ 999.999,99');
    http.expectNone('/api/manutencao/os/os-0238/concluir');

    await digitar('mv-pecas', '1.840,00');
    await digitar('mv-mao-de-obra', '0,00');
    concluir().click();
    await atualizar();
    expect(http.expectOne('/api/manutencao/os/os-0238/concluir').request.body).toMatchObject({
      custoMaoObra: 0,
      km: 333629,
    });
  });

  it('CA-10: os erros por campo da API (422) aparecem no modal', async () => {
    await montar(DA_0238);
    await digitar('mv-mao-de-obra', '600,00');
    await digitar('mv-km', '333.629');
    concluir().click();
    await atualizar();
    http.expectOne('/api/manutencao/os/os-0238/concluir').flush(
      {
        title: 'Corrija os campos marcados para continuar.',
        erros: { km: 'O km não pode ser menor que o km atual do ônibus (333.700 km).' },
      },
      { status: 422, statusText: 'Unprocessable' },
    );
    await atualizar();
    expect(erroDo('mv-km')).toBe('O km não pode ser menor que o km atual do ônibus (333.700 km).');
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-12: OS corretiva não tem a lista de itens; sem km no sistema, a dica diz isso', async () => {
    await montar(os('OS-0241', '1009', 'em_execucao', { kmAtual: null, itensDoPlano: [] }));
    expect(tela.querySelector('.itens')).toBeNull();
    expect(texto(tela)).toContain('Sem km atual no sistema.');
  });

  it('CA-18: sem rede, o modal continua aberto com os valores; dois cliques enviam uma requisição', async () => {
    await montar(DA_0238);
    await digitar('mv-mao-de-obra', '600,00');
    await digitar('mv-km', '333.629');

    concluir().click();
    concluir().click();
    await atualizar();
    expect(texto(concluir())).toBe('Concluindo…');
    expect(concluir().disabled).toBe(true);
    http
      .expectOne('/api/manutencao/os/os-0238/concluir')
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    await atualizar();

    expect(fechar).not.toHaveBeenCalled();
    expect(texto(tela.querySelector('.falha'))).toBe(
      'Não foi possível mudar o status agora. Verifique sua conexão e tente de novo.',
    );
    expect(campo('mv-mao-de-obra').value).toBe('600,00');
    expect(campo('mv-km').value).toBe('333.629');
    expect(texto(concluir())).toBe('Concluir OS');
  });

  it('CA-5: o 409 de status mudado fecha o modal avisando que o quadro está desatualizado', async () => {
    await montar(DA_0238);
    await digitar('mv-mao-de-obra', '600,00');
    await digitar('mv-km', '333.629');
    concluir().click();
    await atualizar();
    http.expectOne('/api/manutencao/os/os-0238/concluir').flush(
      {
        title:
          'Esta OS mudou de status enquanto você olhava (agora: Aguardando peça). O quadro foi atualizado.',
        statusAtual: 'aguardando_peca',
      },
      { status: 409, statusText: 'Conflict' },
    );
    expect(fechar).toHaveBeenCalledWith({
      tipo: 'conflito',
      mensagem:
        'Esta OS mudou de status enquanto você olhava (agora: Aguardando peça). O quadro foi atualizado.',
      desatualizada: true,
    });
  });
});

describe('Modais "Cancelar" e "Reabrir" a OS (demanda 024b)', () => {
  let fixture: ComponentFixture<ModalMotivoOs>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(dados: DadosDoModalDeMotivo) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalMotivoOs],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalMotivoOs);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function escrever(valor: string) {
    const campo = tela.querySelector<HTMLTextAreaElement>('textarea')!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }
  const confirmar = () => tela.querySelector<HTMLButtonElement>('button.principal')!;

  afterEach(() => http.verify());

  it('CA-13: "Cancelar OS" só habilita com motivo e envia o motivo', async () => {
    await montar({ modo: 'cancelar', os: os('OS-0239', '1017', 'aberta') });
    expect(texto(tela.querySelector('h2'))).toBe('Cancelar a OS-0239?');
    expect(texto(tela.querySelector('.sub'))).toBe(
      'A OS sai do quadro e fica em “Mostrar canceladas”, com o motivo. OS não é apagada.',
    );
    expect(texto(tela)).toContain('Ex.: duplicada, feita junto com a OS-0228.');
    expect(texto(confirmar())).toBe('Cancelar OS');
    expect(confirmar().disabled).toBe(true);
    await escrever('   ');
    expect(confirmar().disabled).toBe(true);

    const motivo = 'Cliente trocou o ônibus da linha, o ar será revisto na preventiva.';
    await escrever(motivo);
    expect(confirmar().disabled).toBe(false);
    confirmar().click();
    await atualizar();

    const pedido = http.expectOne('/api/manutencao/os/os-0239/cancelar');
    expect(pedido.request.body).toEqual({ de: 'aberta', motivo });
    const cancelada = os('OS-0239', '1017', 'cancelada', { motivoCancelamento: motivo });
    pedido.flush(cancelada);
    expect(fechar).toHaveBeenCalledWith({ tipo: 'alterada', os: cancelada });
  });

  it('CA-13: motivo curto demais não é enviado', async () => {
    await montar({ modo: 'cancelar', os: os('OS-0239', '1017', 'aberta') });
    await escrever('ab');
    confirmar().click();
    await atualizar();
    expect(texto(tela.querySelector('.erro'))).toBe('Escreva o motivo com 3 a 300 caracteres.');
    http.expectNone('/api/manutencao/os/os-0239/cancelar');
  });

  it('CA-14: "Reabrir a OS-0235 como retrabalho?" envia o motivo para a reabertura', async () => {
    await montar({ modo: 'reabrir', os: OS_0235 });
    expect(texto(tela.querySelector('h2'))).toBe('Reabrir a OS-0235 como retrabalho?');
    expect(texto(tela.querySelector('.sub'))).toBe(
      'O serviço volta para Em diagnóstico e a OS fica marcada como RETRABALHO. Os custos já informados ficam guardados.',
    );
    expect(texto(tela)).toContain('Ex.: freio voltou a chiar 2 dias depois.');
    await escrever('Retrovisor novo soltou no primeiro dia.');
    expect(texto(confirmar())).toBe('Reabrir');
    confirmar().click();
    await atualizar();
    const pedido = http.expectOne('/api/manutencao/os/os-0235/reabrir');
    expect(pedido.request.body).toEqual({
      de: 'concluida',
      motivo: 'Retrovisor novo soltou no primeiro dia.',
    });
    pedido.flush({ ...OS_0235, status: 'em_diagnostico', retrabalho: true });
    expect(fechar).toHaveBeenCalled();
  });

  it('CA-18: sem rede, o modal de motivo continua aberto com a mensagem', async () => {
    await montar({ modo: 'cancelar', os: os('OS-0239', '1017', 'aberta') });
    await escrever('Duplicada.');
    confirmar().click();
    await atualizar();
    http
      .expectOne('/api/manutencao/os/os-0239/cancelar')
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    await atualizar();
    expect(fechar).not.toHaveBeenCalled();
    expect(texto(tela.querySelector('.falha'))).toBe(
      'Não foi possível mudar o status agora. Verifique sua conexão e tente de novo.',
    );
  });
});
