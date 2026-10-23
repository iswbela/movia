import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { AbaDocumentos } from '../documentos/aba-documentos';
import { AbaDeDocumentos, LinhaDeDocumento, donoOnibus } from '../documentos/documento';
import { FROTA_DE_TESTE, SITUACAO_DO_1011 } from './frota-de-teste';
import { FROTA_DO_DIA } from './frota-do-dia-de-teste';
import { ModalDesativar } from './modal-desativar';
import { Onibus } from './onibus';
import { PainelDoOnibus } from './painel-do-onibus';

// As abas Problemas e Manutenção da 037c viraram "Problemas e consertos" na 042: os testes delas estão em
// ficha-do-onibus-042.spec.ts.

/** 06/10/2026, 06:40 em São Paulo: o relógio dos critérios de aceite. */
class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

const limpo = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

function doDia(prefixo: string): Onibus {
  const o = structuredClone(FROTA_DO_DIA.find((x) => x.prefixo === prefixo)!);
  o.ficha = { proximaViagem: null, viagensProgramadasDeHoje: 0, exigencias: [] };
  return o;
}

function documento(tipo: string, parcial: Partial<LinhaDeDocumento> = {}): LinhaDeDocumento {
  return {
    tipoId: `t-${tipo}`,
    tipo,
    obrigatorio: true,
    aberturaRegistrada: false,
    documentoId: `d-${tipo}`,
    validade: '2027-04-01',
    situacao: 'EM_DIA',
    diasParaVencer: 177,
    temArquivo: false,
    arquivoNome: null,
    ...parcial,
  };
}

/** A licença do 1011 vencida (011a). */
const ABA_DO_1011: AbaDeDocumentos = {
  linhas: ['CRLV', 'Seguro APP/RC', 'Licença de fretamento', 'Aferição do cronotacógrafo'].map((t) =>
    t === 'Licença de fretamento'
      ? documento(t, { validade: '2026-09-30', situacao: 'VENCIDO', diasParaVencer: -6 })
      : documento(t),
  ),
  situacao: SITUACAO_DO_1011,
};

describe('Aba Documentos, painel e modais no desenho do design (demanda 037c)', () => {
  it('CA-7: a aba Documentos do 1011 com a tabela em grade e o botão grafite "Anexar renovado" na licença', async () => {
    await TestBed.configureTestingModule({
      imports: [AbaDocumentos],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    const fixture = TestBed.createComponent(AbaDocumentos);
    fixture.componentRef.setInput('dono', donoOnibus('o1011', '1011'));
    fixture.componentRef.setInput('ativo', true);
    fixture.componentRef.setInput('podeAlterar', true);
    fixture.componentRef.setInput('estado', 'pronto');
    fixture.componentRef.setInput('aba', ABA_DO_1011);
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    expect(Array.from(tela.querySelectorAll('thead th')).map((t) => limpo(t))).toEqual([
      'Documento',
      'Validade',
      'Situação',
      'Arquivo',
      'Ação',
    ]);
    const licenca = Array.from(tela.querySelectorAll('tbody tr')).find((tr) => limpo(tr).includes('Licença'))!;
    const botao = licenca.querySelector('.botao-linha')!;
    expect(limpo(botao)).toBe('Anexar renovado');
    expect(botao.classList).not.toContain('claro');
  });

  it('CA-8: "Novo ônibus" com o título, a barra dos dois passos e "Continuar" cinza enquanto o passo Dados tem erro', async () => {
    await TestBed.configureTestingModule({
      imports: [PainelDoOnibus],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useClass: RelogioDaDemo },
        { provide: DIALOG_DATA, useValue: { frota: FROTA_DE_TESTE } },
        { provide: DialogRef, useValue: { close: vi.fn() } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(PainelDoOnibus);
    fixture.detectChanges();
    const tela = fixture.nativeElement as HTMLElement;
    expect(limpo(tela.querySelector('h2'))).toBe('Novo ônibus');
    expect(Array.from(tela.querySelectorAll('.passos .passo')).map((p) => limpo(p))).toEqual([
      '1. Dados',
      '2. Documentos',
    ]);
    const continuar = Array.from(tela.querySelectorAll('button')).find((b) => limpo(b) === 'Continuar')!;
    expect(continuar.classList).toContain('com-erro');

    const digitar = (rotulo: string, valor: string) => {
      const campo = Array.from(tela.querySelectorAll('label.campo')).find((c) =>
        c.childNodes[0].textContent!.trim().startsWith(rotulo),
      )!;
      const input = campo.querySelector('input')!;
      input.value = valor;
      input.dispatchEvent(new Event('input'));
    };
    digitar('Prefixo', '1019');
    digitar('Placa', 'RTA4C21');
    digitar('Modelo', 'Volare W9 Fly');
    digitar('Ano', '2025');
    digitar('Lugares', '30');
    fixture.detectChanges();
    expect(continuar.classList).not.toContain('com-erro');
    TestBed.inject(HttpTestingController).verify();
  });

  it('CA-9: "Desativar" do 1009 com o aviso da linha 302; o 1010 (Reserva) sem o aviso', async () => {
    const montar = async (onibus: Onibus) => {
      TestBed.resetTestingModule();
      await TestBed.configureTestingModule({
        imports: [ModalDesativar],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: DIALOG_DATA, useValue: onibus },
          { provide: DialogRef, useValue: { close: vi.fn() } },
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(ModalDesativar);
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };
    let tela = await montar(doDia('1009'));
    expect(limpo(tela.querySelector('h2'))).toBe('Desativar o ônibus 1009?');
    expect(limpo(tela.querySelector('.sub'))).toBe(
      'Ele sai da escala e das sugestões, mas a ficha e o histórico continuam disponíveis no filtro “Desativados”. Ônibus com histórico não é apagado.',
    );
    expect(Array.from(tela.querySelectorAll('.opcao')).map((b) => limpo(b))).toEqual(['Vendido', 'Sucata', 'Devolvido']);
    expect(limpo(tela.querySelector('.aviso'))).toBe(
      'As viagens da linha 302 ficam sem ônibus definido. Escolha outro na Escala.',
    );
    const desativar = Array.from(tela.querySelectorAll('button')).find((b) => limpo(b) === 'Desativar')!;
    expect(desativar.disabled).toBe(true);

    tela = await montar(doDia('1010'));
    expect(tela.querySelector('.aviso')).toBeNull();
  });
});
