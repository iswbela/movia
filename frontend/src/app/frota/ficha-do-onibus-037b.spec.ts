import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { SITUACAO_VAZIA } from '../documentos/documento';
import { SessaoService } from '../nucleo/sessao';
import { FichaDoOnibus } from './ficha-do-onibus';
import { FROTA_DO_DIA } from './frota-do-dia-de-teste';
import { DadosDaFicha, Onibus, ViagemDoOnibus, ViagensDoOnibus } from './onibus';
import { responderProblemas } from './problemas-de-teste';

/** 06/10/2026, 06:40 em São Paulo: o relógio dos critérios de aceite. */
class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return new Date('2026-10-06T06:40:00-03:00');
  }
}

const PEDRA_ALTA = 'Mineração Pedra Alta';

function doDia(prefixo: string): Onibus {
  return structuredClone(FROTA_DO_DIA.find((o) => o.prefixo === prefixo)!);
}

/** A ficha como a API devolve com o seed (037b, RN-13): os campos da lista e os da ficha. */
function ficha(prefixo: string, extra: Partial<Onibus> = {}, dados: Partial<DadosDaFicha> = {}): Onibus {
  const o = doDia(prefixo);
  const nomes: Record<string, string> = {
    '101': 'Contagem (Eldorado) → Mina Pedra Alta',
    '102': 'Belo Horizonte (Barreiro) → Mina Pedra Alta',
    '104': 'Itabirito (Centro) → Mina Pedra Alta',
    '302': 'Contagem (Cidade Industrial) → Ferrovale',
  };
  if (o.linhaPadrao) {
    o.linhaPadrao = { ...o.linhaPadrao, nome: nomes[o.linhaPadrao.codigo] ?? 'Linha' };
  }
  o.renavamMascarado = '•••••••4321';
  o.chassiMascarado = '9BM••••••••123456';
  o.ficha = {
    proximaViagem: null,
    viagensProgramadasDeHoje: 0,
    exigencias: o.linhaPadrao ? [{ cliente: o.linhaPadrao.cliente, idadeMaxima: o.linhaPadrao.idadeMaxima }] : [],
    ...dados,
  };
  return { ...o, ...extra };
}

/** Uma viagem da aba, com o que muda em cada caso. */
function viagem(v: Partial<ViagemDoOnibus>): ViagemDoOnibus {
  return {
    id: 'v-' + Math.random().toString(36).slice(2),
    numero: '023',
    data: '2026-10-06',
    saidaPrevista: '13:20',
    cliente: PEDRA_ALTA,
    linha: '104',
    linhaNome: 'Itabirito (Centro) → Mina Pedra Alta',
    turno: 'B',
    sentido: 'ida',
    motorista: 'Rodrigo Pinto',
    status: 'programada',
    atrasoMin: 0,
    acimaDaTolerancia: false,
    extra: false,
    ...v,
  };
}

describe('Ficha do ônibus fiel ao design (demanda 037b)', () => {
  let fixture: ComponentFixture<FichaDoOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;

  async function montar(onibus: Onibus, opcoes: { perfil?: string; aba?: string } = {}) {
    await TestBed.configureTestingModule({
      imports: [FichaDoOnibus],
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
    const perfil = opcoes.perfil ?? 'diretor';
    http.expectOne('/api/sessao').flush({
      usuario: { nome: 'Teste' },
      empresa: { id: 'e1', codigo: 'IML', nome: 'Irmãos Lessa' },
      perfil: { codigo: perfil, rotulo: perfil, acessaGestao: true },
      empresas: [],
      contato: null,
    });
    fixture = TestBed.createComponent(FichaDoOnibus);
    fixture.componentRef.setInput('id', onibus.id);
    if (opcoes.aba) {
      fixture.componentRef.setInput('aba', opcoes.aba);
    }
    tela = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne(`/api/onibus/${onibus.id}`).flush(onibus);
    await atualizar();
    http
      .expectOne((r) => r.url === `/api/onibus/${onibus.id}/historico`)
      .flush({ itens: [], pagina: 0, total: 0, temMais: false });
    http.expectOne(`/api/onibus/${onibus.id}/documentos`).flush({ linhas: [], situacao: SITUACAO_VAZIA });
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const limpo = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();
  /** O texto com um espaço entre os pedaços (ícone e texto, linhas quebradas com <br>). */
  const palavras = (e: Element | null): string => {
    if (!e) {
      return '';
    }
    const pedacos: string[] = [];
    const andar = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    while (andar.nextNode()) {
      pedacos.push(andar.currentNode.textContent ?? '');
    }
    return pedacos.join(' ').replace(/\s+/g, ' ').trim();
  };
  const texto = () => limpo(tela);
  const abas = () => Array.from(tela.querySelectorAll('.abas .aba')).map((b) => limpo(b));
  const aba = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLElement>('.abas .aba')).find((b) => b.textContent!.includes(rotulo))!;
  const botoes = () => Array.from(tela.querySelectorAll('.acoes > button')).map((b) => limpo(b));
  const dados = () =>
    Object.fromEntries(
      Array.from(tela.querySelectorAll('.dados > div')).map((d) => [
        limpo(d.querySelector('dt')),
        Array.from(d.querySelectorAll('dd')).map((x) => limpo(x)),
      ]),
    );

  afterEach(() => {
    responderProblemas(http);
    http.verify();
  });

  describe('topo, ações e abas', () => {
    it('CA-1: a admin no 1009 vê o topo, o chip "◔ Na oficina", as cinco abas com o selo "1" e as ações', async () => {
      await montar(ficha('1009'), { perfil: 'administrador' });

      expect(limpo(tela.querySelector('.voltar'))).toBe('Voltar');
      expect(limpo(tela.querySelector('.caminho')).replace(/\s/g, '')).toBe('Cadastros›Ônibus›1009');
      expect(limpo(tela.querySelector('.topo .situacao'))).toBe('◔Na oficina');
      expect(tela.querySelector('.topo')!.textContent).not.toContain('dados de exemplo');
      expect(abas()).toEqual([
        'Resumo',
        'Documentos',
        'Manutenção 1 em aberto ou perto de vencer',
        'Problemas',
        'Viagens',
      ]);
      const selo = aba('Manutenção').querySelector('.selo')!;
      expect(selo.classList).not.toContain('vencido');
      expect(botoes()).toEqual(['Editar', 'Avisar um problema', '⋯']);
      expect(tela.querySelector('.avisar svg')).not.toBeNull();

      (tela.querySelector('.mais') as HTMLButtonElement).click();
      await atualizar();
      const itens = Array.from(document.querySelectorAll('.menu [cdkmenuitem]')).map((b) => limpo(b));
      expect(itens).toEqual(['Editar', 'Desativar']);
    });

    it('CA-1: o diretor não vê "Editar" nem "⋯", e vê "Avisar um problema"', async () => {
      await montar(ficha('1009'));
      expect(botoes()).toEqual(['Avisar um problema']);
    });

    it('CA-2: a manutenção não tem a aba Viagens, e ?aba=viagens abre o Resumo', async () => {
      await montar(ficha('1004', { linhaPadrao: null, viagemEmAndamento: null }, { exigencias: null }), {
        perfil: 'manutencao',
        aba: 'viagens',
      });
      expect(abas()).toEqual(['Resumo', 'Documentos', 'Manutenção', 'Problemas']);
      expect(aba('Resumo').classList).toContain('atual');
      expect(tela.querySelector('.historico')).not.toBeNull();
      expect(tela.querySelector('mv-aba-viagens-do-onibus')).toBeNull();
      // Nenhum pedido à rota das viagens (o afterEach confere com verify).
    });

    it('RN-3: cada aba tem endereço próprio, ?aba=viagens', async () => {
      await montar(ficha('1004'));
      aba('Viagens').click();
      expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/cadastros/onibus', doDia('1004').id], {
        queryParams: { aba: 'viagens' },
      });
    });
  });

  describe('Resumo', () => {
    it('CA-3: 1004 pronto com a próxima saída de hoje, a linha padrão e a exigência da Pedra Alta', async () => {
      await montar(
        ficha('1004', {}, { proximaViagem: { id: 'x', data: '2026-10-06', saida: '13:20', linha: '104' } }),
      );
      expect(limpo(tela.querySelector('.topo .situacao'))).toBe('✓Pronto para rodar');
      const quadro = tela.querySelector('.quadro')!;
      expect(quadro.classList).toContain('pronto');
      expect(limpo(quadro)).toBe('✓Pronto para rodar — próxima saída hoje às 13:20 (linha 104)');
      expect(limpo(tela.querySelector('.identidade .linha'))).toBe(
        'Linha padrão 104 — Mineração Pedra Alta · 2022 (4 anos) · 46 lugares · 340.578 km',
      );
      expect(palavras(tela.querySelector('.exigencias'))).toBe(
        'Exigências do cliente ✓ idade máxima 8 anos — atende até 2030',
      );
      expect(tela.querySelector('.exigencia .marca')!.classList).toContain('atende');
    });

    it('RN-5: próxima saída amanhã e em outro dia da semana', async () => {
      await montar(ficha('1004', {}, { proximaViagem: { id: 'x', data: '2026-10-08', saida: '05:20', linha: '104' } }));
      expect(limpo(tela.querySelector('.quadro'))).toBe(
        '✓Pronto para rodar — próxima saída qui 08/10 às 05:20 (linha 104)',
      );
    });

    it('RN-5: próxima saída amanhã', async () => {
      await montar(ficha('1004', {}, { proximaViagem: { id: 'x', data: '2026-10-07', saida: '05:20', linha: '104' } }));
      expect(limpo(tela.querySelector('.quadro'))).toContain('próxima saída amanhã às 05:20 (linha 104)');
    });

    it('CA-3: o 1005 tem o selo "2" na Manutenção (a OS-0240 e a troca de óleo próxima)', async () => {
      const o = ficha('1005');
      o.manutencao = { ...o.manutencao!, preventivasVencidasOuProximas: 1 };
      await montar(o);
      expect(limpo(aba('Manutenção').querySelector('.selo'))).toBe('2 em aberto ou perto de vencer');
    });

    it('CA-4: 1001 em viagem, com o quadro azul e a linha padrão nos dados', async () => {
      await montar(ficha('1001'));
      expect(limpo(tela.querySelector('.topo .situacao'))).toBe('▶Em viagem');
      const quadro = tela.querySelector('.quadro')!;
      expect(quadro.classList).toContain('viagem');
      expect(limpo(quadro)).toBe('▶Em viagem agora — linha 101, volta das 06:05 com Fernando Martins');
      expect(dados()['Linha padrão']).toEqual([
        '101 — Mineração Pedra Alta',
        'Contagem (Eldorado) → Mina Pedra Alta',
      ]);
    });

    it('CA-5: 1009 na oficina com 3 viagens de hoje e o link "Trocar na Escala →"', async () => {
      await montar(ficha('1009', {}, { viagensProgramadasDeHoje: 3 }));
      const quadro = tela.querySelector('.quadro')!;
      expect(quadro.classList).toContain('oficina');
      expect(limpo(quadro.querySelector('.texto-do-quadro'))).toMatch(
        /^Na oficina pela OS-0241 \(em diagnóstico\).*Não pode entrar na escala\. 3 viagens de hoje ainda estão com ele\.Ver o aviso$/,
      );
      const link = quadro.querySelector<HTMLAnchorElement>('a.trocar')!;
      expect(limpo(link)).toBe('Trocar na Escala →');
      expect(link.getAttribute('href')).toBe('/escala');
    });

    it('CA-5: para a manutenção, o mesmo quadro sem o link', async () => {
      await montar(ficha('1009', { linhaPadrao: null }, { viagensProgramadasDeHoje: 3, exigencias: null }), {
        perfil: 'manutencao',
      });
      expect(limpo(tela.querySelector('.quadro'))).toContain('3 viagens de hoje ainda estão com ele.');
      expect(tela.querySelector('.quadro a.trocar')).toBeNull();
    });

    it('CA-5: com as viagens trocadas, o acréscimo e o link somem', async () => {
      await montar(ficha('1009', {}, { viagensProgramadasDeHoje: 0 }));
      expect(texto()).not.toContain('viagens de hoje');
      expect(tela.querySelector('.quadro a.trocar')).toBeNull();
    });

    it('RN-5: parado com viagens de hoje também ganha o acréscimo e o link', async () => {
      await montar(ficha('1011', {}, { viagensProgramadasDeHoje: 1 }));
      expect(tela.querySelector('.quadro')!.classList).toContain('parado');
      expect(limpo(tela.querySelector('.quadro'))).toContain(
        'Não pode entrar na escala. 1 viagem de hoje ainda está com ele.',
      );
      expect(tela.querySelector('.quadro a.trocar')).not.toBeNull();
    });

    it('CA-6: 1010 reserva livre, a linha começa por "Reserva" e as cinco exigências por contrato', async () => {
      await montar(
        ficha(
          '1010',
          {},
          {
            exigencias: [
              { cliente: PEDRA_ALTA, idadeMaxima: 8 },
              { cliente: 'Laticínios Vertente', idadeMaxima: 10 },
              { cliente: 'Metalúrgica Ferrovale', idadeMaxima: 10 },
              { cliente: 'Atlas Log — Centro de Distribuição', idadeMaxima: 6 },
              { cliente: 'Hospital Vida Plena', idadeMaxima: 7 },
            ],
          },
        ),
      );
      expect(limpo(tela.querySelector('.quadro'))).toBe('✓Pronto para rodar — reserva livre agora');
      expect(limpo(tela.querySelector('.identidade .linha'))).toMatch(/^Reserva · 2024 \(2 anos\)/);
      expect(Array.from(tela.querySelectorAll('.exigencia')).map((e) => palavras(e))).toEqual([
        '✓ Mineração Pedra Alta: idade máxima 8 anos — atende até 2032',
        '✓ Laticínios Vertente: idade máxima 10 anos — atende até 2034',
        '✓ Metalúrgica Ferrovale: idade máxima 10 anos — atende até 2034',
        '✓ Atlas Log — Centro de Distribuição: idade máxima 6 anos — atende até 2030',
        '✓ Hospital Vida Plena: idade máxima 7 anos — atende até 2031',
      ]);
      expect(dados()['Linha padrão']).toEqual(['Reserva', 'cobre qualquer linha da frota']);
    });

    it('CA-7: ônibus de 2016 numa linha da Pedra Alta: "10 anos" e "não atende desde 2025" em laranja', async () => {
      const o = ficha('1002', { ano: 2016 });
      await montar(o);
      const idade = tela.querySelector('.identidade .linha .idade')!;
      expect(limpo(idade)).toBe('(10 anos)');
      expect(idade.classList).toContain('no-limite');
      const exigencia = tela.querySelector('.exigencia')!;
      expect(palavras(exigencia)).toBe('× idade máxima 8 anos — não atende desde 2025');
      expect(exigencia.querySelector('.marca')!.classList).not.toContain('atende');
      expect(exigencia.querySelector('.nao-atende')).not.toBeNull();
    });

    it('CA-7: o 1002 (2018, Pedra Alta) atende até 2026', async () => {
      await montar(ficha('1002'));
      expect(palavras(tela.querySelector('.exigencia'))).toBe('✓ idade máxima 8 anos — atende até 2026');
    });

    it('RN-8: contrato sem idade máxima', async () => {
      await montar(ficha('1004', {}, { exigencias: [{ cliente: PEDRA_ALTA, idadeMaxima: null }] }));
      expect(palavras(tela.querySelector('.exigencia'))).toBe('✓ O contrato da Mineração Pedra Alta não tem limite de idade');
    });

    it('CA-8: os cartões rápidos do 1003', async () => {
      await montar(ficha('1003'));
      const cartoes = Array.from(tela.querySelectorAll('.rapido')).map((c) => ({
        texto: palavras(c),
        tom: c.querySelector('.valor-rapido')!.className,
      }));
      expect(cartoes[0].texto).toBe('Km atual 420.046 km rodados');
      expect(cartoes[1].texto).toBe('Próximo vencimento vence 15/10 · em 9 dias Seguro APP/RC');
      expect(cartoes[1].tom).toContain('alerta');
      expect(cartoes[2].texto).toBe('Próxima preventiva vencida há 1.200 km Alinhamento e balanceamento');
      expect(cartoes[2].tom).toContain('vencido');
    });

    it('CA-9: a galeria tem Frente (duas linhas), Lateral e Interior com "Sem foto", sem envio', async () => {
      await montar(ficha('1004'));
      const fotos = Array.from(tela.querySelectorAll('.galeria .foto'));
      expect(fotos.map((f) => limpo(f))).toEqual(['Frente Sem foto', 'Lateral Sem foto', 'Interior Sem foto']);
      expect(fotos[0].classList).toContain('frente');
      expect(fotos.every((f) => f.querySelector('svg'))).toBe(true);
      expect(tela.querySelector('.galeria button, .galeria input')).toBeNull();
    });

    it('CA-10: sem documentos e sem linha: o quadro laranja e "sem data — completar"', async () => {
      const o = ficha('1010', {
        situacaoDocumental: {
          indisponivel: false,
          vencidos: [],
          semData: ['CRLV', 'Seguro APP/RC', 'Licença de fretamento', 'Aferição do cronotacógrafo'],
        },
        proximoVencimento: { tipo: 'CRLV', validade: null, situacao: 'SEM_DATA', dias: null },
      });
      await montar(o);
      const quadro = tela.querySelector('.quadro')!;
      expect(quadro.classList).toContain('aviso');
      expect(limpo(quadro)).toBe(
        '!Pronto para rodar — reserva livre agora. Falta informar a validade de: CRLV, seguro APP/RC, licença de fretamento e aferição do cronotacógrafo.',
      );
      expect(palavras(tela.querySelectorAll('.rapido')[1])).toBe('Próximo vencimento sem data — completar CRLV');
    });

    it('CA-11: para a manutenção, a linha começa pelo ano, sem "Linha padrão" nem "Exigências do cliente"', async () => {
      await montar(ficha('1009', { linhaPadrao: null }, { exigencias: null }), { perfil: 'manutencao' });
      expect(limpo(tela.querySelector('.identidade .linha'))).toBe('2017 (9 anos) · 46 lugares · 778.310 km');
      expect(dados()['Linha padrão']).toBeUndefined();
      expect(tela.querySelector('.exigencias')).toBeNull();
      expect(texto()).not.toContain('Exigências do cliente');
    });

    it('RN-7: os dados na ordem do design, com RENAVAM e chassi antes da linha padrão', async () => {
      await montar(ficha('1009'));
      expect(Object.keys(dados())).toEqual([
        'Tipo',
        'Modelo',
        'Carroceria',
        'Ano',
        'Lugares',
        'Ar-condicionado',
        'Acessibilidade',
        'Km atual',
        'RENAVAM',
        'Chassi',
        'Linha padrão',
      ]);
      expect(dados()['Ano']).toEqual(['2017 · 9 anos']);
    });
  });

  describe('aba Viagens', () => {
    async function abrirViagens(o: Onibus): Promise<ReturnType<HttpTestingController['expectOne']>> {
      await montar(o, { aba: 'viagens' });
      return http.expectOne(`/api/onibus/${o.id}/viagens`);
    }

    const linhas = (grupo: number) =>
      Array.from(tela.querySelectorAll('.grupo')[grupo].querySelectorAll('.linha.viagem')).map((l) =>
        Array.from(l.querySelectorAll('[role="cell"]')).map((c) => palavras(c)),
      );

    it('CA-12: próximas e últimas do 1004, o link "Ver todas em Viagens →" e a linha que abre a viagem', async () => {
      const o = ficha('1004');
      const v: ViagensDoOnibus = {
        ultimas: [
          viagem({ id: 'v013', numero: '013', saidaPrevista: '06:05', turno: 'C', sentido: 'volta', status: 'concluida' }),
          viagem({ id: 'v009', numero: '009', saidaPrevista: '05:20', turno: 'C', sentido: 'ida', status: 'concluida' }),
        ],
        proximas: [
          viagem({ id: 'v023' }),
          viagem({ id: 'v029', numero: '029', saidaPrevista: '14:05', sentido: 'volta' }),
          viagem({ id: 'v043', numero: '043', saidaPrevista: '21:20', turno: 'C' }),
          viagem({ id: 'v046', numero: '046', saidaPrevista: '22:05', turno: 'C', sentido: 'volta' }),
          viagem({ id: 'v101', numero: '009', data: '2026-10-07', saidaPrevista: '05:20', turno: 'A' }),
        ],
      };
      (await abrirViagens(o)).flush(v);
      await atualizar();

      const titulos = Array.from(tela.querySelectorAll('.grupo h3')).map((h) => limpo(h));
      expect(titulos).toEqual(['Últimas viagens', 'Próximas viagens']);
      expect(linhas(1)[0]).toEqual([
        '023',
        '06/10 hoje',
        '13:20',
        'Mineração Pedra Alta Linha 104 · Itabirito (Centro) → Mina Pedra Alta',
        'B · ida',
        'Rodrigo Pinto',
        '○ programada',
      ]);
      expect(linhas(1).map((l) => l[2])).toEqual(['13:20', '14:05', '21:20', '22:05', '05:20']);
      expect(linhas(1)[4][1]).toBe('07/10 qua');
      expect(linhas(0).map((l) => `${l[2]} ${l[4]} ${l[6]}`)).toEqual([
        '06:05 C · volta ✓ no horário',
        '05:20 C · ida ✓ no horário',
      ]);
      expect(tela.querySelector('.grupo .chip')!.classList).toContain('no-horario');
      const todas = tela.querySelector<HTMLAnchorElement>('.ver-todas')!;
      expect(limpo(todas)).toBe('Ver todas em Viagens →');
      expect(todas.getAttribute('href')).toBe('/viagens');
      // Clicar na linha "023" abre a viagem 023 de 06/10.
      expect(tela.querySelectorAll('.grupo')[1].querySelector('.linha.viagem')!.getAttribute('href')).toBe('/viagens/v023');
    });

    it('RN-11: os chips de status, a nota "viagem extra" e "a definir"', async () => {
      const o = ficha('1004');
      (await abrirViagens(o)).flush({
        ultimas: [
          viagem({ id: 'a', status: 'concluida', acimaDaTolerancia: true, atrasoMin: 14 }),
          viagem({ id: 'b', status: 'nao_realizada' }),
          viagem({ id: 'c', status: 'cancelada', extra: true, motorista: null }),
        ],
        proximas: [],
      });
      await atualizar();
      expect(linhas(0).map((l) => l[6])).toEqual([
        '! atrasada 14 min',
        '× não realizada',
        '– cancelada viagem extra',
      ]);
      expect(linhas(0)[2][5]).toBe('a definir');
      const chips = Array.from(tela.querySelectorAll('.grupo')[0].querySelectorAll('.chip')).map((c) =>
        ['atrasada', 'nao-realizada', 'cancelada'].find((t) => c.classList.contains(t)),
      );
      expect(chips).toEqual(['atrasada', 'nao-realizada', 'cancelada']);
      expect(limpo(tela.querySelectorAll('.grupo')[1].querySelector('.vazio'))).toBe('Nenhuma viagem.');
    });

    it('CA-13: a 010 do 1001 em "Últimas viagens" com "▶ em andamento"', async () => {
      const o = ficha('1001');
      (await abrirViagens(o)).flush({
        ultimas: [viagem({ id: 'v010', numero: '010', linha: '101', saidaPrevista: '06:05', status: 'em_andamento' })],
        proximas: [],
      });
      await atualizar();
      expect(linhas(0)[0][0]).toBe('010');
      expect(linhas(0)[0][6]).toBe('▶ em andamento');
      expect(tela.querySelector('.grupo .chip')!.classList).toContain('em-andamento');
    });

    it('CA-13: a reserva sem viagens e o desativado', async () => {
      (await abrirViagens(ficha('1010'))).flush({ ultimas: [], proximas: [] });
      await atualizar();
      expect(Array.from(tela.querySelectorAll('.grupo .vazio')).map((p) => limpo(p))).toEqual([
        'Nenhuma viagem marcada. Reservas entram quando a Escala precisa.',
        'Nenhuma viagem marcada. Reservas entram quando a Escala precisa.',
      ]);
    });

    it('CA-13: o 1008 desativado: "Desativado: não entra mais na escala."', async () => {
      const o = ficha('1008', {
        ativo: false,
        situacao: 'desativado',
        desativadoEm: '2026-10-06T09:00:00Z',
        motivoDesativacao: 'vendido',
      });
      (await abrirViagens(o)).flush({ ultimas: [], proximas: [] });
      await atualizar();
      expect(Array.from(tela.querySelectorAll('.grupo .vazio')).map((p) => limpo(p))).toEqual([
        'Desativado: não entra mais na escala.',
        'Desativado: não entra mais na escala.',
      ]);
    });

    it('RN-12: carregando mostra as linhas-esqueleto', async () => {
      const pedido = await abrirViagens(ficha('1004'));
      expect(tela.querySelector('mv-aba-viagens-do-onibus .esqueleto')!.getAttribute('aria-busy')).toBe('true');
      pedido.flush({ ultimas: [], proximas: [] });
    });

    it('CA-14: a rota das viagens falha e a da ficha não: só a aba mostra o erro, com "Tentar de novo"', async () => {
      const o = ficha('1004');
      (await abrirViagens(o)).flush({}, { status: 500, statusText: 'erro' });
      await atualizar();
      expect(palavras(tela.querySelector('mv-aba-viagens-do-onibus [role="alert"]'))).toBe(
        'Não foi possível carregar as viagens. Verifique sua conexão e tente de novo. Tentar de novo',
      );
      // O resto da ficha continua de pé.
      expect(limpo(tela.querySelector('.topo .situacao'))).toBe('✓Pronto para rodar');
      expect(abas()).toContain('Viagens');

      (tela.querySelector('mv-aba-viagens-do-onibus .tentar') as HTMLButtonElement).click();
      http.expectOne(`/api/onibus/${o.id}/viagens`).flush({ ultimas: [], proximas: [viagem({ id: 'v023' })] });
      await atualizar();
      expect(tela.querySelector('mv-aba-viagens-do-onibus [role="alert"]')).toBeNull();
      expect(linhas(1)[0][0]).toBe('023');
    });
  });
});
