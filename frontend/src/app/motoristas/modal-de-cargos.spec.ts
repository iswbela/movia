import { DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ModalDeCargos, erroDoNome } from './modal-de-cargos';
import { CargoDaLista } from './motorista';
import { CARGOS_DE_TESTE } from './motoristas-de-teste';

const MANOBRISTA: CargoDaLista = {
  id: 'cargo-manobrista',
  nome: 'Manobrista',
  padrao: false,
  codigoPadrao: null,
  ativos: 1,
};

describe('Modal "Cargos" (demanda 051a, RN-4)', () => {
  let fixture: ComponentFixture<ModalDeCargos>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(cargos: CargoDaLista[] = CARGOS_DE_TESTE) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalDeCargos],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalDeCargos);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
    http.expectOne('/api/motoristas/cargos').flush(cargos);
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const botao = (rotulo: string, raiz: ParentNode = tela) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent!.trim() === rotulo,
    )!;
  const linhas = () => Array.from(tela.querySelectorAll<HTMLElement>('li.cargo'));
  const linhaDe = (nome: string) => linhas().find((l) => l.querySelector('b')?.textContent === nome)!;
  const erro = () => tela.querySelector('.erro')?.textContent?.trim() ?? null;

  async function digitar(valor: string) {
    const campo = tela.querySelector<HTMLInputElement>('form input')!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  async function enviar() {
    tela.querySelector<HTMLFormElement>('form')!.dispatchEvent(new Event('submit'));
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-3: Motorista e Mecânico com o selo "Padrão", sem "Renomear" nem "Excluir"', async () => {
    await montar([...CARGOS_DE_TESTE, MANOBRISTA]);
    expect(linhas().map((l) => l.querySelector('b')!.textContent)).toEqual([
      'Motorista',
      'Mecânico',
      'Manobrista',
    ]);
    for (const padrao of ['Motorista', 'Mecânico']) {
      const linha = linhaDe(padrao);
      expect(linha.querySelector('.selo')!.textContent).toBe('Padrão');
      expect(botao('Renomear', linha)).toBeUndefined();
      expect(botao('Excluir', linha)).toBeUndefined();
    }
    expect(linhaDe('Motorista').querySelector('.ativos')!.textContent).toBe('31 operadores ativos');
    expect(linhaDe('Mecânico').querySelector('.ativos')!.textContent).toBe('nenhum operador ativo');
    expect(linhaDe('Manobrista').querySelector('.selo')).toBeNull();
    expect(botao('Renomear', linhaDe('Manobrista'))).toBeDefined();
    expect(botao('Excluir', linhaDe('Manobrista'))).toBeDefined();
  });

  it('CA-4: cria "Manobrista"; "manobrista" ou "MECÂNICO" são recusados na tela, sem enviar', async () => {
    await montar();
    botao('+ Novo cargo').click();
    await atualizar();
    await digitar('MECÂNICO');
    await enviar();
    expect(erro()).toBe('Já existe um cargo com este nome.');
    http.expectNone('/api/motoristas/cargos');

    await digitar('  Manobrista ');
    await enviar();
    const pedido = http.expectOne((r) => r.method === 'POST' && r.url === '/api/motoristas/cargos');
    expect(pedido.request.body).toEqual({ nome: 'Manobrista' });
    pedido.flush({ ...MANOBRISTA, ativos: 0 });
    await atualizar();
    http.expectOne('/api/motoristas/cargos').flush([...CARGOS_DE_TESTE, { ...MANOBRISTA, ativos: 0 }]);
    await atualizar();
    expect(linhaDe('Manobrista')).toBeDefined();

    botao('+ Novo cargo').click();
    await atualizar();
    await digitar('manobrista');
    await enviar();
    expect(erro()).toBe('Já existe um cargo com este nome.');

    // Fechar devolve que algo mudou, para a lista recarregar.
    botao('Fechar').click();
    expect(fechar).toHaveBeenCalledWith(true);
  });

  it('CA-4: a mensagem do servidor aparece no campo (outra pessoa criou o mesmo nome)', async () => {
    await montar();
    botao('+ Novo cargo').click();
    await atualizar();
    await digitar('Auxiliar');
    await enviar();
    http
      .expectOne((r) => r.method === 'POST')
      .flush(
        { title: 'Já existe um cargo com este nome.', erros: { nome: 'Já existe um cargo com este nome.' } },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    await atualizar();
    expect(erro()).toBe('Já existe um cargo com este nome.');
  });

  it('CA-6: excluir pede confirmação; com operador, mostra a recusa; sem operador, o cargo some', async () => {
    await montar([...CARGOS_DE_TESTE, MANOBRISTA]);
    botao('Excluir', linhaDe('Manobrista')).click();
    await atualizar();
    const confirmar = linhaDe('Manobrista').querySelector('.confirmar')!;
    expect(confirmar.textContent).toContain('Excluir o cargo Manobrista?');
    botao('Excluir', confirmar).click();
    await atualizar();
    http
      .expectOne((r) => r.method === 'DELETE' && r.url === '/api/motoristas/cargos/cargo-manobrista')
      .flush(
        { title: '1 operador tem este cargo. Troque o cargo deles antes de excluir.' },
        { status: 422, statusText: 'Unprocessable Content' },
      );
    await atualizar();
    expect(erro()).toBe('1 operador tem este cargo. Troque o cargo deles antes de excluir.');

    botao('Excluir', linhaDe('Manobrista').querySelector('.confirmar')!).click();
    await atualizar();
    http.expectOne((r) => r.method === 'DELETE').flush(null);
    await atualizar();
    http.expectOne('/api/motoristas/cargos').flush(CARGOS_DE_TESTE);
    await atualizar();
    expect(linhaDe('Manobrista')).toBeUndefined();
  });

  it('RN-4: renomear com o nome atual preenchido, e Cancelar desfaz', async () => {
    await montar([...CARGOS_DE_TESTE, MANOBRISTA]);
    botao('Renomear', linhaDe('Manobrista')).click();
    await atualizar();
    expect(tela.querySelector<HTMLInputElement>('form input')!.value).toBe('Manobrista');
    await digitar('Manobrista de pátio');
    await enviar();
    const pedido = http.expectOne((r) => r.method === 'PUT');
    expect(pedido.request.url).toBe('/api/motoristas/cargos/cargo-manobrista');
    expect(pedido.request.body).toEqual({ nome: 'Manobrista de pátio' });
    pedido.flush(null);
    await atualizar();
    http.expectOne('/api/motoristas/cargos').flush([...CARGOS_DE_TESTE, { ...MANOBRISTA, nome: 'Manobrista de pátio' }]);
    await atualizar();
    expect(linhaDe('Manobrista de pátio')).toBeDefined();
  });

  it('estado de erro com "Tentar de novo"; fechar sem mudança devolve false', async () => {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalDeCargos],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalDeCargos);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
    expect(tela.textContent).toContain('Carregando os cargos…');
    http.expectOne('/api/motoristas/cargos').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(tela.textContent).toContain('Não foi possível carregar os cargos.');
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne('/api/motoristas/cargos').flush(CARGOS_DE_TESTE);
    await atualizar();
    expect(linhas()).toHaveLength(2);
    botao('Fechar').click();
    expect(fechar).toHaveBeenCalledWith(false);
  });

  it('as regras do nome são as do servidor', () => {
    expect(erroDoNome('', CARGOS_DE_TESTE)).toBe('Informe o nome do cargo');
    expect(erroDoNome('X', CARGOS_DE_TESTE)).toBe('Use de 2 a 40 caracteres');
    expect(erroDoNome('X'.repeat(41), CARGOS_DE_TESTE)).toBe('Use de 2 a 40 caracteres');
    expect(erroDoNome('mecanico', CARGOS_DE_TESTE)).toBe('Já existe um cargo com este nome.');
    expect(erroDoNome('Manobrista', CARGOS_DE_TESTE)).toBeNull();
  });
});
