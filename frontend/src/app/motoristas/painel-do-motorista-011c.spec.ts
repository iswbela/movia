import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Relogio } from '../compartilhado/relogio';
import { SITUACAO_VAZIA } from '../documentos/documento';
import { TIPOS_DE_MOTORISTA, dadosDoEnvio } from '../documentos/documentos-de-teste';
import { DadosDaFicha } from './motorista';
import { CARGOS_DE_TESTE, CARGO_MOTORISTA } from './motoristas-de-teste';
import { DadosDoPainel, PainelDoMotorista } from './painel-do-motorista';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

const LIVIA: DadosDaFicha = {
  id: 'livia',
  nome: 'Lívia Moreira',
  cpfMascarado: '***.456.789-**',
  telefone: '31988776655',
  cnhNumeroMascarado: '*******8900',
  cnhCategoria: 'D',
  admissao: '2026-10-01',
  ativo: true,
  desativadoEm: null,
  motivoDesativacao: null,
  versao: 1,
  situacaoDocumental: SITUACAO_VAZIA,
  cargo: CARGO_MOTORISTA,
};

describe('Painel do motorista com o passo Documentos (demanda 011c, RN-12)', () => {
  let fixture: ComponentFixture<PainelDoMotorista>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(dados: DadosDoPainel = {}) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PainelDoMotorista],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useClass: RelogioDaDemo },
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelDoMotorista);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
    // 051a: os cargos do seletor; o novo cadastro escolhe o Motorista.
    http.expectOne('/api/motoristas/cargos').flush(CARGOS_DE_TESTE);
    await atualizar();
    if (!dados.motorista) {
      const seletor = tela.querySelector<HTMLSelectElement>('#mv-campo-cargo')!;
      seletor.value = 'cargo-motorista';
      seletor.dispatchEvent(new Event('change'));
      await atualizar();
    }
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
    )!;
  const linha = (tipo: string) =>
    Array.from(tela.querySelectorAll<HTMLElement>('mv-passo-documentos li.linha')).find((l) =>
      l.querySelector('.nome')!.textContent!.includes(tipo),
    )!;
  const campos = () =>
    Array.from(tela.querySelectorAll<HTMLInputElement>('.corpo input:not([type="file"])'));

  async function digitarNoCampo(el: HTMLInputElement, valor: string) {
    el.value = valor;
    el.dispatchEvent(new Event('input'));
    el.dispatchEvent(new Event('blur'));
    await atualizar();
  }

  async function escolher(tipo: string, arquivo: File) {
    const campo = linha(tipo).querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(campo, 'files', { value: [arquivo], configurable: true });
    campo.dispatchEvent(new Event('change'));
    await atualizar();
  }

  async function continuar(motorista?: DadosDaFicha) {
    botao('Continuar').click();
    await atualizar();
    if (motorista) {
      http
        .expectOne(`/api/motoristas/${motorista.id}/documentos`)
        .flush({ linhas: TIPOS_DE_MOTORISTA, situacao: SITUACAO_VAZIA });
    } else {
      http.expectOne('/api/motoristas/tipos-de-documento').flush(TIPOS_DE_MOTORISTA);
    }
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-14: novo motorista com a CNH e o exame, o curso sem data', async () => {
    await montar();
    const [nome, cpf, telefone, cnh] = campos();
    await digitarNoCampo(nome, 'Lívia Moreira');
    await digitarNoCampo(cpf, '12345678909');
    await digitarNoCampo(telefone, '31 98877-6655');
    await digitarNoCampo(cnh, '12345678900');
    botao('D').click();
    await continuar();

    expect(texto()).toContain(
      'Informe a validade e anexe o arquivo de cada documento. Pode completar depois.',
    );
    expect(tela.querySelector('.crlv')).toBeNull();
    expect(texto()).toContain('3 documentos sem data — pode completar depois.');
    await digitarNoCampo(linha('CNH').querySelector('input[inputmode]')!, '15/08/2030');
    await escolher(
      'CNH',
      new File([new Uint8Array([0xff, 0xd8, 0xff])], 'cnh-livia.jpg', { type: 'image/jpeg' }),
    );
    await digitarNoCampo(linha('Exame').querySelector('input[inputmode]')!, '01/09/2027');
    await escolher('Exame', new File(['%PDF-1.4'], 'laudo-livia.pdf', { type: 'application/pdf' }));
    expect(texto()).toContain('1 documento sem data — pode completar depois.');
    botao('Salvar operador').click();
    await atualizar();

    const req = http.expectOne('/api/motoristas/cadastro');
    const dados = await dadosDoEnvio(req.request.body);
    expect(dados).toMatchObject({ nome: 'Lívia Moreira', cpf: '12345678909' });
    expect(dados['documentos']).toEqual([
      { tipoId: 'm0', documentoAtual: null, versao: null, validade: '2030-08-15' },
      { tipoId: 'm1', documentoAtual: null, versao: null, validade: '' },
      { tipoId: 'm2', documentoAtual: null, versao: null, validade: '2027-09-01' },
    ]);
    const corpo = req.request.body as FormData;
    expect((corpo.get('arquivo.m0') as File).name).toBe('cnh-livia.jpg');
    expect((corpo.get('arquivo.m2') as File).name).toBe('laudo-livia.pdf');
    req.flush({ ...LIVIA });
    expect(fechar).toHaveBeenCalledWith({ tipo: 'cadastrado', motorista: LIVIA });
  });

  it('RN-12: data já passada mostra o aviso com o nome do motorista', async () => {
    await montar({ motorista: LIVIA });
    await continuar(LIVIA);
    await digitarNoCampo(linha('CNH').querySelector('input[inputmode]')!, '01/10/2026');
    expect(texto()).toContain(
      'Essa validade já passou: o cadastro de Lívia Moreira vai ficar como “Não pode dirigir”.',
    );
  });

  it('CA-15: no editar, o laudo aparece como "Arquivo protegido" com "Substituir arquivo", sem link', async () => {
    const comLaudo = TIPOS_DE_MOTORISTA.map((l) =>
      l.tipo === 'Exame toxicológico'
        ? {
            ...l,
            documentoId: 'd2',
            validade: '2027-09-01',
            situacao: 'EM_DIA' as const,
            versao: 0,
            temArquivo: true,
          }
        : l,
    );
    await montar({ motorista: LIVIA });
    botao('Continuar').click();
    await atualizar();
    http
      .expectOne(`/api/motoristas/${LIVIA.id}/documentos`)
      .flush({ linhas: comLaudo, situacao: SITUACAO_VAZIA });
    await atualizar();
    const arquivo = linha('Exame').querySelector('.arquivo')!.textContent!;
    expect(arquivo).toContain('Arquivo protegido');
    expect(arquivo).toContain('Substituir arquivo');
    expect(tela.querySelector('mv-passo-documentos a')).toBeNull();
  });
});
