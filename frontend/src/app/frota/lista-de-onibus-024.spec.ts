import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { EstadoDaListaDeOnibus } from './estado-da-lista';
import { FROTA_DE_TESTE } from './frota-de-teste';
import { FROTA_DO_DIA } from './frota-do-dia-de-teste';
import { ListaDeOnibus } from './lista-de-onibus';
import { Onibus } from './onibus';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T10:00:00-03:00');
  }
}

/**
 * A frota com a manutenção da massa (024), como a API devolve em 06/10/2026 (037a): 1009 e 1015 na
 * oficina, o 1011 parado e a próxima preventiva do 1003 (vencida), do 1015 (vencida), do 1005
 * (próxima) e dos demais (em dia).
 */
const FROTA_COM_MANUTENCAO: Onibus[] = FROTA_DO_DIA;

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
      perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true }, ...acessoDeTeste('diretor'),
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

  it('contador "2 na oficina", chip "◔ Na oficina" com a OS e o "desde" (037a), e o 1011 só como parado', async () => {
    await montar();

    expect(limpo(contadorDaOficina())).toBe('2 na oficina');
    expect(contadorDaOficina().classList).not.toContain('zerado');
    expect(limpo(linha('1009').querySelector('.situacao.oficina'))).toBe('◔Na oficina');
    expect(limpo(linha('1009').querySelector('.nota'))).toBe('OS-0241 · desde 05:40');
    expect(linha('1011').querySelector('.situacao.oficina')).toBeNull();
    expect(limpo(linha('1011').querySelector('.situacao'))).toBe('■Parado (documento)');
    expect(opcoesDaSituacao().map((o) => `${o.rotulo} ${o.quantidade}`)).toEqual([
      'Pronto para rodar 11',
      'Em viagem 4',
      'Na oficina 2',
      'Parado (documento) 1',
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
    // 037a, RN-14: sem o "Próxima ·" na frente; a cor diz a situação.
    expect(preventiva('1003')).toBe('Alinhamento e balanceamento | vencida há 1.200 km');
    expect(linha('1003').querySelector('td.preventiva .valor.vencido')).not.toBeNull();
    expect(preventiva('1005')).toBe('Troca de óleo do motor e filtros | faltam 420 km');
    expect(linha('1005').querySelector('td.preventiva .valor.alerta')).not.toBeNull();
    expect(preventiva('1002')).toBe('Revisão do ar-condicionado | faltam 58 dias');
    expect(linha('1002').querySelector('td.preventiva .valor.normal')).not.toBeNull();
    expect(limpo(tela)).not.toContain('Próxima ·');

    TestBed.inject(EstadoDaListaDeOnibus).ordem.set({ coluna: 'preventiva', direcao: 'asc' });
    await atualizar();
    expect(prefixos().slice(0, 3)).toEqual(['1003', '1015', '1005']);
  });

  it('ônibus sem plano mostra "—" na próxima preventiva', async () => {
    await montar(FROTA_DE_TESTE);
    expect(limpo(linha('1001').querySelector('td.preventiva'))).toBe('—');
    expect(limpo(contadorDaOficina())).toBe('0 na oficina');
    expect(contadorDaOficina().classList).toContain('zerado');
  });
});
