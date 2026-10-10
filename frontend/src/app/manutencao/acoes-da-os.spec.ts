import { Dialog } from '@angular/cdk/dialog';
import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { SessaoService } from '../nucleo/sessao';
import {
  EntradaDoHistoricoDaOs,
  OrdemDeServico,
  ResultadoDaConclusao,
  StatusDaOs,
  avisoDaConclusao,
  linhasDoHistoricoDaOs,
  recusaDaTransicao,
} from './manutencao';
import { FimDoModal, ModalConcluirOs } from './modal-concluir-os';
import { ModalMotivoOs } from './modal-motivo-os';
import {
  ITENS_DA_0238,
  KANBAN,
  OS_0230,
  OS_0235,
  OS_0238,
  OS_0240,
  OS_0241,
  PLANO,
  SEM_HISTORICO,
  item,
  os,
  sessao,
} from './os-de-teste';
import { PainelDaOs } from './painel-da-os';
import { TelaDeManutencao } from './tela-de-manutencao';

const texto = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const FALHA = 'Não foi possível mudar o status agora. Verifique sua conexão e tente de novo.';

describe('Regras e textos das ações da OS (demanda 024b)', () => {
  it('CA-2: a tela recusa com as mesmas mensagens da API, e só as transições da RN-1 passam', () => {
    expect(recusaDaTransicao('aberta', 'concluida')).toBe(
      'Antes de concluir, a OS precisa passar por Em execução.',
    );
    expect(recusaDaTransicao('aguardando_peca', 'em_diagnostico')).toBe(
      'De Aguardando peça, a OS só pode ir para Em execução ou Cancelada.',
    );
    expect(recusaDaTransicao('em_diagnostico', 'aberta')).toBe('Uma OS não volta para Aberta.');
    expect(recusaDaTransicao('concluida', 'em_execucao')).toBe(
      'Para reabrir, mova a OS para Em diagnóstico.',
    );
    expect(recusaDaTransicao('cancelada', 'aberta')).toBe('OS cancelada não muda de status.');
    expect(recusaDaTransicao('em_execucao', 'cancelada')).toBe(
      'OS em execução não pode ser cancelada. Mova para Aguardando peça ou conclua.',
    );
    expect(recusaDaTransicao('aberta', 'aguardando_peca')).toBe(
      'De Aberta, a OS só pode ir para Em diagnóstico, Em execução ou Cancelada.',
    );
    const status: StatusDaOs[] = [
      'aberta',
      'em_diagnostico',
      'aguardando_peca',
      'em_execucao',
      'concluida',
      'cancelada',
    ];
    const permitidas = status.flatMap((de) =>
      status
        .filter((para) => para !== de && recusaDaTransicao(de, para) === null)
        .map((p) => `${de}>${p}`),
    );
    expect(permitidas).toEqual([
      'aberta>em_diagnostico',
      'aberta>em_execucao',
      'aberta>cancelada',
      'em_diagnostico>aguardando_peca',
      'em_diagnostico>em_execucao',
      'em_diagnostico>cancelada',
      'aguardando_peca>em_execucao',
      'aguardando_peca>cancelada',
      'em_execucao>aguardando_peca',
      'em_execucao>concluida',
      'concluida>em_diagnostico',
    ]);
  });

  it('CA-7 e CA-12: o aviso da conclusão', () => {
    const resultado: ResultadoDaConclusao = {
      os: { ...OS_0238, status: 'concluida' },
      voltouParaAFrota: true,
      itensAtualizados: ITENS_DA_0238,
    };
    expect(avisoDaConclusao(resultado)).toBe(
      'OS-0238 concluída. O 1015 voltou para a frota. 2 itens do plano preventivo atualizados.',
    );
    expect(
      avisoDaConclusao({
        ...resultado,
        itensAtualizados: [item('1015', 'Revisão de freios', { proximoKm: 363629 })],
      }),
    ).toBe(
      'OS-0238 concluída. O 1015 voltou para a frota. Próxima revisão de freios em 363.629 km.',
    );
    expect(
      avisoDaConclusao({
        os: { ...OS_0241, status: 'concluida' },
        voltouParaAFrota: true,
        itensAtualizados: [],
      }),
    ).toBe('OS-0241 concluída. O 1009 voltou para a frota.');
    expect(avisoDaConclusao({ ...resultado, voltouParaAFrota: false, itensAtualizados: [] })).toBe(
      'OS-0238 concluída.',
    );
  });

  it('CA-15: as linhas do histórico da OS, com o motivo', () => {
    const entrada = (parcial: Partial<EntradaDoHistoricoDaOs>): EntradaDoHistoricoDaOs => ({
      ocorridoEm: '2026-10-06T09:40:00Z',
      autorNome: 'Edson Pires',
      operacao: 'alteracao',
      alteracoes: [],
      motivo: null,
      ...parcial,
    });
    expect(
      linhasDoHistoricoDaOs(
        entrada({
          alteracoes: [
            { campo: 'status', antes: 'em_execucao', depois: 'concluida' },
            { campo: 'custoMaoObra', antes: null, depois: '600.00' },
            { campo: 'kmConclusao', antes: null, depois: '333629' },
          ],
        }),
      ),
    ).toEqual([
      'Status: Em execução → Concluída',
      'Mão de obra: — → R$ 600,00',
      'Km na conclusão: — → 333.629 km',
    ]);
    expect(
      linhasDoHistoricoDaOs(
        entrada({
          operacao: 'alteracao',
          alteracoes: [
            { campo: 'status', antes: 'concluida', depois: 'em_diagnostico' },
            { campo: 'retrabalho', antes: 'false', depois: 'true' },
          ],
          motivo: 'Retrovisor novo soltou no primeiro dia.',
        }),
      ),
    ).toEqual([
      'Status: Concluída → Em diagnóstico',
      'Retrabalho: não → sim',
      'Motivo: Retrovisor novo soltou no primeiro dia.',
    ]);
  });
});

describe('Ações na OS pelo kanban e pelo detalhe (demanda 024b)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let tela: HTMLElement;
  let abrirModal: ReturnType<typeof vi.fn>;

  async function abrir(url: string, perfil = 'manutencao') {
    await TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: 'manutencao',
            component: TelaDeManutencao,
            children: [{ path: 'os/:id', component: PainelDaOs }],
          },
        ]),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    abrirModal = vi.spyOn(TestBed.inject(Dialog), 'open') as unknown as ReturnType<typeof vi.fn>;
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(perfil));
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    tela = harness.routeNativeElement as HTMLElement;
    await atualizar();
    http.expectOne('/api/manutencao/os').flush(KANBAN);
    http.expectOne('/api/manutencao/plano').flush(PLANO);
    await atualizar();
  }

  /** O modal fecha com o que for dado (nada = o usuário fechou). */
  function modalFechaCom(fim: FimDoModal | undefined) {
    abrirModal.mockReturnValue({ closed: of(fim) } as unknown as ReturnType<Dialog['open']>);
  }

  /** Deixa as promessas das ações (arrastar, modal, API) terminarem antes de redesenhar. */
  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    await new Promise((fim) => setTimeout(fim, 0));
    harness.detectChanges();
  }

  const colunas = () =>
    Array.from(tela.querySelectorAll('.coluna')).map((c) =>
      Array.from(c.querySelectorAll('.numero-os')).map((n) => texto(n)),
    );
  const contagens = () =>
    Array.from(tela.querySelectorAll('.coluna .contagem')).map((c) => Number(texto(c)));
  const cartao = (numero: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.cartao-os')).find((c) =>
      texto(c).startsWith(numero),
    )!;
  const recusa = () => texto(tela.querySelector('.recusa'));
  const aviso = () => TestBed.inject(AvisosService).atual()?.texto;

  /** Solta o cartão da OS na coluna do status, como o CDK faz ao fim do arrastar. */
  async function arrastar(numero: string, para: StatusDaOs) {
    const listas = harness.fixture.debugElement
      .queryAll(By.directive(CdkDropList))
      .map((d) => d.injector.get(CdkDropList));
    const doCartao = harness.fixture.debugElement
      .queryAll(By.css('.cartao-os'))
      .find((d) => texto(d.nativeElement as Element).startsWith(numero))!;
    const origem = doCartao.injector.get(CdkDropList);
    const dados = doCartao.injector.get(CdkDrag).data as OrdemDeServico;
    const destino = listas.find((l) => l.data === para)!;
    destino.dropped.emit({
      item: { data: dados },
      container: destino,
      previousContainer: origem,
    } as unknown as CdkDragDrop<StatusDaOs, StatusDaOs, OrdemDeServico>);
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-1: arrastar a OS-0240 de Aberta para Concluída volta o cartão, mostra a mensagem e não envia nada', async () => {
    await abrir('/manutencao');

    await arrastar('OS-0240', 'concluida');

    expect(recusa()).toContain('Antes de concluir, a OS precisa passar por Em execução.');
    expect(contagens()).toEqual([2, 1, 1, 1, 3]);
    expect(colunas()[0]).toEqual(['OS-0239', 'OS-0240']);
    http.expectNone((r) => r.method === 'POST');
    expect(abrirModal).not.toHaveBeenCalled();

    // O aviso fecha no "×".
    tela.querySelector<HTMLButtonElement>('.fechar-recusa')!.click();
    await atualizar();
    expect(tela.querySelector('.recusa')).toBeNull();
  });

  it('CA-2: as outras mensagens, sem nenhum cartão mudar de coluna', async () => {
    await abrir('/manutencao?canceladas=sim');
    const antes = colunas();

    await arrastar('OS-0236', 'em_diagnostico');
    expect(recusa()).toContain(
      'De Aguardando peça, a OS só pode ir para Em execução ou Cancelada.',
    );
    await arrastar('OS-0241', 'aberta');
    expect(recusa()).toContain('Uma OS não volta para Aberta.');
    await arrastar('OS-0233', 'em_execucao');
    expect(recusa()).toContain('Para reabrir, mova a OS para Em diagnóstico.');
    await arrastar('OS-0230', 'aberta');
    expect(recusa()).toContain('OS cancelada não muda de status.');

    expect(colunas()).toEqual(antes);
    http.expectNone((r) => r.method === 'POST');
  });

  it('CA-3: OS-0240 para Em execução muda na hora, esmaecida durante a gravação, e ganha "parado há 0 h"', async () => {
    await abrir('/manutencao');

    await arrastar('OS-0240', 'em_execucao');

    expect(colunas()[3]).toContain('OS-0240');
    expect(cartao('OS-0240').classList).toContain('salvando');
    const pedido = http.expectOne('/api/manutencao/os/os-0240/mover');
    expect(pedido.request.body).toEqual({ de: 'aberta', para: 'em_execucao' });
    pedido.flush({ ...OS_0240, status: 'em_execucao', deixaNaOficina: true, paradoHoras: 0 });
    await atualizar();

    expect(contagens()).toEqual([1, 1, 1, 2, 3]);
    expect(texto(tela.querySelector('.abertas'))).toBe('5 OS abertas');
    expect(texto(cartao('OS-0240'))).toContain('parado há 0 h');
    expect(cartao('OS-0240').classList).not.toContain('salvando');
    expect(aviso()).toBe('OS-0240 movida para Em execução.');
  });

  it('CA-5: status mudado por outra pessoa mostra a mensagem e recarrega o quadro', async () => {
    await abrir('/manutencao');

    await arrastar('OS-0241', 'aguardando_peca');
    const mensagem =
      'Esta OS mudou de status enquanto você olhava (agora: Em execução). O quadro foi atualizado.';
    http
      .expectOne('/api/manutencao/os/os-0241/mover')
      .flush(
        { title: mensagem, statusAtual: 'em_execucao' },
        { status: 409, statusText: 'Conflict' },
      );
    await atualizar();

    expect(recusa()).toContain(mensagem);
    http
      .expectOne('/api/manutencao/os')
      .flush(
        KANBAN.map((o) => (o.numero === 'OS-0241' ? { ...o, status: 'em_execucao' as const } : o)),
      );
    await atualizar();
    expect(colunas()[3]).toEqual(['OS-0241', 'OS-0238']);
  });

  it('CA-6: arrastar a OS-0238 para Concluída abre o modal com o detalhe; fechar devolve o cartão', async () => {
    await abrir('/manutencao');
    modalFechaCom(undefined);

    await arrastar('OS-0238', 'concluida');
    const detalhe = { ...OS_0238, itensDoPlano: ITENS_DA_0238 };
    http.expectOne('/api/manutencao/os/os-0238').flush(detalhe);
    await atualizar();

    expect(abrirModal).toHaveBeenCalledWith(
      ModalConcluirOs,
      expect.objectContaining({ data: detalhe }),
    );
    expect(colunas()[3]).toEqual(['OS-0238']);
    expect(contagens()).toEqual([2, 1, 1, 1, 3]);
    expect(aviso()).toBeUndefined();
  });

  it('CA-7: concluída pelo modal, o cartão vai para Concluída e aparece o aviso', async () => {
    await abrir('/manutencao');
    const resultado: ResultadoDaConclusao = {
      os: {
        ...OS_0238,
        status: 'concluida',
        conclusao: '2026-10-06T09:40:00Z',
        deixaNaOficina: false,
        paradoHoras: null,
      },
      voltouParaAFrota: true,
      itensAtualizados: ITENS_DA_0238,
    };
    modalFechaCom({ tipo: 'concluida', resultado });

    await arrastar('OS-0238', 'concluida');
    http.expectOne('/api/manutencao/os/os-0238').flush({ ...OS_0238, itensDoPlano: ITENS_DA_0238 });
    await atualizar();

    expect(contagens()).toEqual([2, 1, 1, 0, 4]);
    expect(texto(tela.querySelector('.abertas'))).toBe('4 OS abertas');
    expect(aviso()).toBe(
      'OS-0238 concluída. O 1015 voltou para a frota. 2 itens do plano preventivo atualizados.',
    );
  });

  it('CA-14: arrastar a OS-0235 para Em diagnóstico abre o modal de reabrir; confirmado, ganha RETRABALHO', async () => {
    await abrir('/manutencao');
    const reaberta = {
      ...OS_0235,
      status: 'em_diagnostico' as const,
      retrabalho: true,
      conclusao: null,
    };
    modalFechaCom({ tipo: 'alterada', os: reaberta });

    await arrastar('OS-0235', 'em_diagnostico');

    expect(abrirModal).toHaveBeenCalledWith(
      ModalMotivoOs,
      expect.objectContaining({ data: { modo: 'reabrir', os: OS_0235 } }),
    );
    expect(contagens()).toEqual([2, 2, 1, 1, 2]);
    expect(texto(tela.querySelector('.abertas'))).toBe('6 OS abertas');
    expect(texto(cartao('OS-0235'))).toContain('RETRABALHO');
    expect(aviso()).toBe('OS-0235 reaberta como retrabalho.');
  });

  it('CA-18: sem rede ao soltar a OS-0240 em Em diagnóstico, o cartão volta e aparece a mensagem', async () => {
    await abrir('/manutencao');

    await arrastar('OS-0240', 'em_diagnostico');
    expect(colunas()[1]).toContain('OS-0240');
    http
      .expectOne('/api/manutencao/os/os-0240/mover')
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    await atualizar();

    expect(colunas()[0]).toEqual(['OS-0239', 'OS-0240']);
    expect(recusa()).toContain(FALHA);
  });

  it('CA-19: administrativo e tráfego não arrastam', async () => {
    await abrir('/manutencao', 'administrativo');
    expect(tela.querySelectorAll('.cartao-os.arrastavel')).toHaveLength(0);
    const listas = harness.fixture.debugElement
      .queryAll(By.directive(CdkDropList))
      .map((d) => d.injector.get(CdkDropList));
    expect(listas.every((l) => l.disabled)).toBe(true);
  });

  describe('detalhe da OS', () => {
    async function abrirPainel(
      o: OrdemDeServico,
      perfil = 'manutencao',
      historico: unknown = SEM_HISTORICO,
    ) {
      await abrir(`/manutencao/os/${o.id}`, perfil);
      http.expectOne(`/api/manutencao/os/${o.id}`).flush(o);
      await atualizar();
      if (historico !== 'pendente') {
        http.expectOne(`/api/manutencao/os/${o.id}/historico`).flush(historico as object);
        await atualizar();
      }
    }

    const painel = () => tela.querySelector('.painel')!;
    /** "Status Aguardando peça | Reaberta em 06/10/2026, 06:40 | …", como nos testes da 024. */
    const dados = () =>
      Array.from(painel().querySelectorAll('dl > div'))
        .map((d) => `${texto(d.querySelector('dt'))} ${texto(d.querySelector('dd'))}`)
        .join(' | ');
    const botoes = () =>
      Array.from(painel().querySelectorAll<HTMLButtonElement>('.botao-status')).map((b) =>
        texto(b),
      );
    const botao = (rotulo: string) =>
      Array.from(painel().querySelectorAll<HTMLButtonElement>('.botao-status')).find(
        (b) => texto(b) === rotulo,
      )!;

    it('CA-4: a OS-0241 tem só "Aguardando peça", "Em execução" e "Cancelar OS"; o kanban mostra a mudança ao fechar', async () => {
      await abrirPainel(OS_0241);
      expect(botoes()).toEqual(['Aguardando peça', 'Em execução', 'Cancelar OS']);

      botao('Aguardando peça').click();
      await atualizar();
      const pedido = http.expectOne('/api/manutencao/os/os-0241/mover');
      expect(pedido.request.body).toEqual({ de: 'em_diagnostico', para: 'aguardando_peca' });
      pedido.flush({ ...OS_0241, status: 'aguardando_peca' });
      await atualizar();
      http.expectOne('/api/manutencao/os/os-0241/historico').flush(SEM_HISTORICO);
      await atualizar();
      expect(dados()).toContain('Status Aguardando peça');
      expect(botoes()).toEqual(['Em execução', 'Cancelar OS']);

      painel().querySelector<HTMLButtonElement>('.fechar')!.click();
      await atualizar();
      expect(TestBed.inject(Router).url).toBe('/manutencao');
      expect(colunas()[2]).toEqual(['OS-0241', 'OS-0236']);
    });

    it('CA-4: a OS-0230 cancelada não tem "Mudar status"; a concluída tem só "Reabrir"', async () => {
      await abrirPainel(OS_0230);
      expect(painel().querySelector('.mudar-status')).toBeNull();
      expect(texto(painel())).toContain(
        'Motivo do cancelamento: Duplicada (feita junto com a OS-0228).',
      );

      await harness.navigateByUrl('/manutencao/os/os-0235');
      http.expectOne('/api/manutencao/os/os-0235').flush(OS_0235);
      http.expectOne('/api/manutencao/os/os-0235/historico').flush(SEM_HISTORICO);
      await atualizar();
      expect(botoes()).toEqual(['Reabrir']);
    });

    it('CA-13: "Cancelar OS" abre o modal de cancelar; confirmado, avisa e mostra o motivo', async () => {
      const os0239 = os('OS-0239', '1017', 'aberta');
      await abrirPainel(os0239);
      const motivo = 'Cliente trocou o ônibus da linha, o ar será revisto na preventiva.';
      modalFechaCom({
        tipo: 'alterada',
        os: { ...os0239, status: 'cancelada', motivoCancelamento: motivo },
      });

      botao('Cancelar OS').click();
      await atualizar();
      http.expectOne('/api/manutencao/os/os-0239/historico').flush(SEM_HISTORICO);
      await atualizar();

      expect(abrirModal).toHaveBeenCalledWith(
        ModalMotivoOs,
        expect.objectContaining({ data: { modo: 'cancelar', os: os0239 } }),
      );
      expect(aviso()).toBe('OS-0239 cancelada.');
      expect(texto(painel())).toContain(`Motivo do cancelamento: ${motivo}`);
      expect(painel().querySelector('.mudar-status')).toBeNull();
    });

    it('CA-14 e RN-14: custos, km na conclusão, reaberta em e itens do plano', async () => {
      await abrirPainel({
        ...OS_0235,
        status: 'em_diagnostico',
        retrabalho: true,
        conclusao: null,
        reabertaEm: '2026-10-06T09:40:00Z',
      });
      expect(texto(painel())).toContain(
        'Peças R$ 680,00 · Mão de obra R$ 120,00 · Total R$ 800,00',
      );
      expect(texto(painel())).toContain('Km na conclusão: —');
      expect(dados()).toContain('Reaberta em 06/10/2026, 06:40');
      expect(dados()).toContain('Conclusão —');
      expect(texto(painel())).toContain('RETRABALHO');

      await harness.navigateByUrl('/manutencao/os/os-0238');
      http
        .expectOne('/api/manutencao/os/os-0238')
        .flush({ ...OS_0238, itensDoPlano: ITENS_DA_0238 });
      http.expectOne('/api/manutencao/os/os-0238/historico').flush(SEM_HISTORICO);
      await atualizar();
      expect(texto(painel())).toContain('Peças R$ 1.840,00 · Mão de obra — · Total R$ 1.840,00');
      expect(Array.from(painel().querySelectorAll('.itens-da-os li')).map((l) => texto(l))).toEqual(
        ['Revisão de freios · vencida há 150 km', 'Lubrificação geral · faltam 6.000 km'],
      );

      await harness.navigateByUrl('/manutencao/os/os-0240');
      http.expectOne('/api/manutencao/os/os-0240').flush(OS_0240);
      http.expectOne('/api/manutencao/os/os-0240/historico').flush(SEM_HISTORICO);
      await atualizar();
      expect(texto(painel())).toContain('Custos ainda não informados.');
    });

    it('CA-15: o histórico mostra o autor, a data e o antes → depois; sem entradas, a frase da RN-16', async () => {
      await abrirPainel({ ...OS_0238, status: 'concluida' }, 'diretor', {
        itens: [
          {
            ocorridoEm: '2026-10-06T09:40:00Z',
            autorNome: 'Edson Pires',
            operacao: 'alteracao',
            alteracoes: [
              { campo: 'status', antes: 'em_execucao', depois: 'concluida' },
              { campo: 'custoMaoObra', antes: null, depois: '600.00' },
              { campo: 'kmConclusao', antes: null, depois: '333629' },
            ],
            motivo: null,
          },
        ],
        pagina: 0,
        total: 1,
        temMais: false,
      });
      const entrada = Array.from(painel().querySelectorAll('.historico-da-os .entrada > span')).map(
        (l) => texto(l),
      );
      expect(entrada).toEqual([
        'Edson Pires · 06/10/2026, 06:40',
        'Status: Em execução → Concluída',
        'Mão de obra: — → R$ 600,00',
        'Km na conclusão: — → 333.629 km',
      ]);

      await harness.navigateByUrl('/manutencao/os/os-0240');
      http.expectOne('/api/manutencao/os/os-0240').flush(OS_0240);
      http.expectOne('/api/manutencao/os/os-0240/historico').flush(SEM_HISTORICO);
      await atualizar();
      expect(texto(painel().querySelector('.historico-da-os'))).toContain(
        'Nenhuma mudança registrada no sistema.',
      );
    });

    it('CA-17: o histórico falha e o resto do painel aparece, com "Tentar de novo"', async () => {
      await abrirPainel(OS_0241, 'manutencao', 'pendente');
      expect(painel().querySelector('.historico-da-os [aria-busy="true"]')).not.toBeNull();
      http
        .expectOne('/api/manutencao/os/os-0241/historico')
        .flush({}, { status: 500, statusText: 'erro' });
      await atualizar();

      expect(texto(tela.querySelector('#titulo-da-os'))).toBe('OS-0241');
      expect(texto(painel().querySelector('.historico-da-os'))).toContain(
        'Não foi possível carregar o histórico.',
      );
      painel().querySelector<HTMLButtonElement>('.historico-da-os .tentar')!.click();
      await atualizar();
      http.expectOne('/api/manutencao/os/os-0241/historico').flush(SEM_HISTORICO);
      await atualizar();
      expect(texto(painel().querySelector('.historico-da-os'))).toContain(
        'Nenhuma mudança registrada no sistema.',
      );
    });

    it.each(['administrativo', 'trafego'])(
      'CA-19: %s vê o histórico, sem "Mudar status"',
      async (perfil) => {
        await abrirPainel(OS_0241, perfil);
        expect(painel().querySelector('.mudar-status')).toBeNull();
        expect(painel().querySelector('.historico-da-os')).not.toBeNull();
      },
    );
  });
});
