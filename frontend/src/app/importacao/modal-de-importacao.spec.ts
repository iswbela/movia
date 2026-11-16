import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { TEXTOS_DA_IMPORTACAO_DE_ONIBUS } from '../frota/importacao-de-onibus';
import { Conferencia, ConfiguracaoDaImportacao, Leitura, LinhaConferida, ResumoDaImportacao } from './importacao';
import { ModalDeImportacao } from './modal-de-importacao';

const CAMPOS = [
  ['prefixo', 'Prefixo', 'Ônibus', true],
  ['placa', 'Placa', 'Ônibus', true],
  ['modelo', 'Modelo', 'Ônibus', true],
  ['ano', 'Ano', 'Ônibus', true],
  ['lugares', 'Lugares', 'Ônibus', true],
  ['tipo', 'Tipo', 'Ônibus', false],
  ['carroceria', 'Carroceria', 'Ônibus', false],
  ['kmAtual', 'Km atual', 'Ônibus', false],
  ['arCondicionado', 'Ar-condicionado', 'Ônibus', false],
  ['acessibilidade', 'Acessibilidade (elevador)', 'Ônibus', false],
  ['renavam', 'RENAVAM', 'Do CRLV', false],
  ['chassi', 'Chassi', 'Do CRLV', false],
  ['validade:crlv', 'Validade: CRLV', 'Documentos', false],
  ['validade:seguro', 'Validade: Seguro APP/RC', 'Documentos', false],
  ['validade:licenca', 'Validade: Licença de fretamento', 'Documentos', false],
  ['validade:afericao', 'Validade: Aferição do cronotacógrafo', 'Documentos', false],
].map(([chave, rotulo, grupo, obrigatorio]) => ({
  chave: chave as string,
  rotulo: rotulo as string,
  grupo: grupo as string,
  obrigatorio: obrigatorio as boolean,
}));

const TITULOS = ['Prefixo', 'Placa', 'Tipo', 'Modelo', 'Ano', 'Lugares', 'Km', 'Vencimento CRLV', 'Seguro', 'Observação'];
const SUGESTOES = ['prefixo', 'placa', 'tipo', 'modelo', 'ano', 'lugares', 'kmAtual', 'validade:crlv', null, null];

function leitura(abas: string[] = ['Frota']): Leitura {
  return {
    arquivo: 'frota-lessa-exemplo.xlsx',
    abas,
    aba: 'Frota',
    linhas: 22,
    colunas: TITULOS.map((titulo, indice) => ({
      indice,
      titulo,
      exemplos: indice === 0 ? ['1001', '1002', '1003'] : ['a', 'b', 'c'],
      sugestao: SUGESTOES[indice],
    })),
    campos: CAMPOS,
    padroes: [
      { campo: 'tipo', rotulo: 'Tipo', opcoes: [{ valor: 'onibus', rotulo: 'Ônibus' }, { valor: 'micro', rotulo: 'Micro' }, { valor: 'van', rotulo: 'Van' }], valor: 'onibus' },
      { campo: 'arCondicionado', rotulo: 'Ar-condicionado', opcoes: [{ valor: 'com', rotulo: 'Com' }, { valor: 'sem', rotulo: 'Sem' }], valor: 'com' },
      { campo: 'acessibilidade', rotulo: 'Acessibilidade', opcoes: [{ valor: 'com', rotulo: 'Com' }, { valor: 'sem', rotulo: 'Sem' }], valor: 'sem' },
    ],
  };
}

const L = (linha: number, prefixo: string, placa: string, situacao: LinhaConferida['situacao'], mensagens: string[], marcas: string[] = []): LinhaConferida => ({
  linha,
  identificacao: [prefixo, placa],
  situacao,
  mensagens,
  marcas,
});

function conferenciaDoCa9(): Conferencia {
  const ja = Array.from({ length: 15 }, (_, i) =>
    L(i + 2, String(1001 + i), 'PLACA' + i, 'JA_CADASTRADO', ['Já cadastrado, sem mudança.']),
  );
  return {
    arquivo: 'frota-lessa-exemplo.xlsx',
    aba: 'Frota',
    linhasLidas: 22,
    novos: 3,
    jaCadastrados: 15,
    comErro: 4,
    marcas: { sem_data: 3, parado: 1 },
    identificacao: ['Prefixo', 'Placa'],
    assinatura: 'abc',
    linhas: [
      L(20, '1022', 'AB12', 'COM_ERRO', ['Placa no formato ABC1D23; Ano entre 1995 e 2027']),
      L(21, '1024', 'RTF3C45', 'COM_ERRO', ['Prefixo 1024 repetido na planilha (linhas 21 e 22).']),
      L(22, '1024', 'RTG4D56', 'COM_ERRO', ['Prefixo 1024 repetido na planilha (linhas 21 e 22).']),
      L(24, '1025', 'HDP0R23', 'COM_ERRO', ['Essa placa já é do ônibus 1009.']),
      L(17, '1019', 'RTA4C21', 'NOVO', ['Sem data: seguro APP/RC, licença de fretamento e aferição do cronotacógrafo'], ['sem_data']),
      L(18, '1020', 'RTB5F12', 'NOVO', ['Sem data: licença de fretamento e aferição do cronotacógrafo'], ['sem_data']),
      L(19, '1021', 'RTC7H88', 'NOVO', ['Sem data: CRLV, licença de fretamento e aferição do cronotacógrafo', 'Vai entrar parado: seguro APP/RC venceu em 01/10/2026.'], ['parado', 'sem_data']),
      ...ja,
    ],
  };
}

const ULTIMA: ResumoDaImportacao = {
  id: 'imp-1',
  importadoEm: '2026-10-06T09:40:00Z',
  autorNome: 'Marcela Bastos',
  arquivo: 'frota-lessa-exemplo.xlsx',
  aba: 'Frota',
  linhasLidas: 22,
  cadastrados: 3,
  jaCadastrados: 15,
  comErro: 4,
};

describe('Modal "Importar planilha" (demanda 012)', () => {
  let fixture: ComponentFixture<ModalDeImportacao>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let fechar: ReturnType<typeof vi.fn>;

  async function montar(ultimas: ResumoDaImportacao[] | 'erro' = [], extra: Partial<ConfiguracaoDaImportacao> = {}) {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [ModalDeImportacao],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: DIALOG_DATA, useValue: { oQue: 'onibus', textos: TEXTOS_DA_IMPORTACAO_DE_ONIBUS, ...extra } },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ModalDeImportacao);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    const pedido = http.expectOne('/api/importacoes/onibus');
    if (ultimas === 'erro') {
      pedido.flush(null, { status: 500, statusText: 'Erro' });
    } else {
      pedido.flush(ultimas);
    }
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => tela.textContent!.replace(/\s+/g, ' ');
  const visivel = () => tela.querySelector('.corpo:not([hidden])')!;
  const textoVisivel = () => visivel().textContent!.replace(/\s+/g, ' ');
  const botao = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.trim() === rotulo);
  const selects = () => Array.from(visivel().querySelectorAll<HTMLSelectElement>('.coluna-encontrada select'));
  /** 037c, RN-14: sem a barra de passos; o passo atual fica no atributo do modal. */
  const passoAtual = () => tela.querySelector('.modal')!.getAttribute('data-passo');
  const faixas = () =>
    Array.from(tela.querySelectorAll('.faixa')).map((b) => b.textContent!.replace(/\s+/g, ' ').trim());
  const rotuloEscolhido = (s: HTMLSelectElement) => s.options[s.selectedIndex].textContent!.replace(' *', '').trim();

  function arquivo(nome = 'frota-lessa-exemplo.xlsx', tamanho = 1000): File {
    const f = new File(['x'], nome);
    Object.defineProperty(f, 'size', { value: tamanho });
    return f;
  }

  async function escolher(f: File) {
    const entrada = tela.querySelector<HTMLInputElement>('input[type=file]')!;
    Object.defineProperty(entrada, 'files', { value: [f], configurable: true });
    entrada.dispatchEvent(new Event('change'));
    await atualizar();
  }

  async function chegarAoPasso2(l: Leitura = leitura()) {
    await escolher(arquivo());
    expect(textoVisivel()).toContain('Lendo a planilha…');
    http.expectOne('/api/importacoes/onibus/leitura').flush(l);
    await atualizar();
  }

  async function escolherCampo(coluna: number, chave: string) {
    const s = selects()[coluna];
    s.value = chave;
    s.dispatchEvent(new Event('change'));
    await atualizar();
  }

  async function chegarAoPasso3(c: Conferencia = conferenciaDoCa9()): Promise<TestRequest> {
    await chegarAoPasso2();
    await escolherCampo(8, 'validade:seguro');
    botao('Continuar')!.click();
    await atualizar();
    const pedido = http.expectOne('/api/importacoes/onibus/conferencia');
    pedido.flush(c);
    await atualizar();
    return pedido;
  }

  afterEach(() => http.verify());

  it('CA-3 (e 037c CA-10, RN-14 e RN-15): abre no passo do arquivo, sem a barra, com o título, a área e "Nenhuma importação feita ainda."; ler leva às colunas', async () => {
    await montar();
    expect(tela.querySelector('h2')!.textContent!.trim()).toBe('Importar planilha da frota');
    expect(tela.querySelector('.passo')).toBeNull();
    expect(passoAtual()).toBe('1');
    expect(tela.querySelector('.apresentacao')!.textContent!.trim()).toBe(
      'Você não precisa digitar tudo: o sistema lê a planilha que você já usa.',
    );
    expect(textoVisivel()).toContain('Arraste a planilha do Excel aqui');
    expect(textoVisivel()).toContain('ou escolha um arquivo (.xlsx ou .csv)');
    expect(botao('Cancelar')).toBeDefined();
    expect(textoVisivel()).toContain('Excel (.xlsx) ou CSV, até 5 MB e 500 linhas.');
    expect(textoVisivel()).toContain('Nenhuma importação feita ainda.');

    await chegarAoPasso2();
    expect(passoAtual()).toBe('2');
  });

  it('060a CA-1 e CA-5: "Baixar modelo da planilha" salva o modelo com o nome da API; a falha avisa e fica no arquivo', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:modelo');
    URL.revokeObjectURL = vi.fn();
    const baixados: string[] = [];
    const clique = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      baixados.push(this.download);
    });
    await montar();
    expect(textoVisivel()).toContain('Não tem a planilha pronta? Baixar modelo da planilha');

    botao('Baixar modelo da planilha')!.click();
    await atualizar();
    expect(botao('Baixar modelo da planilha')!.disabled).toBe(true);
    http
      .expectOne((r) => r.method === 'GET' && r.url === '/api/importacoes/onibus/modelo')
      .flush(new Blob(['xlsx']), { headers: { 'Content-Disposition': 'attachment; filename="modelo-onibus.xlsx"' } });
    await atualizar();
    expect(baixados).toEqual(['modelo-onibus.xlsx']);
    expect(botao('Baixar modelo da planilha')!.disabled).toBe(false);

    botao('Baixar modelo da planilha')!.click();
    await atualizar();
    http.expectOne('/api/importacoes/onibus/modelo').flush(null, { status: 500, statusText: 'Erro' });
    await atualizar();
    expect(textoVisivel()).toContain('Não foi possível baixar o modelo agora. Tente de novo.');
    expect(passoAtual()).toBe('1');
    expect(baixados).toHaveLength(1);
    clique.mockRestore();
  });

  it('CA-3: arrastar o arquivo para a área também lê', async () => {
    await montar();
    const area = tela.querySelector('.area')!;
    const evento = new Event('drop') as DragEvent;
    Object.defineProperty(evento, 'dataTransfer', { value: { files: [arquivo()] } });
    area.dispatchEvent(evento);
    await atualizar();
    http.expectOne('/api/importacoes/onibus/leitura').flush(leitura());
    await atualizar();
    expect(passoAtual()).toBe('2');
  });

  it('CA-4: a tela recusa a extensão e o tamanho antes de enviar, e mostra a mensagem da API', async () => {
    await montar();
    for (const nome of ['frota.xls', 'frota.pdf', 'frota.ods']) {
      await escolher(arquivo(nome));
      expect(tela.querySelector('.erro')!.textContent).toContain('Envie uma planilha do Excel (.xlsx) ou um arquivo CSV.');
    }
    await escolher(arquivo('grande.xlsx', 6 * 1024 * 1024));
    expect(tela.querySelector('.erro')!.textContent).toBe(
      'A planilha passa de 5 MB. Apague as colunas que não são da frota ou envie um CSV.',
    );

    await escolher(arquivo('frota.xlsx'));
    http.expectOne('/api/importacoes/onibus/leitura').flush(
      { title: 'A planilha tem mais de 500 linhas. Divida em partes menores e importe uma de cada vez.' },
      { status: 422, statusText: 'Unprocessable' },
    );
    await atualizar();
    expect(tela.querySelector('.erro')!.textContent).toContain('A planilha tem mais de 500 linhas.');
    expect(passoAtual()).toBe('1');
  });

  it('CA-5: com mais de uma aba, o seletor aparece com a aba lida; trocar refaz a leitura', async () => {
    await montar();
    await chegarAoPasso2(leitura(['Instruções', 'Frota']));
    const aba = tela.querySelector<HTMLSelectElement>('.aba select')!;
    expect(tela.querySelector('.aba')!.textContent).toContain('Aba da planilha');
    expect(aba.value).toBe('Frota');

    aba.value = 'Instruções';
    aba.dispatchEvent(new Event('change'));
    await atualizar();
    const pedido = http.expectOne('/api/importacoes/onibus/leitura');
    expect((pedido.request.body as FormData).get('aba')).toBe('Instruções');
    pedido.flush({ title: 'A planilha não tem nenhuma linha de ônibus.' }, { status: 422, statusText: 'x' });
    await atualizar();
    expect(textoVisivel()).toContain('A planilha não tem nenhuma linha de ônibus.');
    expect(tela.querySelector('.aba select')).not.toBeNull();
    expect(botao('Continuar')!.disabled).toBe(true);
  });

  it('CA-6 (e 037c CA-10): a faixa do arquivo e as 10 "Colunas encontradas" com "→", o exemplo e as sugestões; o seguro ligado à mão; os padrões', async () => {
    await montar();
    await chegarAoPasso2();
    // 037c, RN-16: "Colunas encontradas", uma linha por coluna com "→", o seletor e "ex.: <primeiro valor>".
    expect(textoVisivel()).toContain('frota-lessa-exemplo.xlsx · 22 linhas');
    expect(textoVisivel()).toContain('Colunas encontradas');
    const linhas = Array.from(visivel().querySelectorAll('.coluna-encontrada'));
    expect(linhas.map((l) => l.querySelector('.titulo-da-coluna')!.textContent!.trim())).toEqual(TITULOS);
    expect(linhas.every((l) => l.querySelector('.seta')!.textContent === '→')).toBe(true);
    expect(linhas[0].querySelector('.exemplo')!.textContent!.trim()).toBe('ex.: 1001');
    expect(botao('Voltar')).toBeDefined();
    expect(selects().map(rotuloEscolhido)).toEqual([
      'Prefixo',
      'Placa',
      'Tipo',
      'Modelo',
      'Ano',
      'Lugares',
      'Km atual',
      'Validade: CRLV',
      'Não importar',
      'Não importar',
    ]);

    await escolherCampo(8, 'validade:seguro');
    expect(rotuloEscolhido(selects()[8])).toBe('Validade: Seguro APP/RC');

    const padroes = tela.querySelector('.padroes')!;
    expect(padroes.textContent).toContain('Para as linhas sem essa informação');
    expect(Array.from(padroes.querySelectorAll('.opcao.marcada')).map((b) => b.textContent!.trim())).toEqual([
      'Ônibus',
      'Com',
      'Sem',
    ]);
  });

  it('CA-7: sem Modelo e Lugares, "Continuar" desabilita; escolher Placa em outra coluna tira da primeira', async () => {
    await montar();
    await chegarAoPasso2();
    await escolherCampo(3, '');
    await escolherCampo(5, '');
    expect(botao('Continuar')!.disabled).toBe(true);
    expect(textoVisivel()).toContain('Escolha a coluna de: Modelo e Lugares.');

    await escolherCampo(9, 'placa');
    expect(rotuloEscolhido(selects()[1])).toBe('Não importar');
    expect(rotuloEscolhido(selects()[9])).toBe('Placa');
    expect(textoVisivel()).toContain('Placa estava na coluna “Placa” e passou para esta.');
  });

  it('CA-9 (e 037c CA-10): o resumo em faixas, o botão com o número de novos, a nota das linhas com erro e o filtro', async () => {
    await montar();
    const pedido = await chegarAoPasso3();
    const ligacao = JSON.parse(await ((pedido.request.body as FormData).get('ligacao') as Blob).text());
    expect(ligacao.colunas[8]).toBe('validade:seguro');

    // 037c, RN-17: o resumo em faixas, com o número grande.
    expect(faixas()).toEqual([
      '3 ônibus novos · 1019, 1020 e 1021',
      '15 já cadastrados · sem mudança',
      '4 linhas com erro · ficam de fora',
      '3 sem data de documento · completar depois',
      '1 vai entrar parado por documento',
    ]);
    expect(tela.querySelector('.faixa.erros')!.textContent).toContain('linhas com erro');
    expect(tela.querySelectorAll('.faixa.marca')).toHaveLength(2);
    expect(botao('Importar 3 ônibus')).toBeDefined();
    expect(texto()).toContain(
      'As 4 linhas com erro ficam de fora. Corrija a planilha e importe de novo quando quiser: o que já entrou vai aparecer como “já cadastrado”.',
    );
    const numeros = () =>
      Array.from(tela.querySelectorAll('.conferencia tbody tr')).map((tr) => Number(tr.querySelector('.num')!.textContent));
    expect(numeros().slice(0, 7)).toEqual([20, 21, 22, 24, 17, 18, 19]);

    (Array.from(tela.querySelectorAll<HTMLButtonElement>('.faixa'))[2]).click();
    await atualizar();
    expect(numeros()).toEqual([20, 21, 22, 24]);
    // A faixa do "parado" filtra pela marca da linha (037c, RN-17).
    (Array.from(tela.querySelectorAll<HTMLButtonElement>('.faixa'))[4]).click();
    await atualizar();
    expect(numeros()).toEqual([19]);
  });

  it('CA-10 e CA-11: as mensagens e os chips de situação com ícone e texto', async () => {
    await montar();
    await chegarAoPasso3();
    const linha = (n: number) =>
      Array.from(tela.querySelectorAll('.conferencia tbody tr')).find(
        (tr) => tr.querySelector('.num')!.textContent!.trim() === String(n),
      )!;
    expect(linha(20).textContent).toContain('Placa no formato ABC1D23; Ano entre 1995 e 2027');
    expect(linha(20).querySelector('.chip')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('× Com erro');
    expect(linha(19).querySelector('.chip')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('+ Novo');
    expect(linha(19).textContent).toContain('RTC7H88');
    expect(linha(19).textContent).toContain('Vai entrar parado: seguro APP/RC venceu em 01/10/2026.');
    expect(linha(2).querySelector('.chip')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('= Já cadastrado');
  });

  it('CA-14: "Importando…", um segundo clique não envia de novo, e o modal fecha com o resultado', async () => {
    await montar();
    await chegarAoPasso3();
    const importar = botao('Importar 3 ônibus')!;
    importar.click();
    await atualizar();
    expect(botao('Importando…')!.disabled).toBe(true);
    botao('Importando…')!.click();
    const pedido = http.expectOne('/api/importacoes/onibus');
    const ligacao = JSON.parse(await ((pedido.request.body as FormData).get('ligacao') as Blob).text());
    expect(ligacao.assinatura).toBe('abc');
    const importada = { id: 'imp-1', arquivo: 'frota-lessa-exemplo.xlsx', cadastrados: 3, jaCadastrados: 15, comErro: 4 };
    pedido.flush(importada);
    expect(fechar).toHaveBeenCalledWith({ importada });
  });

  it('CA-16: sem nenhum novo, o botão fica desabilitado com as notas', async () => {
    await montar();
    const c = conferenciaDoCa9();
    await chegarAoPasso3({
      ...c,
      novos: 0,
      jaCadastrados: 18,
      marcas: {},
      linhas: c.linhas.map((l) => (l.situacao === 'NOVO' ? { ...l, situacao: 'JA_CADASTRADO', marcas: [] } : l)),
    });
    expect(botao('Importar 0 ônibus')!.disabled).toBe(true);
    expect(texto()).toContain('Nenhum ônibus novo para importar.');
    expect(texto()).toContain('Corrija a planilha e envie de novo.');
    expect(faixas()[0]).toBe('0 ônibus novos');
  });

  it('CA-17: com 409, o passo 3 é atualizado com a conferência de agora e a mensagem', async () => {
    await montar();
    await chegarAoPasso3();
    botao('Importar 3 ônibus')!.click();
    const c = conferenciaDoCa9();
    const agora: Conferencia = {
      ...c,
      novos: 2,
      jaCadastrados: 16,
      assinatura: 'nova',
      linhas: c.linhas.map((l) => (l.linha === 18 ? { ...l, situacao: 'JA_CADASTRADO', mensagens: ['Já cadastrado, sem mudança.'] } : l)),
    };
    http.expectOne('/api/importacoes/onibus').flush(
      { title: 'A frota mudou desde a conferência. Confira de novo antes de importar.', conferencia: agora },
      { status: 409, statusText: 'Conflict' },
    );
    await atualizar();
    expect(texto()).toContain('A frota mudou desde a conferência. Confira de novo antes de importar.');
    expect(botao('Importar 2 ônibus')).toBeDefined();
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-18: sem conexão, continua no passo 3 com a mensagem, e Voltar e Continuar não perdem nada', async () => {
    await montar();
    await chegarAoPasso3();
    botao('Importar 3 ônibus')!.click();
    http.expectOne('/api/importacoes/onibus').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(passoAtual()).toBe('3');
    expect(texto()).toContain('Não foi possível importar agora. Verifique sua conexão e tente de novo.');
    expect(fechar).not.toHaveBeenCalled();

    botao('Voltar')!.click();
    await atualizar();
    expect(rotuloEscolhido(selects()[8])).toBe('Validade: Seguro APP/RC');
    botao('Continuar')!.click();
    const pedido = http.expectOne('/api/importacoes/onibus/conferencia');
    expect(((pedido.request.body as FormData).get('arquivo') as File).name).toBe('frota-lessa-exemplo.xlsx');
    pedido.flush(conferenciaDoCa9());
    await atualizar();
    expect(botao('Importar 3 ônibus')).toBeDefined();
  });

  it('CA-20: últimas importações com o resumo e o detalhe com os links e as linhas com erro', async () => {
    await montar([ULTIMA]);
    expect(textoVisivel()).toContain('Marcela Bastos · 06/10/2026, 06:40 · frota-lessa-exemplo.xlsx');
    expect(textoVisivel()).toContain('3 ônibus cadastrados · 15 já cadastrados · 4 linhas com erro');

    (tela.querySelector('.importacao') as HTMLButtonElement).click();
    await atualizar();
    http.expectOne('/api/importacoes/onibus/imp-1').flush({
      resumo: ULTIMA,
      cadastrados: [
        { id: 'o19', rotulo: '1019' },
        { id: 'o20', rotulo: '1020' },
        { id: 'o21', rotulo: '1021' },
      ],
      linhasComErro: [
        { linha: 20, identificacao: ['1022', 'AB12'], mensagens: ['Placa no formato ABC1D23; Ano entre 1995 e 2027'] },
        { linha: 21, identificacao: ['1024', 'RTF3C45'], mensagens: ['Prefixo 1024 repetido na planilha (linhas 21 e 22).'] },
      ],
    });
    await atualizar();
    expect(Array.from(tela.querySelectorAll('.cadastrados button')).map((b) => b.textContent!.trim())).toEqual([
      '1019',
      '1020',
      '1021',
    ]);
    expect(textoVisivel()).toContain('Linha 20');
    expect(textoVisivel()).toContain('Placa no formato ABC1D23; Ano entre 1995 e 2027');

    const navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    (tela.querySelector('.cadastrados button') as HTMLButtonElement).click();
    expect(navegar).toHaveBeenCalledWith(['/onibus', 'o19']);
    expect(fechar).toHaveBeenCalled();
  });

  it('CA-20: "Ver importação" reabre com a importação aberta', async () => {
    await montar([ULTIMA], { abrirImportacao: 'imp-1' });
    http.expectOne('/api/importacoes/onibus/imp-1').flush({ resumo: ULTIMA, cadastrados: [], linhasComErro: [] });
    await atualizar();
    expect(tela.querySelector('.importacao')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('CA-20: se só a consulta falha, aparece "Tentar de novo" e a área de arrastar continua funcionando', async () => {
    await montar('erro');
    expect(textoVisivel()).toContain('Não foi possível carregar as importações.');
    botao('Tentar de novo')!.click();
    http.expectOne('/api/importacoes/onibus').flush([]);
    await atualizar();
    expect(textoVisivel()).toContain('Nenhuma importação feita ainda.');

    await chegarAoPasso2();
    expect(passoAtual()).toBe('2');
  });

  it('RN-3: Cancelar fecha sem gravar nada', async () => {
    await montar();
    botao('Cancelar')!.click();
    expect(fechar).toHaveBeenCalledWith();
  });
});
