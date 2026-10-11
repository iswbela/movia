import { Dialog } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { AbaAusencias } from './aba-ausencias';
import { Ausencia } from './ausencia';
import {
  FERIAS_DO_RAFAEL,
  FOLGA_CANCELADA,
  FOLGA_DO_THIAGO,
  FOLGA_ENCERRADA,
} from './ausencias-de-teste';
import { ModalCancelarAusencia } from './modal-cancelar-ausencia';
import { PainelDaAusencia } from './painel-da-ausencia';

const ID = 'm-1';
const URL = `/api/motoristas/${ID}/ausencias`;

describe('Aba Ausências da ficha do motorista (demanda 034)', () => {
  let fixture: ComponentFixture<AbaAusencias>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let abrir: ReturnType<typeof vi.fn>;
  let alterado: number;

  async function montar(
    podeAlterar: boolean,
    resposta: Ausencia[] | 'erro' | 'pendente',
    opcoes: { nome?: string; ativo?: boolean; fechaCom?: unknown } = {},
  ) {
    abrir = vi.fn(() => ({ closed: of(opcoes.fechaCom) }));
    await TestBed.configureTestingModule({
      imports: [AbaAusencias],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Dialog, useValue: { open: abrir } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AbaAusencias);
    fixture.componentRef.setInput('motorista', {
      id: ID,
      nome: opcoes.nome ?? 'Thiago Santos',
      ativo: opcoes.ativo ?? true,
    });
    fixture.componentRef.setInput('podeAlterar', podeAlterar);
    alterado = 0;
    fixture.componentInstance.alterado.subscribe(() => alterado++);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    const pedido = http.expectOne(URL);
    if (resposta === 'erro') {
      pedido.flush({}, { status: 0, statusText: 'sem conexão' });
    } else if (resposta !== 'pendente') {
      pedido.flush(resposta);
    }
    await atualizar();
    return pedido;
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => texto(b) === rotulo,
    );
  const linhas = () => Array.from(tela.querySelectorAll('.ausencia')).map(texto);

  afterEach(() => http.verify());

  it('CA-1: as férias de Rafael Freitas em "Em curso e marcadas", com o período, os dias e a situação', async () => {
    await montar(true, [FERIAS_DO_RAFAEL], { nome: 'Rafael Freitas' });

    expect(texto(tela.querySelector('#mv-ausencias-atuais'))).toBe('Em curso e marcadas');
    expect(linhas()[0]).toContain('Férias · 21/09/2026 a 20/10/2026 · 30 dias · Em curso');
    expect(linhas()[0]).toContain('Registrada por Sistema em 21/09/2026');
  });

  it('CA-1: a folga de um dia mostra só a data; sem ausências, a frase do vazio', async () => {
    await montar(true, [FOLGA_DO_THIAGO]);
    expect(linhas()[0]).toContain('Folga · 06/10/2026 · Em curso');
    expect(linhas()[0]).not.toContain('dias');

    TestBed.resetTestingModule();
    await montar(true, []);
    expect(texto(tela.querySelector('.vazio'))).toBe('Nenhuma folga, férias ou afastamento registrado.');
  });

  it('CA-6: a cancelada e a encerrada ficam em "Ver anteriores", sem Editar nem Cancelar, com a nota', async () => {
    await montar(true, [FOLGA_DO_THIAGO, FOLGA_CANCELADA, FOLGA_ENCERRADA]);

    expect(tela.querySelectorAll('.ausencia')).toHaveLength(1);
    botao('Ver anteriores (2)')!.click();
    await atualizar();

    const cancelada = tela.querySelectorAll('.ausencia')[1];
    expect(cancelada.classList).toContain('cancelada');
    expect(texto(cancelada)).toContain('Cancelada por Júlio Ramos em 06/10/2026: Trocou com Luiz Batista');
    expect(texto(cancelada)).not.toContain('Editar');
    expect(texto(tela.querySelectorAll('.ausencia')[2])).toContain('Encerrada');
    expect(texto(tela.querySelectorAll('.ausencia')[2])).not.toContain('Cancelar');
  });

  it('RN-13: as anteriores aparecem 10 por vez', async () => {
    const muitas = Array.from({ length: 12 }, (_, i) => ({ ...FOLGA_ENCERRADA, id: `e${i}` }));
    await montar(true, muitas);
    botao('Ver anteriores (12)')!.click();
    await atualizar();
    expect(tela.querySelectorAll('.ausencia')).toHaveLength(10);
    botao('Ver mais anteriores')!.click();
    await atualizar();
    expect(tela.querySelectorAll('.ausencia')).toHaveLength(12);
  });

  it('CA-9: quem só consulta não vê "Registrar ausência", "Editar" nem "Cancelar"', async () => {
    await montar(false, [FOLGA_DO_THIAGO]);
    expect(botao('Registrar ausência')).toBeUndefined();
    expect(botao('Editar')).toBeUndefined();
    expect(botao('Cancelar')).toBeUndefined();
  });

  it('CA-9 e RN-4: quem pode vê as ações; o motorista desativado não recebe ausência nova', async () => {
    await montar(true, [FOLGA_DO_THIAGO]);
    expect(botao('Registrar ausência')).toBeDefined();
    expect(botao('Editar')).toBeDefined();
    expect(botao('Cancelar')).toBeDefined();

    TestBed.resetTestingModule();
    await montar(true, [FOLGA_DO_THIAGO], { ativo: false });
    expect(botao('Registrar ausência')).toBeUndefined();
  });

  it('CA-2: "Registrar ausência" abre o painel lateral e, ao salvar, recarrega a aba e avisa a ficha', async () => {
    await montar(true, [], { fechaCom: FOLGA_DO_THIAGO });
    botao('Registrar ausência')!.click();
    await atualizar();

    expect(abrir).toHaveBeenCalledWith(
      PainelDaAusencia,
      expect.objectContaining({
        data: expect.objectContaining({ motorista: { id: ID, nome: 'Thiago Santos' }, ausencia: undefined }),
      }),
    );
    http.expectOne(URL).flush([FOLGA_DO_THIAGO]);
    await atualizar();
    expect(alterado).toBe(1);
    expect(linhas()[0]).toContain('Folga · 06/10/2026');
  });

  it('CA-6: "Cancelar" abre a confirmação com a ausência', async () => {
    await montar(true, [FOLGA_DO_THIAGO], { fechaCom: FOLGA_CANCELADA });
    botao('Cancelar')!.click();
    await atualizar();
    expect(abrir).toHaveBeenCalledWith(
      ModalCancelarAusencia,
      expect.objectContaining({ data: expect.objectContaining({ ausencia: FOLGA_DO_THIAGO }) }),
    );
    http.expectOne(URL).flush([FOLGA_CANCELADA]);
    await atualizar();
    expect(alterado).toBe(1);
  });

  it('CA-11: carregando mostra o esqueleto; o erro mostra a mensagem e "Tentar de novo"', async () => {
    const pedido = await montar(true, 'pendente');
    expect(tela.querySelector('.esqueleto[aria-busy="true"]')).not.toBeNull();
    pedido.flush({}, { status: 500, statusText: 'erro' });
    await atualizar();

    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar as ausências.',
    );
    botao('Tentar de novo')!.click();
    http.expectOne(URL).flush([FERIAS_DO_RAFAEL]);
    await atualizar();
    expect(linhas()).toHaveLength(1);
  });

  it('CA-11: sem conexão, a mesma mensagem', async () => {
    await montar(true, 'erro');
    expect(texto(tela.querySelector('[role="alert"]'))).toContain(
      'Não foi possível carregar as ausências.',
    );
  });
});
