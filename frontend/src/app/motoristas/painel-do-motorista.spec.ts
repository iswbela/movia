import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SITUACAO_VAZIA } from '../documentos/documento';
import { Relogio } from '../compartilhado/relogio';
import { DadosDaFicha } from './motorista';
import { CARGOS_DE_TESTE, CARGO_MOTORISTA } from './motoristas-de-teste';
import { DadosDoPainel, PainelDoMotorista } from './painel-do-motorista';
import { TIPOS_DE_MOTORISTA, dadosDoEnvio } from '../documentos/documentos-de-teste';

/** Relógio dos testes da 013b: 08/10/2026, 10:20. */
class RelogioDaDemanda extends Relogio {
  override agora(): Date {
    return new Date('2026-10-08T10:20:00-03:00');
  }
}

/** Hélio Correia como a ficha devolve (013b, "Dados de teste"). */
const HELIO: DadosDaFicha = {
  id: 'b742f945-e924-5255-a8ea-2ae224937869',
  nome: 'Hélio Correia',
  cpfMascarado: '***.771.910-**',
  telefone: '31900001025',
  cnhNumeroMascarado: '*******3824',
  cnhCategoria: 'D',
  admissao: '2020-11-20',
  ativo: true,
  desativadoEm: null,
  motivoDesativacao: null,
  situacaoDocumental: SITUACAO_VAZIA,
  versao: 3,
  cargo: CARGO_MOTORISTA,
};

describe('Painel "Novo motorista" / "Editar" (demanda 013b)', () => {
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
        { provide: Relogio, useClass: RelogioDaDemanda },
        { provide: DIALOG_DATA, useValue: dados },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelDoMotorista);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
    // 051a: o seletor de Cargo carrega os cargos do cliente.
    http.expectOne('/api/motoristas/cargos').flush(CARGOS_DE_TESTE);
    await atualizar();
  }

  async function escolherCargo(id: string) {
    const seletor = tela.querySelector<HTMLSelectElement>('#mv-campo-cargo')!;
    seletor.value = id;
    seletor.dispatchEvent(new Event('change'));
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => tela.textContent!.replace(/\s+/g, ' ');
  const botao = (rotulo: string | RegExp) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      typeof rotulo === 'string' ? b.textContent!.trim() === rotulo : rotulo.test(b.textContent!),
    )!;
  const campos = () => Array.from(tela.querySelectorAll<HTMLInputElement>('.corpo input'));
  const campo = (indice: number) => campos()[indice];
  const erros = () => Array.from(tela.querySelectorAll('.erro')).map((e) => e.textContent!.trim());

  async function digitar(indice: number, valor: string, sair = true) {
    const input = campo(indice);
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    if (sair) {
      input.dispatchEvent(new Event('blur'));
    }
    await atualizar();
  }

  async function preencherLivia() {
    await digitar(0, 'Lívia Moreira');
    await escolherCargo('cargo-motorista');
    await digitar(1, '12345678909');
    await digitar(2, '31 98877-6655');
    await digitar(3, '12345678900');
    botao('D').click();
    await digitar(4, '01/10/2026');
  }

  async function salvar() {
    botao(/Salvar|Salvando/).click();
    await atualizar();
  }

  /** 011c: "Continuar" leva ao passo Documentos, que carrega as linhas. */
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

  it('CA-4 (051a RN-5): "Novo operador" com o Cargo depois do Nome, os campos vazios, sem categoria', async () => {
    await montar();
    expect(tela.querySelector('h2')!.textContent).toBe('Novo operador');
    expect(
      Array.from(tela.querySelectorAll('.corpo .campo, .corpo legend')).map((e) =>
        (e.tagName === 'LEGEND' ? e.textContent! : (e.querySelector('label')?.textContent ?? e.childNodes[0].textContent!)).trim(),
      ),
    ).toEqual(['Nome completo', 'Cargo', 'CPF', 'Telefone', 'Número da CNH', 'Categoria da CNH', 'Admissão']);
    expect(campos().every((c) => c.value === '')).toBe(true);
    expect(tela.querySelectorAll('.opcao.marcada')).toHaveLength(0);
    expect(texto()).toContain('O número de registro da CNH, com 11 números.');
    // 011c: no passo Dados o botão é "Continuar"; "Salvar motorista" fica no passo Documentos.
    expect(botao('Continuar')).toBeDefined();
  });

  it('CA-6: obrigatórios vazios mostram as mensagens e nada é enviado', async () => {
    await montar();
    botao('Continuar').click();
    await atualizar();
    // 051a: o cargo é obrigatório; sem cargo escolhido, a CNH ainda não é.
    expect(erros()).toEqual(['Informe o nome', 'Escolha o cargo', 'Informe o CPF', 'Informe o telefone']);
    expect(texto()).toContain('Corrija os campos marcados para continuar.');
    await escolherCargo('cargo-motorista');
    expect(erros()).toEqual([
      'Informe o nome',
      'Informe o CPF',
      'Informe o telefone',
      'Informe o número da CNH',
      'Escolha a categoria da CNH',
    ]);
    http.expectNone('/api/motoristas');
    http.expectNone('/api/motoristas/tipos-de-documento');
  });

  it('CA-7: formatos inválidos ao sair do campo; CPF com pontuação e telefone fixo passam', async () => {
    await montar();
    for (const cpf of ['123.456.789-00', '111.111.111-11', '1234567890']) {
      await digitar(1, cpf);
      expect(erros()).toContain('CPF inválido. Confira os números.');
    }
    await digitar(2, '98877-6655');
    expect(erros()).toContain('Telefone com DDD, ex.: (31) 91234-5678');
    await digitar(3, '1234');
    expect(erros()).toContain('A CNH tem 11 números');
    await digitar(4, '09/10/2026');
    expect(erros()).toContain('A admissão não pode ser depois de hoje');
    await digitar(4, '31/02/2026');
    expect(erros()).toContain('Informe uma data válida (dd/mm/aaaa)');

    await digitar(1, '123.456.789-09');
    await digitar(2, '(31) 3333-4444');
    expect(campo(2).value).toBe('(31) 3333-4444');
    expect(erros()).not.toContain('CPF inválido. Confira os números.');
    expect(erros()).not.toContain('Telefone com DDD, ex.: (31) 91234-5678');
  });

  it('RN-12/CA-7: o telefone é formatado enquanto se digita ou cola, com ou sem pontuação', async () => {
    await montar();
    await digitar(2, '31988776655', false);
    expect(campo(2).value).toBe('(31) 98877-6655');
    await digitar(2, '3133334444', false);
    expect(campo(2).value).toBe('(31) 3333-4444');
    await digitar(2, '31 98877-6655 ramal 2', false);
    expect(campo(2).value).toBe('(31) 98877-6655');
    await digitar(2, '319', false);
    expect(campo(2).value).toBe('(31) 9');
  });

  it('CA-5: cadastra Lívia Moreira com os dados normalizados e fecha o painel', async () => {
    await montar();
    await preencherLivia();
    await continuar();
    expect(botao('Salvar operador')).toBeDefined();
    await salvar();
    const pedido = http.expectOne('/api/motoristas/cadastro');
    expect(pedido.request.method).toBe('POST');
    expect(await dadosDoEnvio(pedido.request.body)).toMatchObject({
      cargoId: 'cargo-motorista',
      nome: 'Lívia Moreira',
      cpf: '12345678909',
      telefone: '31988776655',
      cnhNumero: '12345678900',
      cnhCategoria: 'D',
      admissao: '2026-10-01',
    });
    const criada = { ...HELIO, id: 'novo', nome: 'Lívia Moreira' };
    pedido.flush(criada);
    await atualizar();
    expect(fechar).toHaveBeenCalledWith({ tipo: 'cadastrado', motorista: criada });
  });

  it('CA-8: CPF ou CNH repetidos voltam da API e aparecem sob o campo, com o painel aberto', async () => {
    await montar();
    await preencherLivia();
    await continuar();
    await salvar();
    http.expectOne('/api/motoristas/cadastro').flush(
      {
        title: 'Corrija os campos marcados para continuar.',
        erros: { cnhNumero: 'Esta CNH já é de Rogério Campos.' },
      },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    await atualizar();
    expect(erros()).toEqual(['Esta CNH já é de Rogério Campos.']);
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-11: "Salvando…" e um clique só; sem conexão, o painel continua com os dados', async () => {
    await montar();
    await preencherLivia();
    await continuar();
    await salvar();
    expect(botao(/Salvando/).textContent!.trim()).toBe('Salvando…');
    await salvar();
    http.expectOne('/api/motoristas/cadastro').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(texto()).toContain('Não foi possível salvar agora. Verifique sua conexão e tente de novo.');
    expect(campo(0).value).toBe('Lívia Moreira');
    expect(fechar).not.toHaveBeenCalled();
  });

  it('CA-13: no editar, CPF e CNH mascarados e só para leitura; "Trocar" e "Manter o atual"', async () => {
    await montar({ motorista: HELIO });
    expect(tela.querySelector('h2')!.textContent).toBe('Editar operador');
    expect(tela.querySelector<HTMLSelectElement>('#mv-campo-cargo')!.value).toBe('cargo-motorista');
    expect(campo(1).value).toBe('***.771.910-**');
    expect(campo(1).readOnly).toBe(true);
    expect(campo(3).value).toBe('*******3824');
    expect(tela.querySelectorAll('.opcao.marcada')[0].textContent!.trim()).toBe('D');
    expect(campo(4).value).toBe('20/11/2020');
    expect(campo(2).value).toBe('(31) 90000-1025');

    botao('Trocar').click();
    await atualizar();
    expect(campo(1).readOnly).toBe(false);
    expect(campo(1).value).toBe('');
    botao('Manter o atual').click();
    await atualizar();
    expect(campo(1).value).toBe('***.771.910-**');

    await digitar(0, 'Hélio Correia Filho');
    await continuar(HELIO);
    expect(botao('Salvar alterações')).toBeDefined();
    await salvar();
    const pedido = http.expectOne(`/api/motoristas/${HELIO.id}/cadastro`);
    expect(pedido.request.method).toBe('POST');
    expect(await dadosDoEnvio(pedido.request.body)).toMatchObject({
      versao: 3,
      cargoId: 'cargo-motorista',
      nome: 'Hélio Correia Filho',
      cpf: null,
      telefone: '31900001025',
      cnhNumero: null,
      cnhCategoria: 'D',
      admissao: '2020-11-20',
    });
    pedido.flush({ mudancas: 1, motorista: HELIO });
    await atualizar();
    expect(fechar).toHaveBeenCalledWith({ tipo: 'editado', mudancas: 1, motorista: HELIO });
  });

  it('CA-12: trocar telefone, categoria e CPF envia o CPF novo só com os dígitos', async () => {
    await montar({ motorista: HELIO });
    await digitar(2, '(31) 98765-1025');
    botao('E').click();
    botao('Trocar').click();
    await atualizar();
    await digitar(1, '987.654.321-00');
    await continuar(HELIO);
    await salvar();
    const pedido = http.expectOne(`/api/motoristas/${HELIO.id}/cadastro`);
    expect(await dadosDoEnvio(pedido.request.body)).toMatchObject({
      cpf: '98765432100',
      telefone: '31987651025',
      cnhCategoria: 'E',
      cnhNumero: null,
    });
    pedido.flush({ mudancas: 3, motorista: HELIO });
  });

  it('CA-15: edição simultânea mostra a mensagem da API e não fecha', async () => {
    await montar({ motorista: HELIO });
    await continuar(HELIO);
    await salvar();
    http.expectOne(`/api/motoristas/${HELIO.id}/cadastro`).flush(
      {
        title:
          'Este cadastro foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.',
      },
      { status: 409, statusText: 'Conflict' },
    );
    await atualizar();
    expect(texto()).toContain('Este cadastro foi alterado por outra pessoa enquanto você editava.');
    expect(fechar).not.toHaveBeenCalled();
  });
  it('051a CA-5/RN-6: Mecânico sem CNH passa; a marca da CNH muda com o cargo', async () => {
    await montar();
    const marcas = () =>
      Array.from(tela.querySelectorAll('.obrigatorio, .opcional')).map((m) => m.textContent!.trim());
    expect(marcas()).toEqual([]);
    await escolherCargo('cargo-mecanico');
    expect(marcas()).toEqual(['(opcional)', '(opcional)']);
    await escolherCargo('cargo-motorista');
    expect(marcas()).toEqual(['*', '*']);
    await escolherCargo('cargo-mecanico');

    await digitar(0, 'Rui Teixeira');
    await digitar(1, '529.982.247-25');
    await digitar(2, '(31) 98765-4321');
    await continuar();
    expect(erros()).toEqual([]);
    await salvar();
    const pedido = http.expectOne('/api/motoristas/cadastro');
    expect(await dadosDoEnvio(pedido.request.body)).toMatchObject({
      cargoId: 'cargo-mecanico',
      nome: 'Rui Teixeira',
      cnhNumero: '',
      cnhCategoria: null,
    });
    pedido.flush({ ...HELIO, id: 'rui', nome: 'Rui Teixeira', cargo: null });
    await atualizar();
    expect(fechar).toHaveBeenCalled();
  });

  it('051a CA-5: com o cargo Motorista e a CNH vazia, "Informe o número da CNH"', async () => {
    await montar();
    await escolherCargo('cargo-motorista');
    await digitar(0, 'Rui Teixeira');
    await digitar(1, '529.982.247-25');
    await digitar(2, '(31) 98765-4321');
    botao('Continuar').click();
    await atualizar();
    expect(erros()).toEqual(['Informe o número da CNH', 'Escolha a categoria da CNH']);
    http.expectNone('/api/motoristas/tipos-de-documento');
  });

  it('051a CA-9: o cargo recusado pelo servidor aparece sob o seletor', async () => {
    await montar();
    await preencherLivia();
    await continuar();
    await salvar();
    http.expectOne('/api/motoristas/cadastro').flush(
      { title: 'Corrija os campos marcados para continuar.', erros: { cargoId: 'Escolha o cargo' } },
      { status: 422, statusText: 'Unprocessable Content' },
    );
    await atualizar();
    expect(erros()).toEqual(['Escolha o cargo']);
    expect(fechar).not.toHaveBeenCalled();
  });

  it('051a: sem os cargos, o painel avisa e deixa tentar de novo', async () => {
    fechar = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PainelDoMotorista],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useClass: RelogioDaDemanda },
        { provide: DIALOG_DATA, useValue: {} },
        { provide: DialogRef, useValue: { close: fechar } },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PainelDoMotorista);
    tela = fixture.nativeElement as HTMLElement;
    await atualizar();
    expect(tela.querySelector<HTMLSelectElement>('#mv-campo-cargo')!.disabled).toBe(true);
    http.expectOne('/api/motoristas/cargos').error(new ProgressEvent('error'), { status: 0 });
    await atualizar();
    expect(texto()).toContain('Não foi possível carregar os cargos.');
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne('/api/motoristas/cargos').flush(CARGOS_DE_TESTE);
    await atualizar();
    expect(
      Array.from(tela.querySelectorAll('#mv-campo-cargo option')).map((o) => o.textContent!.trim()),
    ).toEqual(['Escolha o cargo', 'Motorista', 'Mecânico']);
  });
});
