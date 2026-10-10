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

/** O 1003 também parado, com dois vencidos: a nota mostra o mais antigo e "e mais 1". */
const FROTA_COM_DOIS_PARADOS: Onibus[] = FROTA_DE_TESTE.map((o) =>
  o.prefixo === '1003'
    ? {
        ...o,
        situacaoDocumental: {
          indisponivel: true,
          vencidos: [
            { tipo: 'CRLV', validade: '2026-09-01' },
            { tipo: 'Seguro APP/RC', validade: '2026-09-20' },
          ],
          semData: [],
        },
      }
    : o,
);

/** CA-12: o 1011 desativado como "Sucata", ainda com a licença vencida. */
const FROTA_COM_1011_DESATIVADO: Onibus[] = FROTA_DE_TESTE.map((o) =>
  o.prefixo === '1011'
    ? {
        ...o,
        ativo: false,
        desativadoEm: '2026-10-06T13:00:00Z',
        motivoDesativacao: 'sucata' as const,
      }
    : o,
);

describe('Lista de ônibus com "Parado (documento)" (demanda 011a)', () => {
  let fixture: ComponentFixture<ListaDeOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(frota: Onibus[] = FROTA_DE_TESTE) {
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

  const texto = () => (tela.textContent ?? '').replace(/\s+/g, ' ');
  const prefixos = () =>
    Array.from(tela.querySelectorAll('tbody td.prefixo')).map((td) => td.textContent!.trim());
  const contadores = () =>
    Array.from(tela.querySelectorAll('.contadores .contador')).map((b) => b.textContent!.trim());
  const contadorDeParados = () => tela.querySelector<HTMLButtonElement>('.contador.parados')!;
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

  it('CA-11: contador vermelho, chip e nota do 1011; os demais "Na frota"', async () => {
    await montar();

    expect(contadores().slice(0, 2)).toEqual(['18 na frota', '1 parado por documento']);
    expect(contadorDeParados().classList).toContain('com-parado');
    expect(contadorDeParados().title).toBe('Documento vencido: não pode entrar na escala');

    const l1011 = linha('1011');
    expect(l1011.querySelector('.situacao.parado')!.textContent!.trim()).toBe(
      '■Parado (documento)',
    );
    expect(l1011.querySelector('.nota.parado')!.textContent!.trim()).toBe(
      'licença de fretamento venceu em 30/09',
    );
    expect(tela.querySelectorAll('tbody .situacao.parado').length).toBe(1);
    expect(linha('1009').querySelector('.situacao.frota')!.textContent!.trim()).toBe('●Na frota');
    expect(texto()).not.toMatch(/Pronto para rodar|Em viagem|Na oficina/);
  });

  it('CA-11: clicar no contador filtra só os parados, com contorno e chip; clicar de novo tira', async () => {
    await montar();

    contadorDeParados().click();
    await atualizar();
    expect(prefixos()).toEqual(['1011']);
    expect(contadorDeParados().classList).toContain('ativo');
    expect(contadorDeParados().getAttribute('aria-pressed')).toBe('true');
    expect(texto()).toContain('Situação: Parado (documento)');

    contadorDeParados().click();
    await atualizar();
    expect(prefixos().length).toBe(12);
    expect(contadorDeParados().classList).not.toContain('ativo');
  });

  it('CA-11: clicar em "na frota" também tira o filtro de parados', async () => {
    await montar();
    contadorDeParados().click();
    await atualizar();

    tela.querySelector<HTMLButtonElement>('.contador.todos')!.click();
    await atualizar();
    expect(TestBed.inject(EstadoDaListaDeOnibus).selecao()['situacao']).toEqual([]);
    expect(prefixos().length).toBe(12);
  });

  it('CA-11: o filtro Situação mostra "Na frota 18", "Parado (documento) 1" e "Desativados 0"', async () => {
    await montar();
    expect(opcoesDaSituacao().map((o) => `${o.rotulo} ${o.quantidade}`)).toEqual([
      'Na frota 18',
      'Parado (documento) 1',
      'Na oficina 0',
      'Desativados 0',
    ]);
  });

  it('RN-12: "Na frota" inclui os parados; "Parado (documento)" sozinho mostra só eles', async () => {
    await montar();
    const estado = TestBed.inject(EstadoDaListaDeOnibus);

    estado.selecao.set({ situacao: ['frota'] });
    await atualizar();
    expect(texto()).toContain('18 ônibus');
    expect(contadores()[0]).toBe('18 na frota');

    estado.selecao.set({ situacao: ['parado'] });
    await atualizar();
    expect(prefixos()).toEqual(['1011']);
    // O contador "N na frota" não muda de sentido: o parado continua na frota.
    expect(contadores()[0]).toBe('1 na frota');
  });

  it('CA-11: ordenar por Situação crescente traz o parado primeiro', async () => {
    await montar();
    TestBed.inject(EstadoDaListaDeOnibus).ordem.set({ coluna: 'situacao', direcao: 'asc' });
    await atualizar();
    expect(prefixos()[0]).toBe('1011');
  });

  it('RN-12: ordem parado → na frota → desativado', async () => {
    await montar(
      FROTA_COM_1011_DESATIVADO.map((o) => (o.prefixo === '1003' ? FROTA_COM_DOIS_PARADOS[2] : o)),
    );
    const estado = TestBed.inject(EstadoDaListaDeOnibus);
    estado.selecao.set({ situacao: ['frota', 'desativado'] });
    estado.ordem.set({ coluna: 'situacao', direcao: 'asc' });
    await atualizar();
    expect(prefixos()[0]).toBe('1003');
    estado.pagina.set(1);
    await atualizar();
    expect(prefixos().at(-1)).toBe('1011');
  });

  it('RN-12: com dois vencidos, a nota mostra o mais antigo e "e mais 1"', async () => {
    await montar(FROTA_COM_DOIS_PARADOS);
    expect(contadores()[1]).toBe('2 parados por documento');
    expect(linha('1003').querySelector('.nota.parado')!.textContent!.trim()).toBe(
      'CRLV venceu em 01/09 e mais 1',
    );
  });

  it('CA-12: desativado com documento vencido fica "Desativado" e zera o contador', async () => {
    await montar(FROTA_COM_1011_DESATIVADO);
    expect(contadores().slice(0, 2)).toEqual(['17 na frota', '0 parados por documento']);
    expect(contadorDeParados().classList).not.toContain('com-parado');

    TestBed.inject(EstadoDaListaDeOnibus).selecao.set({ situacao: ['desativado'] });
    await atualizar();
    expect(prefixos()).toEqual(['1011']);
    expect(linha('1011').querySelector('.situacao')!.textContent!.trim()).toBe('–Desativado');
  });

  it('RN-12: o contador conta depois da busca', async () => {
    await montar();
    const busca = tela.querySelector<HTMLInputElement>('input[type="search"], .busca input')!;
    busca.value = '1011';
    busca.dispatchEvent(new Event('input'));
    await atualizar();
    expect(contadores()[1]).toBe('1 parado por documento');
    busca.value = '1009';
    busca.dispatchEvent(new Event('input'));
    await atualizar();
    expect(contadores()[1]).toBe('0 parados por documento');
  });
});
