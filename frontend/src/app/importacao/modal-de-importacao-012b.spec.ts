import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { TEXTOS_DA_IMPORTACAO_DE_MOTORISTAS } from '../motoristas/importacao-de-motoristas';
import { Conferencia, Leitura, LinhaConferida, ResumoDaImportacao } from './importacao';
import { ModalDeImportacao } from './modal-de-importacao';

const CAMPOS = [
  ['nome', 'Nome completo', 'Motorista', true],
  ['cpf', 'CPF', 'Motorista', true],
  ['telefone', 'Telefone', 'Motorista', true],
  ['cnhNumero', 'Número da CNH', 'Motorista', true],
  ['cnhCategoria', 'Categoria da CNH', 'Motorista', true],
  ['admissao', 'Admissão', 'Motorista', false],
  ['validade:cnh', 'Validade: CNH', 'Documentos', false],
  ['validade:curso', 'Validade: Curso de transporte coletivo', 'Documentos', false],
  ['validade:exame', 'Validade: Exame toxicológico', 'Documentos', false],
].map(([chave, rotulo, grupo, obrigatorio]) => ({
  chave: chave as string,
  rotulo: rotulo as string,
  grupo: grupo as string,
  obrigatorio: obrigatorio as boolean,
}));

const TITULOS = [
  'Nome',
  'CPF',
  'Celular',
  'CNH',
  'Cat.',
  'Admissão',
  'Validade CNH',
  'Toxicológico',
  'Curso',
];
const SUGESTOES = [
  'nome',
  'cpf',
  'telefone',
  'cnhNumero',
  'cnhCategoria',
  'admissao',
  'validade:cnh',
  null,
  null,
];
const EXEMPLOS = [
  ['Rogério Campos', 'Hélio Correia', 'Sabrina Silva'],
  ['*******0731', '*******1057', '*******3150'],
  ['*******1009', '*******1025', '*******1018'],
  ['*******4535', '*******3824', '*******1113'],
  ['D', 'D', 'E'],
  ['24/09/2012', '20/11/2020', '10/01/2018'],
  ['11/02/2030', '01/01/2029', '20/10/2027'],
  ['05/10/2026', '01/01/2028', '23/06/2027'],
  ['19/09/2028', '01/01/2028', '19/01/2027'],
];

const LEITURA: Leitura = {
  arquivo: 'motoristas-lessa-exemplo.xlsx',
  abas: ['Motoristas'],
  aba: 'Motoristas',
  linhas: 7,
  colunas: TITULOS.map((titulo, indice) => ({
    indice,
    titulo,
    exemplos: EXEMPLOS[indice],
    sugestao: SUGESTOES[indice],
  })),
  campos: CAMPOS,
  padroes: [],
};

const L = (
  linha: number,
  nome: string,
  cpf: string,
  situacao: LinhaConferida['situacao'],
  mensagens: string[],
  marcas: string[] = [],
): LinhaConferida => ({ linha, identificacao: [nome, cpf], situacao, mensagens, marcas });

function conferenciaDoCa5(): Conferencia {
  return {
    arquivo: 'motoristas-lessa-exemplo.xlsx',
    aba: 'Motoristas',
    linhasLidas: 7,
    novos: 2,
    jaCadastrados: 3,
    comErro: 2,
    marcas: { nao_pode_dirigir: 1, sem_data: 1 },
    identificacao: ['Nome', 'CPF'],
    assinatura: 'abc',
    linhas: [
      L(7, 'Joana Ribeiro', '', 'COM_ERRO', [
        'CPF inválido. Confira os números.; Categoria da CNH: use D ou E',
      ]),
      L(8, 'Marcos Teles', '***.222.333-**', 'COM_ERRO', ['Esta CNH já é de Rogério Campos.']),
      L(
        5,
        'Lívia Moreira',
        '***.456.789-**',
        'NOVO',
        ['Sem data: curso de transporte coletivo'],
        ['sem_data'],
      ),
      L(
        6,
        'Otávio Prado',
        '***.654.321-**',
        'NOVO',
        ['Vai entrar como “Não pode dirigir”: exame toxicológico venceu em 20/09/2026.'],
        ['nao_pode_dirigir'],
      ),
      L(2, 'Rogério Campos', '***.339.907-**', 'JA_CADASTRADO', ['Já cadastrado, sem mudança.']),
      L(3, 'Hélio Correia', '***.771.910-**', 'JA_CADASTRADO', ['Já cadastrado, sem mudança.']),
      L(4, 'Sabrina Silva', '***.966.631-**', 'JA_CADASTRADO', [
        'Já cadastrado. A planilha tem outro valor em: Validade da CNH (planilha 20/10/2027; sistema 20/10/2026). Nada muda: para corrigir, use “Editar” na ficha.',
      ]),
    ],
  };
}

const ULTIMA: ResumoDaImportacao = {
  id: 'imp-1',
  importadoEm: '2026-10-06T09:40:00Z',
  autorNome: 'Marcela Bastos',
  arquivo: 'motoristas-lessa-exemplo.xlsx',
  aba: 'Motoristas',
  linhasLidas: 7,
  cadastrados: 2,
  jaCadastrados: 3,
  comErro: 2,
};

describe('Modal "Importar planilha" com os motoristas (demanda 012b)', () => {
  let fixture: ComponentFixture<ModalDeImportacao>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(ultimas: ResumoDaImportacao[] = []) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalDeImportacao],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: DIALOG_DATA,
          useValue: { oQue: 'motoristas', textos: TEXTOS_DA_IMPORTACAO_DE_MOTORISTAS },
        },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalDeImportacao);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/importacoes/motoristas').flush(ultimas);
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const visivel = () => tela.querySelector('.corpo:not([hidden])')!;
  const textoVisivel = () => visivel().textContent!.replace(/\s+/g, ' ');
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => b.textContent!.trim() === rotulo,
    );
  const selects = () =>
    Array.from(visivel().querySelectorAll<HTMLSelectElement>('.coluna-encontrada select'));
  const rotuloEscolhido = (s: HTMLSelectElement) =>
    s.options[s.selectedIndex].textContent!.replace(' *', '').trim();

  async function chegarAoPasso2() {
    const entrada = tela.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(entrada, 'files', {
      value: [new File(['x'], 'motoristas-lessa-exemplo.xlsx')],
      configurable: true,
    });
    entrada.dispatchEvent(new Event('change'));
    await atualizar();
    http.expectOne('/api/importacoes/motoristas/leitura').flush(LEITURA);
    await atualizar();
  }

  async function escolherCampo(coluna: number, chave: string) {
    const s = selects()[coluna];
    s.value = chave;
    s.dispatchEvent(new Event('change'));
    await atualizar();
  }

  async function chegarAoPasso3() {
    await chegarAoPasso2();
    await escolherCampo(7, 'validade:exame');
    await escolherCampo(8, 'validade:curso');
    botao('Continuar')!.click();
    await atualizar();
    http.expectOne('/api/importacoes/motoristas/conferencia').flush(conferenciaDoCa5());
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-2: as últimas importações são as de motoristas: sem nenhuma, "Nenhuma importação feita ainda."', async () => {
    await montar();
    expect(tela.querySelector('h2')!.textContent!.trim()).toBe('Importar planilha de motoristas');
    expect(textoVisivel()).toContain('Nenhuma importação feita ainda.');
  });

  it('CA-3: as sugestões, sem o bloco "Para as linhas sem essa informação"; ligar Toxicológico e Curso deixa continuar', async () => {
    await montar();
    await chegarAoPasso2();
    expect(selects().map(rotuloEscolhido)).toEqual([
      'Nome completo',
      'CPF',
      'Telefone',
      'Número da CNH',
      'Categoria da CNH',
      'Admissão',
      'Validade: CNH',
      'Não importar',
      'Não importar',
    ]);
    expect(textoVisivel()).not.toContain('Para as linhas sem essa informação');
    expect(tela.querySelector('fieldset.padroes')).toBeNull();
    expect(botao('Continuar')!.disabled).toBe(false);

    await escolherCampo(7, 'validade:exame');
    await escolherCampo(8, 'validade:curso');
    expect(selects().map(rotuloEscolhido).slice(7)).toEqual([
      'Validade: Exame toxicológico',
      'Validade: Curso de transporte coletivo',
    ]);
    expect(botao('Continuar')!.disabled).toBe(false);
  });

  it('CA-4: as amostras aparecem como a API mandou, mascaradas; nome, categoria e datas como estão', async () => {
    await montar();
    await chegarAoPasso2();
    // 037c: cada coluna mostra o primeiro exemplo, e os três no título.
    const colunas = Array.from(visivel().querySelectorAll('.coluna-encontrada .exemplo'));
    const exemplo = (i: number) => colunas[i].textContent!.trim();
    const todos = (i: number) => colunas[i].getAttribute('title');
    expect(exemplo(1)).toBe('ex.: *******0731');
    expect(todos(1)).toBe('*******0731 · *******1057 · *******3150');
    expect(exemplo(2)).toBe('ex.: *******1009');
    expect(todos(2)).toBe('*******1009 · *******1025 · *******1018');
    expect(exemplo(3)).toBe('ex.: *******4535');
    expect(todos(3)).toBe('*******4535 · *******3824 · *******1113');
    expect(exemplo(0)).toBe('ex.: Rogério Campos');
    expect(exemplo(4)).toBe('ex.: D');
    expect(exemplo(6)).toBe('ex.: 11/02/2030');
  });

  it('CA-5: o resumo com "Não pode dirigir" e a lista Linha · Nome · CPF · Situação · O que acontece', async () => {
    await montar();
    await chegarAoPasso3();
    // 037c: o resumo em faixas, com o número grande; o "Não pode dirigir" no lugar do "parado".
    const faixas = Array.from(tela.querySelectorAll('.faixa')).map((b) =>
      b.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(faixas).toEqual([
      '2 motoristas novos · Lívia Moreira e Otávio Prado',
      '3 já cadastrados · sem mudança',
      '2 linhas com erro · ficam de fora',
      '1 sem data de documento · completar depois',
      '1 vai entrar como “Não pode dirigir”',
    ]);
    expect(tela.querySelectorAll('.faixa.marca')).toHaveLength(2);
    expect(
      Array.from(tela.querySelectorAll('.conferencia th')).map((t) => t.textContent!.trim()),
    ).toEqual(['Linha', 'Nome', 'CPF', 'Situação', 'O que acontece']);
    const linhas = Array.from(tela.querySelectorAll('.conferencia tbody tr')).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map((td) =>
        td.textContent!.replace(/\s+/g, ' ').trim(),
      ),
    );
    expect(linhas[0]).toEqual([
      '7',
      'Joana Ribeiro',
      '—',
      '× Com erro',
      'CPF inválido. Confira os números.; Categoria da CNH: use D ou E',
    ]);
    expect(linhas[3]).toEqual([
      '6',
      'Otávio Prado',
      '***.654.321-**',
      '+ Novo',
      'Vai entrar como “Não pode dirigir”: exame toxicológico venceu em 20/09/2026.',
    ]);
    expect(botao('Importar 2 motoristas')).toBeDefined();
  });

  it('CA-9: o 409 mostra o passo 3 atualizado e a mensagem dos motoristas', async () => {
    await montar();
    await chegarAoPasso3();
    botao('Importar 2 motoristas')!.click();
    await atualizar();
    const atualizada = conferenciaDoCa5();
    atualizada.novos = 1;
    atualizada.jaCadastrados = 4;
    atualizada.linhas = atualizada.linhas.map((l) =>
      l.linha === 5
        ? {
            ...l,
            situacao: 'JA_CADASTRADO',
            mensagens: ['Já cadastrado, sem mudança.'],
            marcas: [],
          }
        : l,
    );
    http.expectOne('/api/importacoes/motoristas').flush(
      {
        title:
          'O cadastro de motoristas mudou desde a conferência. Confira de novo antes de importar.',
        conferencia: atualizada,
      },
      { status: 409, statusText: 'Conflict' },
    );
    await atualizar();
    expect(textoVisivel()).toContain(
      'O cadastro de motoristas mudou desde a conferência. Confira de novo antes de importar.',
    );
    expect(botao('Importar 1 motorista')).toBeDefined();
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-10: o detalhe mostra os cadastrados pelo nome e as linhas com erro só com o número e as mensagens', async () => {
    await montar([ULTIMA]);
    expect(textoVisivel()).toContain(
      'Marcela Bastos · 06/10/2026, 06:40 · motoristas-lessa-exemplo.xlsx',
    );
    expect(textoVisivel()).toContain(
      '2 motoristas cadastrados · 3 já cadastrados · 2 linhas com erro',
    );
    (tela.querySelector('.importacao') as HTMLButtonElement).click();
    await atualizar();
    http.expectOne('/api/importacoes/motoristas/imp-1').flush({
      resumo: ULTIMA,
      cadastrados: [
        { id: 'm1', rotulo: 'Lívia Moreira' },
        { id: 'm2', rotulo: 'Otávio Prado' },
      ],
      linhasComErro: [
        {
          linha: 7,
          identificacao: [],
          mensagens: ['CPF inválido. Confira os números.; Categoria da CNH: use D ou E'],
        },
        { linha: 8, identificacao: [], mensagens: ['Esta CNH já é de Rogério Campos.'] },
      ],
    });
    await atualizar();
    expect(
      Array.from(tela.querySelectorAll('.cadastrados button')).map((b) => b.textContent!.trim()),
    ).toEqual(['Lívia Moreira', 'Otávio Prado']);
    const erros = Array.from(tela.querySelectorAll('.erros-do-detalhe li'));
    expect(erros.map((li) => li.querySelectorAll('span').length)).toEqual([2, 2]);
    expect(Array.from(erros[1].querySelectorAll('span')).map((x) => x.textContent!.trim())).toEqual(
      ['Linha 8', 'Esta CNH já é de Rogério Campos.'],
    );
  });
});
