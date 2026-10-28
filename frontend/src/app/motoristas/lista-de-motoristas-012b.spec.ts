import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDoMotorista } from './acoes-do-motorista';
import { ListaDeMotoristas } from './lista-de-motoristas';
import { MotoristaDaLista, linhasDaEntrada } from './motorista';
import { CARGOS_DE_TESTE, MOTORISTAS_DE_TESTE } from './motoristas-de-teste';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

describe('Lista de motoristas com "Importar planilha" (demanda 012b)', () => {
  let fixture: ComponentFixture<ListaDeMotoristas>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(perfil: string, motoristas: MotoristaDaLista[] = MOTORISTAS_DE_TESTE) {
    await TestBed.configureTestingModule({
      imports: [ListaDeMotoristas],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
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
    fixture = TestBed.createComponent(ListaDeMotoristas);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/motoristas').flush(motoristas);
    http.expectOne('/api/motoristas/cargos').flush(CARGOS_DE_TESTE);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const botoesDoCabecalho = () =>
    Array.from(tela.querySelectorAll('.cabecalho button')).map((b) => b.textContent!.trim());

  afterEach(() => http.verify());

  it('CA-1: a admin vê "Importar planilha" (secundário) à esquerda de "Novo motorista"', async () => {
    await montar('administrador');
    // 051a: "Cargos" (contorno) vem antes, e o botão principal virou "Novo operador".
    expect(botoesDoCabecalho()).toEqual(['Cargos', 'Importar planilha', 'Novo operador']);
    expect(tela.querySelectorAll('.cabecalho button')[1].classList).toContain('botao-importar');
  });

  for (const perfil of ['diretor', 'administrativo', 'trafego']) {
    it(`CA-1: ${perfil} vê a lista, mas não o botão`, async () => {
      await montar(perfil);
      expect(botoesDoCabecalho()).not.toContain('Importar planilha');
      expect(tela.querySelectorAll('tbody tr').length).toBeGreaterThan(0);
    });
  }

  it('RN-2: sem motoristas, a admin vê "Importar planilha" e "Novo motorista" no estado vazio; o diretor não vê nenhum', async () => {
    await montar('administrador', []);
    const vazio = tela.querySelector('.estado')!;
    expect(vazio.textContent).toContain('Nenhum operador cadastrado ainda.');
    expect(Array.from(vazio.querySelectorAll('button')).map((b) => b.textContent!.trim())).toEqual([
      'Importar planilha',
      'Novo operador',
    ]);

    TestBed.resetTestingModule();
    await montar('diretor', []);
    expect(tela.querySelector('.estado')!.querySelectorAll('button').length).toBe(0);
  });

  it('CA-7: depois de importar, a lista recarrega', async () => {
    await montar('administrador');
    const espiao = vi
      .spyOn(TestBed.inject(AcoesDoMotorista), 'importar')
      .mockImplementation(async (aoImportar) => {
        aoImportar();
        return true;
      });

    (tela.querySelector('.botao-importar') as HTMLButtonElement).click();

    expect(espiao).toHaveBeenCalled();
    http.expectOne('/api/motoristas').flush(MOTORISTAS_DE_TESTE);
    http.expectOne('/api/motoristas/cargos').flush(CARGOS_DE_TESTE);
  });

  it('CA-7: o aviso diz quantos foram cadastrados e quantas linhas ficaram de fora', async () => {
    await montar('administrador');
    const acoes = TestBed.inject(AcoesDoMotorista);
    const avisos = TestBed.inject(AvisosService);
    const recarregar = vi.fn();
    const dialogo = (acoes as unknown as { dialogo: { open: () => unknown } }).dialogo;
    const abrir = vi.spyOn(dialogo, 'open').mockReturnValue({
      closed: of({
        importada: {
          id: 'i1',
          arquivo: 'motoristas-lessa-exemplo.xlsx',
          cadastrados: 2,
          jaCadastrados: 3,
          comErro: 2,
        },
      }),
    } as never);

    expect(await acoes.importar(recarregar)).toBe(true);

    expect((abrir.mock.calls[0] as unknown[])[1]).toMatchObject({ data: { oQue: 'motoristas' } });
    expect(avisos.atual()!.texto).toBe(
      '2 motoristas cadastrados pela planilha motoristas-lessa-exemplo.xlsx. 2 linhas com erro ficaram de fora.',
    );
    expect(avisos.atual()!.acao!.rotulo).toBe('Ver importação');
    expect(recarregar).toHaveBeenCalled();
    avisos.fechar();
  });

  it('CA-8: a entrada de criação diz de qual planilha veio', () => {
    const entrada = {
      ocorridoEm: '2026-10-06T09:40:00Z',
      autorNome: 'Marcela Bastos',
      operacao: 'criacao',
      alteracoes: [],
      motivo: null,
      detalhe: { planilha: 'motoristas-lessa-exemplo.xlsx' },
    };
    expect(linhasDaEntrada(entrada as never)).toEqual([
      'Fez o cadastro pela importação da planilha motoristas-lessa-exemplo.xlsx',
    ]);
    expect(linhasDaEntrada({ ...entrada, detalhe: null } as never)).toEqual(['Fez o cadastro']);
  });
});
