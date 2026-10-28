import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';
import { FichaDaLinha } from './ficha-da-linha';
import { Linha, ResumoDaLinha, textoDaDuracao, textoDoKm } from './linha';
import { ListaDeLinhas } from './lista-de-linhas';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

const LISTA: ResumoDaLinha[] = [
  {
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
  },
  {
    id: 'l301',
    codigo: '301',
    nome: 'Betim Centro – Ferrovale',
    contratoId: 'ct11',
    contrato: 'CT-2023-011',
    cliente: 'Metalúrgica Ferrovale',
    turnos: ['1º', '2º'],
    pontos: 5,
    kmPorViagem: 18.5,
    duracaoMin: null,
  },
];

const LINHA_101: Linha = {
  id: 'l101',
  codigo: '101',
  nome: 'Eldorado – Pedra Alta',
  contratoId: 'ct7',
  contrato: 'CT-2024-007',
  cliente: 'Mineração Pedra Alta',
  kmPorViagem: 62,
  duracaoMin: 75,
  pontos: [
    {
      ordem: 1,
      nome: 'Praça do Eldorado',
      minutosAntesDaChegada: 75,
      latitude: null,
      longitude: null,
    },
    {
      ordem: 2,
      nome: 'Av. João César',
      minutosAntesDaChegada: 60,
      latitude: null,
      longitude: null,
    },
    {
      ordem: 3,
      nome: 'Portaria da mina',
      minutosAntesDaChegada: 0,
      latitude: null,
      longitude: null,
    },
  ],
  escalaPadrao: [
    {
      turnoId: 'ta',
      turno: 'A',
      inicio: '06:00',
      fim: '14:00',
      veiculoId: 'v1001',
      veiculo: '1001',
      motoristaId: 'm1',
      motorista: 'Carlos Pereira',
      horarios: [
        {
          sentido: 'ida',
          saida: '04:35',
          chegada: '05:50',
          chegaNoDiaSeguinte: false,
          dias: [1, 2, 3, 4, 5, 6, 7],
        },
      ],
    },
    {
      turnoId: 'tc',
      turno: 'C',
      inicio: '22:00',
      fim: '06:00',
      veiculoId: null,
      veiculo: null,
      motoristaId: null,
      motorista: null,
    },
  ],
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

describe('Textos das linhas (demanda 014b)', () => {
  it('km com vírgula decimal e duração em minutos; sem valor, travessão', () => {
    expect(textoDoKm(18.5)).toBe('18,5 km');
    expect(textoDoKm(62)).toBe('62 km');
    expect(textoDoKm(null)).toBe('—');
    expect(textoDaDuracao(75)).toBe('75 min');
    expect(textoDaDuracao(null)).toBe('—');
  });
});

describe('Lista de linhas (demanda 014b)', () => {
  it('CA-1: uma linha por linha com contrato, turnos, pontos, km e duração; busca e abrir', async () => {
    const { http, router } = await configurar('trafego');
    const fixture = TestBed.createComponent(ListaDeLinhas);
    const tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/linhas').flush(LISTA);
    await atualizar(fixture);

    expect(texto(tela.querySelector('.total')!)).toBe('2 linhas');
    expect(
      Array.from(tela.querySelectorAll('tbody tr')[0].querySelectorAll('td')).map(texto),
    ).toEqual([
      '101Eldorado – Pedra Alta',
      'CT-2024-007Mineração Pedra Alta',
      'A, B, C',
      '4',
      '62 km',
      '75 min',
      // 014d, RN-17: a coluna Situação (sem o campo na resposta, "Ativa").
      'Ativa',
    ]);
    expect(texto(tela.querySelector('.abas .aba.atual')!)).toBe('Linhas');

    const busca = tela.querySelector<HTMLInputElement>('input[type="search"]')!;
    busca.value = 'ferrovale';
    busca.dispatchEvent(new Event('input'));
    await atualizar(fixture);
    expect(texto(tela.querySelector('.total')!)).toBe('1 linha de 2');

    (tela.querySelector('tbody tr') as HTMLElement).click();
    expect(router.navigate).toHaveBeenCalledWith(['/linhas', 'l301']);
    http.verify();
  });

  it('estados: erro com "Tentar de novo" e vazio', async () => {
    const { http } = await configurar('administrativo');
    const fixture = TestBed.createComponent(ListaDeLinhas);
    const tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/linhas').flush({}, { status: 500, statusText: 'erro' });
    await atualizar(fixture);
    expect(texto(tela)).toContain('Não foi possível carregar as linhas.');
    (
      Array.from(tela.querySelectorAll('button')).find((b) =>
        b.textContent!.includes('Tentar de novo'),
      ) as HTMLElement
    ).click();
    http.expectOne('/api/linhas').flush([]);
    await atualizar(fixture);
    expect(texto(tela)).toContain('Nenhuma linha cadastrada ainda.');
    http.verify();
  });

  it('CA-4: a manutenção vê "sem permissão" e a lista não é pedida', async () => {
    const { http } = await configurar('manutencao');
    const fixture = TestBed.createComponent(ListaDeLinhas);
    await atualizar(fixture);
    expect((fixture.nativeElement as HTMLElement).querySelector('mv-sem-permissao')).not.toBeNull();
    http.expectNone('/api/linhas');
    http.verify();
  });
});

describe('Ficha da linha (demanda 014b)', () => {
  async function montar(perfil: string, id = 'l101') {
    const ctx = await configurar(perfil);
    const fixture = TestBed.createComponent(FichaDaLinha);
    fixture.componentRef.setInput('id', id);
    fixture.detectChanges();
    return { ...ctx, fixture, tela: fixture.nativeElement as HTMLElement };
  }

  // 014d: o administrativo só vê (sem os botões de edição); a ficha também pede o histórico.
  it('CA-2: pontos na ordem com a antecedência e a escala padrão de cada turno', async () => {
    const { tela, http, fixture, router } = await montar('administrativo');
    http.expectOne('/api/linhas/l101').flush(LINHA_101);
    await atualizar(fixture);
    http
      .expectOne((r) => r.url === '/api/linhas/l101/historico')
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    await atualizar(fixture);

    expect(texto(tela.querySelector('h1')!)).toBe('Linha 101');
    expect(Array.from(tela.querySelectorAll('.pontos li')).map(texto)).toEqual([
      '1Praça do Eldorado75 min antes da chegada',
      '2Av. João César60 min antes da chegada',
      '3Portaria da minaChegada',
    ]);
    expect(Array.from(tela.querySelectorAll('.escala > div')).map(texto)).toEqual([
      'Turno A · 06:00–14:00 Ônibus 1001 Carlos PereiraIda 04:35 → 05:50 · todos os dias',
      'Turno C · 22:00–06:00 Sem horários: não gera viagens Sem ônibus definido Sem motorista definido',
    ]);

    (
      Array.from(tela.querySelectorAll('.dados button')).find(
        (b) => texto(b) === 'CT-2024-007',
      ) as HTMLElement
    ).click();
    expect(router.navigate).toHaveBeenCalledWith(['/clientes', 'ct7'], {
      queryParams: { aba: 'linhas' },
    });
    http.verify();
  });

  it('025, CA-3: "Ver no mapa" abre o Mapa filtrado pela linha', async () => {
    const { tela, http, fixture } = await montar('diretor');
    http.expectOne('/api/linhas/l101').flush(LINHA_101);
    await atualizar(fixture);

    const link = tela.querySelector<HTMLAnchorElement>('a.ver-no-mapa')!;
    expect(texto(link)).toBe('Ver no mapa');
    expect(link.getAttribute('href')).toBe('/mapa?linha=101');
  });

  it('linha de outra empresa ou inexistente: "Linha não encontrada."', async () => {
    const { tela, http, fixture } = await montar('trafego', 'x');
    http.expectOne('/api/linhas/x').flush({}, { status: 404, statusText: 'Not Found' });
    await atualizar(fixture);
    expect(texto(tela)).toContain('Linha não encontrada.');
    http.verify();
  });

  it('CA-4: a manutenção vê "sem permissão" e a linha não é pedida', async () => {
    const { tela, http, fixture } = await montar('manutencao');
    await atualizar(fixture);
    expect(tela.querySelector('mv-sem-permissao')).not.toBeNull();
    http.expectNone('/api/linhas/l101');
    http.verify();
  });
});
