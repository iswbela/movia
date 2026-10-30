import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { SemPermissao } from '../casca/sem-permissao';
import { MENU, menuDoAcesso } from '../casca/menu';
import { sessao } from '../manutencao/os-de-teste';
import { funcionalidadeDaTela } from '../nucleo/funcionalidades';
import { acessoDoMenu, permissoesDoPerfil } from '../nucleo/permissoes-de-teste';
import { SessaoService } from '../nucleo/sessao';
import { FichaDoCliente } from './ficha-do-cliente';
import { ListaDeClientes } from './lista-de-clientes';
import { PlanosDaPlataforma } from './planos-da-plataforma';
import {
  FuncionalidadeDoPlano,
  Plano,
  avisoDaTrocaDePlano,
  avisoDoPlanoComClientes,
  funcionalidadesQueSaem,
  textoDoMinimo,
  textoDoPreco,
} from './planos-api';
import { Cliente } from './plataforma-api';

const NOMES: [string, string][] = [
  ['inicio', 'Início'],
  ['onibus', 'Ônibus'],
  ['operadores', 'Operadores e documentos'],
  ['alertas_e_pendencias', 'Alertas e pendências'],
  ['escala', 'Escala'],
  ['viagens', 'Viagens'],
  ['ocorrencias', 'Ocorrências'],
  ['resumo_diario', 'Resumo diário'],
  ['importacao_de_planilha', 'Importação de planilha'],
  ['clientes_e_contratos', 'Clientes, contratos e linhas'],
  ['medicao', 'Medição com glosas'],
  ['relatorios', 'Relatórios ao cliente'],
  ['manutencao', 'Manutenção'],
  ['mapa', 'Mapa'],
  ['financeiro', 'Financeiro'],
  ['rentabilidade', 'Rentabilidade'],
  ['fadiga', 'Fadiga'],
  ['ponto', 'Ponto'],
];

const CATALOGO: FuncionalidadeDoPlano[] = NOMES.map(([codigo, nome]) => ({
  codigo,
  nome,
  descricao: `Descrição de ${nome}.`,
  fixa: codigo === 'inicio',
  versao: 0,
}));

const TODAS = NOMES.map(([c]) => c);

function plano(p: Partial<Plano> & { id: string; nome: string }): Plano {
  return {
    precoPorOnibus: null,
    minimoDeOnibus: null,
    principal: false,
    ativo: true,
    observacoes: null,
    funcionalidades: TODAS,
    clientes: 0,
    versao: 0,
    ...p,
  };
}

/** A carga inicial da RN-9, com os 8 clientes do seed no Completo. */
const PLANOS: Plano[] = [
  plano({ id: 'p1', nome: 'Essencial', precoPorOnibus: 25, minimoDeOnibus: 10, funcionalidades: TODAS.slice(0, 10) }),
  plano({ id: 'p2', nome: 'Profissional', precoPorOnibus: 45, minimoDeOnibus: 10, principal: true, funcionalidades: TODAS.slice(0, 14) }),
  plano({ id: 'p3', nome: 'Completo', precoPorOnibus: 65, minimoDeOnibus: 10, clientes: 8 }),
  plano({ id: 'p4', nome: 'Grupo' }),
  plano({ id: 'p5', nome: 'Antigo', precoPorOnibus: 30, ativo: false, funcionalidades: TODAS.slice(0, 3) }),
];

function cliente(id: string, sigla: string, nome: string, planoId = 'p3', planoNome = 'Completo'): Cliente {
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
    plano: { id: planoId, nome: planoNome },
  };
}

const CLIENTES: Cliente[] = [
  cliente('e1', 'HML', 'Homologação'),
  cliente('e8', 'IML', 'Irmãos Lessa'),
  cliente('e2', 'VIP', 'Viação Ipê Dourado', 'p2', 'Profissional'),
  cliente('e3', 'EVS', 'Expresso Vale Sereno'),
  cliente('e4', 'RQT', 'Rota Quaresmeira'),
  cliente('e5', 'FPC', 'Fretamentos Pedra Clara'),
  cliente('e6', 'TLG', 'Translago Fretamento'),
  cliente('e7', 'CNV', 'Caminhos do Norte Viagens'),
];

@Component({ selector: 'mv-tela-de-teste', imports: [SemPermissao], template: '<mv-sem-permissao />' })
class TelaSemPermissao {}

describe('050e: planos e funcionalidades', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  async function abrir(url: string, extra: object = {}) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'plataforma/planos', component: PlanosDaPlataforma },
          { path: 'plataforma/clientes', component: ListaDeClientes },
          { path: 'plataforma/clientes/:id', component: FichaDoCliente },
          { path: 'ponto', component: TelaSemPermissao },
          { path: 'financeiro/medicoes', component: TelaSemPermissao },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      ...sessao('administrador'),
      empresa: { id: 'e1', codigo: 'HML', nome: 'Homologação' },
      adminDoSistema: true,
      funcionalidades: TODAS,
      ...extra,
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
  const botao = (texto: string, raiz: HTMLElement = document.body) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent!.trim() === texto)!;
  const painel = () => document.querySelector('aside.painel') as HTMLElement;
  const caixa = (rotulo: string) =>
    Array.from(painel().querySelectorAll<HTMLLabelElement>('label.caixa'))
      .find((l) => l.textContent!.includes(rotulo))!
      .querySelector('input')!;
  const erros = () => Array.from(painel().querySelectorAll('.erro-do-campo')).map((e) => e.textContent!.trim());

  async function digitar(campo: HTMLInputElement | HTMLTextAreaElement, valor: string) {
    campo.value = valor;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  async function carregarPlanos() {
    await abrir('/plataforma/planos');
    http.expectOne('/api/plataforma/planos/funcionalidades').flush(CATALOGO);
    http.expectOne('/api/plataforma/planos').flush(PLANOS);
    await atualizar();
  }

  afterEach(() => {
    http?.verify();
    document.querySelectorAll('.cdk-overlay-container').forEach((o) => (o.innerHTML = ''));
  });

  it('RN-4: textos de preço e mínimo, e os avisos de quem perde funcionalidades', () => {
    expect(textoDoPreco(45)).toBe('R$ 45,00 por ônibus/mês');
    expect(textoDoPreco(null)).toBe('Sob consulta');
    expect(textoDoMinimo(10)).toBe('10 ônibus');
    expect(textoDoMinimo(null)).toBe('—');
    const perdem = funcionalidadesQueSaem(CATALOGO, TODAS, TODAS.slice(0, 14));
    expect(perdem).toEqual(['Financeiro', 'Rentabilidade', 'Fadiga', 'Ponto']);
    expect(avisoDoPlanoComClientes(8, ['Fadiga'])).toBe('8 clientes usam este plano. Eles perdem: Fadiga.');
    expect(avisoDoPlanoComClientes(1, ['Fadiga', 'Ponto'])).toBe('1 cliente usa este plano. Ele perde: Fadiga, Ponto.');
    expect(avisoDoPlanoComClientes(0, ['Fadiga'])).toBeNull();
    expect(avisoDaTrocaDePlano('Viação Ipê Dourado', perdem)).toBe(
      'Viação Ipê Dourado perde: Financeiro, Rentabilidade, Fadiga, Ponto. Os dados ficam guardados e voltam se o plano mudar de novo.',
    );
  });

  it('CA-1: quem não é admin Movia vê "Acesso não autorizado" e nada é pedido', async () => {
    await abrir('/plataforma/planos', { adminDoSistema: false });
    await atualizar();
    expect(tela().textContent).toContain('Acesso não autorizado');
    http.expectNone('/api/plataforma/planos');
  });

  it('CA-2 e RN-4: a lista mostra preço, mínimo, "Principal", "N de T", clientes e situação; e o catálogo', async () => {
    await carregarPlanos();
    const linhas = Array.from(tela().querySelectorAll('tr.linha-do-plano')).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map((td) => td.textContent!.replace(/\s+/g, ' ').trim()),
    );
    expect(linhas[0]).toEqual(['Essencial', 'R$ 25,00 por ônibus/mês', '10 ônibus', '10 de 18', '0', 'Ativo']);
    expect(linhas[1]).toEqual(['Profissional Principal', 'R$ 45,00 por ônibus/mês', '10 ônibus', '14 de 18', '0', 'Ativo']);
    expect(linhas[2]).toEqual(['Completo', 'R$ 65,00 por ônibus/mês', '10 ônibus', '18 de 18', '8', 'Ativo']);
    expect(linhas[3]).toEqual(['Grupo', 'Sob consulta', '—', '18 de 18', '0', 'Ativo']);
    expect(linhas[4][5]).toBe('Inativo');
    const funcionalidades = Array.from(tela().querySelectorAll('tr.linha-da-funcionalidade td.nome')).map((td) =>
      td.textContent!.trim(),
    );
    expect(funcionalidades).toHaveLength(18);
    const fadiga = Array.from(tela().querySelectorAll('tr.linha-da-funcionalidade')).find((tr) =>
      tr.textContent!.includes('Fadiga'),
    )!;
    expect(fadiga.textContent).toContain('Completo, Grupo');
  });

  it('CA-8: validações sem gravar nada; o Início fica marcado e travado; marcar o principal avisa o Profissional', async () => {
    await carregarPlanos();
    botao('Novo plano').click();
    await atualizar();
    expect(caixa('Início').checked).toBe(true);
    expect(caixa('Início').disabled).toBe(true);

    botao('Salvar plano').click();
    await atualizar();
    expect(erros()).toContain('Informe o nome');
    expect(erros()).toContain('Escolha pelo menos uma funcionalidade além do Início.');

    const [nome, preco] = Array.from(painel().querySelectorAll<HTMLInputElement>('input[type="text"]'));
    await digitar(nome, 'essencial');
    await digitar(preco, '0');
    caixa('Ônibus').click();
    await atualizar();
    botao('Salvar plano').click();
    await atualizar();
    expect(erros()).toEqual(['Já existe um plano com este nome.', 'Informe um preço maior que zero.']);
    http.expectNone('/api/plataforma/planos');

    caixa('Plano principal').click();
    await atualizar();
    expect(painel().textContent).toContain('O Profissional deixa de ser o principal.');
    await digitar(nome, 'Frota pequena');
    await digitar(preco, '19,90');
    botao('Salvar plano').click();
    await atualizar();
    const req = http.expectOne({ method: 'POST', url: '/api/plataforma/planos' });
    expect(req.request.body).toMatchObject({
      nome: 'Frota pequena',
      precoPorOnibus: 19.9,
      principal: true,
      funcionalidades: ['inicio', 'onibus'],
      ativo: true,
    });
    req.flush(plano({ id: 'p6', nome: 'Frota pequena' }));
    await atualizar();
    http.expectOne('/api/plataforma/planos/funcionalidades').flush(CATALOGO);
    http.expectOne('/api/plataforma/planos').flush(PLANOS);
  });

  it('CA-9 e RN-6: tirar a Fadiga do Completo pede confirmação com os 8 clientes', async () => {
    await carregarPlanos();
    (tela().querySelectorAll<HTMLElement>('tr.linha-do-plano')[2]).click();
    await atualizar();
    caixa('Fadiga').click();
    await atualizar();
    botao('Salvar plano').click();
    await atualizar();
    http.expectNone({ method: 'PUT' });
    expect(painel().querySelector('[role="alertdialog"]')!.textContent).toContain(
      '8 clientes usam este plano. Eles perdem: Fadiga.',
    );
    botao('Confirmar').click();
    await atualizar();
    const req = http.expectOne({ method: 'PUT', url: '/api/plataforma/planos/p3' });
    expect(req.request.body.funcionalidades).not.toContain('fadiga');
    expect(req.request.body.versao).toBe(0);
    req.flush(PLANOS[2]);
    await atualizar();
    http.expectOne('/api/plataforma/planos/funcionalidades').flush(CATALOGO);
    http.expectOne('/api/plataforma/planos').flush(PLANOS);
  });

  it('CA-12: renomear a funcionalidade manda só o nome exibido e a descrição', async () => {
    await carregarPlanos();
    botao('Editar', tela()).click();
    await atualizar();
    // A primeira linha é o Início; o Editar de Operadores e documentos:
    botao('Cancelar').click();
    await atualizar();
    Array.from(tela().querySelectorAll<HTMLButtonElement>('button'))
      .find((b) => b.getAttribute('aria-label') === 'Editar Operadores e documentos')!
      .click();
    await atualizar();
    const nome = painel().querySelector<HTMLInputElement>('input[type="text"]')!;
    expect(nome.value).toBe('Operadores e documentos');
    await digitar(nome, 'Equipe e documentos');
    botao('Salvar funcionalidade').click();
    await atualizar();
    const req = http.expectOne({ method: 'PUT', url: '/api/plataforma/planos/funcionalidades/operadores' });
    expect(req.request.body).toEqual({
      nome: 'Equipe e documentos',
      descricao: 'Descrição de Operadores e documentos.',
      versao: 0,
    });
    req.flush({ ...CATALOGO[2], nome: 'Equipe e documentos', versao: 1 });
    await atualizar();
    http.expectOne('/api/plataforma/planos/funcionalidades').flush(CATALOGO);
    http.expectOne('/api/plataforma/planos').flush(PLANOS);
  });

  it('CA-10 e RN-8: a coluna Plano e o chip Plano, com "1 cliente de 8"', async () => {
    await abrir('/plataforma/clientes');
    http.expectOne('/api/plataforma/planos').flush(PLANOS);
    http.expectOne('/api/plataforma/clientes').flush(CLIENTES);
    await atualizar();
    const vip = Array.from(tela().querySelectorAll('tbody tr')).find((tr) => tr.textContent!.includes('Viação Ipê'))!;
    expect(vip.querySelector('td.plano-do-cliente')!.textContent!.trim()).toBe('Profissional');

    const chip = Array.from(tela().querySelectorAll('mv-chip-de-filtro')).find((c) => c.textContent!.includes('Plano'))!;
    chip.querySelector<HTMLButtonElement>('button.chip')!.click();
    await atualizar();
    const profissional = Array.from(overlay().querySelectorAll<HTMLLabelElement>('label.opcao')).find((l) =>
      l.textContent!.includes('Profissional'),
    )!;
    expect(profissional.querySelector('.quantidade')!.textContent!.trim()).toBe('1');
    profissional.querySelector('input')!.click();
    await atualizar();
    botao('Pronto', overlay()).click();
    await atualizar();
    const nomes = Array.from(tela().querySelectorAll('tbody td.nome')).map((td) => td.textContent!.trim());
    expect(nomes).toEqual(['Viação Ipê Dourado']);
    expect(tela().querySelector('.total')!.textContent!.trim()).toBe('1 cliente de 8');
  });

  it('CA-7 e RN-12: trocar a VIP para o Profissional avisa quem perde e pede confirmação antes de gravar', async () => {
    await abrir('/plataforma/clientes/e2');
    http.expectOne('/api/plataforma/planos/funcionalidades').flush(CATALOGO);
    http.expectOne('/api/plataforma/planos').flush(PLANOS);
    http.expectOne('/api/plataforma/clientes/e2').flush(cliente('e2', 'VIP', 'Viação Ipê Dourado'));
    http.expectOne('/api/plataforma/clientes/e2/usuarios').flush([]);
    await atualizar();
    const select = tela().querySelector<HTMLSelectElement>('.plano-do-cadastro select')!;
    expect(select.value).toBe('p3');
    // Planos inativos não aparecem na escolha (RN-5).
    expect(Array.from(select.options).map((o) => o.textContent!.trim())).toEqual([
      'Essencial',
      'Profissional',
      'Completo',
      'Grupo',
    ]);
    select.value = 'p2';
    select.dispatchEvent(new Event('change'));
    await atualizar();
    const texto =
      'Viação Ipê Dourado perde: Financeiro, Rentabilidade, Fadiga, Ponto. Os dados ficam guardados e voltam se o plano mudar de novo.';
    expect(tela().querySelector('.aviso-do-plano')!.textContent!.trim()).toBe(texto);

    botao('Salvar', tela()).click();
    await atualizar();
    http.expectNone({ method: 'POST', url: '/api/plataforma/clientes/e2' });
    expect(tela().querySelector('#pergunta-plano')!.textContent!.trim()).toBe(texto);
    botao('Mudar o plano', tela()).click();
    await atualizar();
    const req = http.expectOne({ method: 'POST', url: '/api/plataforma/clientes/e2' });
    const dados = JSON.parse(await ((req.request.body as FormData).get('dados') as Blob).text());
    expect(dados.plano).toBe('p2');
    req.flush(cliente('e2', 'VIP', 'Viação Ipê Dourado', 'p2', 'Profissional'));
    await atualizar();
  });

  it('CA-11: o cliente novo vem com o plano principal', async () => {
    await abrir('/plataforma/clientes/novo');
    http.expectOne('/api/plataforma/planos/funcionalidades').flush(CATALOGO);
    http.expectOne('/api/plataforma/planos').flush(PLANOS);
    await atualizar();
    const select = tela().querySelector<HTMLSelectElement>('.plano-do-cadastro select')!;
    expect(select.value).toBe('p2');
    expect(Array.from(select.options).map((o) => o.textContent!.trim())).not.toContain('Antigo (inativo)');
  });

  it('CA-4 e RN-14: a tela de uma funcionalidade fora do plano diz isso; dentro do plano, o "sem permissão" de sempre', async () => {
    await abrir('/ponto', { adminDoSistema: false, funcionalidades: TODAS.slice(0, 14) });
    await atualizar();
    expect(tela().querySelector('h1')!.textContent!.trim()).toBe(
      'Esta funcionalidade não faz parte do plano do seu cliente.',
    );
    expect(tela().textContent).toContain('Fale com a equipe Movia para mudar de plano.');
    await harness.navigateByUrl('/financeiro/medicoes');
    await atualizar();
    expect(tela().querySelector('h1')!.textContent!.trim()).toBe('Acesso não autorizado');
    expect(funcionalidadeDaTela('/ponto/abc?mes=2026-09')).toBe('ponto');
    expect(funcionalidadeDaTela('/financeiro?ver=rentabilidade')).toBe('rentabilidade');
    expect(funcionalidadeDaTela('/inicio')).toBeNull();
  });

  it('CA-4, CA-5 e RN-15: com medição e sem Financeiro, o menu mostra "Medições"; com Financeiro, só "Financeiro"', () => {
    const corte = new Set(['acessar_financeiro', 'lancar_contas', 'acessar_rentabilidade', 'acessar_fadiga', 'tratar_fadiga',
      'acessar_ponto', 'ajustar_ponto', 'fechar_mes_do_ponto', 'reabrir_mes_do_ponto']);
    const patricia = { permissoes: permissoesDoPerfil('administrativo').filter((p) => !corte.has(p)) };
    const rotulos = (acesso: { permissoes: readonly string[]; administrador?: boolean }) =>
      menuDoAcesso(acesso, MENU).flatMap((i) => (i.filhos ? i.filhos.map((f) => f.rotulo) : [i.rotulo]));
    const noProfissional = rotulos(patricia);
    expect(noProfissional).toContain('Medições');
    expect(noProfissional).not.toContain('Financeiro');
    expect(noProfissional).not.toContain('Ponto');
    expect(noProfissional).not.toContain('Fadiga');
    const medicoes = menuDoAcesso(patricia, MENU).find((i) => i.rotulo === 'Medições')!;
    expect(medicoes.rota).toBe('/financeiro/medicoes');
    expect(medicoes.icone).toBe('financeiro');

    const noCompleto = rotulos(acessoDoMenu('administrativo'));
    expect(noCompleto).toContain('Financeiro');
    expect(noCompleto).not.toContain('Medições');

    const marcela = rotulos({
      permissoes: acessoDoMenu('administrador').permissoes.filter((p) => !corte.has(p)),
      administrador: true,
    });
    expect(marcela).not.toContain('Fadiga');
    expect(marcela).not.toContain('Ponto');
    expect(marcela).not.toContain('Financeiro');
    expect(marcela).toContain('Medições');
  });
});
