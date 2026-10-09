import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Relogio } from '../compartilhado/relogio';
import { TIPOS_DE_VEICULO, dadosDoEnvio } from '../documentos/documentos-de-teste';
import { FROTA_DE_TESTE } from './frota-de-teste';
import { ModalDesativar } from './modal-desativar';
import { Onibus } from './onibus';
import { DadosDoPainel, PainelDoOnibus, sugerirPrefixo } from './painel-do-onibus';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-07T14:32:00-03:00');
  }
}

const FROTA: Onibus[] = FROTA_DE_TESTE.map((o) =>
  o.prefixo === '1008' ? { ...o, ativo: false, desativadoEm: '2026-10-07T17:32:00Z', motivoDesativacao: 'vendido' as const } : o,
);

describe('Painel "Novo ônibus" / "Editar" (demanda 006)', () => {
  let fixture: ComponentFixture<PainelDoOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(dados: DadosDoPainel) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PainelDoOnibus],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useClass: RelogioDaDemo },
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelDoOnibus);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const campo = (rotulo: string) =>
    Array.from(tela.querySelectorAll('label.campo')).find((l) => l.childNodes[0].textContent!.trim() === rotulo)!;
  const input = (rotulo: string) => campo(rotulo).querySelector('input')!;
  const erro = (rotulo: string) => campo(rotulo).querySelector('.erro')?.textContent?.trim() ?? null;
  const botao = (texto: string) => Array.from(tela.querySelectorAll('button')).find((b) => b.textContent!.trim() === texto)!;

  async function digitar(rotulo: string, valor: string, sair = true) {
    const el = input(rotulo);
    el.value = valor;
    el.dispatchEvent(new Event('input'));
    if (sair) {
      el.dispatchEvent(new Event('blur'));
    }
    await atualizar();
  }

  async function salvar() {
    tela.querySelector('form')!.dispatchEvent(new Event('submit'));
    await atualizar();
  }

  /** 011c: "Continuar" leva ao passo Documentos, que carrega as linhas. */
  async function continuar(onibus?: Onibus) {
    await salvar();
    if (onibus) {
      http
        .expectOne(`/api/onibus/${onibus.id}/documentos`)
        .flush({ linhas: TIPOS_DE_VEICULO, situacao: { indisponivel: false, vencidos: [], semData: [] } });
    } else {
      http.expectOne('/api/onibus/tipos-de-documento').flush(TIPOS_DE_VEICULO);
    }
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-8: novo com o prefixo sugerido, Ônibus, ar Com, elevador Sem e "Salvar ônibus"', async () => {
    await montar({ frota: FROTA });
    expect(tela.querySelector('h2')!.textContent).toBe('Novo ônibus');
    expect(input('Prefixo').value).toBe('1019');
    expect(tela.querySelector('.opcao.marcada')!.textContent!.trim()).toBe('Ônibus');
    const marcadas = Array.from(tela.querySelectorAll('.opcao.marcada')).map((b) => b.textContent!.trim());
    expect(marcadas).toEqual(['Ônibus', 'Com', 'Sem']);
    expect(input('Placa').value).toBe('');
    // 011c: no passo Dados o botão é "Continuar"; "Salvar ônibus" fica no passo Documentos.
    expect(botao('Continuar')).toBeDefined();
    expect(sugerirPrefixo([...FROTA, { ...FROTA[0], prefixo: 'A-1' }])).toBe('');
  });

  it('CA-9: salva o novo normalizado e fecha com o resultado', async () => {
    await montar({ frota: FROTA });
    await digitar('Placa', 'rta4c21');
    botao('Micro').click();
    await digitar('Modelo (chassi)', 'Volare W9 Fly');
    await digitar('Ano', '2025');
    await digitar('Lugares', '30');
    await continuar();
    expect(botao('Salvar ônibus')).toBeDefined();
    await salvar();

    const req = http.expectOne('/api/onibus/cadastro');
    expect(await dadosDoEnvio(req.request.body)).toMatchObject({
      prefixo: '1019',
      placa: 'RTA4C21',
      tipo: 'micro',
      modelo: 'Volare W9 Fly',
      carroceria: null,
      ano: 2025,
      lugares: 30,
      kmAtual: null,
      arCondicionado: true,
      acessibilidade: false,
      renavam: null,
      chassi: null,
    });
    const criado = { ...FROTA[11], prefixo: '1019', id: 'novo' };
    req.flush(criado);
    expect(fechar).toHaveBeenCalledWith({ tipo: 'cadastrado', onibus: criado });
  });

  it('CA-10: obrigatórios, mensagem do rodapé e nenhuma requisição', async () => {
    await montar({ frota: FROTA });
    await digitar('Prefixo', '', false);
    await salvar();
    expect(erro('Prefixo')).toBe('Informe o prefixo');
    expect(erro('Placa')).toBe('Informe a placa');
    expect(erro('Modelo (chassi)')).toBe('Informe o modelo');
    expect(erro('Ano')).toBe('Informe o ano');
    expect(erro('Lugares')).toBe('Informe os lugares');
    expect(tela.textContent).toContain('Corrija os campos marcados para continuar.');
    http.expectNone('/api/onibus');
    http.expectNone('/api/onibus/tipos-de-documento');
  });

  it('CA-11: formatos ao sair do campo; placa antiga é aceita', async () => {
    await montar({ frota: FROTA });
    await digitar('Prefixo', '10 19');
    expect(erro('Prefixo')).toBe('Use letras, números ou hífen (até 10)');
    await digitar('Prefixo', 'g-12');
    expect(erro('Prefixo')).toBeNull();
    await digitar('Placa', 'AB12');
    expect(erro('Placa')).toBe('Placa no formato ABC1D23');
    await digitar('Placa', 'RTA4321');
    expect(erro('Placa')).toBeNull();
    for (const ano of ['1990', '2028']) {
      await digitar('Ano', ano);
      expect(erro('Ano')).toBe('Ano entre 1995 e 2027');
    }
    for (const lugares of ['7', '61']) {
      await digitar('Lugares', lugares);
      expect(erro('Lugares')).toBe('Entre 8 e 60 lugares');
    }
  });

  it('CA-12: prefixo e placa repetidos, inclusive de desativado', async () => {
    await montar({ frota: FROTA });
    await digitar('Prefixo', '1009');
    expect(erro('Prefixo')).toBe('Já existe o ônibus 1009. Use outro prefixo.');
    await digitar('Prefixo', '1008');
    expect(erro('Prefixo')).toBe('Já existe o ônibus 1008 (desativado). Use outro prefixo.');
    await digitar('Placa', 'hdp-0r23');
    expect(erro('Placa')).toBe('Essa placa já é do ônibus 1009.');
  });

  it('CA-15: "Salvando…" sem segundo envio; falha de rede mantém o painel com a mensagem', async () => {
    await montar({ frota: FROTA });
    await digitar('Placa', 'RTA4C21');
    await digitar('Modelo (chassi)', 'Volare W9 Fly');
    await digitar('Ano', '2025');
    await digitar('Lugares', '30');
    await continuar();
    await salvar();
    expect(tela.textContent).toContain('Salvando…');
    await salvar();
    const req = http.expectOne('/api/onibus/cadastro');
    req.error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(tela.textContent).toContain('Não foi possível salvar agora. Verifique sua conexão e tente de novo.');
    expect(input('Placa').value).toBe('RTA4C21');
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-13: erros de campo vindos da API aparecem no campo', async () => {
    await montar({ frota: FROTA });
    await digitar('Placa', 'RTA4C21');
    await digitar('Modelo (chassi)', 'Volare W9 Fly');
    await digitar('Ano', '2025');
    await digitar('Lugares', '30');
    await continuar();
    await salvar();
    http
      .expectOne('/api/onibus/cadastro')
      .flush(
        { title: 'Corrija os campos marcados para continuar.', erros: { prefixo: 'Já existe o ônibus 1019. Use outro prefixo.' } },
        { status: 422, statusText: 'Unprocessable' },
      );
    await atualizar();
    // 011c: o erro do passo Dados volta o painel para ele.
    expect(tela.querySelector('.corpo:not([hidden]) .grade')).not.toBeNull();
    expect(erro('Prefixo')).toBe('Já existe o ônibus 1019. Use outro prefixo.');
  });

  it('CA-17 e CA-19: editar mostra o prefixo só para leitura; 409 mostra a mensagem do servidor', async () => {
    const o1009 = { ...FROTA[8], versao: 3 };
    await montar({ onibus: o1009, frota: FROTA });
    expect(tela.querySelector('h2')!.textContent).toBe('Editar o ônibus 1009');
    expect(input('Prefixo').readOnly).toBe(true);
    expect(tela.textContent).toContain('O prefixo não muda depois de cadastrado.');

    await digitar('Km atual', '781.200');
    await continuar(o1009);
    expect(botao('Salvar alterações')).toBeDefined();
    await salvar();
    const req = http.expectOne(`/api/onibus/${o1009.id}/cadastro`);
    expect(req.request.method).toBe('POST');
    expect(await dadosDoEnvio(req.request.body)).toMatchObject({ versao: 3, kmAtual: 781200, prefixo: '1009' });
    const mensagem =
      'Este ônibus foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.';
    req.flush({ title: mensagem }, { status: 409, statusText: 'Conflict' });
    await atualizar();
    expect(tela.textContent).toContain(mensagem);
  });
});

describe('Modal "Desativar" (demanda 006)', () => {
  it('CA-22: "Desativar" só habilita depois de escolher o motivo', async () => {
    const fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalDesativar],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIALOG_DATA, useValue: FROTA[8] },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(ModalDesativar);
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    const desativar = () => Array.from(tela.querySelectorAll('button')).find((b) => b.textContent!.trim() === 'Desativar')!;

    expect(tela.querySelector('h2')!.textContent).toBe('Desativar o ônibus 1009?');
    expect(desativar().disabled).toBe(true);
    Array.from(tela.querySelectorAll('.opcao')).find((b) => b.textContent!.trim() === 'Vendido')!.dispatchEvent(new Event('click'));
    fixture.detectChanges();
    expect(desativar().disabled).toBe(false);
    desativar().click();
    const req = http.expectOne(`/api/onibus/${FROTA[8].id}/desativar`);
    expect(req.request.body).toEqual({ motivo: 'vendido' });
    req.flush({ motivo: 'Vendido' });
    expect(fechar).toHaveBeenCalledWith('Vendido');
    http.verify();
  });
});
