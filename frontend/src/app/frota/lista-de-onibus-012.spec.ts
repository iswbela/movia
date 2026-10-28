import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDoOnibus } from './acoes-do-onibus';
import { FROTA_DE_TESTE } from './frota-de-teste';
import { ListaDeOnibus } from './lista-de-onibus';
import { Onibus } from './onibus';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

describe('Lista de ônibus com "Importar planilha" (demanda 012)', () => {
  let fixture: ComponentFixture<ListaDeOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(perfil: string, frota: Onibus[] = FROTA_DE_TESTE) {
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
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: perfil, rotulo: perfil, acessaGestao: true }, ...acessoDeTeste(perfil),
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(ListaDeOnibus);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/onibus').flush(frota);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const botoesDoCabecalho = () =>
    Array.from(tela.querySelectorAll('.cabecalho button')).map((b) => b.textContent!.trim());

  afterEach(() => http.verify());

  it('CA-1: a admin vê "Importar planilha" (secundário) à esquerda de "Novo ônibus"', async () => {
    await montar('administrador');
    expect(botoesDoCabecalho()).toEqual(['Importar planilha', 'Novo ônibus']);
    expect(tela.querySelector('.cabecalho button')!.classList).toContain('botao-importar');
  });

  for (const perfil of ['diretor', 'administrativo', 'trafego', 'manutencao']) {
    it(`CA-1: ${perfil} não vê o botão`, async () => {
      await montar(perfil);
      expect(botoesDoCabecalho()).not.toContain('Importar planilha');
    });
  }

  it('CA-2: sem ônibus, a admin vê "Importar planilha" e "Novo ônibus" no estado vazio; o diretor não vê nenhum', async () => {
    await montar('administrador', []);
    const vazio = tela.querySelector('.estado')!;
    expect(vazio.textContent).toContain('Nenhum ônibus cadastrado ainda.');
    expect(Array.from(vazio.querySelectorAll('button')).map((b) => b.textContent!.trim())).toEqual([
      'Importar planilha',
      'Novo ônibus',
    ]);

    TestBed.resetTestingModule();
    await montar('diretor', []);
    const doDiretor = tela.querySelector('.estado')!;
    expect(doDiretor.textContent).toContain('Nenhum ônibus cadastrado ainda.');
    expect(doDiretor.querySelectorAll('button').length).toBe(0);
  });

  it('CA-14: depois de importar, a lista recarrega e o aviso traz "Ver importação"', async () => {
    await montar('administrador');
    const acoes = TestBed.inject(AcoesDoOnibus);
    const espiao = vi.spyOn(acoes, 'importar').mockImplementation(async (aoImportar) => {
      aoImportar();
      return true;
    });

    (tela.querySelector('.botao-importar') as HTMLButtonElement).click();

    expect(espiao).toHaveBeenCalled();
    http.expectOne('/api/onibus').flush(FROTA_DE_TESTE);
  });

  it('CA-14: o aviso diz quantos entraram e quantas linhas ficaram de fora', async () => {
    await montar('administrador');
    const acoes = TestBed.inject(AcoesDoOnibus);
    const avisos = TestBed.inject(AvisosService);
    const recarregar = vi.fn();
    const dialogo = (acoes as unknown as { dialogo: { open: () => unknown } }).dialogo;
    vi.spyOn(dialogo, 'open').mockReturnValue({
      closed: of({
        importada: { id: 'i1', arquivo: 'frota-lessa-exemplo.xlsx', cadastrados: 3, jaCadastrados: 15, comErro: 4 },
      }),
    } as never);
    expect(await acoes.importar(recarregar)).toBe(true);

    expect(avisos.atual()!.texto).toBe(
      '3 ônibus cadastrados pela planilha frota-lessa-exemplo.xlsx. 4 linhas com erro ficaram de fora.',
    );
    expect(avisos.atual()!.acao!.rotulo).toBe('Ver importação');
    expect(recarregar).toHaveBeenCalled();
    avisos.fechar();
  });
});
