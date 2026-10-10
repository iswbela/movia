import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { EstadoDaListaDeOnibus } from './estado-da-lista';
import { FROTA_DE_TESTE } from './frota-de-teste';
import { ListaDeOnibus } from './lista-de-onibus';
import { Onibus } from './onibus';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T10:00:00-03:00');
  }
}

const OFICINA_DO_1009 = {
  os: 'os-0241',
  numero: 'OS-0241',
  status: 'em_diagnostico' as const,
  previsao: '2026-10-07T15:00:00Z',
};

/**
 * A frota com a manutenção da massa (024): 1009 e 1015 na oficina, o 1011 parado e também na
 * oficina (conta só como parado) e a próxima preventiva do 1003 (vencida), do 1005 (próxima) e
 * dos demais (em dia).
 */
const FROTA_COM_MANUTENCAO: Onibus[] = FROTA_DE_TESTE.map((o) => ({
  ...o,
  oficina: ['1009', '1011'].includes(o.prefixo)
    ? OFICINA_DO_1009
    : o.prefixo === '1015'
      ? { ...OFICINA_DO_1009, os: 'os-0238', numero: 'OS-0238', status: 'em_execucao' as const }
      : null,
  proximaPreventiva:
    o.prefixo === '1003'
      ? {
          item: 'Alinhamento e balanceamento',
          situacao: 'vencida' as const,
          medida: 'km' as const,
          faltamKm: -1200,
          faltamDias: null,
          progresso: 100,
        }
      : o.prefixo === '1005'
        ? {
            item: 'Troca de óleo do motor e filtros',
            situacao: 'proxima' as const,
            medida: 'km' as const,
            faltamKm: 420,
            faltamDias: null,
            progresso: 97,
          }
        : {
            item: 'Ar-condicionado',
            situacao: 'em_dia' as const,
            medida: 'dias' as const,
            faltamKm: null,
            faltamDias: 90,
            progresso: 50,
          },
}));

describe('Lista de ônibus com "Na oficina" e "Próxima preventiva" (polimento da 024)', () => {
  let fixture: ComponentFixture<ListaDeOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(frota: Onibus[] = FROTA_COM_MANUTENCAO) {
    await TestBed.configureTestingModule({
      imports: [ListaDeOnibus],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Relogio, useClass: RelogioDaDemo },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true },
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(ListaDeOnibus);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/onibus').flush(frota);
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const limpo = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const prefixos = () =>
    Array.from(tela.querySelectorAll('tbody td.prefixo')).map((td) => td.textContent!.trim());
  const contadorDaOficina = () => tela.querySelector<HTMLButtonElement>('.contador.oficina')!;
  const preventiva = (prefixo: string) => {
    const td = linha(prefixo).querySelector('td.preventiva')!;
    return Array.from(td.children)
      .map((c) => limpo(c))
      .join(' | ');
  };
  const linha = (prefixo: string) =>
    Array.from(tela.querySelectorAll<HTMLTableRowElement>('tbody tr')).find(
      (tr) => tr.querySelector('.prefixo')!.textContent!.trim() === prefixo,
    )!;
  const opcoesDaSituacao = (): OpcaoComContagem[] =>
    fixture.componentInstance['chips']().find((c) => c.chave === 'situacao')!.opcoes;

  afterEach(() => {
    TestBed.inject(EstadoDaListaDeOnibus).selecao.set({});
    TestBed.inject(EstadoDaListaDeOnibus).ordem.set({ coluna: 'prefixo', direcao: 'asc' });
    TestBed.inject(EstadoDaListaDeOnibus).pagina.set(0);
    http.verify();
  });

  it('contador "2 na oficina", chip "Na oficina" com a OS no 1009 e o 1011 só como parado', async () => {
    await montar();

    expect(limpo(contadorDaOficina())).toBe('2 na oficina');
    expect(contadorDaOficina().classList).toContain('com-oficina');
    expect(limpo(linha('1009').querySelector('.situacao.oficina'))).toBe('▲Na oficina');
    expect(limpo(linha('1009').querySelector('.nota.oficina'))).toBe('OS-0241');
    expect(linha('1011').querySelector('.situacao.oficina')).toBeNull();
    expect(limpo(linha('1011').querySelector('.situacao'))).toBe('■Parado (documento)');
    expect(opcoesDaSituacao().map((o) => `${o.rotulo} ${o.quantidade}`)).toEqual([
      'Na frota 18',
      'Parado (documento) 1',
      'Na oficina 2',
      'Desativados 0',
    ]);
  });

  it('clicar em "2 na oficina" filtra o 1009 e o 1015; clicar de novo tira o filtro', async () => {
    await montar();

    contadorDaOficina().click();
    await atualizar();
    expect(prefixos()).toEqual(['1009', '1015']);
    expect(contadorDaOficina().getAttribute('aria-pressed')).toBe('true');
    expect(limpo(tela)).toContain('Situação: Na oficina');

    contadorDaOficina().click();
    await atualizar();
    expect(prefixos().length).toBe(12);
  });

  it('coluna "Próxima preventiva" com o item e a situação; ordenar traz a vencida e a próxima primeiro', async () => {
    await montar();

    const cabecalhos = Array.from(tela.querySelectorAll('th')).map((th) => limpo(th));
    expect(cabecalhos).toContain('Próxima preventiva↕');
    expect(preventiva('1003')).toBe('Alinhamento e balanceamento | Vencida · vencida há 1.200 km');
    expect(linha('1003').querySelector('.nota.preventiva-vencida')).not.toBeNull();
    expect(preventiva('1005')).toBe('Troca de óleo do motor e filtros | Próxima · faltam 420 km');
    expect(preventiva('1001')).toBe('Ar-condicionado | Em dia · faltam 90 dias');

    TestBed.inject(EstadoDaListaDeOnibus).ordem.set({ coluna: 'preventiva', direcao: 'asc' });
    await atualizar();
    expect(prefixos().slice(0, 2)).toEqual(['1003', '1005']);
  });

  it('ônibus sem plano mostra "—" na próxima preventiva', async () => {
    await montar(FROTA_DE_TESTE);
    expect(limpo(linha('1001').querySelector('td.preventiva'))).toBe('—');
    expect(limpo(contadorDaOficina())).toBe('0 na oficina');
    expect(contadorDaOficina().classList).not.toContain('com-oficina');
  });
});
