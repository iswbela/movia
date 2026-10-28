import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDoOnibus } from './acoes-do-onibus';
import { EstadoDaListaDeOnibus } from './estado-da-lista';
import { FROTA_DE_TESTE } from './frota-de-teste';
import { FROTA_DO_DIA } from './frota-do-dia-de-teste';
import { ListaDeOnibus } from './lista-de-onibus';
import { Onibus } from './onibus';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-07T14:32:00-03:00');
  }
}

/** A frota do seed com o 1008 desativado como "vendido" em 07/10/2026 (a API devolve a situação, 037a). */
const FROTA_COM_1008_DESATIVADO: Onibus[] = FROTA_DO_DIA.map((o) =>
  o.prefixo === '1008'
    ? {
        ...o,
        ativo: false,
        situacao: 'desativado' as const,
        desativadoEm: '2026-10-07T17:32:00Z',
        motivoDesativacao: 'vendido' as const,
      }
    : o,
);

const VALOR_DA_SITUACAO: Record<string, string> = {
  'Pronto para rodar': 'pronto',
  'Em viagem': 'viagem',
  'Na oficina': 'oficina',
  'Parado (documento)': 'parado',
  Desativados: 'desativado',
};

describe('Lista de ônibus com situação e ações (demanda 006)', () => {
  let fixture: ComponentFixture<ListaDeOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let router: Router;

  async function montar(perfil: string, frota: Onibus[] = FROTA_COM_1008_DESATIVADO) {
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
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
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
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const prefixos = () => Array.from(tela.querySelectorAll('tbody td.prefixo')).map((td) => td.textContent!.trim());
  const contadores = () => Array.from(tela.querySelectorAll('.contadores .contador')).map((b) => b.textContent!.trim());
  const linha = (prefixo: string) =>
    Array.from(tela.querySelectorAll<HTMLTableRowElement>('tbody tr')).find(
      (tr) => tr.querySelector('.prefixo')!.textContent!.trim() === prefixo,
    )!;
  const itensDoMenu = () => Array.from(document.querySelectorAll('.cdk-overlay-container [cdkmenuitem], .cdk-overlay-container .menu button')).map((b) => b.textContent!.trim());

  async function marcarSituacao(...rotulos: string[]) {
    TestBed.inject(EstadoDaListaDeOnibus).selecao.set({
      situacao: rotulos.map((r) => VALOR_DA_SITUACAO[r]),
    });
    await atualizar();
  }

  afterEach(() => {
    TestBed.inject(EstadoDaListaDeOnibus).selecao.set({});
    TestBed.inject(EstadoDaListaDeOnibus).pagina.set(0);
    http.verify();
  });

  it('CA-1: sem filtro, o desativado some; com "Desativados", aparece esmaecido com a nota', async () => {
    await montar('diretor');
    expect(prefixos()).not.toContain('1008');
    // 037a: os cinco contadores da situação do dia; o chip "Na frota" deixou de existir.
    expect(contadores()).toEqual([
      '17 ônibus',
      '14 prontos para rodar',
      '4 em viagem agora',
      '2 na oficina',
      '1 parado por documento',
    ]);
    expect(linha('1004').textContent).toContain('Pronto para rodar');
    expect(tela.textContent).not.toContain('Na frota');

    await marcarSituacao('Desativados');
    expect(prefixos()).toEqual(['1008']);
    expect(linha('1008').classList).toContain('desativado');
    expect(linha('1008').textContent).toContain('Desativado');
    expect(linha('1008').textContent).toContain('vendido em 07/10');

    await marcarSituacao('Pronto para rodar', 'Em viagem', 'Na oficina', 'Parado (documento)', 'Desativados');
    expect(tela.querySelector('.total')!.textContent).toBe('18 ônibus de 17');
  });

  it('CA-2: clicar na linha ou Enter abre a ficha; o estado da lista fica guardado para o "Voltar"', async () => {
    await montar('diretor');
    const estado = TestBed.inject(EstadoDaListaDeOnibus);
    estado.selecao.set({ tipo: ['onibus'] });
    estado.ordem.set({ coluna: 'km', direcao: 'desc' });
    await atualizar();

    linha('1009').click();
    expect(router.navigate).toHaveBeenCalledWith(['/onibus', FROTA_DE_TESTE[8].id]);
    linha('1006').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(router.navigate).toHaveBeenCalledWith(['/onibus', FROTA_DE_TESTE[5].id]);

    // A lista recriada (ao voltar da ficha) usa o mesmo estado guardado.
    fixture.destroy();
    fixture = TestBed.createComponent(ListaDeOnibus);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/onibus').flush(FROTA_COM_1008_DESATIVADO);
    await atualizar();
    expect(prefixos().slice(0, 3)).toEqual(['1009', '1011', '1006']);
  });

  it('CA-3: o menu "⋯" do admin tem Editar e Desativar; o do desativado, Reativar', async () => {
    await montar('administrador');
    linha('1009').querySelector<HTMLButtonElement>('.mais')!.click();
    await atualizar();
    expect(itensDoMenu()).toEqual(['Ver ficha', 'Editar', 'Desativar']);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await atualizar();

    await marcarSituacao('Desativados');
    linha('1008').querySelector<HTMLButtonElement>('.mais')!.click();
    await atualizar();
    expect(itensDoMenu()).toContain('Reativar');
    expect(itensDoMenu()).not.toContain('Editar');
  });

  it('CA-29: quem só consulta vê só "Ver ficha" no menu e não vê "Novo ônibus"', async () => {
    await montar('diretor');
    expect(tela.textContent).not.toContain('Novo ônibus');
    linha('1009').querySelector<HTMLButtonElement>('.mais')!.click();
    await atualizar();
    expect(itensDoMenu()).toEqual(['Ver ficha']);
  });

  it('RN-5: o admin vê "Novo ônibus", que abre o painel', async () => {
    await montar('administrador');
    const novo = vi.spyOn(TestBed.inject(AcoesDoOnibus), 'novo').mockResolvedValue(false);
    Array.from(tela.querySelectorAll('button')).find((b) => b.textContent!.trim() === 'Novo ônibus')!.click();
    expect(novo).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ prefixo: '1008' })]));
  });

  it('CA-30: empresa sem ônibus mostra "Novo ônibus" só para o admin', async () => {
    await montar('administrador', []);
    expect(tela.textContent).toContain('Nenhum ônibus cadastrado ainda.');
    // Desde a 012, o estado vazio também tem "Importar planilha" (secundário) antes de "Novo ônibus".
    expect(tela.querySelector('.estado .botao:not(.secundario)')!.textContent!.trim()).toBe('Novo ônibus');
  });

  it('CA-30: para o diretor, a mesma lista vazia não tem o botão', async () => {
    await montar('diretor', []);
    expect(tela.textContent).toContain('Nenhum ônibus cadastrado ainda.');
    expect(tela.querySelector('.estado .botao')).toBeNull();
  });
});
