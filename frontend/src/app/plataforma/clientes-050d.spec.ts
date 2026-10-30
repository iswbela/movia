import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { sessao } from '../manutencao/os-de-teste';
import { SessaoService } from '../nucleo/sessao';
import { FichaDoCliente } from './ficha-do-cliente';
import { ListaDeClientes } from './lista-de-clientes';
import { Cliente } from './plataforma-api';

function cliente(id: string, sigla: string, nome: string, extra: Partial<Cliente> = {}): Cliente {
  return {
    id,
    sigla,
    nome,
    telefone: null,
    logo: null,
    ativo: true,
    versao: 0,
    inativoDesde: null,
    inativadoPor: null,
    motivo: null,
    recusaDaInativacao: null,
    ...extra,
  };
}

/** Os 8 clientes do seed, com a Translago inativada (CA-2). */
const SEED: Cliente[] = [
  cliente('e1', 'HML', 'Homologação', { recusaDaInativacao: 'Entre em outro cliente para inativar este.' }),
  cliente('e8', 'IML', 'Irmãos Lessa'),
  cliente('e2', 'VIP', 'Viação Ipê Dourado'),
  cliente('e3', 'EVS', 'Expresso Vale Sereno'),
  cliente('e4', 'RQT', 'Rota Quaresmeira'),
  cliente('e5', 'FPC', 'Fretamentos Pedra Clara'),
  cliente('e6', 'TLG', 'Translago Fretamento', {
    ativo: false,
    inativoDesde: '2026-10-28T13:00:00Z',
    inativadoPor: 'Equipe Movia',
    motivo: 'Contrato encerrado',
  }),
  cliente('e7', 'CNV', 'Caminhos do Norte Viagens'),
];

describe('Clientes do Movia: filtros, inativar e reativar (050d)', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  async function abrir(url: string, adminDoSistema = true) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'plataforma/clientes', component: ListaDeClientes },
          { path: 'plataforma/clientes/:id', component: FichaDoCliente },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      ...sessao('administrador'),
      empresa: { id: 'e1', codigo: 'HML', nome: 'Homologação' },
      adminDoSistema,
    });
    harness = await RouterTestingHarness.create(url);
  }

  async function atualizar() {
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  const tela = () => harness.routeNativeElement as HTMLElement;
  const overlay = () => document.querySelector('.cdk-overlay-container') as HTMLElement;
  const botao = (texto: string, raiz: HTMLElement = tela()) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.trim() === texto)!;
  const nomes = () => Array.from(tela().querySelectorAll('tbody td.nome')).map((td) => td.textContent!.trim());
  const total = () => tela().querySelector('.total')!.textContent!.trim();

  async function buscar(texto: string) {
    const campo = tela().querySelector<HTMLInputElement>('input[type="search"]')!;
    campo.value = texto;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  afterEach(() => {
    // Os planos e o catálogo da 050e (chip e campo Plano), que estes testes não conferem.
    http.match((r) => r.url.startsWith('/api/plataforma/planos')).forEach((r) => r.flush([]));
    http.verify();
  });

  it('CA-1: quem não é admin Movia vê "Acesso não autorizado" e nada é pedido', async () => {
    await abrir('/plataforma/clientes/e3', false);
    await atualizar();
    expect(tela().textContent).toContain('Acesso não autorizado');
    http.expectNone('/api/plataforma/clientes/e3');
  });

  it('CA-2: busca por nome ou sigla, sem acento, e o chip Situação com "1 cliente de 8"', async () => {
    await abrir('/plataforma/clientes');
    http.expectOne('/api/plataforma/clientes').flush(SEED);
    await atualizar();
    expect(total()).toBe('8 clientes');
    // Ordem padrão por nome.
    expect(nomes()[0]).toContain('Caminhos do Norte Viagens');

    await buscar('ipe');
    expect(nomes()).toEqual(['Viação Ipê Dourado']);
    expect(total()).toBe('1 cliente de 8');
    await buscar('IML');
    expect(nomes()).toEqual(['Irmãos Lessa']);
    await buscar('');

    const chip = Array.from(tela().querySelectorAll('mv-chip-de-filtro')).find((c) =>
      c.textContent!.includes('Situação'),
    )!;
    expect(chip.textContent).toContain('Situação');
    chip.querySelector<HTMLButtonElement>('button.chip')!.click();
    await atualizar();
    const opcoes = Array.from(overlay().querySelectorAll('label.opcao')).map(
      (l) => `${l.querySelector('.rotulo-opcao')!.textContent!.trim()} ${l.querySelector('.quantidade')!.textContent!.trim()}`,
    );
    expect(opcoes).toEqual(['Ativo 7', 'Inativo 1']);
    Array.from(overlay().querySelectorAll('label.opcao'))
      .find((l) => l.textContent!.includes('Inativo'))!
      .querySelector<HTMLInputElement>('input')!
      .click();
    await atualizar();
    botao('Pronto', overlay()).click();
    await atualizar();

    expect(nomes()).toEqual(['Translago Fretamento']);
    expect(total()).toBe('1 cliente de 8');
    const situacao = tela().querySelector('tbody tr')!.lastElementChild!.textContent!.replace(/\s+/g, ' ').trim();
    expect(situacao).toBe('Inativo desde 28/10/2026');
    expect(tela().querySelector('.filtro-ativo')!.textContent).toContain('Situação: Inativo');
  });

  it('RN-2 e RN-3: ordena por Sigla e Situação, pagina de 12 em 12, e "Nenhum cliente com esses filtros"', async () => {
    const muitos = Array.from({ length: 14 }, (_, i) =>
      cliente(`x${i}`, `A${String.fromCharCode(65 + i)}${String.fromCharCode(90 - i)}`, `Cliente ${String(i + 1).padStart(2, '0')}`, {
        ativo: i !== 0,
      }),
    );
    await abrir('/plataforma/clientes');
    http.expectOne('/api/plataforma/clientes').flush(muitos);
    await atualizar();
    expect(tela().querySelectorAll('tbody tr')).toHaveLength(12);
    expect(tela().querySelector('mv-paginacao')!.textContent).toContain('1–12 de 14');
    botao('Próxima ›').click();
    await atualizar();
    expect(tela().querySelectorAll('tbody tr')).toHaveLength(2);

    Array.from(tela().querySelectorAll<HTMLButtonElement>('button.ordenar'))
      .find((b) => b.textContent!.includes('Situação'))!
      .click();
    await atualizar();
    // Ativos antes dos inativos; o inativo (Cliente 01) vai para o fim.
    expect(nomes()[0]).toBe('Cliente 02');
    Array.from(tela().querySelectorAll<HTMLButtonElement>('button.ordenar'))
      .find((b) => b.textContent!.includes('Sigla'))!
      .click();
    await atualizar();
    expect(tela().querySelector('tbody td.sigla')!.textContent).toBe('AAZ');

    await buscar('nada disso');
    expect(tela().textContent).toContain('Nenhum cliente com esses filtros');
    botao('Limpar filtros').click();
    await atualizar();
    expect(total()).toBe('14 clientes');
  });

  it('RN-3: erro ao carregar mostra "Tentar de novo"', async () => {
    await abrir('/plataforma/clientes');
    http.expectOne('/api/plataforma/clientes').flush(null, { status: 500, statusText: 'erro' });
    await atualizar();
    expect(tela().textContent).toContain('Não foi possível carregar os clientes.');
    botao('Tentar de novo').click();
    http.expectOne('/api/plataforma/clientes').flush(SEED);
    await atualizar();
    expect(total()).toBe('8 clientes');
  });

  it('CA-5: no cliente em que está, "Inativar cliente" fica desabilitado com a dica', async () => {
    await abrir('/plataforma/clientes/e1');
    http.expectOne('/api/plataforma/clientes/e1').flush(SEED[0]);
    await atualizar();
    http.expectOne('/api/plataforma/clientes/e1/usuarios').flush([]);
    await atualizar();
    expect(botao('Inativar cliente').disabled).toBe(true);
    expect(tela().querySelector('.dica-do-botao')!.textContent).toBe('Entre em outro cliente para inativar este.');
  });

  it('CA-6 e CA-3: o modal pede o motivo; ao inativar, o cadastro fica só leitura', async () => {
    const evs = SEED[3];
    await abrir('/plataforma/clientes/e3');
    http.expectOne('/api/plataforma/clientes/e3').flush(evs);
    await atualizar();
    http.expectOne('/api/plataforma/clientes/e3/usuarios').flush([]);
    await atualizar();

    botao('Inativar cliente').click();
    await atualizar();
    const modal = document.querySelector('mv-modal-inativar-cliente') as HTMLElement;
    expect(modal.querySelector('h2')!.textContent).toBe('Inativar Expresso Vale Sereno?');
    expect(modal.textContent).toContain(
      'Ninguém deste cliente vai conseguir entrar até ele ser reativado. Os dados ficam guardados.',
    );
    expect(botao('Inativar', modal).disabled).toBe(true);
    const motivo = modal.querySelector('textarea')!;
    motivo.value = '   ';
    motivo.dispatchEvent(new Event('input'));
    await atualizar();
    expect(botao('Inativar', modal).disabled).toBe(true);
    motivo.value = 'Contrato encerrado';
    motivo.dispatchEvent(new Event('input'));
    await atualizar();
    botao('Inativar', modal).click();
    const req = http.expectOne('/api/plataforma/clientes/e3/inativar');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ motivo: 'Contrato encerrado' });
    req.flush({
      ...evs,
      ativo: false,
      inativoDesde: '2026-10-28T13:00:00Z',
      inativadoPor: 'Equipe Movia',
      motivo: 'Contrato encerrado',
    });
    await atualizar();
    http.expectOne('/api/plataforma/clientes/e3/usuarios').flush([]);
    await atualizar();
    expect(tela().querySelector('.aviso-do-inativo')!.textContent).toContain(
      'Cliente inativo desde 28/10/2026, por Equipe Movia: Contrato encerrado.',
    );
    expect(botao('Reativar cliente')).toBeTruthy();
  });

  it('CA-8: o inativo abre só para ver; "Reativar cliente" pede confirmação simples', async () => {
    const tlg = SEED[6];
    await abrir('/plataforma/clientes/e6');
    http.expectOne('/api/plataforma/clientes/e6').flush(tlg);
    await atualizar();
    http.expectOne('/api/plataforma/clientes/e6/usuarios').flush([
      { id: 'u1', nome: 'Ana Souza', email: 'ana@exemplo.com.br', perfil: 'diretor', ativo: true, aguardandoPrimeiroAcesso: false },
    ]);
    await atualizar();

    expect(tela().querySelector('.aviso-do-inativo')!.textContent).toContain(
      'Cliente inativo desde 28/10/2026, por Equipe Movia: Contrato encerrado.',
    );
    const campos = Array.from(tela().querySelectorAll<HTMLInputElement>('form:not(.vincular) input:not([type="file"])'));
    expect(campos.length).toBeGreaterThan(0);
    expect(campos.every((c) => c.matches(':disabled'))).toBe(true);
    expect(botao('Salvar')).toBeUndefined();
    expect(botao('Trocar logo') ?? botao('Enviar logo')).toBeUndefined();
    expect(tela().querySelector('form.vincular')).toBeNull();
    expect(tela().querySelector('tbody')!.textContent).toContain('Ana Souza');
    expect(botao('Inativar cliente')).toBeUndefined();

    botao('Reativar cliente').click();
    await atualizar();
    expect(tela().querySelector('[role="alertdialog"]')!.textContent).toContain(
      'Reativar Translago Fretamento? As pessoas com acesso voltam a entrar.',
    );
    botao('Reativar').click();
    const req = http.expectOne('/api/plataforma/clientes/e6/reativar');
    expect(req.request.method).toBe('POST');
    req.flush({ ...tlg, ativo: true, inativoDesde: null, inativadoPor: null, motivo: null });
    await atualizar();
    http.expectOne('/api/plataforma/clientes/e6/usuarios').flush([]);
    await atualizar();
    expect(tela().querySelector('.aviso-do-inativo')).toBeNull();
    expect(botao('Inativar cliente').disabled).toBe(false);
    expect(botao('Salvar')).toBeTruthy();
  });
});
