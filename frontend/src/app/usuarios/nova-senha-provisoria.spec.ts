import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { AcoesDeUsuarios } from './acoes-de-usuarios';
import { ModalGerarSenha } from './modal-gerar-senha';
import { ModalNovaSenhaProvisoria } from './modal-nova-senha-provisoria';
import { NovaSenhaProvisoria, PessoaDaEmpresa } from './usuarios';

const EDSON: PessoaDaEmpresa = {
  id: 'u4',
  nome: 'Edson Pires',
  email: 'edson.pires@exemplo.com.br',
  perfil: 'manutencao',
  voce: false,
  aguardandoPrimeiroAcesso: false,
  gerarSenha: 'liberado',
  ativo: true,
  desativadoEm: null,
  podeDesativar: true,
};

const GERADA: NovaSenhaProvisoria = { nome: 'Edson Pires', senhaProvisoria: 'Xy7Kp3Mn9Qr2' };

describe('Nova senha provisória: ações (demanda 009)', () => {
  let abertos: {
    componente: unknown;
    config: { disableClose?: boolean; data?: unknown } | undefined;
  }[];
  let resultados: Subject<unknown>[];

  beforeEach(() => {
    abertos = [];
    resultados = [];
    const dialogoFalso = {
      open: (componente: unknown, config?: { disableClose?: boolean; data?: unknown }) => {
        abertos.push({ componente, config });
        const fechado = new Subject<unknown>();
        resultados.push(fechado);
        return { closed: fechado };
      },
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Dialog, useValue: dialogoFalso },
      ],
    });
  });

  it('CA-9: confirma e abre o modal "Nova senha provisória", que só fecha em "Fechar"', async () => {
    const promessa = TestBed.inject(AcoesDeUsuarios).gerarSenha(EDSON);
    expect(abertos[0].componente).toBe(ModalGerarSenha);
    expect(abertos[0].config?.data).toBe(EDSON);
    resultados[0].next(GERADA);
    resultados[0].complete();
    await vi.waitFor(() => expect(abertos).toHaveLength(2));
    expect(abertos[1].componente).toBe(ModalNovaSenhaProvisoria);
    expect(abertos[1].config?.data).toBe(GERADA);
    expect(abertos[1].config?.disableClose).toBe(true);
    resultados[1].next(undefined);
    resultados[1].complete();
    expect(await promessa).toBe(true);
  });

  it('CA-10: "Cancelar" na confirmação não muda nada', async () => {
    const promessa = TestBed.inject(AcoesDeUsuarios).gerarSenha(EDSON);
    resultados[0].next(undefined);
    resultados[0].complete();
    expect(await promessa).toBe(false);
    expect(abertos).toHaveLength(1);
  });
});

describe('Nova senha provisória: modais (demanda 009)', () => {
  let http: HttpTestingController;
  let fechar: ReturnType<typeof vi.fn>;

  function montar<T>(componente: Type<T>, dados: unknown) {
    fechar = vi.fn();
    TestBed.configureTestingModule({
      imports: [componente],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(componente);
    fixture.detectChanges();
    return fixture;
  }

  const botao = (tela: HTMLElement, rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent!.trim() === rotulo,
    )!;

  afterEach(() => http.verify());

  it('RN-9: a confirmação traz o nome, o impacto e os botões', () => {
    const fixture = montar(ModalGerarSenha, EDSON);
    const tela = fixture.nativeElement as HTMLElement;
    expect(tela.querySelector('h2')!.textContent).toBe(
      'Gerar nova senha provisória para Edson Pires?',
    );
    expect(tela.textContent!.replace(/\s+/g, ' ')).toContain(
      'A senha atual deixa de valer agora, e a pessoa sai do Movia em todos os aparelhos. No próximo acesso, ela cria uma senha nova.',
    );
    expect(botao(tela, 'Gerar senha').classList).toContain('principal');
    expect(botao(tela, 'Cancelar').classList).toContain('secundario');
  });

  it('CA-10: "Cancelar" fecha sem chamar a API', () => {
    const fixture = montar(ModalGerarSenha, EDSON);
    botao(fixture.nativeElement as HTMLElement, 'Cancelar').click();
    expect(fechar).toHaveBeenCalledWith();
    http.expectNone('/api/usuarios/u4/senha-provisoria');
  });

  it('CA-9: "Gerar senha" chama a API e fecha com a senha', () => {
    const fixture = montar(ModalGerarSenha, EDSON);
    botao(fixture.nativeElement as HTMLElement, 'Gerar senha').click();
    const req = http.expectOne('/api/usuarios/u4/senha-provisoria');
    expect(req.request.method).toBe('POST');
    req.flush(GERADA);
    expect(fechar).toHaveBeenCalledWith(GERADA);
  });

  it('CA-11: o 403 da API aparece no modal, sem fechar', () => {
    const fixture = montar(ModalGerarSenha, EDSON);
    const tela = fixture.nativeElement as HTMLElement;
    botao(tela, 'Gerar senha').click();
    http
      .expectOne('/api/usuarios/u4/senha-provisoria')
      .flush(
        { title: 'Peça a nova senha desta pessoa ao suporte Movia.' },
        { status: 403, statusText: 'Forbidden' },
      );
    fixture.detectChanges();
    expect(tela.querySelector('[role=alert]')!.textContent).toBe(
      'Peça a nova senha desta pessoa ao suporte Movia.',
    );
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-9/RN-10: o modal mostra o nome, a senha de 12 caracteres e o aviso', () => {
    const fixture = montar(ModalNovaSenhaProvisoria, GERADA);
    const tela = fixture.nativeElement as HTMLElement;
    expect(tela.querySelector('h2')!.textContent).toBe('Nova senha provisória');
    expect(tela.textContent).toContain('Edson Pires');
    expect(tela.querySelector('code')!.textContent).toBe('Xy7Kp3Mn9Qr2');
    expect(tela.textContent).toContain('Anote ou copie agora: esta senha não aparece de novo.');
    expect(botao(tela, 'Copiar')).toBeDefined();
    botao(tela, 'Fechar').click();
    expect(fechar).toHaveBeenCalled();
  });
});
