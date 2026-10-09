import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Relogio } from '../compartilhado/relogio';
import { SITUACAO_VAZIA } from '../documentos/documento';
import { TIPOS_DE_VEICULO, dadosDoEnvio } from '../documentos/documentos-de-teste';
import { FROTA_DE_TESTE } from './frota-de-teste';
import { Onibus } from './onibus';
import { DadosDoPainel, PainelDoOnibus } from './painel-do-onibus';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

const O1009: Onibus = {
  ...FROTA_DE_TESTE[8],
  versao: 2,
  renavamMascarado: '*******0090',
  chassiMascarado: '9MV********001009',
};

describe('Painel do ônibus com o passo Documentos (demanda 011c)', () => {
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

  const texto = () => tela.textContent!.replace(/\s+/g, ' ');
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent!.trim() === rotulo,
    );
  /** Campo pelo rótulo: "label.campo" (passo Dados) ou "div.campo" com o label dentro (Do CRLV). */
  const campo = (rotulo: string) =>
    Array.from(tela.querySelectorAll('.campo')).find(
      (c) => (c.querySelector('label')?.textContent ?? c.childNodes[0].textContent!).trim() === rotulo,
    )!;
  const input = (rotulo: string) => campo(rotulo).querySelector('input')!;
  const erro = (rotulo: string) =>
    campo(rotulo).querySelector('.erro')?.textContent?.trim() ?? null;
  const passoVisivel = () => tela.querySelector('.corpo:not([hidden])')!;

  async function digitar(rotulo: string, valor: string) {
    const el = input(rotulo);
    el.value = valor;
    el.dispatchEvent(new Event('input'));
    el.dispatchEvent(new Event('blur'));
    await atualizar();
  }

  async function enviar() {
    tela.querySelector('form')!.dispatchEvent(new Event('submit'));
    await atualizar();
  }

  async function preencherO1019() {
    await digitar('Placa', 'RTA4C21');
    await digitar('Modelo (chassi)', 'Volare W9 Fly');
    await digitar('Ano', '2025');
    await digitar('Lugares', '30');
  }

  async function irAosDocumentos(onibus?: Onibus) {
    await enviar();
    if (onibus) {
      http
        .expectOne(`/api/onibus/${onibus.id}/documentos`)
        .flush({ linhas: TIPOS_DE_VEICULO, situacao: SITUACAO_VAZIA });
    } else {
      http.expectOne('/api/onibus/tipos-de-documento').flush(TIPOS_DE_VEICULO);
    }
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-5: barra "1. Dados" e "2. Documentos"; "Continuar" não avança com erro', async () => {
    await montar({ frota: FROTA_DE_TESTE });
    expect(
      Array.from(tela.querySelectorAll('.passos .passo')).map((p) => p.textContent!.trim()),
    ).toEqual(['1. Dados', '2. Documentos']);
    expect(texto()).not.toContain('Fotos');
    expect(texto()).not.toContain('Pular e completar depois');
    await enviar();
    expect(erro('Modelo (chassi)')).toBe('Informe o modelo');
    expect(texto()).toContain('Corrija os campos marcados para continuar.');
    expect(passoVisivel().querySelector('.grade')).not.toBeNull();
    http.expectNone('/api/onibus/tipos-de-documento');
  });

  it('CA-5: passo Documentos com o texto, "Do CRLV" vazio, as quatro linhas e a dica; "Voltar" mantém os dados', async () => {
    await montar({ frota: FROTA_DE_TESTE });
    await preencherO1019();
    await irAosDocumentos();
    expect(texto()).toContain(
      'Informe a validade e anexe o arquivo de cada documento. Pode completar depois: o ônibus entra com o aviso “sem data”.',
    );
    expect(tela.querySelector('.crlv legend')!.textContent!.trim()).toBe('Do CRLV');
    expect(input('RENAVAM').value).toBe('');
    expect(input('Chassi').value).toBe('');
    expect(tela.querySelectorAll('mv-passo-documentos li.linha').length).toBe(4);
    expect(texto()).toContain('4 documentos sem data — pode completar depois.');
    expect(botao('Salvar ônibus')).toBeDefined();

    botao('Voltar')!.click();
    await atualizar();
    expect(input('Placa').value).toBe('RTA4C21');
    expect(botao('Continuar')).toBeDefined();
  });

  it('CA-7: RENAVAM e chassi inválidos ao sair do campo', async () => {
    await montar({ frota: FROTA_DE_TESTE });
    await preencherO1019();
    await irAosDocumentos();
    for (const renavam of ['00123456780', '11111111111', '1234']) {
      await digitar('RENAVAM', renavam);
      expect(erro('RENAVAM')).toBe('RENAVAM inválido. Confira os números.');
    }
    for (const chassi of ['9MVTESTE20250001', '9MVTESTI202500019']) {
      await digitar('Chassi', chassi);
      expect(erro('Chassi')).toBe('O chassi tem 17 letras e números, sem I, O e Q.');
    }
  });

  it('CA-6: salva o 1019 com RENAVAM e chassi normalizados, o CRLV com validade e arquivo', async () => {
    await montar({ frota: FROTA_DE_TESTE });
    await preencherO1019();
    await irAosDocumentos();
    await digitar('RENAVAM', '123456789');
    await digitar('Chassi', '9mvteste202500019');
    const linha = tela.querySelector<HTMLElement>('mv-passo-documentos li.linha')!;
    const validade = linha.querySelector<HTMLInputElement>('input[inputmode]')!;
    validade.value = '10/03/2027';
    validade.dispatchEvent(new Event('input'));
    const arquivo = linha.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(arquivo, 'files', {
      value: [new File(['%PDF-1.4'], 'crlv-1019.pdf', { type: 'application/pdf' })],
      configurable: true,
    });
    arquivo.dispatchEvent(new Event('change'));
    await atualizar();
    expect(texto()).toContain('3 documentos sem data — pode completar depois.');
    await enviar();

    const req = http.expectOne('/api/onibus/cadastro');
    const dados = await dadosDoEnvio(req.request.body);
    expect(dados).toMatchObject({
      prefixo: '1019',
      renavam: '00123456789',
      chassi: '9MVTESTE202500019',
    });
    expect(dados['documentos']).toEqual([
      { tipoId: 't0', documentoAtual: null, versao: null, validade: '2027-03-10' },
      { tipoId: 't1', documentoAtual: null, versao: null, validade: '' },
      { tipoId: 't2', documentoAtual: null, versao: null, validade: '' },
      { tipoId: 't3', documentoAtual: null, versao: null, validade: '' },
    ]);
    expect(((req.request.body as FormData).get('arquivo.t0') as File).name).toBe('crlv-1019.pdf');
    const criado = { ...FROTA_DE_TESTE[11], id: 'novo', prefixo: '1019' };
    req.flush(criado);
    expect(fechar).toHaveBeenCalledWith({ tipo: 'cadastrado', onibus: criado });
  });

  it('CA-9: no editar, RENAVAM e chassi mascarados e só para leitura, com "Trocar" e "Manter o atual", sem leitura', async () => {
    await montar({ onibus: O1009, frota: FROTA_DE_TESTE });
    await irAosDocumentos(O1009);
    expect(input('RENAVAM').value).toBe('*******0090');
    expect(input('RENAVAM').readOnly).toBe(true);
    expect(input('Chassi').value).toBe('9MV********001009');
    http.expectNone(`/api/onibus/${O1009.id}/mostrar/renavam`);

    botao('Trocar')!.click();
    await atualizar();
    expect(input('RENAVAM').readOnly).toBe(false);
    expect(input('RENAVAM').value).toBe('');
    botao('Manter o atual')!.click();
    await atualizar();
    expect(input('RENAVAM').value).toBe('*******0090');

    botao('Trocar')!.click();
    await atualizar();
    await digitar('RENAVAM', '00987654322');
    await enviar();
    const req = http.expectOne(`/api/onibus/${O1009.id}/cadastro`);
    expect(await dadosDoEnvio(req.request.body)).toMatchObject({
      versao: 2,
      renavam: '00987654322',
      chassi: null,
    });
    req.flush({ mudancas: 1, onibus: O1009 });
    expect(fechar).toHaveBeenCalledWith({ tipo: 'editado', mudancas: 1, onibus: O1009 });
  });

  it('CA-8 e RN-11: repetido e erro de documento voltam da API no passo Documentos, com o painel aberto', async () => {
    await montar({ frota: FROTA_DE_TESTE });
    await preencherO1019();
    await irAosDocumentos();
    await digitar('RENAVAM', '00000010090');
    await enviar();
    http.expectOne('/api/onibus/cadastro').flush(
      {
        title: 'Corrija os campos marcados para continuar.',
        erros: {
          renavam: 'Este RENAVAM já é do ônibus 1009.',
          'documentos.t1.validade': 'A validade precisa ser a partir de 01/01/2000.',
        },
      },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    await atualizar();
    expect(passoVisivel().querySelector('.crlv')).not.toBeNull();
    expect(erro('RENAVAM')).toBe('Este RENAVAM já é do ônibus 1009.');
    expect(texto()).toContain('A validade precisa ser a partir de 01/01/2000.');
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-12: com o storage fora do ar, o painel continua aberto com a mensagem', async () => {
    await montar({ onibus: O1009, frota: FROTA_DE_TESTE });
    await digitar('Km atual', '800.000');
    await irAosDocumentos(O1009);
    await enviar();
    http
      .expectOne(`/api/onibus/${O1009.id}/cadastro`)
      .flush(
        { title: 'Não foi possível salvar agora. Verifique sua conexão e tente de novo.' },
        { status: 503, statusText: 'Service Unavailable' },
      );
    await atualizar();
    expect(texto()).toContain(
      'Não foi possível salvar agora. Verifique sua conexão e tente de novo.',
    );
    expect(fechar).not.toHaveBeenCalled();
  });
});
