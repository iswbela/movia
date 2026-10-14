import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LinhaDeDocumento } from './documento';
import { TIPOS_DE_VEICULO } from './documentos-de-teste';
import { PassoDocumentos } from './passo-documentos';

const AVISO = 'Essa validade já passou: o 1019 vai ficar parado por documento.';

/** O 1009 no editar: CRLV protegido com arquivo, seguro com arquivo comum, licença em dia, aferição opcional. */
const DO_1009: LinhaDeDocumento[] = [
  {
    ...TIPOS_DE_VEICULO[0],
    documentoId: 'd0',
    validade: '2027-04-01',
    situacao: 'EM_DIA',
    versao: 2,
    temArquivo: true,
  },
  {
    ...TIPOS_DE_VEICULO[1],
    documentoId: 'd1',
    validade: '2027-05-15',
    situacao: 'EM_DIA',
    versao: 0,
    temArquivo: true,
    arquivoNome: 'seguro-1009.pdf',
  },
  {
    ...TIPOS_DE_VEICULO[2],
    documentoId: 'd2',
    validade: '2027-07-15',
    situacao: 'EM_DIA',
    versao: 0,
  },
  { ...TIPOS_DE_VEICULO[3], obrigatorio: false },
];

describe('Passo Documentos do painel (demanda 011c)', () => {
  let fixture: ComponentFixture<PassoDocumentos>;
  let tela: HTMLElement;

  async function montar(linhas: LinhaDeDocumento[], errosDoServidor: Record<string, string> = {}) {
    await TestBed.configureTestingModule({ imports: [PassoDocumentos] }).compileComponents();
    fixture = TestBed.createComponent(PassoDocumentos);
    fixture.componentRef.setInput('linhas', linhas);
    fixture.componentRef.setInput('hoje', '2026-10-06');
    fixture.componentRef.setInput('avisoDeDataPassada', AVISO);
    fixture.componentRef.setInput('errosDoServidor', errosDoServidor);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const linha = (tipo: string) =>
    Array.from(tela.querySelectorAll<HTMLElement>('li.linha')).find((l) =>
      l.querySelector('.nome')!.textContent!.includes(tipo),
    )!;
  const texto = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();

  async function digitar(tipo: string, valor: string) {
    const campo = linha(tipo).querySelector<HTMLInputElement>('input[inputmode]')!;
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    campo.dispatchEvent(new Event('blur'));
    await atualizar();
  }

  async function escolher(tipo: string, arquivo: File) {
    const campo = linha(tipo).querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(campo, 'files', { value: [arquivo], configurable: true });
    campo.dispatchEvent(new Event('change'));
    await atualizar();
  }

  const pdf = (nome: string) => new File(['%PDF-1.4'], nome, { type: 'application/pdf' });

  it('RN-8: uma linha por tipo, com "Validade" e "Anexar arquivo"; opcional marcado', async () => {
    await montar([...TIPOS_DE_VEICULO.slice(0, 3), { ...TIPOS_DE_VEICULO[3], obrigatorio: false }]);
    expect(Array.from(tela.querySelectorAll('li.linha .nome')).map(texto)).toEqual([
      'CRLV',
      'Seguro APP/RC',
      'Licença de fretamento',
      'Aferição do cronotacógrafo (opcional)',
    ]);
    expect(tela.querySelectorAll('button.anexar').length).toBe(4);
    expect(fixture.componentInstance.semData()).toBe(3);
  });

  it('RN-8: no editar, arquivo protegido sem nome, arquivo comum com o nome e "Substituir arquivo"', async () => {
    await montar(DO_1009);
    expect(texto(linha('CRLV').querySelector('.arquivo')!)).toContain('Arquivo protegido');
    expect(texto(linha('CRLV').querySelector('.arquivo')!)).toContain('Substituir arquivo');
    expect(texto(linha('Seguro').querySelector('.arquivo')!)).toContain(
      'Arquivo atual: seguro-1009.pdf',
    );
    expect(linha('CRLV').querySelector<HTMLInputElement>('input[inputmode]')!.value).toBe(
      '01/04/2027',
    );
    expect(tela.querySelector('a')).toBeNull();
  });

  it('RN-9: validade apagada, arquivo sem validade, data inválida e fora da faixa', async () => {
    await montar(DO_1009);
    await digitar('CRLV', '');
    expect(texto(linha('CRLV').querySelector('.erro')!)).toBe(
      'Informe a validade. Um documento informado não volta a ficar sem data.',
    );
    await escolher('Aferição', pdf('afericao.pdf'));
    fixture.componentInstance.conferirTudo();
    await atualizar();
    expect(texto(linha('Aferição').querySelector('.erro')!)).toBe(
      'Informe a validade para anexar o arquivo.',
    );
    await digitar('Licença', '31/02/2027');
    expect(texto(linha('Licença').querySelector('.erro')!)).toBe(
      'Informe uma data válida (dd/mm/aaaa)',
    );
    await digitar('Licença', '31/12/1999');
    expect(texto(linha('Licença').querySelector('.erro')!)).toBe(
      'A validade precisa ser a partir de 01/01/2000.',
    );
    await digitar('Licença', '07/10/2036');
    expect(texto(linha('Licença').querySelector('.erro')!)).toBe(
      'A validade pode ser no máximo 06/10/2036.',
    );
    expect(fixture.componentInstance.conferirTudo()).toBe(false);
  });

  it('RN-9: data já passada num obrigatório é aceita, com o aviso', async () => {
    await montar(TIPOS_DE_VEICULO);
    await digitar('CRLV', '01/09/2026');
    expect(linha('CRLV').querySelector('.erro')).toBeNull();
    expect(texto(linha('CRLV').querySelector('.aviso')!)).toBe(AVISO);
  });

  it('RN-10 (e 037c RN-10): arquivo escolhido vira "✓ arquivo anexado" com o nome; tipo não aceito é recusado', async () => {
    await montar(TIPOS_DE_VEICULO);
    await escolher('CRLV', pdf('crlv-1019.pdf'));
    expect(texto(linha('CRLV').querySelector('.anexado')!)).toBe('✓ arquivo anexado');
    expect(linha('CRLV').querySelector('.anexado')!.getAttribute('aria-label')).toBe(
      'Trocar arquivo de CRLV (crlv-1019.pdf)',
    );
    expect(texto(linha('CRLV').querySelector('.escolhido')!)).toBe('crlv-1019.pdf');
    await escolher(
      'Seguro',
      new File(['x'], 'planilha.xlsx', { type: 'application/vnd.ms-excel' }),
    );
    expect(texto(linha('Seguro').querySelector('.erro')!)).toBe(
      'Envie um PDF ou uma foto (JPG ou PNG).',
    );
  });

  it('o que vai para a API: o que a tela mostrava e o que foi digitado, com os arquivos por tipo', async () => {
    await montar(DO_1009);
    await digitar('Licença', '15/07/2028');
    await escolher('Seguro', pdf('seguro-1009-b.pdf'));
    const { linhas, arquivos } = fixture.componentInstance.paraEnviar();
    expect(linhas).toEqual([
      { tipoId: 't0', documentoAtual: 'd0', versao: 2, validade: '2027-04-01' },
      { tipoId: 't1', documentoAtual: 'd1', versao: 0, validade: '2027-05-15' },
      { tipoId: 't2', documentoAtual: 'd2', versao: 0, validade: '2028-07-15' },
      { tipoId: 't3', documentoAtual: null, versao: null, validade: '' },
    ]);
    expect(arquivos.map(([tipo, a]) => [tipo, a.name])).toEqual([['t1', 'seguro-1009-b.pdf']]);
    expect(fixture.componentInstance.conferirTudo()).toBe(true);
  });

  it('RN-11: o erro que volta da API aparece na linha', async () => {
    await montar(TIPOS_DE_VEICULO, {
      'documentos.t1.arquivo': 'Envie um PDF ou uma foto (JPG ou PNG).',
    });
    expect(texto(linha('Seguro').querySelector('.erro')!)).toBe(
      'Envie um PDF ou uma foto (JPG ou PNG).',
    );
  });
});
