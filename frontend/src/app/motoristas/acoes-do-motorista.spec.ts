import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { SITUACAO_VAZIA } from '../documentos/documento';
import { AvisosService } from '../compartilhado/avisos';
import { AcoesDoMotorista } from './acoes-do-motorista';
import { ModalDesativarMotorista } from './modal-desativar-motorista';
import { DadosDaFicha } from './motorista';

const LEANDRO: DadosDaFicha = {
  id: '4d26ccad-62f5-5df3-84c3-ede03a0afa3a',
  nome: 'Leandro Fernandes',
  cpfMascarado: '***.730.225-**',
  telefone: '31900001016',
  cnhNumeroMascarado: '*******1380',
  cnhCategoria: 'D',
  admissao: '2025-06-19',
  ativo: true,
  desativadoEm: null,
  motivoDesativacao: null,
  situacaoDocumental: SITUACAO_VAZIA,
  versao: 0,
};

describe('Ações do cadastro de motoristas e avisos (demanda 013b)', () => {
  let http: HttpTestingController;
  let avisos: AvisosService;
  let resultado: unknown;

  function configurar() {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Dialog, useValue: { open: () => ({ closed: of(resultado) }) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    avisos = TestBed.inject(AvisosService);
  }

  afterEach(() => {
    avisos.fechar();
    http.verify();
  });

  it('CA-5: cadastro salvo, com "Ver ficha"', async () => {
    resultado = { tipo: 'cadastrado', motorista: { ...LEANDRO, id: 'livia', nome: 'Lívia Moreira' } };
    configurar();
    expect(await TestBed.inject(AcoesDoMotorista).novo()).toBe(true);
    expect(avisos.atual()).toEqual({
      texto: 'O cadastro de Lívia Moreira foi salvo.',
      acao: { rotulo: 'Ver ficha', rota: ['/cadastros/motoristas', 'livia'] },
    });
  });

  it('CA-12: alterações contadas; CA-14: nada mudou', async () => {
    resultado = { tipo: 'editado', mudancas: 3, motorista: LEANDRO };
    configurar();
    const acoes = TestBed.inject(AcoesDoMotorista);
    expect(await acoes.editar({ ...LEANDRO, nome: 'Hélio Correia' })).toBe(true);
    expect(avisos.atual()!.texto).toBe(
      'Alterações de Hélio Correia salvas e registradas no histórico (3 mudanças).',
    );
    resultado = { tipo: 'editado', mudancas: 1, motorista: LEANDRO };
    await acoes.editar({ ...LEANDRO, nome: 'Hélio Correia' });
    expect(avisos.atual()!.texto).toBe(
      'Alterações de Hélio Correia salvas e registradas no histórico (1 mudança).',
    );
    resultado = { tipo: 'editado', mudancas: 0, motorista: LEANDRO };
    expect(await acoes.editar({ ...LEANDRO, nome: 'Hélio Correia' })).toBe(false);
    expect(avisos.atual()!.texto).toBe('Nada mudou no cadastro de Hélio Correia.');
  });

  it('QA 013b D-3: "Editar" pela lista avisa quando a ficha não carrega e não abre o painel', async () => {
    resultado = { tipo: 'editado', mudancas: 1, motorista: LEANDRO };
    configurar();
    const abrir = vi.spyOn(TestBed.inject(Dialog), 'open');
    const linha = { id: LEANDRO.id, nome: LEANDRO.nome } as unknown as Parameters<AcoesDoMotorista['editar']>[0];
    const editou = TestBed.inject(AcoesDoMotorista).editar(linha);
    http.expectOne(`/api/motoristas/${LEANDRO.id}`).flush({}, { status: 500, statusText: 'erro' });
    expect(await editou).toBe(false);
    expect(abrir).not.toHaveBeenCalled();
    expect(avisos.atual()!.texto).toBe(
      'Não foi possível carregar o motorista. Verifique sua conexão e tente de novo.',
    );
  });

  it('CA-17: desativado com o motivo; CA-20: reativado', async () => {
    resultado = 'Saiu da empresa';
    configurar();
    const acoes = TestBed.inject(AcoesDoMotorista);
    expect(await acoes.desativar(LEANDRO)).toBe(true);
    expect(avisos.atual()!.texto).toBe(
      'O cadastro de Leandro Fernandes foi desativado (saiu da empresa). A ficha continua em Situação › Desativados.',
    );

    const reativando = acoes.reativar(LEANDRO);
    http.expectOne(`/api/motoristas/${LEANDRO.id}/reativar`).flush(null, { status: 204, statusText: 'No Content' });
    expect(await reativando).toBe(true);
    expect(avisos.atual()!.texto).toBe('O cadastro de Leandro Fernandes foi reativado.');
  });
});

describe('Modal "Desativar o cadastro" (demanda 013b)', () => {
  let fixture: ComponentFixture<ModalDesativarMotorista>;
  let http: HttpTestingController;
  let fechar: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalDesativarMotorista],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: DialogRef, useValue: { close: fechar } },
        { provide: DIALOG_DATA, useValue: LEANDRO },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalDesativarMotorista);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('CA-18/CA-17: só os três motivos, "Desativar" desabilitado até a escolha, e envia o código do motivo', async () => {
    const tela = fixture.nativeElement as HTMLElement;
    expect(tela.querySelector('h2')!.textContent).toBe('Desativar o cadastro de Leandro Fernandes?');
    const opcoes = Array.from(tela.querySelectorAll<HTMLButtonElement>('.opcao'));
    expect(opcoes.map((o) => o.textContent!.trim())).toEqual([
      'Saiu da empresa',
      'Mudou de função',
      'Cadastro por engano',
      'Outros',
    ]);
    const desativar = tela.querySelector<HTMLButtonElement>('.principal')!;
    expect(desativar.disabled).toBe(true);
    opcoes[0].click();
    fixture.detectChanges();
    expect(desativar.disabled).toBe(false);
    desativar.click();
    const pedido = http.expectOne(`/api/motoristas/${LEANDRO.id}/desativar`);
    expect(pedido.request.body).toEqual({ motivo: 'saiu_da_empresa' });
    pedido.flush({ motivo: 'Saiu da empresa' });
    expect(fechar).toHaveBeenCalledWith('Saiu da empresa');
  });
});
