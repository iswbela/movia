import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';

import { OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { EstadoDaListaDeOnibus } from './estado-da-lista';
import { FROTA_DO_DIA } from './frota-do-dia-de-teste';
import { ListaDeOnibus } from './lista-de-onibus';
import { Onibus } from './onibus';
import { acessoDeTeste } from '../nucleo/permissoes-de-teste';

/** Relógio dos testes da 037a: 06/10/2026, 06:40. */
class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

/** CA-12: o 1008 desativado como "Vendido" pela admin, como a API devolve. */
const FROTA_COM_1008_DESATIVADO: Onibus[] = FROTA_DO_DIA.map((o) =>
  o.prefixo === '1008'
    ? {
        ...o,
        ativo: false,
        situacao: 'desativado' as const,
        desativadoEm: '2026-10-06T09:30:00Z',
        motivoDesativacao: 'vendido' as const,
      }
    : o,
);

/** CA-14: a resposta da API para a manutenção, sem linha padrão nem viagem (RN-18). */
const FROTA_DA_MANUTENCAO: Onibus[] = FROTA_DO_DIA.map((o) => ({
  ...o,
  linhaPadrao: null,
  viagemEmAndamento: null,
}));

interface Montagem {
  perfil?: string;
  frota?: Onibus[] | 'erro' | 'pendente';
  situacao?: string;
  faixa?: string;
}

describe('Lista de ônibus igual ao design (demanda 037a)', () => {
  let fixture: ComponentFixture<ListaDeOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let pedido: TestRequest;

  async function montar({
    perfil = 'diretor',
    frota = FROTA_DO_DIA,
    situacao,
    faixa = '30',
  }: Montagem = {}) {
    await TestBed.configureTestingModule({
      imports: [ListaDeOnibus],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: Relogio, useClass: RelogioDaDemo },
        ...(situacao
          ? [
              {
                provide: ActivatedRoute,
                useValue: { snapshot: { queryParamMap: convertToParamMap({ situacao }) } },
              },
            ]
          : []),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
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
    pedido = http.expectOne('/api/onibus');
    if (frota === 'erro') {
      pedido.error(new ProgressEvent('error'), { status: 0 });
    } else if (frota !== 'pendente') {
      pedido.flush(frota, { headers: { 'X-Faixa-Atencao-Dias': faixa } });
    }
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const estado = () => TestBed.inject(EstadoDaListaDeOnibus);
  const limpo = (el: Element | null | undefined) =>
    (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const texto = () => limpo(tela);
  const prefixos = () =>
    Array.from(tela.querySelectorAll('tbody td.prefixo')).map((td) => limpo(td));
  const contadores = () =>
    Array.from(tela.querySelectorAll('.contadores .contador')).map((b) => limpo(b));
  const contador = (inicio: RegExp) =>
    Array.from(tela.querySelectorAll<HTMLButtonElement>('.contadores .contador')).find((b) =>
      inicio.test(limpo(b)),
    )!;
  const botao = (rotulo: string | RegExp, raiz: ParentNode = tela) =>
    Array.from(raiz.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      typeof rotulo === 'string' ? limpo(b) === rotulo : rotulo.test(limpo(b)),
    )!;
  const linha = (prefixo: string) =>
    Array.from(tela.querySelectorAll<HTMLTableRowElement>('tbody tr')).find(
      (tr) => limpo(tr.querySelector('.prefixo')) === prefixo,
    )!;
  const partes = (prefixo: string, celula: string) =>
    Array.from(linha(prefixo).querySelector(celula)!.children)
      .map((c) => limpo(c))
      .join(' | ');
  const ativos = () =>
    Array.from(tela.querySelectorAll('.filtro-ativo')).map((b) => limpo(b).replace('×', '').trim());
  const opcoes = (chave: string): string[] =>
    (fixture.componentInstance['chips']() as { chave: string; opcoes: OpcaoComContagem[] }[])
      .find((c) => c.chave === chave)!
      .opcoes.map((o) => `${o.rotulo} ${o.quantidade}`);
  const itensDoMenu = () =>
    Array.from(document.querySelectorAll('.cdk-overlay-container .menu button')).map((b) =>
      limpo(b),
    );

  async function clicar(el: HTMLElement) {
    el.click();
    await atualizar();
  }

  async function irParaAPagina(indice: number) {
    estado().pagina.set(indice);
    await atualizar();
  }

  afterEach(() => {
    const e = estado();
    e.selecao.set({});
    e.busca.set('');
    e.soComPendencia.set(false);
    e.filtrosAbertos.set(false);
    e.ordem.set({ coluna: 'prefixo', direcao: 'asc' });
    e.pagina.set(0);
    http.verify();
  });

  it('CA-1: os cinco contadores do design, nesta ordem, sem os por tipo nem "na frota"', async () => {
    await montar();
    expect(contadores()).toEqual([
      '18 ônibus',
      '15 prontos para rodar',
      '4 em viagem agora',
      '2 na oficina',
      '1 parado por documento',
    ]);
    expect(contador(/parado/).classList).not.toContain('zerado');
    expect(contador(/^18 ônibus/).title).toBe('Mostrar todos');
    expect(contador(/prontos/).title).toBe('Inclui os que estão em viagem agora');
    expect(contador(/em viagem/).title).toBe('Saíram e ainda não chegaram');
    expect(contador(/oficina/).title).toBe('Com conserto aberto que impede de rodar');
    expect(contador(/^18 ônibus/).querySelector('.ponto')).toBeNull();
    expect(contador(/prontos/).querySelector('.ponto')).not.toBeNull();
    expect(texto()).not.toMatch(/na frota|11 ônibus|4 micros|3 vans/);
    expect(limpo(tela.querySelector('.total'))).toBe('18 ônibus');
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
  });

  it('CA-2: situação de cada ônibus com o chip e a nota do design', async () => {
    await montar();
    const situacao = (p: string) => limpo(linha(p).querySelector('.situacao'));
    const nota = (p: string) => limpo(linha(p).querySelector('.nota'));
    for (const p of ['1001', '1002', '1003']) {
      expect(situacao(p)).toBe('▶Em viagem');
      expect(linha(p).querySelector('.nota')).toBeNull();
    }
    expect(situacao('1009')).toBe('◔Na oficina');
    expect(nota('1009')).toBe('OS-0241 · desde 05:40');
    expect(situacao('1011')).toBe('■Parado (documento)');
    expect(nota('1011')).toBe('licença de fretamento venceu há 6 dias');
    expect(linha('1011').querySelector('.nota.vermelha')).not.toBeNull();
    let prontos = tela.querySelectorAll('tbody .situacao.pronto').length;

    await irParaAPagina(1);
    expect(situacao('1017')).toBe('▶Em viagem');
    expect(situacao('1015')).toBe('◔Na oficina');
    expect(nota('1015')).toBe('OS-0238 · desde 05/10');
    prontos += tela.querySelectorAll('tbody .situacao.pronto').length;
    expect(prontos).toBe(11);
    expect(limpo(tela.querySelector('tbody .situacao.pronto'))).toBe('✓Pronto para rodar');
    expect(texto()).not.toContain('Na frota');
  });

  it('CA-2 (RN-3): problema avisado sem OS mostra "não roda: <categoria>"', async () => {
    await montar({
      frota: FROTA_DO_DIA.map((o) =>
        o.prefixo === '1004'
          ? {
              ...o,
              situacao: 'oficina' as const,
              problema: {
                pendencia: 'p1',
                categoria: 'pneu_furado',
                nomeDaCategoria: 'pneu furado',
                avisadaEm: '2026-10-06T09:00:00Z',
                avisadaPor: 'Sr. Lessa',
                responsavel: 'Oficina',
              },
            }
          : o,
      ),
    });
    expect(limpo(linha('1004').querySelector('.nota'))).toBe('não roda: pneu furado');
  });

  it('CA-3: o contador filtra, ganha o contorno e conta depois do filtro; "N ônibus" tira', async () => {
    await montar();
    await clicar(contador(/em viagem/));
    expect(prefixos()).toEqual(['1001', '1002', '1003', '1017']);
    expect(contador(/em viagem/).classList).toContain('ativo');
    expect(contador(/em viagem/).getAttribute('aria-pressed')).toBe('true');
    expect(ativos()).toEqual(['Situação: Em viagem']);
    expect(contadores()).toEqual([
      '4 ônibus',
      '4 prontos para rodar',
      '4 em viagem agora',
      '0 na oficina',
      '0 parados por documento',
    ]);
    expect(contador(/parados/).classList).toContain('zerado');

    await clicar(contador(/prontos/));
    expect(limpo(tela.querySelector('.total'))).toBe('15 ônibus de 18');
    expect(ativos()).toEqual(['Situação: Pronto para rodar', 'Situação: Em viagem']);

    await clicar(contador(/^15 ônibus/));
    expect(limpo(tela.querySelector('.total'))).toBe('18 ônibus');
    expect(ativos()).toEqual([]);
  });

  it('CA-3: clicar de novo no contador ativo tira o filtro', async () => {
    await montar();
    await clicar(contador(/oficina/));
    expect(prefixos()).toEqual(['1009', '1015']);
    await clicar(contador(/oficina/));
    expect(limpo(tela.querySelector('.total'))).toBe('18 ônibus');
  });

  it('CA-4: linha padrão com o cliente, reserva e a idade no limite do contrato', async () => {
    await montar();
    expect(partes('1002', 'td.linha-padrao')).toBe('102 | Mineração Pedra Alta');
    expect(partes('1002', 'td.ano')).toBe('2018 | 8 anos');
    expect(linha('1002').querySelector('.idade')!.classList).toContain('no-limite');
    expect(partes('1001', 'td.linha-padrao')).toBe('101 | Mineração Pedra Alta');
    expect(linha('1001').querySelector('.idade')!.classList).not.toContain('no-limite');
    expect(partes('1009', 'td.linha-padrao')).toBe('302 | Metalúrgica Ferrovale');
    expect(partes('1009', 'td.ano')).toBe('2017 | 9 anos');
    expect(linha('1009').querySelector('.idade')!.classList).not.toContain('no-limite');
    expect(partes('1007', 'td.linha-padrao')).toBe('Reserva | cobre qualquer linha');
  });

  it('CA-4 (RN-11): com mais de uma linha, "e mais N" no lugar do cliente', async () => {
    await montar({
      frota: FROTA_DO_DIA.map((o) =>
        o.prefixo === '1001' ? { ...o, linhaPadrao: { ...o.linhaPadrao!, maisLinhas: 2 } } : o,
      ),
    });
    expect(partes('1001', 'td.linha-padrao')).toBe('101 | e mais 2');
  });

  it('CA-5: próximo vencimento e próxima preventiva, com a cor da situação e a foto', async () => {
    await montar();
    expect(partes('1003', 'td.vencimento')).toBe('Seguro APP/RC | vence 15/10 · em 9 dias');
    expect(linha('1003').querySelector('td.vencimento .valor.alerta')).not.toBeNull();
    expect(partes('1003', 'td.preventiva')).toBe(
      'Alinhamento e balanceamento | vencida há 1.200 km',
    );
    expect(linha('1003').querySelector('td.preventiva .valor.vencido')).not.toBeNull();
    expect(partes('1011', 'td.vencimento')).toBe('Licença de fretamento | venceu 30/09');
    expect(linha('1011').querySelector('td.vencimento .valor.vencido')).not.toBeNull();
    expect(partes('1009', 'td.vencimento')).toBe('CRLV | 01/04/27');
    expect(linha('1009').querySelector('td.vencimento .valor.normal')).not.toBeNull();
    expect(partes('1005', 'td.preventiva')).toBe(
      'Troca de óleo do motor e filtros | faltam 420 km',
    );
    expect(linha('1005').querySelector('td.preventiva .valor.alerta')).not.toBeNull();
    expect(texto()).not.toContain('Próxima ·');
    const fotos = tela.querySelectorAll('tbody td.foto .quadro-da-foto[aria-hidden="true"]');
    expect(fotos.length).toBe(12);

    await irParaAPagina(1);
    expect(partes('1015', 'td.preventiva')).toBe('Revisão de freios | vencida há 150 km');
    expect(linha('1015').querySelector('td.preventiva .valor.vencido')).not.toBeNull();
  });

  it('CA-5 (RN-13): "sem data — completar", "vence hoje", "em 1 dia" e "—" sem tipo ativo', async () => {
    const com = (prefixo: string, proximoVencimento: Onibus['proximoVencimento']) => (o: Onibus) =>
      o.prefixo === prefixo ? { ...o, proximoVencimento } : o;
    await montar({
      frota: FROTA_DO_DIA.map(
        com('1001', { tipo: 'CRLV', validade: null, situacao: 'SEM_DATA', dias: null }),
      )
        .map(com('1002', { tipo: 'CRLV', validade: '2026-10-06', situacao: 'CRITICO', dias: 0 }))
        .map(com('1004', { tipo: 'CRLV', validade: '2026-10-07', situacao: 'CRITICO', dias: 1 }))
        .map(com('1005', null)),
    });
    expect(partes('1001', 'td.vencimento')).toBe('CRLV | sem data — completar');
    expect(linha('1001').querySelector('td.vencimento .valor.alerta')).not.toBeNull();
    expect(partes('1002', 'td.vencimento')).toBe('CRLV | vence hoje');
    expect(partes('1004', 'td.vencimento')).toBe('CRLV | vence 07/10 · em 1 dia');
    expect(partes('1005', 'td.vencimento')).toBe('—');
  });

  it('CA-6: os sete filtros, as visões salvas e as contagens dos menus', async () => {
    await montar();
    await clicar(botao(/Filtros/));
    expect(
      Array.from(tela.querySelectorAll('mv-chip-de-filtro button.chip')).map((b) =>
        limpo(b).replace('▾', '').trim(),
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
    expect(limpo(tela.querySelector('.visoes'))).toBe(
      'Visões salvas Parados agora Reservas livres Documentos vencendo',
    );
    expect(opcoes('situacao')).toEqual([
      'Pronto para rodar 11',
      'Em viagem 4',
      'Na oficina 2',
      'Parado (documento) 1',
      'Desativados 0',
    ]);
    expect(opcoes('cliente')).toEqual([
      'Mineração Pedra Alta (101–104) 4',
      'Laticínios Vertente (201–202) 2',
      'Metalúrgica Ferrovale (301–303) 3',
      'Atlas Log — Centro de Distribuição (401–402) 2',
      'Hospital Vida Plena (501) 1',
      'Reserva 6',
    ]);
    expect(opcoes('documentos')).toEqual([
      'Em dia 14',
      'Vence em até 30 dias 3',
      'Vencido 1',
      'Sem data 0',
    ]);
    expect(opcoes('manutencao')).toEqual([
      'Em dia 12',
      'Preventiva próxima 1',
      'Preventiva vencida 2',
      'Conserto aberto 5',
    ]);
  });

  it('CA-6 (RN-8): o "30" de "Vence em até 30 dias" é a faixa de atenção da empresa', async () => {
    await montar({ faixa: '20' });
    expect(opcoes('documentos')[1]).toBe('Vence em até 20 dias 3');
  });

  it('CA-7: as visões salvas substituem os filtros, ficam grafite e, de novo, limpam', async () => {
    await montar();
    await clicar(botao(/Filtros/));
    const visao = (rotulo: string) => botao(rotulo, tela.querySelector('.visoes')!);

    await clicar(visao('Parados agora'));
    expect(prefixos()).toEqual(['1009', '1011', '1015']);
    expect(visao('Parados agora').classList).toContain('ativa');
    expect(ativos()).toEqual(['Situação: Na oficina', 'Situação: Parado (documento)']);

    await clicar(visao('Reservas livres'));
    expect(prefixos()).toEqual(['1007', '1008', '1010', '1018']);
    expect(visao('Parados agora').classList).not.toContain('ativa');

    await clicar(visao('Documentos vencendo'));
    expect(prefixos()).toEqual(['1003', '1006', '1011', '1014']);

    await clicar(visao('Documentos vencendo'));
    expect(limpo(tela.querySelector('.total'))).toBe('18 ônibus');
    expect(ativos()).toEqual([]);

    const busca = tela.querySelector<HTMLInputElement>('input[type=search]')!;
    busca.value = '1001';
    busca.dispatchEvent(new Event('input'));
    await atualizar();
    await clicar(visao('Parados agora'));
    expect(estado().busca()).toBe('');
    expect(prefixos()).toEqual(['1009', '1011', '1015']);
  });

  it('CA-8: "Só com pendência" deixa 9 ônibus, conta como filtro e sai pelo "×" do chip', async () => {
    await montar();
    const interruptor = () => tela.querySelector<HTMLButtonElement>('button[role=switch]')!;
    expect(limpo(interruptor())).toBe('Só com pendência');
    expect(interruptor().getAttribute('aria-checked')).toBe('false');

    await clicar(interruptor());
    expect(interruptor().getAttribute('aria-checked')).toBe('true');
    expect(prefixos()).toEqual([
      '1003',
      '1005',
      '1006',
      '1008',
      '1009',
      '1011',
      '1014',
      '1015',
      '1017',
    ]);
    expect(limpo(tela.querySelector('.selo-filtros'))).toBe('1');
    expect(ativos()).toEqual(['Só com pendência']);

    await clicar(tela.querySelector<HTMLButtonElement>('.filtro-ativo')!);
    expect(interruptor().getAttribute('aria-checked')).toBe('false');
    expect(limpo(tela.querySelector('.total'))).toBe('18 ônibus');
  });

  it('CA-8 (RN-7): problema avisado em aberto também é pendência', async () => {
    await montar({
      frota: FROTA_DO_DIA.map((o) => (o.prefixo === '1004' ? { ...o, problemaEmAberto: true } : o)),
    });
    await clicar(tela.querySelector<HTMLButtonElement>('button[role=switch]')!);
    expect(prefixos()).toContain('1004');
    expect(prefixos().length).toBe(10);
  });

  it('CA-9: um chip por valor; o "×" tira só aquele valor; "Limpar filtros" limpa tudo', async () => {
    await montar();
    estado().selecao.set({ tipo: ['micro', 'van'], documentos: ['vencendo'] });
    await atualizar();
    expect(prefixos()).toEqual(['1014']);
    expect(limpo(tela.querySelector('.total'))).toBe('1 ônibus de 18');
    expect(limpo(tela.querySelector('.selo-filtros'))).toBe('3');
    expect(ativos()).toEqual(['Tipo: Micro', 'Tipo: Van', 'Documentos: Vence em até 30 dias']);

    await clicar(botao(/^Tipo: Van/));
    expect(estado().selecao()['tipo']).toEqual(['micro']);
    expect(ativos()).toEqual(['Tipo: Micro', 'Documentos: Vence em até 30 dias']);

    estado().busca.set('volare');
    estado().soComPendencia.set(true);
    await atualizar();
    await clicar(botao('Limpar filtros', tela.querySelector('.ativos')!));
    expect(estado().selecao()).toEqual({});
    expect(estado().busca()).toBe('');
    expect(estado().soComPendencia()).toBe(false);
    expect(limpo(tela.querySelector('.total'))).toBe('18 ônibus');
  });

  it('CA-10: ?situacao=parado mostra só o 1011, com o contador de parados com contorno', async () => {
    await montar({ situacao: 'parado' });
    expect(prefixos()).toEqual(['1011']);
    expect(contador(/parado/).classList).toContain('ativo');
  });

  it('CA-10: ?situacao=frota vale como sem filtro Situação', async () => {
    await montar({ situacao: 'frota' });
    expect(limpo(tela.querySelector('.total'))).toBe('18 ônibus');
    expect(ativos()).toEqual([]);
  });

  it('CA-11: ordenação por Situação, Próximo vencimento, Próxima preventiva e Linha padrão', async () => {
    await montar();
    estado().ordem.set({ coluna: 'situacao', direcao: 'asc' });
    await atualizar();
    expect(prefixos().slice(0, 8)).toEqual([
      '1011',
      '1009',
      '1015',
      '1001',
      '1002',
      '1003',
      '1017',
      '1004',
    ]);

    estado().ordem.set({ coluna: 'vencimento', direcao: 'asc' });
    await atualizar();
    expect(prefixos().slice(0, 4)).toEqual(['1011', '1003', '1006', '1014']);

    estado().ordem.set({ coluna: 'preventiva', direcao: 'asc' });
    await atualizar();
    expect(prefixos().slice(0, 3)).toEqual(['1003', '1015', '1005']);

    estado().ordem.set({ coluna: 'linha', direcao: 'asc' });
    await atualizar();
    await irParaAPagina(1);
    expect(prefixos()).toEqual(['1007', '1008', '1010', '1011', '1015', '1018']);
  });

  it('CA-11 (RN-12): cabeçalho com Foto, as colunas novas, setas e aria-sort', async () => {
    await montar();
    const cabecalhos = Array.from(tela.querySelectorAll('thead th')).map((th) => limpo(th));
    expect(cabecalhos).toEqual([
      'Foto',
      'Prefixo↑',
      'Placa↕',
      'Tipo↕',
      'Modelo / carroceria↕',
      'Ano↕',
      'Lugares↕',
      'Linha padrão↕',
      'Km atual↕',
      'Situação↕',
      'Próximo vencimento↕',
      'Próxima preventiva↕',
      'Ações',
    ]);
    const situacao = Array.from(tela.querySelectorAll('thead th')).find((th) =>
      limpo(th).startsWith('Situação'),
    )!;
    await clicar(situacao.querySelector('button')!);
    expect(situacao.getAttribute('aria-sort')).toBe('ascending');
  });

  it('CA-12: o desativado sai dos contadores e das reservas livres e aparece só no filtro', async () => {
    await montar({ frota: FROTA_COM_1008_DESATIVADO });
    expect(contadores().slice(0, 2)).toEqual(['17 ônibus', '14 prontos para rodar']);
    await clicar(botao(/Filtros/));
    await clicar(botao('Reservas livres', tela.querySelector('.visoes')!));
    expect(prefixos()).toEqual(['1007', '1010', '1018']);

    estado().selecao.set({ situacao: ['desativado'] });
    await atualizar();
    expect(prefixos()).toEqual(['1008']);
    expect(linha('1008').classList).toContain('desativado');
    expect(limpo(linha('1008').querySelector('.situacao'))).toBe('–Desativado');
    expect(limpo(linha('1008').querySelector('.nota'))).toBe('vendido em 06/10');
    expect(partes('1008', 'td.preventiva')).toBe('—');
  });

  it('CA-13: o menu "⋯" da admin tem Editar e Desativar; o do diretor, só "Ver ficha"', async () => {
    await montar({ perfil: 'administrador' });
    const importar = botao('Importar planilha');
    expect(importar.querySelector('path')!.getAttribute('d')).toBe('M12 15V3M7 8l5-5 5 5M5 21h14');
    await clicar(linha('1009').querySelector<HTMLButtonElement>('.mais')!);
    expect(itensDoMenu()).toEqual(['Ver ficha', 'Editar', 'Desativar']);
  });

  it('CA-13: o diretor vê só "Ver ficha" e não vê "Importar planilha"', async () => {
    await montar();
    expect(botao('Importar planilha')).toBeUndefined();
    await clicar(linha('1009').querySelector<HTMLButtonElement>('.mais')!);
    expect(itensDoMenu()).toEqual(['Ver ficha']);
  });

  it('CA-14: a manutenção não vê a Linha padrão, o filtro Cliente / linha nem "Reservas livres"', async () => {
    await montar({ perfil: 'manutencao', frota: FROTA_DA_MANUTENCAO });
    expect(Array.from(tela.querySelectorAll('thead th')).map((th) => limpo(th))).not.toContain(
      'Linha padrão↕',
    );
    expect(tela.querySelector('td.linha-padrao')).toBeNull();
    expect(tela.querySelector('table')!.classList).toContain('sem-linha');
    expect(contadores()).toEqual([
      '18 ônibus',
      '15 prontos para rodar',
      '4 em viagem agora',
      '2 na oficina',
      '1 parado por documento',
    ]);
    await clicar(botao(/Filtros/));
    expect(
      Array.from(tela.querySelectorAll('mv-chip-de-filtro button.chip')).map((b) =>
        limpo(b).replace('▾', '').trim(),
      ),
    ).toEqual(['Tipo', 'Situação', 'Documentos', 'Manutenção', 'Idade', 'Ar-condicionado']);
    expect(limpo(tela.querySelector('.visoes'))).toBe(
      'Visões salvas Parados agora Documentos vencendo',
    );
    expect(partes('1002', 'td.ano')).toBe('2018 | 8 anos');
    expect(linha('1002').querySelector('.idade')!.classList).not.toContain('no-limite');
  });

  it('CA-14: mesmo que a resposta trouxesse a idade máxima, a manutenção vê a idade em cinza', async () => {
    await montar({ perfil: 'manutencao' });
    expect(linha('1002').querySelector('.idade')!.classList).not.toContain('no-limite');
  });

  for (const perfil of ['administrativo', 'trafego']) {
    it(`CA-15: ${perfil} vê a lista igual à do diretor`, async () => {
      await montar({ perfil });
      expect(contadores()[1]).toBe('15 prontos para rodar');
      expect(partes('1002', 'td.linha-padrao')).toBe('102 | Mineração Pedra Alta');
      expect(linha('1002').querySelector('.idade')!.classList).toContain('no-limite');
    });
  }

  it('CA-17: carregando mostra 5 contadores-esqueleto e as linhas-esqueleto', async () => {
    await montar({ frota: 'pendente' });
    expect(tela.querySelectorAll('.contador.esqueleto').length).toBe(5);
    expect(tela.querySelectorAll('.linha-esqueleto').length).toBeGreaterThan(0);
    pedido.flush(FROTA_DO_DIA);
    await atualizar();
    expect(tela.querySelector('.linha-esqueleto')).toBeNull();
  });

  it('CA-17: erro com "Tentar de novo"', async () => {
    await montar({ frota: 'erro' });
    expect(texto()).toContain(
      'Não foi possível carregar os ônibus. Verifique sua conexão e tente de novo.',
    );
    await clicar(botao('Tentar de novo'));
    http.expectOne('/api/onibus').flush(FROTA_DO_DIA);
    await atualizar();
    expect(limpo(tela.querySelector('.total'))).toBe('18 ônibus');
  });

  it('CA-17: empresa sem ônibus, com "Importar planilha" e "Novo ônibus" só para a admin', async () => {
    await montar({ perfil: 'administrador', frota: [] });
    expect(texto()).toContain('Nenhum ônibus cadastrado ainda.');
    expect(
      Array.from(tela.querySelectorAll('.acoes-do-vazio button')).map((b) => limpo(b)),
    ).toEqual(['Importar planilha', 'Novo ônibus']);
  });

  it('CA-17: empresa sem ônibus, sem botões para o diretor', async () => {
    await montar({ frota: [] });
    expect(texto()).toContain('Nenhum ônibus cadastrado ainda.');
    expect(tela.querySelector('.acoes-do-vazio')).toBeNull();
  });

  it('RN-17: "Nenhum ônibus com esses filtros" com "Limpar filtros"', async () => {
    await montar();
    estado().busca.set('xyz');
    await atualizar();
    expect(limpo(tela.querySelector('.sem-resultado p'))).toBe('Nenhum ônibus com esses filtros');
    await clicar(botao('Limpar filtros', tela.querySelector('.sem-resultado')!));
    expect(limpo(tela.querySelector('.total'))).toBe('18 ônibus');
  });
});
