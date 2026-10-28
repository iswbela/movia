import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { FichaDaLinha } from '../linhas/ficha-da-linha';
import { Linha } from '../linhas/linha';
import { SessaoService } from '../nucleo/sessao';
import { ContagemDaLinha, Passageiro } from './passageiro';
import { PassageirosDaLinha } from './passageiros-da-linha';
import { PassageirosDoContrato } from './passageiros-do-contrato';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

const PASSAGEIROS: Passageiro[] = [
  {
    id: 'p1',
    nome: 'Ana Lima',
    matricula: '10001',
    turno: 'A',
    pontoOrdem: 2,
    ponto: 'Av. João César',
  },
  {
    id: 'p2',
    nome: 'Débora Pinto',
    matricula: '28507',
    turno: 'A',
    pontoOrdem: 1,
    ponto: 'Praça do Eldorado',
  },
  {
    id: 'p3',
    nome: 'Sabrina Rezende',
    matricula: '33225',
    turno: 'B',
    pontoOrdem: 3,
    ponto: 'Trevo do Riacho',
  },
];

const CONTAGEM: ContagemDaLinha[] = [
  {
    linhaId: 'l101',
    codigo: '101',
    nome: 'Eldorado → Pedra Alta',
    turnos: [
      { turno: 'A', total: 35 },
      { turno: 'B', total: 34 },
      { turno: 'C', total: 34 },
    ],
    total: 103,
  },
  {
    linhaId: 'l102',
    codigo: '102',
    nome: 'Barreiro → Pedra Alta',
    turnos: [
      { turno: 'A', total: 40 },
      { turno: 'B', total: 40 },
      { turno: 'C', total: 33 },
    ],
    total: 113,
  },
];

function sessao(codigo: string) {
  return {
    usuario: { nome: 'Teste' },
    empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
    perfil: { codigo, rotulo: codigo, acessaGestao: true }, ...acessoDeTeste(codigo),
    empresas: [],
    contato: null,
  };
}

async function configurar(perfil = 'trafego') {
  await TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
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

const texto = (el: Element) => el.textContent!.replace(/\s+/g, ' ').trim();
const botao = (tela: HTMLElement, rotulo: string) =>
  Array.from(tela.querySelectorAll('button')).find((b) => texto(b).startsWith(rotulo))!;

describe('Passageiros da linha (demanda 022)', () => {
  async function montar() {
    const ctx = await configurar();
    const fixture = TestBed.createComponent(PassageirosDaLinha);
    fixture.componentRef.setInput('linha', 'l101');
    fixture.detectChanges();
    return { ...ctx, fixture, tela: fixture.nativeElement as HTMLElement };
  }

  const linhas = (tela: HTMLElement) =>
    Array.from(tela.querySelectorAll('tbody tr')).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map(texto),
    );

  it('CA-1: nome, matrícula, turno e ponto, com o filtro por turno e a contagem de cada um', async () => {
    const { tela, http, fixture } = await montar();
    http
      .expectOne((r) => r.url === '/api/passageiros' && r.params.get('linha') === 'l101')
      .flush(PASSAGEIROS);
    await atualizar(fixture);

    expect(linhas(tela)[0]).toEqual(['Ana Lima', '10001', 'A', '2 · Av. João César']);
    expect(texto(tela.querySelector('.contador')!)).toBe('3 passageiros');
    expect(Array.from(tela.querySelectorAll('.turno')).map(texto)).toEqual([
      'Todos 3',
      'A 2',
      'B 1',
    ]);
    expect(botao(tela, 'Todos').getAttribute('aria-pressed')).toBe('true');
    http.verify();
  });

  it('CA-2: o turno e a busca filtram a tabela e o contador juntos; "Limpar filtros"', async () => {
    const { tela, http, fixture } = await montar();
    http.expectOne((r) => r.url === '/api/passageiros').flush(PASSAGEIROS);
    await atualizar(fixture);

    botao(tela, 'A').click();
    await atualizar(fixture);
    expect(linhas(tela).map((l) => l[0])).toEqual(['Ana Lima', 'Débora Pinto']);
    expect(texto(tela.querySelector('.contador')!)).toBe('2 passageiros de 3');

    const busca = tela.querySelector<HTMLInputElement>('input[type="search"]')!;
    busca.value = 'debora';
    busca.dispatchEvent(new Event('input'));
    await atualizar(fixture);
    expect(linhas(tela).map((l) => l[0])).toEqual(['Débora Pinto']);

    busca.value = '33225';
    busca.dispatchEvent(new Event('input'));
    await atualizar(fixture);
    expect(texto(tela)).toContain('Nenhum passageiro com esse filtro.');
    botao(tela, 'Limpar filtros').click();
    await atualizar(fixture);
    expect(linhas(tela).length).toBe(3);
    http.verify();
  });

  it('estados: erro com "Tentar de novo" e vazio', async () => {
    const { tela, http, fixture } = await montar();
    http
      .expectOne((r) => r.url === '/api/passageiros')
      .flush({}, { status: 500, statusText: 'erro' });
    await atualizar(fixture);
    expect(texto(tela)).toContain('Não foi possível carregar os passageiros.');
    botao(tela, 'Tentar de novo').click();
    http.expectOne((r) => r.url === '/api/passageiros').flush([]);
    await atualizar(fixture);
    expect(texto(tela)).toContain('Nenhum passageiro nesta linha.');
    http.verify();
  });
});

describe('Passageiros do contrato (demanda 022)', () => {
  it('CA-3: total por linha e turno, total geral e link para a aba Passageiros da linha', async () => {
    const { http, router } = await configurar('diretor');
    const fixture = TestBed.createComponent(PassageirosDoContrato);
    fixture.componentRef.setInput('contrato', 'ct7');
    fixture.detectChanges();
    http
      .expectOne((r) => r.url === '/api/passageiros/contagem' && r.params.get('contrato') === 'ct7')
      .flush(CONTAGEM);
    await atualizar(fixture);
    const tela = fixture.nativeElement as HTMLElement;

    expect(Array.from(tela.querySelectorAll('thead th')).map(texto)).toEqual([
      'Linha',
      'Turno A',
      'Turno B',
      'Turno C',
      'Total',
    ]);
    expect(
      Array.from(tela.querySelectorAll('tbody tr')[0].querySelectorAll('td')).map(texto),
    ).toEqual(['101 · Eldorado → Pedra Alta', '35', '34', '34', '103']);
    expect(Array.from(tela.querySelectorAll('tfoot td')).map(texto)).toEqual([
      'Total',
      '75',
      '74',
      '67',
      '216',
    ]);
    expect(texto(tela.querySelector('.contador')!)).toBe('216 passageiros');

    (tela.querySelectorAll('tbody tr')[1] as HTMLElement).click();
    expect(router.navigate).toHaveBeenCalledWith(['/linhas', 'l102'], {
      queryParams: { aba: 'passageiros' },
    });
    http.verify();
  });
});

describe('Ficha da linha com a aba Passageiros (demanda 022)', () => {
  const LINHA: Linha = {
    id: 'l101',
    codigo: '101',
    nome: 'Eldorado → Pedra Alta',
    contratoId: 'ct7',
    contrato: 'CT-2024-007',
    cliente: 'Mineração Pedra Alta',
    kmPorViagem: 62,
    duracaoMin: 75,
    pontos: [],
    escalaPadrao: [],
  };

  it('a aba tem endereço próprio e só ela pede os passageiros', async () => {
    const { http, router } = await configurar();
    const fixture = TestBed.createComponent(FichaDaLinha);
    fixture.componentRef.setInput('id', 'l101');
    fixture.detectChanges();
    http.expectOne('/api/linhas/l101').flush(LINHA);
    await atualizar(fixture);
    // A ficha da 014d traz o histórico da linha no Resumo.
    http
      .expectOne((r) => r.url === '/api/linhas/l101/historico')
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    await atualizar(fixture);
    const tela = fixture.nativeElement as HTMLElement;

    expect(Array.from(tela.querySelectorAll('.abas .aba')).map(texto)).toEqual([
      'Resumo',
      'Passageiros',
    ]);
    http.expectNone((r) => r.url === '/api/passageiros');
    botao(tela, 'Passageiros').click();
    expect(router.navigate).toHaveBeenCalledWith(['/linhas', 'l101'], {
      queryParams: { aba: 'passageiros' },
    });

    fixture.componentRef.setInput('aba', 'passageiros');
    await atualizar(fixture);
    http.expectOne((r) => r.url === '/api/passageiros').flush(PASSAGEIROS);
    await atualizar(fixture);
    expect(tela.querySelectorAll('mv-passageiros-da-linha tbody tr').length).toBe(3);
    expect(texto(tela)).not.toContain('Pontos de embarque');
    http.verify();
  });
});
