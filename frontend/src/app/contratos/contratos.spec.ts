import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { ResumoDaLinha } from '../linhas/linha';
import { SessaoService } from '../nucleo/sessao';
import {
  Contrato,
  ResumoDoContrato,
  diasAte,
  linhasDaCobranca,
  reais,
  textoDosTurnos,
} from './contrato';
import { FichaDoContrato } from './ficha-do-contrato';
import { ListaDeContratos } from './lista-de-contratos';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-09T10:00:00-03:00');
  }
}

const TURNOS_PEDRA_ALTA = [
  { codigo: 'A', inicio: '06:00', fim: '14:00' },
  { codigo: 'B', inicio: '14:00', fim: '22:00' },
  { codigo: 'C', inicio: '22:00', fim: '06:00' },
];

const LISTA: ResumoDoContrato[] = [
  {
    id: 'ct7',
    numero: 'CT-2024-007',
    clienteId: 'pa',
    cliente: 'Mineração Pedra Alta',
    cidade: 'Itabirito/MG',
    turnos: TURNOS_PEDRA_ALTA,
    diasDeOperacao: 'todos os dias',
    cobrancaModelo: 'fixo_mensal_por_veiculo',
    vigenciaInicio: '2024-03-01',
    vigenciaFim: '2027-02-28',
    situacao: 'VIGENTE',
  },
  {
    id: 'ct11',
    numero: 'CT-2023-011',
    clienteId: 'fv',
    cliente: 'Metalúrgica Ferrovale',
    cidade: 'Betim/MG',
    turnos: [
      { codigo: '1º', inicio: '06:00', fim: '15:00' },
      { codigo: '2º', inicio: '15:00', fim: '23:48' },
    ],
    diasDeOperacao: 'segunda a sexta',
    cobrancaModelo: 'por_km',
    vigenciaInicio: '2023-07-01',
    vigenciaFim: '2028-06-30',
    situacao: 'VIGENTE',
  },
];

const CT_2024_007: Contrato = {
  id: 'ct7',
  numero: 'CT-2024-007',
  objeto: 'Transporte de funcionários — 3 turnos, todos os dias',
  cliente: {
    id: 'pa',
    nome: 'Mineração Pedra Alta',
    cnpj: '23.456.789/0001-01',
    cidade: 'Itabirito/MG',
    contatoNome: 'Renata Duarte',
    contatoCargo: 'Analista de Facilities',
    contatoTelefone: '(31) 90000-0101',
    contatoEmail: 'renata.duarte@exemplo.com.br',
  },
  vigenciaInicio: '2024-03-01',
  vigenciaFim: '2027-02-28',
  situacao: 'VIGENTE',
  diasDeOperacao: 'todos os dias',
  toleranciaAtrasoMin: 10,
  turnos: TURNOS_PEDRA_ALTA,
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
  },
  reajuste: { indice: 'IPCA', dataBase: '01/03', proximo: '2027-03-01' },
  exigencias: {
    idadeMaximaVeiculoAnos: 8,
    tipoVeiculo: 'onibus',
    arCondicionado: true,
    outras: ['Cinto de segurança em todos os assentos'],
  },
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

async function configurar(perfil: string) {
  await TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: Relogio, useClass: RelogioDaDemo },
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

const ERRO = { status: 500, statusText: 'erro' };

const texto = (el: HTMLElement) => el.textContent!.replace(/\s+/g, ' ');

describe('Textos dos contratos (demanda 014a)', () => {
  it('RN-4: valores em reais, turnos e cobrança por extenso', () => {
    expect(reais(58500)).toBe('R$ 58.500,00');
    expect(textoDosTurnos(TURNOS_PEDRA_ALTA)).toBe('A 06:00–14:00, B 14:00–22:00, C 22:00–06:00');
    expect(linhasDaCobranca(CT_2024_007.cobranca!).map((l) => `${l.rotulo}: ${l.valor}`)).toEqual([
      'Valor mensal por veículo: R$ 58.500,00',
      'Viagem extra: R$ 890,00',
      'Glosa por viagem não realizada: R$ 650,00',
      'Glosa por atraso: R$ 150,00',
    ]);
    expect(diasAte('2027-03-01', '2026-10-09')).toBe(143);
  });
});

describe('Lista de contratos (demanda 014a)', () => {
  it('CA-1: uma linha por contrato com cliente, turnos, dias, cobrança, vigência e situação', async () => {
    const { http, router } = await configurar('diretor');
    const fixture = TestBed.createComponent(ListaDeContratos);
    const tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/contratos').flush(LISTA);
    http.expectOne('/api/contratos/clientes').flush([]);
    await atualizar(fixture);

    expect(tela.querySelector('.total')!.textContent!.trim()).toBe('2 contratos');
    // A última coluna é a do "⋯" de quem pode alterar (014c).
    const celulas = Array.from(tela.querySelectorAll('tbody tr')[0].querySelectorAll('td'))
      .slice(0, 7)
      .map((td) => td.textContent!.replace(/\s+/g, ' ').trim());
    expect(celulas).toEqual([
      'CT-2024-007',
      'Mineração Pedra AltaItabirito/MG',
      'A 06:00–14:00, B 14:00–22:00, C 22:00–06:00',
      'todos os dias',
      'Fixo mensal por veículo',
      '01/03/2024 a 28/02/2027',
      'Vigente',
    ]);
    expect(texto(tela.querySelectorAll('tbody tr')[1] as HTMLElement)).toContain(
      'Por km, com mínimo mensal',
    );

    const busca = tela.querySelector<HTMLInputElement>('input[type="search"]')!;
    busca.value = 'betim';
    busca.dispatchEvent(new Event('input'));
    await atualizar(fixture);
    expect(tela.querySelectorAll('tbody tr').length).toBe(1);
    expect(tela.querySelector('.total')!.textContent!.trim()).toBe('1 contrato de 2');

    (tela.querySelector('tbody tr') as HTMLElement).click();
    expect(router.navigate).toHaveBeenCalledWith(['/clientes', 'ct11']);
    http.verify();
  });

  it('estados: erro com "Tentar de novo" e vazio', async () => {
    const { http } = await configurar('administrativo');
    const fixture = TestBed.createComponent(ListaDeContratos);
    const tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    // A 014c carrega contratos e clientes juntos: a falha de um cancela o outro.
    const clientes = http.expectOne('/api/contratos/clientes');
    http.expectOne('/api/contratos').flush({}, { status: 500, statusText: 'erro' });
    expect(clientes.cancelled).toBe(true);
    await atualizar(fixture);
    expect(texto(tela)).toContain('Não foi possível carregar os contratos.');
    (
      Array.from(tela.querySelectorAll('button')).find((b) =>
        b.textContent!.includes('Tentar de novo'),
      ) as HTMLElement
    ).click();
    http.expectOne('/api/contratos').flush([]);
    http.expectOne('/api/contratos/clientes').flush([]);
    await atualizar(fixture);
    expect(texto(tela)).toContain('Nenhum contrato cadastrado ainda.');
    http.verify();
  });

  it('CA-4: a manutenção vê "sem permissão" e a lista não é pedida', async () => {
    const { http } = await configurar('manutencao');
    const fixture = TestBed.createComponent(ListaDeContratos);
    fixture.detectChanges();
    await atualizar(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('mv-sem-permissao')).not.toBeNull();
    http.expectNone('/api/contratos');
    http.verify();
  });
});

describe('Ficha do contrato (demanda 014a)', () => {
  async function montar(
    perfil: string,
    contrato: Contrato,
    aba?: string,
    linhas: ResumoDaLinha[] | 'erro' = [],
  ) {
    const ctx = await configurar(perfil);
    const fixture = TestBed.createComponent(FichaDoContrato);
    fixture.componentRef.setInput('id', contrato.id);
    fixture.componentRef.setInput('aba', aba);
    fixture.detectChanges();
    ctx.http.expectOne(`/api/contratos/${contrato.id}`).flush(contrato);
    ctx.http
      .expectOne((r) => r.url === '/api/linhas' && r.params.get('contrato') === contrato.id)
      .flush(linhas === 'erro' ? {} : linhas, linhas === 'erro' ? ERRO : undefined);
    await atualizar(fixture);
    return { ...ctx, fixture, tela: fixture.nativeElement as HTMLElement };
  }

  const dado = (tela: HTMLElement, rotulo: string) =>
    Array.from(tela.querySelectorAll('.dados > div'))
      .find((d) => d.querySelector('dt')!.textContent!.trim() === rotulo)
      ?.querySelector('dd')!
      .textContent!.replace(/\s+/g, ' ')
      .trim();

  it('CA-2: Resumo com cliente, contato, cobrança, reajuste com a contagem e exigências', async () => {
    const { tela, http } = await montar('diretor', CT_2024_007);
    expect(tela.querySelector('h1')!.textContent).toBe('CT-2024-007');
    expect(dado(tela, 'Contato')).toBe('Renata Duarte Analista de Facilities');
    expect(dado(tela, 'CNPJ')).toBe('23.456.789/0001-01');
    expect(dado(tela, 'Cobrança')).toBe('Fixo mensal por veículo');
    expect(dado(tela, 'Valor mensal por veículo')).toBe('R$ 58.500,00');
    expect(dado(tela, 'Glosa por atraso')).toBe('R$ 150,00');
    expect(dado(tela, 'Tolerância de atraso')).toBe('10 min');
    expect(dado(tela, 'Próximo reajuste')).toBe('IPCA em 01/03/2027 (em 143 dias)');
    expect(
      Array.from(tela.querySelectorAll('.exigencias li')).map((l) => l.textContent!.trim()),
    ).toEqual([
      'Veículos com até 8 anos',
      'Tipo: onibus',
      'Com ar-condicionado',
      'Cinto de segurança em todos os assentos',
    ]);
    expect(
      Array.from(tela.querySelectorAll('.abas .aba')).map((a) => a.textContent!.trim()),
    ).toEqual([
      'Resumo',
      'Turnos e dias',
      'Linhas e pontos',
      'Passageiros',
      'Medições',
      'Documentos',
      'Histórico',
    ]);
    http.verify();
  });

  it('CA-2: a aba Turnos e dias mostra A, B e C e "todos os dias"; abas sem dados ficam "Em breve"', async () => {
    const { tela, router, fixture, http } = await montar('diretor', CT_2024_007, 'turnos');
    expect(dado(tela, 'Turno A')).toBe('06:00–14:00');
    expect(dado(tela, 'Turno C')).toBe('22:00–06:00 termina no dia seguinte');
    expect(dado(tela, 'Dias de operação')).toBe('Todos os dias');

    (
      Array.from(tela.querySelectorAll('.abas .aba')).find((a) =>
        a.textContent!.includes('Linhas'),
      ) as HTMLElement
    ).click();
    expect(router.navigate).toHaveBeenCalledWith(['/clientes', 'ct7'], {
      queryParams: { aba: 'linhas' },
    });
    fixture.componentRef.setInput('aba', 'medicoes');
    await atualizar(fixture);
    expect(texto(tela)).toContain('Em breve.');
    http.verify();
  });

  it('CA-3 da 014b: a aba Linhas e pontos lista as linhas do contrato e abre a ficha', async () => {
    const linha: ResumoDaLinha = {
      id: 'l101',
      codigo: '101',
      nome: 'Eldorado – Pedra Alta',
      contratoId: 'ct7',
      contrato: 'CT-2024-007',
      cliente: 'Mineração Pedra Alta',
      turnos: ['A', 'B', 'C'],
      pontos: 4,
      kmPorViagem: 62,
      duracaoMin: 75,
    };
    const { tela, router, http } = await montar('trafego', CT_2024_007, 'linhas', [linha]);
    const item = tela.querySelector('.linhas-do-contrato li button') as HTMLElement;
    expect(texto(item).trim()).toBe('101Eldorado – Pedra Alta4 pontos · turnos A, B, C');
    expect(item.getAttribute('aria-label')).toBe('Abrir a linha 101');
    expect(texto(tela)).not.toContain('Em breve.');
    item.click();
    expect(router.navigate).toHaveBeenCalledWith(['/linhas', 'l101']);
    http.verify();
  });

  it('CA-3 da 014b: falha ao carregar as linhas não derruba a ficha; "Tentar de novo"', async () => {
    const { tela, http, fixture } = await montar('diretor', CT_2024_007, 'linhas', 'erro');
    expect(texto(tela)).toContain('Não foi possível carregar as linhas.');
    expect(tela.querySelector('h1')!.textContent).toBe('CT-2024-007');
    (
      Array.from(tela.querySelectorAll('button')).find((b) =>
        b.textContent!.includes('Tentar de novo'),
      ) as HTMLElement
    ).click();
    http.expectOne((r) => r.url === '/api/linhas').flush([]);
    await atualizar(fixture);
    expect(texto(tela)).toContain('Nenhuma linha neste contrato.');
    http.verify();
  });

  it('CA-3: para o tráfego, sem cobrança nem reajuste', async () => {
    const { tela, http } = await montar('trafego', {
      ...CT_2024_007,
      cobranca: null,
      reajuste: null,
    });
    expect(dado(tela, 'Cobrança')).toBeUndefined();
    expect(dado(tela, 'Próximo reajuste')).toBeUndefined();
    expect(texto(tela)).not.toContain('R$');
    expect(dado(tela, 'Tolerância de atraso')).toBe('10 min');
    http.verify();
  });

  it('contrato de outra empresa ou inexistente: "Contrato não encontrado."', async () => {
    const ctx = await configurar('diretor');
    const fixture = TestBed.createComponent(FichaDoContrato);
    fixture.componentRef.setInput('id', 'x');
    fixture.detectChanges();
    ctx.http.expectOne('/api/contratos/x').flush({}, { status: 404, statusText: 'Not Found' });
    await atualizar(fixture);
    expect(texto(fixture.nativeElement as HTMLElement)).toContain('Contrato não encontrado.');
    ctx.http.verify();
  });
});
