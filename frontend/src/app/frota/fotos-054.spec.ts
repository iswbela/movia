import { DIALOG_DATA, Dialog, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Relogio } from '../compartilhado/relogio';
import { FROTA_DE_TESTE } from './frota-de-teste';
import {
  FOTO_GRANDE,
  FOTO_RECUSADA,
  FotosDoOnibus,
  enderecoDaFoto,
  erroDaFoto,
  tituloDaFoto,
} from './fotos-do-onibus';
import { EntradaDoHistorico, Onibus, linhasDaEntrada } from './onibus';
import { DadosDoPainel, PainelDoOnibus } from './painel-do-onibus';
import { PassoFotos } from './passo-fotos';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-28T10:00:00-03:00');
  }
}

/** Uma foto JPG fictícia, gerada aqui: o cabeçalho do formato e bytes de enchimento. */
function jpg(nome = 'frente.jpg', tamanho = 2048): File {
  const bytes = new Uint8Array(tamanho);
  bytes.set([0xff, 0xd8, 0xff, 0xe0]);
  return new File([bytes], nome, { type: 'image/jpeg' });
}

const FOTOS: FotosDoOnibus = {
  frente: { id: 'f1', enviadaPor: 'Marcela Bastos', enviadaEm: '2026-10-27T13:00:00Z' },
  lateral: null,
  interior: null,
};

const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Escolhe um arquivo no campo de arquivo e espera a conferência (assíncrona) terminar. */
async function escolherArquivo(campo: HTMLInputElement, arquivo: File, atualizar: () => Promise<void>) {
  Object.defineProperty(campo, 'files', { value: [arquivo], configurable: true });
  campo.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 20));
  await atualizar();
}

describe('054: funções das fotos', () => {
  it('RN-3: JPG ou PNG pelo conteúdo, até 10 MB', async () => {
    expect(await erroDaFoto(jpg())).toBeNull();
    const png = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])], 'a.png');
    expect(await erroDaFoto(png)).toBeNull();
    expect(await erroDaFoto(new File(['%PDF-1.4'], 'a.pdf'))).toBe(FOTO_RECUSADA);
    expect(await erroDaFoto(new File(['não é foto'], 'falsa.jpg', { type: 'image/jpeg' }))).toBe(FOTO_RECUSADA);
    expect(await erroDaFoto(jpg('grande.jpg', 12 * 1024 * 1024))).toBe(FOTO_GRANDE);
    expect(FOTO_RECUSADA).toBe('Envie uma foto (JPG ou PNG).');
    expect(FOTO_GRANDE).toBe('O arquivo passa de 10 MB. Envie um arquivo menor.');
  });

  it('RN-6 e RN-8: o título do modal e o endereço com o id da foto', () => {
    expect(tituloDaFoto('frente', '1005')).toBe('Foto · Frente · ônibus 1005');
    expect(enderecoDaFoto('o1005', FOTOS.frente!)).toBe('/api/onibus/o1005/fotos/f1');
  });

  it('CA-2/RN-9: o histórico diz "Foto da frente trocada", "Foto da lateral excluída"', () => {
    const entrada = (foto: string, acao: string): EntradaDoHistorico => ({
      ocorridoEm: '2026-10-28T13:00:00Z',
      autorNome: 'Marcela Bastos',
      autorAdminDoSistema: false,
      operacao: 'alteracao',
      alteracoes: [{ campo: `foto.${foto}`, antes: null, depois: null, sensivel: false }],
      motivo: null,
      detalhe: { foto, acao },
    });
    expect(linhasDaEntrada(entrada('frente', 'enviada'))).toEqual(['Foto da frente enviada']);
    expect(linhasDaEntrada(entrada('frente', 'trocada'))).toEqual(['Foto da frente trocada']);
    expect(linhasDaEntrada(entrada('lateral', 'excluida'))).toEqual(['Foto da lateral excluída']);
    expect(linhasDaEntrada(entrada('interior', 'excluida'))).toEqual(['Foto do interior excluída']);
  });
});

@Component({
  imports: [PassoFotos],
  template: `<mv-passo-fotos onibus="o1005" [fotos]="fotos()" />`,
})
class Anfitriao {
  readonly fotos = signal<FotosDoOnibus | null>(FOTOS);
}

describe('054: passo Fotos', () => {
  let fixture: ComponentFixture<Anfitriao>;
  let tela: HTMLElement;
  let passo: PassoFotos;

  beforeEach(async () => {
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:nova');
    globalThis.URL.revokeObjectURL = vi.fn();
    fixture = TestBed.createComponent(Anfitriao);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
    passo = fixture.debugElement.children[0].componentInstance as PassoFotos;
  });

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const linha = (posicao: string) => tela.querySelector<HTMLElement>(`.linha-da-foto[data-posicao="${posicao}"]`)!;
  const botao = (posicao: string, texto: string) =>
    Array.from(linha(posicao).querySelectorAll<HTMLButtonElement>('button')).find((b) => limpo(b) === texto);

  it('RN-2: uma linha por posição, com a miniatura ou "Sem foto" e as ações de cada caso', () => {
    expect(Array.from(tela.querySelectorAll('.linha-da-foto b')).map((b) => limpo(b))).toEqual([
      'Frente',
      'Lateral',
      'Interior',
    ]);
    expect(linha('frente').querySelector('img')!.getAttribute('src')).toBe('/api/onibus/o1005/fotos/f1');
    expect(botao('frente', 'Trocar')).toBeDefined();
    expect(botao('frente', 'Excluir')).toBeDefined();
    expect(limpo(linha('lateral').querySelector('.sem-foto'))).toBe('Sem foto');
    expect(botao('lateral', 'Enviar foto')).toBeDefined();
  });

  it('CA-1/RN-2 e RN-4: "Enviar foto" abre a área de arrastar; a foto escolhida fica "Nova" até salvar', async () => {
    botao('lateral', 'Enviar foto')!.click();
    await atualizar();
    expect(limpo(linha('lateral').querySelector('.area-da-foto'))).toContain(
      'Arraste a foto aqui, ou escolha um arquivo',
    );
    const arquivo = jpg('lateral.jpg');
    await escolherArquivo(linha('lateral').querySelector<HTMLInputElement>('input[type="file"]')!, arquivo, atualizar);
    expect(limpo(linha('lateral').querySelector('.selo-da-foto'))).toBe('Nova');
    expect(linha('lateral').querySelector('img')!.getAttribute('src')).toBe('blob:nova');
    expect(passo.paraEnviar()).toEqual({ arquivos: [['lateral', arquivo]], excluidas: [] });
  });

  it('CA-3/RN-4: "Excluir" marca "Será excluída"; "Desfazer" volta ao normal', async () => {
    botao('frente', 'Excluir')!.click();
    await atualizar();
    expect(limpo(linha('frente').querySelector('.selo-da-foto'))).toBe('Será excluída');
    expect(passo.paraEnviar().excluidas).toEqual(['frente']);
    botao('frente', 'Desfazer')!.click();
    await atualizar();
    expect(linha('frente').querySelector('.selo-da-foto')).toBeNull();
    expect(passo.paraEnviar()).toEqual({ arquivos: [], excluidas: [] });
  });

  it('CA-4/RN-3: PDF, texto com nome de JPG e foto de 12 MB são recusados com as mensagens', async () => {
    botao('interior', 'Enviar foto')!.click();
    await atualizar();
    const campo = () => linha('interior').querySelector<HTMLInputElement>('input[type="file"]')!;
    await escolherArquivo(campo(), new File(['%PDF-1.4'], 'a.pdf', { type: 'application/pdf' }), atualizar);
    expect(limpo(linha('interior').querySelector('.erro'))).toBe('Envie uma foto (JPG ou PNG).');
    await escolherArquivo(campo(), jpg('grande.jpg', 12 * 1024 * 1024), atualizar);
    expect(limpo(linha('interior').querySelector('.erro'))).toBe('O arquivo passa de 10 MB. Envie um arquivo menor.');
    expect(passo.paraEnviar()).toEqual({ arquivos: [], excluidas: [] });
  });
});

describe('054: painel Novo e Editar', () => {
  let fixture: ComponentFixture<PainelDoOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(dados: DadosDoPainel) {
    fechar = vi.fn();
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:nova');
    globalThis.URL.revokeObjectURL = vi.fn();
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

  const passos = () => Array.from(tela.querySelectorAll('.passos .passo')).map((p) => limpo(p));
  const botao = (texto: string) => Array.from(tela.querySelectorAll('button')).find((b) => limpo(b) === texto)!;
  const onibus = (): Onibus => ({
    ...FROTA_DE_TESTE.find((o) => o.prefixo === '1005')!,
    versao: 3,
    ficha: { proximaViagem: null, viagensProgramadasDeHoje: 0, exigencias: null, fotos: FOTOS },
  });

  it('CA-6: o painel "Novo ônibus" não tem o passo Fotos; o Editar tem', async () => {
    await montar({ frota: FROTA_DE_TESTE });
    expect(passos()).toEqual(['1. Dados', '2. Documentos']);
    TestBed.resetTestingModule();
    await montar({ onibus: onibus(), frota: FROTA_DE_TESTE });
    expect(passos()).toEqual(['1. Dados', '2. Documentos', '3. Fotos']);
  });

  it('CA-1/RN-4: no Editar, a foto nova vai junto com o cadastro, na parte foto.<posição>, e as excluídas nos dados', async () => {
    const o = onibus();
    await montar({ onibus: o, frota: FROTA_DE_TESTE });
    botao('3. Fotos').click();
    await atualizar();
    const linha = (p: string) => tela.querySelector<HTMLElement>(`.linha-da-foto[data-posicao="${p}"]`)!;
    Array.from(linha('frente').querySelectorAll('button')).find((b) => limpo(b) === 'Excluir')!.click();
    Array.from(linha('lateral').querySelectorAll('button')).find((b) => limpo(b) === 'Enviar foto')!.click();
    await atualizar();
    const arquivo = jpg('lateral.jpg');
    await escolherArquivo(linha('lateral').querySelector<HTMLInputElement>('input[type="file"]')!, arquivo, atualizar);

    tela.querySelector('form')!.dispatchEvent(new Event('submit'));
    await atualizar();
    const pedido = http.expectOne(`/api/onibus/${o.id}/cadastro`);
    const corpo = pedido.request.body as FormData;
    const enviada = corpo.get('foto.lateral') as File;
    expect([enviada.name, enviada.size]).toEqual([arquivo.name, arquivo.size]);
    const dados = JSON.parse(await (corpo.get('dados') as Blob).text());
    expect(dados.fotosExcluidas).toEqual(['frente']);
    pedido.flush({ mudancas: 2, onibus: o });
    await atualizar();
    expect(fechar).toHaveBeenCalledWith({ tipo: 'editado', mudancas: 2, onibus: o });
  });

  it('CA-5/RN-4: com o storage fora do ar (503), a mensagem do servidor e o painel continua aberto', async () => {
    const o = onibus();
    await montar({ onibus: o, frota: FROTA_DE_TESTE });
    botao('3. Fotos').click();
    await atualizar();
    tela.querySelector('form')!.dispatchEvent(new Event('submit'));
    await atualizar();
    http
      .expectOne(`/api/onibus/${o.id}/cadastro`)
      .flush(
        { title: 'Não foi possível enviar as fotos agora. Tente de novo em alguns minutos.' },
        { status: 503, statusText: 'Service Unavailable' },
      );
    await atualizar();
    expect(limpo(tela.querySelector('.rodape .aviso'))).toBe(
      'Não foi possível enviar as fotos agora. Tente de novo em alguns minutos.',
    );
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-4: o 422 de uma foto leva ao passo Fotos, com a mensagem na linha', async () => {
    const o = onibus();
    await montar({ onibus: o, frota: FROTA_DE_TESTE });
    botao('3. Fotos').click();
    await atualizar();
    tela.querySelector('form')!.dispatchEvent(new Event('submit'));
    await atualizar();
    http
      .expectOne(`/api/onibus/${o.id}/cadastro`)
      .flush(
        { title: 'Corrija os campos marcados para continuar.', erros: { 'fotos.frente': 'Envie uma foto (JPG ou PNG).' } },
        { status: 422, statusText: 'Unprocessable' },
      );
    await atualizar();
    expect(tela.querySelector('.passos .passo[aria-current="step"]')!.textContent).toContain('3. Fotos');
    expect(limpo(tela.querySelector('.linha-da-foto[data-posicao="frente"] .erro'))).toBe(
      'Envie uma foto (JPG ou PNG).',
    );
  });
});

describe('054: dialog da foto', () => {
  it('RN-6: abre o modal com o título e "Enviada por"', async () => {
    const { ModalDaFoto } = await import('./modal-da-foto');
    await TestBed.configureTestingModule({
      imports: [ModalDaFoto],
      providers: [
        {
          provide: DIALOG_DATA,
          useValue: { titulo: 'Foto · Frente · ônibus 1005', url: '/api/onibus/o1005/fotos/f1', legenda: 'Enviada por Marcela Bastos em 27/10/2026' },
        },
        { provide: DialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();
    const f = TestBed.createComponent(ModalDaFoto);
    f.detectChanges();
    const tela = f.nativeElement as HTMLElement;
    expect(limpo(tela.querySelector('h2'))).toBe('Foto · Frente · ônibus 1005');
    expect(tela.querySelector('img')!.getAttribute('src')).toBe('/api/onibus/o1005/fotos/f1');
    expect(limpo(tela.querySelector('.legenda'))).toBe('Enviada por Marcela Bastos em 27/10/2026');
    expect(TestBed.inject(Dialog)).toBeDefined();
  });
});
