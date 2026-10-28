import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';
import { FROTA_DO_DIA } from './frota-do-dia-de-teste';
import { FROTA_DE_TESTE } from './frota-de-teste';
import { ListaDeOnibus } from './lista-de-onibus';
import { Onibus } from './onibus';

/** Relógio dos testes da demanda 005: 06/10/2026. */
class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

describe('Lista de ônibus (demanda 005)', () => {
  let fixture: ComponentFixture<ListaDeOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let pedido: TestRequest;

  async function montar(frota: Onibus[] | 'erro' | 'pendente' = FROTA_DO_DIA) {
    await TestBed.configureTestingModule({
      imports: [ListaDeOnibus],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Relogio, useClass: RelogioDaDemo },
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    // A sessão do diretor, que vê as linhas e as viagens (050a: pela permissão `acessar_viagens`).
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: 'diretor', rotulo: 'Diretor', acessaGestao: true },
      ...acessoDeTeste('diretor'),
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(ListaDeOnibus);
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    pedido = http.expectOne('/api/onibus');
    if (frota === 'erro') {
      pedido.error(new ProgressEvent('error'), { status: 0 });
    } else if (frota !== 'pendente') {
      pedido.flush(frota);
    }
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const texto = () => tela.textContent ?? '';
  const prefixos = () =>
    Array.from(tela.querySelectorAll('tbody td.prefixo')).map((td) => td.textContent!.trim());
  const contadores = () =>
    Array.from(tela.querySelectorAll('.contadores .contador')).map((b) => b.textContent!.trim());
  const botao = (rotulo: string | RegExp, raiz: ParentNode = tela) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      typeof rotulo === 'string' ? b.textContent!.trim() === rotulo : rotulo.test(b.textContent!),
    )!;
  const overlay = () => document.querySelector('.cdk-overlay-container')!;

  async function buscarPor(termo: string) {
    const campo = tela.querySelector<HTMLInputElement>('input[type=search]')!;
    campo.value = termo;
    campo.dispatchEvent(new Event('input'));
    await atualizar();
  }

  async function abrirFiltros() {
    botao(/Filtros/).click();
    await atualizar();
  }

  async function abrirChip(rotulo: string) {
    const chip = Array.from(tela.querySelectorAll('mv-chip-de-filtro')).find((c) =>
      c.textContent!.includes(rotulo),
    )!;
    chip.querySelector<HTMLButtonElement>('button.chip')!.click();
    await atualizar();
  }

  async function marcarNoMenu(rotulo: string) {
    const opcao = Array.from(overlay().querySelectorAll('label.opcao')).find(
      (l) => l.querySelector('.rotulo-opcao')!.textContent!.trim() === rotulo,
    )!;
    opcao.querySelector<HTMLInputElement>('input')!.click();
    await atualizar();
  }

  const opcoesDoMenu = () =>
    Array.from(overlay().querySelectorAll('label.opcao')).map(
      (l) =>
        `${l.querySelector('.rotulo-opcao')!.textContent!.trim()} ${l.querySelector('.quantidade')!.textContent!.trim()}`,
    );

  async function fecharMenu() {
    botao('Pronto', overlay()).click();
    await atualizar();
  }

  afterEach(() => http.verify());

  it('CA-3: contadores, total, primeira página em ordem de prefixo e rodapé', async () => {
    await montar();
    // 042 CA-6: "Ônibus" sobre "Sua frota", sem "Cadastros".
    expect(tela.querySelector('.subtitulo')!.textContent!.trim()).toBe('Ônibus');
    expect(texto()).not.toContain('Cadastros');
    expect(texto()).toContain('Sua frota');
    // 037a: os contadores por tipo e o "na frota" saíram; entram os cinco da situação do dia.
    expect(contadores()).toEqual([
      '18 ônibus',
      '15 prontos para rodar',
      '4 em viagem agora',
      '2 na oficina',
      '1 parado por documento',
    ]);
    expect(tela.querySelector('.total')!.textContent).toBe('18 ônibus');
    expect(prefixos()).toEqual([
      '1001',
      '1002',
      '1003',
      '1004',
      '1005',
      '1006',
      '1007',
      '1008',
      '1009',
      '1010',
      '1011',
      '1012',
    ]);
    expect(texto()).toContain('Mostrando 1–12 de 18');
    expect(texto()).toContain('Página 1 de 2');
    expect(texto()).not.toContain('Novo ônibus');
    expect(texto()).not.toContain('Importar planilha');
  });

  it('CA-4: formatos da linha do 1009 e carroceria vazia do 1012', async () => {
    await montar();
    const linha = (prefixo: string) =>
      Array.from(tela.querySelectorAll('tbody tr')).find(
        (tr) => tr.querySelector('.prefixo')!.textContent!.trim() === prefixo,
      )!;
    // Células com duas linhas (modelo e carroceria; ano e idade) juntam as linhas com espaço.
    const celulas = (prefixo: string) =>
      Array.from(linha(prefixo).querySelectorAll('td')).map((td) => {
        const partes = Array.from(td.querySelectorAll('span')).map((s) => s.textContent!.trim());
        return partes.length ? partes.join(' ') : td.textContent!.trim();
      });
    // 037a: a primeira coluna é a Foto, e a Linha padrão fica entre Lugares e Km atual.
    expect(celulas('1009').slice(1, 9)).toEqual([
      '1009',
      'HDP0R23',
      'Ônibus',
      'Mercedes-Benz OF-1721 Caio Apache Vip',
      '2017 9 anos',
      '46',
      '302 Metalúrgica Ferrovale',
      '778.310',
    ]);
    expect(celulas('1012')[4]).toBe('Volare W9 Fly —');
    expect(celulas('1012')[5]).toBe('2022 4 anos');
  });

  it('CA-5: busca por modelo, carroceria, placa e prefixo, com contadores atualizados', async () => {
    await montar();
    await buscarPor('torino');
    expect(prefixos()).toEqual(['1001', '1003', '1005']);
    expect(contadores()).toEqual([
      '3 ônibus',
      '3 prontos para rodar',
      '2 em viagem agora',
      '0 na oficina',
      '0 parados por documento',
    ]);
    await buscarPor('VOLARE');
    expect(prefixos()).toEqual(['1012', '1013', '1014', '1015']);
    await buscarPor('hdp0r23');
    expect(prefixos()).toEqual(['1009']);
    await buscarPor('1009');
    expect(prefixos()).toEqual(['1009']);
  });

  it('CA-6: busca sem resultado e "Limpar filtros"', async () => {
    await montar();
    await buscarPor('xyz');
    expect(texto()).toContain('Nenhum ônibus com esses filtros');
    botao('Limpar filtros', tela.querySelector('.sem-resultado')!).click();
    await atualizar();
    expect(tela.querySelector<HTMLInputElement>('input[type=search]')!.value).toBe('');
    expect(tela.querySelector('.total')!.textContent).toBe('18 ônibus');
  });

  it('CA-7: "Filtros" abre e fecha os chips, sem perder o que está ativo', async () => {
    await montar();
    await abrirFiltros();
    expect(
      Array.from(tela.querySelectorAll('mv-chip-de-filtro')).map((c) =>
        c.querySelector('button')!.childNodes[0].textContent!.trim(),
      ),
    ).toEqual([
      'Tipo',
      'Situação',
      'Cliente / linha',
      'Documentos',
      'Manutenção',
      'Idade',
      'Ar-condicionado',
    ]);
    await abrirChip('Tipo');
    await marcarNoMenu('Micro');
    await fecharMenu();
    await abrirFiltros();
    expect(tela.querySelector('mv-chip-de-filtro')).toBeNull();
    expect(prefixos()).toEqual(['1012', '1013', '1014', '1015']);
  });

  it('CA-8: o menu mostra quantos ônibus cada opção traria', async () => {
    await montar();
    await abrirFiltros();
    await abrirChip('Tipo');
    await marcarNoMenu('Micro');
    await fecharMenu();
    await abrirChip('Idade');
    expect(opcoesDoMenu()).toEqual(['Até 5 anos 2', '6 a 8 anos 2', 'Mais de 8 anos 0']);
    await fecharMenu();
    await abrirChip('Ar-condicionado');
    expect(opcoesDoMenu()).toEqual(['Com 2', 'Sem 2']);
    await fecharMenu();
  });

  it('CA-9: filtros combinados, total "de 18", selo e chips ativos', async () => {
    await montar();
    await abrirFiltros();
    await abrirChip('Tipo');
    await marcarNoMenu('Micro');
    await fecharMenu();
    await abrirChip('Ar-condicionado');
    await marcarNoMenu('Sem');
    await fecharMenu();
    expect(prefixos()).toEqual(['1013', '1014']);
    expect(tela.querySelector('.total')!.textContent).toBe('2 ônibus de 18');
    expect(tela.querySelector('.selo-filtros')!.textContent).toBe('2');
    expect(
      Array.from(tela.querySelectorAll('.filtro-ativo')).map((b) =>
        b.textContent!.replace('×', '').trim(),
      ),
    ).toEqual(['Tipo: Micro', 'Ar-condicionado: Sem']);
  });

  it('CA-10: opções do mesmo filtro somam', async () => {
    await montar();
    await abrirFiltros();
    await abrirChip('Tipo');
    await marcarNoMenu('Micro');
    await marcarNoMenu('Van');
    await fecharMenu();
    expect(prefixos()).toEqual(['1012', '1013', '1014', '1015', '1016', '1017', '1018']);
  });

  it('CA-11: faixas de idade', async () => {
    await montar();
    await abrirFiltros();
    await abrirChip('Idade');
    await marcarNoMenu('Mais de 8 anos');
    expect(prefixos()).toEqual(['1008', '1009']);
    await marcarNoMenu('Mais de 8 anos');
    await marcarNoMenu('Até 5 anos');
    await fecharMenu();
    expect(prefixos()).toEqual([
      '1003',
      '1004',
      '1007',
      '1010',
      '1012',
      '1015',
      '1016',
      '1017',
      '1018',
    ]);
  });

  it('CA-12: busca dentro do menu do chip', async () => {
    await montar();
    await abrirFiltros();
    await abrirChip('Tipo');
    const campo = overlay().querySelector<HTMLInputElement>('input.busca')!;
    campo.value = 'van';
    campo.dispatchEvent(new Event('input'));
    await atualizar();
    expect(opcoesDoMenu()).toEqual(['Van 3']);
    campo.value = 'xyz';
    campo.dispatchEvent(new Event('input'));
    await atualizar();
    expect(overlay().textContent).toContain('Nada encontrado.');
    await fecharMenu();
  });

  it('CA-13: remover um filtro ativo e limpar tudo', async () => {
    await montar();
    await abrirFiltros();
    await abrirChip('Tipo');
    await marcarNoMenu('Micro');
    await fecharMenu();
    await abrirChip('Ar-condicionado');
    await marcarNoMenu('Sem');
    await fecharMenu();
    await buscarPor('volare');
    tela.querySelector<HTMLButtonElement>('.filtro-ativo')!.click();
    await atualizar();
    expect(
      Array.from(tela.querySelectorAll('.filtro-ativo')).map((b) =>
        b.textContent!.replace('×', '').trim(),
      ),
    ).toEqual(['Ar-condicionado: Sem']);
    botao('Limpar filtros').click();
    await atualizar();
    expect(tela.querySelector('.total')!.textContent).toBe('18 ônibus');
    expect(tela.querySelector<HTMLInputElement>('input[type=search]')!.value).toBe('');
  });

  it('CA-14 (037a): clicar num contador filtra; "N ônibus" tira o filtro', async () => {
    await montar();
    botao('4 em viagem agora').click();
    await atualizar();
    expect(prefixos()).toEqual(['1001', '1002', '1003', '1017']);
    expect(botao('4 em viagem agora').classList).toContain('ativo');
    botao('4 ônibus').click();
    await atualizar();
    expect(tela.querySelector('.total')!.textContent).toBe('18 ônibus');
  });

  it('CA-15: Km atual decrescente com seta e aria-sort', async () => {
    await montar();
    const cabecalho = () =>
      Array.from(tela.querySelectorAll('th')).find((th) => th.textContent!.includes('Km atual'))!;
    cabecalho().querySelector('button')!.click();
    await atualizar();
    cabecalho().querySelector('button')!.click();
    await atualizar();
    expect(prefixos().slice(0, 4)).toEqual(['1008', '1009', '1011', '1006']);
    expect(cabecalho().getAttribute('aria-sort')).toBe('descending');
    expect(cabecalho().textContent).toContain('↓');
  });

  it('CA-16: Ano crescente, com empate desfeito pelo prefixo', async () => {
    await montar();
    Array.from(tela.querySelectorAll('th'))
      .find((th) => th.textContent!.includes('Ano'))!
      .querySelector('button')!
      .click();
    await atualizar();
    expect(prefixos().slice(0, 4)).toEqual(['1008', '1009', '1002', '1011']);
  });

  it('CA-17: próxima página e volta à página 1 ao filtrar', async () => {
    await montar();
    botao(/Próxima ›/).click();
    await atualizar();
    expect(prefixos()).toEqual(['1013', '1014', '1015', '1016', '1017', '1018']);
    expect(texto()).toContain('Mostrando 13–18 de 18');
    expect(texto()).toContain('Página 2 de 2');
    expect(botao(/Próxima ›/).disabled).toBe(true);
    botao('1 parado por documento').click();
    await atualizar();
    expect(texto()).toContain('Página 1 de 1');
  });

  it('CA-18: empresa sem ônibus mostra o vazio, sem contadores nem filtros', async () => {
    await montar([]);
    expect(texto()).toContain('Nenhum ônibus cadastrado ainda.');
    expect(tela.querySelector('.contadores')).toBeNull();
    expect(tela.querySelector('input[type=search]')).toBeNull();
  });

  it('CA-19: carregando mostra linhas-esqueleto', async () => {
    await montar('pendente');
    expect(tela.querySelectorAll('.linha-esqueleto').length).toBeGreaterThan(0);
    expect(tela.querySelector('[aria-busy=true]')).not.toBeNull();
    pedido.flush(FROTA_DE_TESTE);
    await atualizar();
    expect(tela.querySelector('.linha-esqueleto')).toBeNull();
  });

  it('CA-20: erro com "Tentar de novo" que repete a carga', async () => {
    await montar('erro');
    expect(texto()).toContain(
      'Não foi possível carregar os ônibus. Verifique sua conexão e tente de novo.',
    );
    botao('Tentar de novo').click();
    await atualizar();
    http.expectOne('/api/onibus').flush(FROTA_DE_TESTE);
    await atualizar();
    expect(tela.querySelector('.total')!.textContent).toBe('18 ônibus');
  });
});
