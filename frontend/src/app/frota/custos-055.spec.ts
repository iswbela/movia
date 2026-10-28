import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { ManutencaoDoOnibus, OrdemDeServico } from '../manutencao/manutencao';
import { AbaCustosDoOnibus } from './aba-custos-do-onibus';
import { graficosDosCustos, rotuloDoMes } from './graficos-dos-custos';

/** O relógio dos testes (055): 15/10/2026, São Paulo. */
const AGORA = new Date('2026-10-15T10:00:00-03:00');

class RelogioFixo extends Relogio {
  override agora(): Date {
    return AGORA;
  }
}

let sequencia = 0;

/** Uma OS concluída (ou aberta) do ônibus de teste. */
function os(
  conclusao: string | null,
  pecas: number | null,
  maoDeObra: number | null,
  tipo: 'corretiva' | 'preventiva' = 'corretiva',
  oficinaTipo: 'propria' | 'terceirizada' = 'propria',
  status = 'concluida',
): OrdemDeServico {
  sequencia++;
  return {
    id: `os-${sequencia}`,
    numero: `OS-0${200 + sequencia}`,
    tipo,
    descricao: `Conserto ${sequencia}`,
    status,
    conclusao,
    custoPecas: pecas,
    custoMaoObra: maoDeObra,
    oficinaTipo,
    oficinaNome: null,
  } as unknown as OrdemDeServico;
}

/** O CA-1: jul (4.600 + 150, corretiva própria), set (950 + 600, corretiva terceirizada), out (680 + 120, preventiva própria). */
function manutencaoDoCa1(): ManutencaoDoOnibus {
  return {
    os: [
      os('2026-07-20T15:00:00Z', 4600, 150, 'corretiva', 'propria'),
      os('2026-09-10T15:00:00Z', 950, 600, 'corretiva', 'terceirizada'),
      os('2026-10-05T15:00:00Z', 680, 120, 'preventiva', 'propria'),
    ],
    plano: [],
  };
}

describe('055: gráficos dos custos (funções)', () => {
  it('CA-1/RN-2 e RN-3: 12 barras de nov/2025 a out/2026, out parcial, e o detalhe de set/2026', () => {
    const g = graficosDosCustos(manutencaoDoCa1(), AGORA);
    expect(g.meses.map((m) => m.rotulo)).toEqual([
      'nov/2025',
      'dez/2025',
      'jan/2026',
      'fev/2026',
      'mar/2026',
      'abr/2026',
      'mai/2026',
      'jun/2026',
      'jul/2026',
      'ago/2026',
      'set/2026',
      'out/2026',
    ]);
    expect(g.meses.filter((m) => m.parcial).map((m) => m.rotulo)).toEqual(['out/2026']);
    expect(g.meses.find((m) => m.rotulo === 'set/2026')!.detalhe).toBe(
      'set/2026 · R$ 1.550,00 · peças R$ 950,00 · mão de obra R$ 600,00 · 1 conserto',
    );
    expect(g.meses.find((m) => m.rotulo === 'jan/2026')!.detalhe).toBe(
      'jan/2026 · R$ 0,00 · peças R$ 0,00 · mão de obra R$ 0,00 · 0 consertos',
    );
    expect(g.meses.find((m) => m.rotulo === 'jul/2026')!.altura).toBe(100);
  });

  it('CA-2/RN-2: total dos 12 meses R$ 7.100,00 e média por mês fechado R$ 572,73', () => {
    const g = graficosDosCustos(manutencaoDoCa1(), AGORA);
    expect(g.total).toBe('R$ 7.100,00');
    expect(g.media).toBe('R$ 572,73');
  });

  it('CA-3/RN-4: corretiva e preventiva; própria e terceirizada, com uma casa e soma 100,0%', () => {
    const g = graficosDosCustos(manutencaoDoCa1(), AGORA);
    expect(g.porTipo.map((f) => [f.rotulo, f.texto, f.porcentagem])).toEqual([
      ['Corretiva', 'R$ 6.300,00', '88,7%'],
      ['Preventiva', 'R$ 800,00', '11,3%'],
    ]);
    expect(g.porOficina.map((f) => [f.rotulo, f.texto, f.porcentagem])).toEqual([
      ['Própria', 'R$ 5.550,00', '78,2%'],
      ['Terceirizada', 'R$ 1.550,00', '21,8%'],
    ]);
    expect(g.porTipo.reduce((t, f) => t + f.largura, 0)).toBeCloseTo(100, 5);
  });

  it('CA-4/RN-1: a OS aberta com custo e a concluída em out/2025 ficam fora', () => {
    const m = manutencaoDoCa1();
    m.os.push(os(null, 5000, 500, 'corretiva', 'propria', 'em_execucao'));
    m.os.push(os('2025-10-20T15:00:00Z', 9000, 0));
    const g = graficosDosCustos(m, AGORA);
    expect(g.total).toBe('R$ 7.100,00');
    expect(g.caros).toHaveLength(3);
  });

  it('CA-5/RN-1: a OS concluída sem custo conta zero e é citada', () => {
    const m = manutencaoDoCa1();
    m.os.push(os('2026-08-12T15:00:00Z', null, null));
    const g = graficosDosCustos(m, AGORA);
    expect(g.meses.find((x) => x.rotulo === 'ago/2026')!.detalhe).toContain('R$ 0,00');
    expect(g.semCusto).toBe('1 conserto sem custo informado');
  });

  it('CA-6/RN-5: os consertos mais caros, do mais caro ao mais barato', () => {
    const g = graficosDosCustos(manutencaoDoCa1(), AGORA);
    expect(g.caros.map((c) => [c.valor, c.conclusao])).toEqual([
      ['R$ 4.750,00', '20/07/2026'],
      ['R$ 1.550,00', '10/09/2026'],
      ['R$ 800,00', '05/10/2026'],
    ]);
  });

  it('CA-7/RN-8: sem gasto nos 12 meses, vazio', () => {
    const g = graficosDosCustos({ os: [], plano: [] }, AGORA);
    expect(g.vazio).toBe(true);
    expect(g.total).toBe('R$ 0,00');
  });

  it('CA-9/RN-7: os resumos em texto para leitor de tela', () => {
    const g = graficosDosCustos(manutencaoDoCa1(), AGORA);
    expect(g.resumoDoMes).toBe('Maior gasto em jul/2026, R$ 4.750,00. Total dos 12 meses: R$ 7.100,00.');
    expect(g.resumoDaDivisao).toContain('Corretiva R$ 6.300,00 (88,7%)');
    expect(rotuloDoMes('2026-09')).toBe('set/2026');
  });
});

@Component({
  imports: [AbaCustosDoOnibus],
  template: `<mv-aba-custos-do-onibus [estado]="estado()" [manutencao]="manutencao()" onibus="o1003" />`,
})
class Anfitriao {
  readonly estado = signal<'carregando' | 'pronto' | 'erro'>('pronto');
  readonly manutencao = signal<ManutencaoDoOnibus | null>(manutencaoDoCa1());
}

describe('055: aba Custos com os gráficos', () => {
  let fixture: ComponentFixture<Anfitriao>;
  let tela: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Anfitriao],
      providers: [provideRouter([]), { provide: Relogio, useClass: RelogioFixo }],
    }).compileComponents();
    fixture = TestBed.createComponent(Anfitriao);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

  it('CA-1/RN-3: 12 colunas; focar a de set/2026 mostra o detalhe; os quadros de antes continuam', () => {
    const colunas = Array.from(tela.querySelectorAll<HTMLElement>('.barras .coluna'));
    expect(colunas).toHaveLength(12);
    expect(colunas[11].classList).toContain('parcial');
    colunas[10].dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(limpo(tela.querySelector('.dica'))).toBe(
      'set/2026 · R$ 1.550,00 · peças R$ 950,00 · mão de obra R$ 600,00 · 1 conserto',
    );
    expect(colunas[10].getAttribute('aria-label')).toContain('set/2026 · R$ 1.550,00');
    expect(tela.textContent).toContain('Oficina no mês');
    expect(tela.textContent).toContain('Oficina no ano');
  });

  it('CA-6/RN-5 e CA-9/RN-7: a lista abre a OS sobre a ficha; cada gráfico tem título e resumo em texto', () => {
    const links = Array.from(tela.querySelectorAll<HTMLAnchorElement>('.caros a'));
    expect(links).toHaveLength(3);
    expect(links[0].getAttribute('href')).toMatch(/^\/onibus\/o1003\/os\/os-\d+$/);
    expect(limpo(links[0].querySelector('.valor'))).toBe('R$ 4.750,00');
    const graficos = Array.from(tela.querySelectorAll('.grafico'));
    expect(graficos.map((g) => limpo(g.querySelector('h3')))).toEqual(['Gasto por mês', 'Para onde foi']);
    expect(graficos.every((g) => limpo(g.querySelector('.mv-somente-leitor')).length > 0)).toBe(true);
    expect(limpo(tela.querySelector('.resumo-dos-12-meses'))).toContain('R$ 7.100,00');
    expect(limpo(tela.querySelector('.resumo-dos-12-meses'))).toContain('R$ 572,73');
  });

  it('CA-7/RN-8: sem gasto, a frase no lugar dos gráficos e os quadros com R$ 0,00', () => {
    fixture.componentInstance.manutencao.set({ os: [], plano: [] });
    fixture.detectChanges();
    expect(limpo(tela.querySelector('.vazio'))).toBe('Nenhum conserto com custo nos últimos 12 meses.');
    expect(tela.querySelector('.graficos')).toBeNull();
    expect(Array.from(tela.querySelectorAll('.quadro .valor')).map((v) => limpo(v))).toEqual([
      'R$ 0,00',
      'R$ 0,00',
    ]);
  });

  it('CA-8/RN-8: carregando, o esqueleto dos quadros e do gráfico; com erro, "Tentar de novo"', () => {
    fixture.componentInstance.estado.set('carregando');
    fixture.detectChanges();
    expect(tela.querySelector('.esqueleto .grafico-esqueleto')).not.toBeNull();
    fixture.componentInstance.estado.set('erro');
    fixture.detectChanges();
    expect(limpo(tela.querySelector('.erro button'))).toBe('Tentar de novo');
  });
});
