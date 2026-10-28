import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Subject } from 'rxjs';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import {
  Cliente,
  Contrato,
  ResumoDoContrato,
  cnpjValido,
  diasPorExtenso,
  formatarTelefone,
  lerReais,
  linhasDaCobranca,
  linhasDaEntrada,
  situacaoNaTela,
  valorNoCampo,
} from './contrato';
import { FichaDoContrato } from './ficha-do-contrato';
import { ListaDeContratos } from './lista-de-contratos';
import { AVISO_DO_ENCERRAMENTO, ModalDeMotivo } from './modal-de-motivo';
import { PainelDoCliente } from './painel-do-cliente';
import { PainelDoContrato } from './painel-do-contrato';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** Relógio dos critérios: 14/10/2026, 10:00 em São Paulo. */
class RelogioDos14 extends Relogio {
  override agora(): Date {
    return new Date('2026-10-14T10:00:00-03:00');
  }
}

const PEDRA_ALTA: Cliente = {
  id: 'pa',
  nome: 'Mineração Pedra Alta',
  cnpj: '23.456.789/0001-01',
  cidade: 'Itabirito/MG',
  contatoNome: 'Renata Duarte',
  contatoCargo: 'Analista de Facilities',
  contatoTelefone: '(31) 90000-0101',
  contatoEmail: 'renata.duarte@exemplo.com.br',
  ativo: true,
  versao: 0,
};

const CERAMICA: Cliente = {
  id: 'ch',
  nome: 'Cerâmica Horizonte',
  cnpj: '11.222.333/0001-81',
  cidade: 'Pará de Minas/MG',
  contatoNome: 'Joana Prado',
  contatoCargo: 'RH',
  contatoTelefone: '(37) 90000-1111',
  contatoEmail: null,
  ativo: true,
  versao: 0,
};

const RESUMO_CT7: ResumoDoContrato = {
  id: 'ct7',
  numero: 'CT-2024-007',
  clienteId: 'pa',
  cliente: 'Mineração Pedra Alta',
  cidade: 'Itabirito/MG',
  turnos: [{ id: 'tA', codigo: 'A', inicio: '06:00', fim: '14:00' }],
  diasDeOperacao: 'todos os dias',
  cobrancaModelo: 'fixo_mensal_por_veiculo',
  vigenciaInicio: '2024-03-01',
  vigenciaFim: '2027-02-28',
  situacao: 'VIGENTE',
  encerramento: null,
  clienteAtivo: true,
};

const CT_2024_007: Contrato = {
  id: 'ct7',
  numero: 'CT-2024-007',
  objeto: 'Transporte de funcionários',
  cliente: PEDRA_ALTA,
  vigenciaInicio: '2024-03-01',
  vigenciaFim: '2027-02-28',
  situacao: 'VIGENTE',
  diasDeOperacao: 'todos os dias',
  toleranciaAtrasoMin: 10,
  turnos: [
    { id: 'tA', codigo: 'A', inicio: '06:00', fim: '14:00' },
    { id: 'tB', codigo: 'B', inicio: '14:00', fim: '22:00' },
  ],
  cobranca: {
    modelo: 'fixo_mensal_por_veiculo',
    valorMensalPorVeiculo: 58500,
    valorMensalMicro: null,
    valorMensalVan: null,
    valorPorViagem: null,
    valorPorKm: null,
    minimoMensal: null,
    valorViagemExtra: 890,
    glosaViagemNaoRealizada: 650,
    glosaAtraso: 150,
    veiculos: [{ tipo: 'onibus', quantidade: 4, valorMensal: 58500 }],
  },
  reajuste: { indice: 'IPCA', dataBase: '01/03', proximo: '2027-03-01' },
  exigencias: {
    idadeMaximaVeiculoAnos: 8,
    tipoVeiculo: 'onibus',
    arCondicionado: true,
    outras: [],
    tiposAceitos: ['onibus'],
  },
  versao: 3,
  diasDaSemana: [1, 2, 3, 4, 5, 6, 7],
  encerramento: null,
  motivoDoEncerramento: null,
  fimEfetivo: '2027-02-28',
};

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

async function configurar(perfil: string, extras: unknown[] = []) {
  await TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: Relogio, useClass: RelogioDos14 },
      ...(extras as never[]),
    ],
  }).compileComponents();
  const http = TestBed.inject(HttpTestingController);
  const router = TestBed.inject(Router);
  vi.spyOn(router, 'navigate').mockResolvedValue(true);
  TestBed.inject(SessaoService).carregar().subscribe();
  http.expectOne('/api/sessao').flush(sessao(perfil));
  return { http, router };
}

async function atualizar(fixture: ComponentFixture<unknown>) {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

const texto = (el: Element) => el.textContent!.replace(/\s+/g, ' ');
const botao = (tela: Element, rotulo: string) =>
  Array.from(tela.querySelectorAll('button')).find((b) => b.textContent!.trim() === rotulo) as
    | HTMLButtonElement
    | undefined;

function digitar(input: HTMLInputElement | HTMLTextAreaElement, valor: string) {
  input.value = valor;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
}

/** Um DialogRef de mentira, com os eventos que os painéis escutam. */
function dialogoFalso() {
  return {
    close: vi.fn(),
    disableClose: false,
    keydownEvents: new Subject<KeyboardEvent>(),
    backdropClick: new Subject<MouseEvent>(),
  };
}

describe('Formatos do cadastro (014c)', () => {
  it('CA-22: o valor aceita "58500", "58.500" e "58.500,00"; CNPJ e telefone', () => {
    expect(lerReais('58500')).toBe(58500);
    expect(lerReais('58.500')).toBe(58500);
    expect(lerReais('58.500,00')).toBe(58500);
    expect(lerReais('R$ 13,60')).toBe(13.6);
    expect(lerReais('')).toBeNull();
    expect(lerReais('abc')).toBeNaN();
    expect(valorNoCampo(58500)).toBe('58.500,00');
    expect(cnpjValido('11.222.333/0001-81')).toBe(true);
    expect(cnpjValido('11.222.333/0001-82')).toBe(false);
    expect(formatarTelefone('37900001111')).toBe('(37) 90000-1111');
    expect(formatarTelefone('9000')).toBeNull();
  });

  it('RN-10 e CA-1: dias por extenso e a cobrança com os veículos contratados', () => {
    expect(diasPorExtenso([1, 2, 3, 4, 5])).toBe('segunda a sexta');
    expect(diasPorExtenso([1, 3, 5])).toBe('segunda, quarta e sexta');
    expect(linhasDaCobranca(CT_2024_007.cobranca!).map((l) => `${l.rotulo}: ${l.valor}`)).toContain(
      'Veículos contratados: 4 ônibus × R$ 58.500,00',
    );
    expect(
      linhasDaCobranca({
        ...CT_2024_007.cobranca!,
        veiculos: [
          { tipo: 'micro', quantidade: 1, valorMensal: 13800 },
          { tipo: 'van', quantidade: 1, valorMensal: 10400 },
        ],
        glosaAtraso: null,
      }).map((l) => `${l.rotulo}: ${l.valor}`),
    ).toEqual([
      'Veículos contratados: 1 micro × R$ 13.800,00 · 1 van × R$ 10.400,00',
      'Viagem extra: R$ 890,00',
      'Glosa por viagem não realizada: R$ 650,00',
      'Glosa por atraso: sem glosa',
    ]);
    expect(situacaoNaTela({ situacao: 'VIGENTE', encerramento: '2026-11-30' }).texto).toBe(
      'Vigente · encerra em 30/11/2026',
    );
  });

  it('RN-22: as linhas do histórico como a ficha mostra', () => {
    const base = { ocorridoEm: '', autorNome: 'Patrícia', detalhe: null, motivo: null };
    expect(
      linhasDaEntrada({
        ...base,
        entidade: 'contrato',
        operacao: 'alteracao',
        motivo: 'Reajuste IPCA 2027',
        alteracoes: [{ campo: 'Valor mensal por ônibus', antes: 'R$ 58.500,00', depois: 'R$ 60.900,00' }],
      }),
    ).toEqual(['Valor mensal por ônibus: R$ 58.500,00 → R$ 60.900,00 · Reajuste IPCA 2027']);
    expect(
      linhasDaEntrada({
        ...base,
        entidade: 'contrato',
        operacao: 'alteracao',
        alteracoes: [
          { campo: 'Turno 3º', antes: null, depois: '00:00–06:00' },
          { campo: 'Turno D', antes: '08:00–17:00', depois: null },
        ],
      }),
    ).toEqual(['Incluiu o turno 3º 00:00–06:00', 'Removeu o turno D']);
    expect(
      linhasDaEntrada({
        ...base,
        entidade: 'contrato',
        operacao: 'alteracao',
        motivo: 'Cliente trocou de fornecedor',
        detalhe: { acao: 'encerramento' },
        alteracoes: [{ campo: 'Encerramento', antes: null, depois: '30/11/2026' }],
      }),
    ).toEqual(['Encerrou o contrato em 30/11/2026 · Cliente trocou de fornecedor']);
    expect(
      linhasDaEntrada({
        ...base,
        entidade: 'cliente',
        operacao: 'desativacao',
        motivo: 'Proposta não fechada',
        alteracoes: [],
      }),
    ).toEqual(['Desativou o cliente · Proposta não fechada']);
  });
});

describe('Lista de contratos (014c)', () => {
  async function montar(perfil: string, contratos: ResumoDoContrato[], clientes: Cliente[]) {
    const ctx = await configurar(perfil);
    const fixture = TestBed.createComponent(ListaDeContratos);
    fixture.detectChanges();
    ctx.http.expectOne('/api/contratos').flush(contratos);
    ctx.http.expectOne('/api/contratos/clientes').flush(clientes);
    await atualizar(fixture);
    return { ...ctx, fixture, tela: fixture.nativeElement as HTMLElement };
  }

  it('CA-2: cliente sem contrato ganha a linha, o contador e o filtro "Sem contrato" no endereço', async () => {
    const { tela, fixture, router, http } = await montar('diretor', [RESUMO_CT7], [PEDRA_ALTA, CERAMICA]);
    expect(tela.querySelector('.total')!.textContent!.trim()).toBe('1 contrato · 1 cliente sem contrato');
    const linhaSemContrato = tela.querySelector('tbody tr.sem-contrato')!;
    expect(texto(linhaSemContrato)).toContain('Sem contrato');
    expect(texto(linhaSemContrato)).toContain('Cerâmica Horizonte');

    botao(tela, 'Sem contrato')!.click();
    await atualizar(fixture);
    expect(tela.querySelectorAll('tbody tr').length).toBe(1);
    expect(texto(tela.querySelector('tbody tr')!)).toContain('Cerâmica Horizonte');
    expect(router.navigate).toHaveBeenCalledWith(
      [],
      expect.objectContaining({ queryParams: { situacao: 'sem_contrato' } }),
    );
    http.verify();
  });

  it('RN-1: situação "Vigente · encerra em" e "Cliente desativado", com ícone', async () => {
    const { tela, http } = await montar(
      'diretor',
      [{ ...RESUMO_CT7, encerramento: '2026-11-30' }],
      [PEDRA_ALTA, { ...CERAMICA, ativo: false }],
    );
    const situacoes = Array.from(tela.querySelectorAll('tbody .situacao')).map((s) => texto(s).trim());
    expect(situacoes).toEqual(['Vigente · encerra em 30/11/2026', 'Cliente desativado']);
    expect(tela.querySelector('tbody .situacao .icone')).not.toBeNull();
    http.verify();
  });

  it('CA-18 e CA-21: o tráfego não vê "Novo cliente", "Novo contrato" nem o "⋯"; vazio só com o texto', async () => {
    const { tela, http } = await montar('trafego', [RESUMO_CT7], [PEDRA_ALTA]);
    expect(botao(tela, 'Novo cliente')).toBeUndefined();
    expect(botao(tela, 'Novo contrato')).toBeUndefined();
    expect(tela.querySelector('.mais')).toBeNull();
    http.verify();
    TestBed.resetTestingModule();

    const vazia = await montar('trafego', [], []);
    expect(texto(vazia.tela)).toContain('Nenhum contrato cadastrado ainda.');
    expect(botao(vazia.tela, 'Novo cliente')).toBeUndefined();
  });

  it('CA-21: empresa sem cliente, para quem pode alterar, o vazio tem "Novo cliente" e "Novo contrato"', async () => {
    const { tela, http } = await montar('administrativo', [], []);
    expect(texto(tela)).toContain('Nenhum contrato cadastrado ainda.');
    expect(tela.querySelectorAll('.acoes-do-vazio button').length).toBe(2);
    http.verify();
  });
});

describe('Painel do cliente (014c)', () => {
  async function montar(dados: object) {
    const dialogo = dialogoFalso();
    const ctx = await configurar('administrativo', [
      { provide: DIALOG_DATA, useValue: dados },
      { provide: DialogRef, useValue: dialogo },
    ]);
    const fixture = TestBed.createComponent(PainelDoCliente);
    await atualizar(fixture);
    const tela = fixture.nativeElement as HTMLElement;
    const campo = (rotulo: string) =>
      Array.from(tela.querySelectorAll('label.campo')).find((l) =>
        l.textContent!.trim().startsWith(rotulo),
      )!.querySelector('input') as HTMLInputElement;
    return { ...ctx, fixture, tela, dialogo, campo };
  }

  it('CA-4: as validações aparecem na tela e nenhuma requisição sai', async () => {
    const { tela, fixture, http, campo } = await montar({ clientes: [PEDRA_ALTA] });
    const salvar = () => {
      (tela.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    };
    salvar();
    await atualizar(fixture);
    expect(texto(tela)).toContain('Informe o nome do cliente.');

    digitar(campo('Nome'), 'mineração pedra alta ');
    await atualizar(fixture);
    expect(texto(tela)).toContain('Já existe um cliente com este nome.');

    digitar(campo('Nome'), 'Cerâmica Horizonte');
    digitar(campo('CNPJ'), '11.222.333/0001-82');
    await atualizar(fixture);
    expect(texto(tela)).toContain('CNPJ inválido. Confira os números.');
    digitar(campo('CNPJ'), '23.456.789/0001-01');
    await atualizar(fixture);
    expect(texto(tela)).toContain('Este CNPJ já está no cliente Mineração Pedra Alta.');

    digitar(campo('CNPJ'), '');
    digitar(campo('Nome do contato'), 'Joana Prado');
    salvar();
    await atualizar(fixture);
    expect(texto(tela)).toContain('Informe o telefone ou o e-mail do contato.');
    http.expectNone('/api/contratos/clientes');
    http.verify();
  });

  it('CA-3 e RN-5: salva e oferece "Cadastrar um contrato para este cliente"', async () => {
    const { tela, fixture, http, campo, dialogo } = await montar({ clientes: [PEDRA_ALTA] });
    digitar(campo('Nome'), 'Cerâmica Horizonte');
    digitar(campo('CNPJ'), '11222333000181');
    digitar(campo('Cidade'), 'Pará de Minas/MG');
    digitar(campo('Nome do contato'), 'Joana Prado');
    digitar(campo('Cargo'), 'RH');
    digitar(campo('Telefone'), '37900001111');
    await atualizar(fixture);
    expect(campo('CNPJ').value).toBe('11.222.333/0001-81');
    expect(campo('Telefone').value).toBe('(37) 90000-1111');
    (tela.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    (tela.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await atualizar(fixture);
    const pedido = http.expectOne('/api/contratos/clientes');
    expect(pedido.request.body).toEqual(
      expect.objectContaining({ nome: 'Cerâmica Horizonte', cnpj: '11.222.333/0001-81', contatoTelefone: '(37) 90000-1111' }),
    );
    pedido.flush(CERAMICA);
    await atualizar(fixture);
    expect(texto(tela)).toContain('Cliente Cerâmica Horizonte cadastrado.');
    botao(tela, 'Cadastrar um contrato para este cliente')!.click();
    expect(dialogo.close).toHaveBeenCalledWith({ tipo: 'cadastrado', cliente: CERAMICA, novoContrato: true });
    http.verify();
  });

  it('RN-3: Esc com algo digitado pergunta "Descartar as alterações?"; sem rede, continua aberto', async () => {
    const { tela, fixture, http, campo, dialogo } = await montar({ cliente: CERAMICA, clientes: [CERAMICA] });
    digitar(campo('Telefone'), '(37) 90000-2222');
    campo('Telefone').dispatchEvent(new Event('input', { bubbles: true }));
    fixture.componentInstance['form'].markAsDirty();
    dialogo.keydownEvents.next(new KeyboardEvent('keydown', { key: 'Escape' }));
    await atualizar(fixture);
    expect(texto(tela)).toContain('Descartar as alterações?');
    expect(dialogo.close).not.toHaveBeenCalled();
    botao(tela, 'Continuar editando')!.click();
    await atualizar(fixture);

    (tela.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await atualizar(fixture);
    http.expectOne('/api/contratos/clientes/ch').error(new ProgressEvent('error'), { status: 0 });
    await atualizar(fixture);
    expect(texto(tela)).toContain('Não foi possível salvar agora. Verifique sua conexão e tente de novo.');
    expect(campo('Telefone').value).toBe('(37) 90000-2222');
    expect(dialogo.close).not.toHaveBeenCalled();
    http.verify();
  });
});

describe('Painel do contrato (014c)', () => {
  async function montar(dados: object) {
    const dialogo = dialogoFalso();
    const ctx = await configurar('administrativo', [
      { provide: DIALOG_DATA, useValue: dados },
      { provide: DialogRef, useValue: dialogo },
    ]);
    const fixture = TestBed.createComponent(PainelDoContrato);
    await atualizar(fixture);
    const tela = fixture.nativeElement as HTMLElement;
    const corpo = () => tela.querySelectorAll('.corpo')[(fixture.componentInstance['passo']() as number) - 1];
    const campo = (rotulo: string) =>
      Array.from(corpo().querySelectorAll('label.campo')).find((l) =>
        l.textContent!.trim().startsWith(rotulo),
      )!.querySelector('input, select, textarea') as HTMLInputElement;
    const submeter = async () => {
      (tela.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
      await atualizar(fixture);
    };
    return { ...ctx, fixture, tela, dialogo, campo, corpo, submeter };
  }

  it('CA-9: cada forma de cobrança mostra só os seus campos', async () => {
    const { tela, fixture, corpo, http } = await montar({ clientes: [CERAMICA], contratos: [RESUMO_CT7] });
    fixture.componentInstance['irPara'](2);
    await atualizar(fixture);
    botao(tela, 'Por viagem')!.click();
    await atualizar(fixture);
    expect(texto(corpo())).toContain('Valor por viagem realizada');
    expect(texto(corpo())).not.toContain('Valor por km');
    botao(tela, 'Por km, com mínimo mensal')!.click();
    await atualizar(fixture);
    expect(texto(corpo())).toContain('Valor por km');
    expect(texto(corpo())).toContain('Mínimo mensal');
    botao(tela, 'Fixo mensal por veículo')!.click();
    await atualizar(fixture);
    expect(texto(corpo())).toContain('Quantidade contratada');
    expect(botao(tela, 'Adicionar tipo de veículo')).toBeDefined();
    http.verify();
  });

  it('CA-10: com erro, "Salvar contrato" volta ao primeiro passo com erro e não manda nada', async () => {
    const { fixture, tela, campo, submeter, http } = await montar({
      clientes: [CERAMICA],
      contratos: [RESUMO_CT7],
    });
    digitar(campo('Número'), 'CT-2024-007');
    await atualizar(fixture);
    expect(texto(tela)).toContain('Já existe o contrato CT-2024-007 nesta empresa.');
    fixture.componentInstance['irPara'](3);
    await atualizar(fixture);
    await submeter();
    expect(fixture.componentInstance['passo']()).toBe(1);
    expect(texto(tela)).toContain('Corrija os campos marcados para continuar.');
    expect(texto(tela)).toContain('Marque pelo menos um dia de operação.');
    http.expectNone('/api/contratos');
    http.verify();
  });

  it('CA-8 e CA-21: cadastra o fixo por veículo com uma requisição só e "Salvando…"', async () => {
    const { fixture, tela, campo, submeter, http, dialogo } = await montar({
      clientes: [CERAMICA],
      contratos: [RESUMO_CT7],
      cliente: 'ch',
    });
    digitar(campo('Número'), 'CT-2026-014');
    digitar(campo('Início da vigência'), '2026-11-01');
    digitar(campo('Fim da vigência'), '2027-10-31');
    for (const dia of ['segunda', 'terça', 'quarta', 'quinta', 'sexta']) {
      (tela.querySelector(`button[aria-label="${dia}"]`) as HTMLButtonElement).click();
    }
    digitar(tela.querySelector('input[aria-label="Código do turno 1"]') as HTMLInputElement, '1º');
    digitar(tela.querySelector('input[aria-label="Início do turno 1"]') as HTMLInputElement, '06:00');
    digitar(tela.querySelector('input[aria-label="Fim do turno 1"]') as HTMLInputElement, '15:00');
    botao(tela, 'Incluir turno')!.click();
    await atualizar(fixture);
    digitar(tela.querySelector('input[aria-label="Código do turno 2"]') as HTMLInputElement, '2º');
    digitar(tela.querySelector('input[aria-label="Início do turno 2"]') as HTMLInputElement, '15:00');
    digitar(tela.querySelector('input[aria-label="Fim do turno 2"]') as HTMLInputElement, '00:00');
    await atualizar(fixture);
    expect(texto(tela)).toContain('segunda a sexta');
    expect(texto(tela)).toContain('termina no dia seguinte');

    await submeter();
    expect(fixture.componentInstance['passo']()).toBe(2);
    botao(tela, 'Fixo mensal por veículo')!.click();
    await atualizar(fixture);
    digitar(campo('Quantidade contratada'), '2');
    digitar(campo('Valor mensal por veículo'), '41000');
    digitar(campo('Viagem extra'), '600');
    digitar(campo('Glosa por viagem não realizada'), '500,00');
    digitar(campo('Tolerância de atraso'), '10');
    await atualizar(fixture);
    expect(campo('Valor mensal por veículo').value).toBe('41.000,00');

    await submeter();
    digitar(campo('Idade máxima do veículo'), '10');
    botao(tela, 'Ônibus')!.click();
    botao(tela, 'Sim')!.click();
    botao(tela, 'IPCA')!.click();
    await atualizar(fixture);
    digitar(campo('Data-base'), '01/11');
    await atualizar(fixture);

    await submeter();
    await submeter();
    expect(botao(tela, 'Salvando…')).toBeDefined();
    const pedido = http.expectOne((r) => r.url === '/api/contratos' && r.method === 'POST');
    expect(pedido.request.body).toEqual(
      expect.objectContaining({
        cliente: 'ch',
        numero: 'CT-2026-014',
        diasDaSemana: [1, 2, 3, 4, 5],
        turnos: [
          { codigo: '1º', inicio: '06:00', fim: '15:00' },
          { codigo: '2º', inicio: '15:00', fim: '00:00' },
        ],
        cobrancaModelo: 'fixo_mensal_por_veiculo',
        veiculos: [{ tipo: 'onibus', quantidade: 2, valorMensal: 41000 }],
        valorViagemExtra: 600,
        glosaViagemNaoRealizada: 500,
        glosaAtraso: null,
        toleranciaAtrasoMin: 10,
        idadeMaximaVeiculoAnos: 10,
        tiposAceitos: ['onibus'],
        arCondicionado: true,
        reajusteIndice: 'IPCA',
        reajusteDataBase: '01/11',
      }),
    );
    pedido.flush({ ...CT_2024_007, id: 'ct14', numero: 'CT-2026-014' });
    expect(dialogo.close).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'cadastrado' }));
    http.verify();
  });

  it('CA-11 e CA-13: editar o vigente pede o motivo; turno em uso não sai e o horário avisa', async () => {
    const { fixture, tela, campo, submeter, http } = await montar({
      contrato: CT_2024_007,
      clientes: [PEDRA_ALTA],
      contratos: [RESUMO_CT7],
      turnosEmUso: ['tA'],
    });
    expect((campo('Cliente') as HTMLInputElement).readOnly).toBe(true);
    const remover = Array.from(tela.querySelectorAll('button.remover')) as HTMLButtonElement[];
    expect(remover[0].disabled).toBe(true);
    expect(remover[0].title).toBe('Este turno tem linhas, viagens ou passageiros ligados.');
    expect(remover[1].disabled).toBe(false);

    digitar(tela.querySelector('input[aria-label="Início do turno 1"]') as HTMLInputElement, '05:30');
    await atualizar(fixture);
    expect(texto(tela)).toContain('As viagens já marcadas não mudam de horário.');

    fixture.componentInstance['irPara'](3);
    await atualizar(fixture);
    await submeter();
    expect(texto(tela)).toContain('Informe o motivo.');
    http.expectNone('/api/contratos/ct7');

    digitar(campo('Motivo da alteração'), 'Pedido do cliente');
    await atualizar(fixture);
    await submeter();
    const pedido = http.expectOne('/api/contratos/ct7');
    expect(pedido.request.method).toBe('PUT');
    expect(pedido.request.body).toEqual(
      expect.objectContaining({
        versao: 3,
        motivo: 'Pedido do cliente',
        turnos: [
          { id: 'tA', codigo: 'A', inicio: '05:30', fim: '14:00' },
          { id: 'tB', codigo: 'B', inicio: '14:00', fim: '22:00' },
        ],
      }),
    );
    pedido.flush({ message: 'conflito' }, { status: 409, statusText: 'Conflict' });
    await atualizar(fixture);
    http.verify();
  });

  it('RN-21: 409 da edição simultânea aparece no painel, que continua aberto', async () => {
    const { fixture, tela, campo, submeter, http, dialogo } = await montar({
      contrato: { ...CT_2024_007, situacao: 'A_INICIAR' },
      clientes: [PEDRA_ALTA],
      contratos: [RESUMO_CT7],
      turnosEmUso: [],
    });
    fixture.componentInstance['irPara'](2);
    await atualizar(fixture);
    digitar(campo('Tolerância de atraso'), '15');
    fixture.componentInstance['irPara'](3);
    await atualizar(fixture);
    expect(tela.querySelector('input[formcontrolname="motivo"]')).toBeNull();
    await submeter();
    http.expectOne('/api/contratos/ct7').flush(
      {
        title:
          'Este contrato foi alterado por outra pessoa enquanto você editava. Feche e abra de novo para ver a versão atual.',
      },
      { status: 409, statusText: 'Conflict' },
    );
    await atualizar(fixture);
    expect(texto(tela)).toContain('Este contrato foi alterado por outra pessoa enquanto você editava.');
    expect(dialogo.close).not.toHaveBeenCalled();
    http.verify();
  });
});

describe('Modal de encerrar e de cancelar (014c)', () => {
  async function montar(dados: object) {
    const dialogo = dialogoFalso();
    const ctx = await configurar('diretor', [
      { provide: DIALOG_DATA, useValue: dados },
      { provide: DialogRef, useValue: dialogo },
    ]);
    const fixture = TestBed.createComponent(ModalDeMotivo);
    await atualizar(fixture);
    const tela = fixture.nativeElement as HTMLElement;
    return { ...ctx, fixture, tela, dialogo };
  }

  const CT2: Contrato = { ...CT_2024_007, id: 'ct2', numero: 'CT-2025-002', vigenciaFim: '2026-12-31', versao: 0 };

  it('CA-15: o aviso fixo, as datas fora do intervalo e o encerramento com motivo', async () => {
    const { tela, fixture, http, dialogo } = await montar({ tipo: 'encerrar', contrato: CT2, hoje: '2026-10-14' });
    expect(texto(tela)).toContain(AVISO_DO_ENCERRAMENTO);
    const [data, motivo] = Array.from(tela.querySelectorAll('input')) as HTMLInputElement[];
    digitar(data, '2026-10-13');
    botao(tela, 'Encerrar contrato')!.click();
    await atualizar(fixture);
    expect(texto(tela)).toContain('A data de encerramento não pode ser antes de hoje.');
    digitar(data, '2027-01-05');
    await atualizar(fixture);
    expect(texto(tela)).toContain('A data de encerramento não pode passar do fim da vigência (31/12/2026).');
    digitar(data, '2026-11-30');
    await atualizar(fixture);
    expect(texto(tela)).toContain('Informe o motivo.');
    http.expectNone('/api/contratos/ct2/termino');
    digitar(motivo, 'Cliente trocou de fornecedor');
    botao(tela, 'Encerrar contrato')!.click();
    const pedido = http.expectOne('/api/contratos/ct2/termino');
    expect(pedido.request.body).toEqual({ versao: 0, data: '2026-11-30', motivo: 'Cliente trocou de fornecedor' });
    pedido.flush({ ...CT2, encerramento: '2026-11-30' });
    expect(dialogo.close).toHaveBeenCalled();
    http.verify();
  });

  it('CA-17 e CA-7: cancelar o encerramento e desativar o cliente pedem o motivo', async () => {
    const { tela, fixture, http } = await montar({ tipo: 'cancelar', contrato: { ...CT2, encerramento: '2026-11-30' } });
    botao(tela, 'Cancelar encerramento')!.click();
    await atualizar(fixture);
    expect(texto(tela)).toContain('Informe o motivo.');
    digitar(tela.querySelector('input') as HTMLInputElement, 'Cliente renovou');
    botao(tela, 'Cancelar encerramento')!.click();
    http.expectOne('/api/contratos/ct2/termino/cancelar').flush(CT2);
    http.verify();
    TestBed.resetTestingModule();

    const desativar = await montar({ tipo: 'desativar', cliente: CERAMICA });
    botao(desativar.tela, 'Desativar')!.click();
    await atualizar(desativar.fixture);
    expect(texto(desativar.tela)).toContain('Informe o motivo.');
    desativar.http.expectNone('/api/contratos/clientes/ch/desativar');
  });
});

describe('Ficha do contrato (014c)', () => {
  async function montar(perfil: string, contrato: Contrato, aba?: string) {
    const ctx = await configurar(perfil);
    const fixture = TestBed.createComponent(FichaDoContrato);
    fixture.componentRef.setInput('id', contrato.id);
    fixture.componentRef.setInput('aba', aba);
    fixture.detectChanges();
    ctx.http.expectOne(`/api/contratos/${contrato.id}`).flush(contrato);
    ctx.http.expectOne((r) => r.url === '/api/linhas').flush([]);
    await atualizar(fixture);
    return { ...ctx, fixture, tela: fixture.nativeElement as HTMLElement };
  }

  it('RN-2 e CA-18: quem pode alterar vê "Editar contrato", "Encerrar contrato", "Editar cliente" e o Histórico; o tráfego não', async () => {
    const diretor = await montar('diretor', CT_2024_007);
    expect(botao(diretor.tela, 'Editar contrato')).toBeDefined();
    expect(botao(diretor.tela, 'Encerrar contrato')).toBeDefined();
    expect(botao(diretor.tela, 'Editar cliente')).toBeDefined();
    expect(texto(diretor.tela)).toContain('4 ônibus × R$ 58.500,00');
    expect(Array.from(diretor.tela.querySelectorAll('.abas .aba')).map((a) => a.textContent!.trim())).toContain(
      'Histórico',
    );
    diretor.http.verify();
    TestBed.resetTestingModule();

    const julio = await montar('trafego', { ...CT_2024_007, cobranca: null, reajuste: null });
    for (const rotulo of ['Editar contrato', 'Encerrar contrato', 'Editar cliente', 'Cancelar encerramento']) {
      expect(botao(julio.tela, rotulo)).toBeUndefined();
    }
    expect(Array.from(julio.tela.querySelectorAll('.abas .aba')).map((a) => a.textContent!.trim())).not.toContain(
      'Histórico',
    );
    julio.http.verify();
  });

  it('CA-15 e CA-16: com encerramento marcado, "Vigente · encerra em" e "Cancelar encerramento"; depois da data, nada', async () => {
    const marcado = await montar('diretor', { ...CT_2024_007, encerramento: '2026-11-30' });
    expect(texto(marcado.tela.querySelector('.topo')!)).toContain('Vigente · encerra em 30/11/2026');
    expect(botao(marcado.tela, 'Cancelar encerramento')).toBeDefined();
    expect(botao(marcado.tela, 'Encerrar contrato')).toBeUndefined();
    TestBed.resetTestingModule();

    const passou = await montar('diretor', { ...CT_2024_007, situacao: 'ENCERRADO', encerramento: '2026-10-13' });
    expect(texto(passou.tela.querySelector('.topo')!)).toContain('Encerrado');
    expect(botao(passou.tela, 'Cancelar encerramento')).toBeUndefined();
    expect(botao(passou.tela, 'Encerrar contrato')).toBeUndefined();
  });

  it('CA-5 e CA-21: o Histórico com o selo "Cliente", 10 por vez, esqueleto e erro com "Tentar de novo"', async () => {
    const { tela, fixture, http } = await montar('administrativo', CT_2024_007, 'historico');
    expect(tela.querySelector('.entrada.esqueleto')).not.toBeNull();
    http.expectOne((r) => r.url === '/api/contratos/ct7/historico').flush({}, { status: 500, statusText: 'erro' });
    await atualizar(fixture);
    expect(texto(tela)).toContain('Não foi possível carregar o histórico.');
    expect(tela.querySelector('h1')!.textContent).toBe('CT-2024-007');
    botao(tela, 'Tentar de novo')!.click();
    http.expectOne((r) => r.url === '/api/contratos/ct7/historico' && r.params.get('pagina') === '0').flush({
      itens: [
        {
          ocorridoEm: '2026-10-14T13:00:00Z',
          autorNome: 'Patrícia Moura',
          entidade: 'cliente',
          operacao: 'alteracao',
          alteracoes: [{ campo: 'Telefone do contato', antes: '(31) 90000-0202', depois: '(31) 90000-0222' }],
          detalhe: null,
          motivo: null,
        },
      ],
      pagina: 0,
      total: 11,
      temMais: true,
    });
    await atualizar(fixture);
    const entrada = tela.querySelector('.entrada')!;
    expect(texto(entrada)).toContain('Cliente');
    expect(texto(entrada)).toContain('Patrícia Moura · 14/10/2026 10:00');
    expect(texto(entrada)).toContain('Telefone do contato: (31) 90000-0202 → (31) 90000-0222');
    botao(tela, 'Ver mais antigas')!.click();
    http.expectOne((r) => r.url === '/api/contratos/ct7/historico' && r.params.get('pagina') === '1').flush({
      itens: [],
      pagina: 1,
      total: 11,
      temMais: false,
    });
    await atualizar(fixture);
    expect(botao(tela, 'Ver mais antigas')).toBeUndefined();
    http.verify();
  });

  it('RN-24: sem entradas, "Nenhuma alteração registrada desde o cadastro."; sem contato, o aviso', async () => {
    const { tela, fixture, http } = await montar('diretor', {
      ...CT_2024_007,
      cliente: { ...PEDRA_ALTA, contatoNome: null, contatoCargo: null, contatoTelefone: null, contatoEmail: null },
    });
    expect(texto(tela)).toContain('Nenhum contato a avisar cadastrado.');
    fixture.componentInstance['irPara']('historico');
    fixture.componentRef.setInput('aba', 'historico');
    http.expectOne((r) => r.url === '/api/contratos/ct7/historico').flush({ itens: [], pagina: 0, total: 0, temMais: false });
    await atualizar(fixture);
    expect(texto(tela)).toContain('Nenhuma alteração registrada desde o cadastro.');
    http.verify();
  });
});
