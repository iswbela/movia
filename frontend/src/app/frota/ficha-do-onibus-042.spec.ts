import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { SITUACAO_VAZIA } from '../documentos/documento';
import { AcoesDaOs } from '../manutencao/acoes-da-os';
import { ItemDoPlano, ManutencaoDoOnibus, OrdemDeServico } from '../manutencao/manutencao';
import { OS_0230, OS_0231, OS_0235, OS_0240, OS_0241, item, os, sessao } from '../manutencao/os-de-teste';
import { SessaoService } from '../nucleo/sessao';
import { AbaCustosDoOnibus } from './aba-custos-do-onibus';
import { FichaDoOnibus } from './ficha-do-onibus';
import { FROTA_DO_DIA } from './frota-do-dia-de-teste';
import { Onibus } from './onibus';
import { OC_0405, responderProblemas } from './problemas-de-teste';
import { ProblemaDoOnibus } from './problemas-do-onibus';
import {
  custosDaOficina,
  itensDeAgora,
  itensDoHistorico,
  resumoDoTitulo,
  seloDaAba,
  seloDoPrazo,
  totalDoHistorico,
} from './problemas-e-consertos';

/** 06/10/2026, 06:40 em São Paulo: o relógio dos critérios de aceite. */
const AGORA = new Date('2026-10-06T06:40:00-03:00');

class RelogioDaDemo extends Relogio {
  override agora(): Date {
    return AGORA;
  }
}

const limpo = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim();

function doDia(prefixo: string): Onibus {
  const o = structuredClone(FROTA_DO_DIA.find((x) => x.prefixo === prefixo)!);
  o.ficha = { proximaViagem: null, viagensProgramadasDeHoje: 0, exigencias: [] };
  return o;
}

/** Os 5 itens do plano do 1009, todos em dia. */
const PLANO_DO_1009: ItemDoPlano[] = [
  item('1009', 'Alinhamento e balanceamento', { intervaloKm: 10000, faltamKm: 6200, progresso: 38 }),
  item('1009', 'Lubrificação geral', { intervaloKm: 10000, faltamKm: 4100, progresso: 59 }),
  item('1009', 'Revisão de freios', { intervaloKm: 30000, faltamKm: 6800, progresso: 77 }),
  item('1009', 'Revisão do ar-condicionado', {
    intervaloKm: null,
    intervaloDias: 180,
    medida: 'dias',
    faltamKm: null,
    faltamDias: 40,
    proximaData: '2026-11-15',
    progresso: 78,
  }),
  item('1009', 'Troca de óleo do motor e filtros', { intervaloKm: 15000, faltamKm: 9000, progresso: 40 }),
];

const OS_0235_DO_SEED: OrdemDeServico = { ...OS_0235, descricao: 'Troca do retrovisor direito.' };
const OC_0402: ProblemaDoOnibus = {
  origem: 'ocorrencia',
  id: 'oc-0402',
  data: '2026-10-03',
  hora: '14:12',
  tipo: 'avaria',
  numero: 'OC-0402',
  categoria: null,
  descricao: 'Retrovisor direito quebrado em manobra no pátio do cliente (Ferrovale).',
  situacao: 'resolvido',
  os: 'os-0235',
  gravidade: 'baixa',
};
const OC_0403: ProblemaDoOnibus = {
  ...OC_0402,
  id: 'oc-0403',
  data: '2026-10-05',
  hora: '22:41',
  tipo: 'objeto_esquecido',
  numero: 'OC-0403',
  descricao: 'Mochila preta esquecida no ônibus 1003 (linha 103). Guardada na garagem.',
  os: null,
};
const OS_0233 = os('OS-0233', '1003', 'concluida', {
  descricao: 'Troca da embreagem.',
  conclusao: '2026-09-20T18:00:00Z',
  custoPecas: 4600,
  custoMaoObra: 150,
});
const OS_0236 = os('OS-0236', '1008', 'aguardando_peca', {
  descricao: 'Troca do compressor do ar-condicionado.',
  abertura: '2026-10-02T13:20:00Z',
  previsao: '2026-10-09T21:00:00Z',
  oficina: 'Terceirizada — Oficina Diesel Forte (fictícia)',
});
const ALINHAMENTO_DO_1003 = item('1003', 'Alinhamento e balanceamento', {
  intervaloKm: 10000,
  faltamKm: -1200,
  situacao: 'vencida',
  progresso: 100,
});
const OLEO_DO_1005 = item('1005', 'Troca de óleo do motor e filtros', {
  intervaloKm: 15000,
  faltamKm: 420,
  situacao: 'proxima',
  progresso: 97,
  osAberta: { id: 'os-0240', numero: 'OS-0240' },
});

describe('Ficha do ônibus: "Problemas e consertos" e Custos (demanda 042)', () => {
  let fixture: ComponentFixture<FichaDoOnibus>;
  let http: HttpTestingController;
  let tela: HTMLElement;
  let navegar: ReturnType<typeof vi.spyOn>;

  async function montar(
    onibus: Onibus,
    opcoes: {
      perfil?: string;
      aba?: string;
      problemas?: ProblemaDoOnibus[] | 'erro' | 'esperar';
      manutencao?: ManutencaoDoOnibus | 'erro' | 'esperar';
    } = {},
  ) {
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
    navegar = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(SessaoService).carregar().subscribe();
    http.expectOne('/api/sessao').flush(sessao(opcoes.perfil ?? 'diretor'));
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
    const problemas = http.expectOne(`/api/onibus/${onibus.id}/problemas`);
    if (opcoes.problemas === 'erro') {
      problemas.flush(null, { status: 500, statusText: 'Erro' });
    } else if (opcoes.problemas !== 'esperar') {
      problemas.flush(opcoes.problemas ?? []);
    }
    const manutencao = http.expectOne(`/api/manutencao/onibus/${onibus.id}`);
    if (opcoes.manutencao === 'erro') {
      manutencao.flush(null, { status: 500, statusText: 'Erro' });
    } else if (opcoes.manutencao !== 'esperar') {
      manutencao.flush(opcoes.manutencao ?? { os: [], plano: [] });
    }
    await atualizar();
  }

  async function atualizar() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  const abas = () => Array.from(tela.querySelectorAll('.abas .aba')).map((b) => limpo(b));
  const aba = (rotulo: string) =>
    Array.from(tela.querySelectorAll<HTMLElement>('.abas .aba')).find((b) => b.textContent!.includes(rotulo))!;
  const acoes = () => Array.from(tela.querySelectorAll('.acoes > button')).map((b) => limpo(b));
  const secao = (classe: string) => tela.querySelector<HTMLElement>(`mv-aba-problemas-e-consertos .${classe}`)!;
  const itensDe = (classe: string) => Array.from(secao(classe).querySelectorAll<HTMLElement>('.item'));
  const linhasDoPlano = () => Array.from(secao('preventivas').querySelectorAll<HTMLElement>('.linha-do-plano'));
  const botao = (raiz: Element, texto: string) =>
    Array.from(raiz.querySelectorAll<HTMLElement>('a, button')).find((b) => limpo(b) === texto);

  afterEach(() => {
    responderProblemas(http);
    http.verify();
  });

  describe('abas e endereço', () => {
    it('CA-7: o diretor no 1009 vê as cinco abas, o selo laranja "1" e "Abrir conserto" na linha das ações', async () => {
      await montar(doDia('1009'), { problemas: [OC_0405], manutencao: { os: [OS_0241], plano: PLANO_DO_1009 } });
      expect(abas()).toEqual([
        'Resumo',
        'Documentos',
        'Problemas e consertos 1 em aberto ou perto de vencer',
        'Viagens',
        'Custos',
      ]);
      expect(aba('Problemas e consertos').querySelector('.selo')!.classList).not.toContain('vencido');
      expect(acoes()).toEqual(['Abrir conserto', 'Reportar um problema']);
      expect(tela.querySelector('.acoes .abrir-conserto svg')).not.toBeNull();
    });

    it('CA-7/RN-7: ?aba=manutencao abre "Problemas e consertos" e troca o endereço por ?aba=problemas, sem entrada no "Voltar"', async () => {
      await montar(doDia('1009'), { aba: 'manutencao', problemas: [OC_0405], manutencao: { os: [OS_0241], plano: [] } });
      expect(aba('Problemas e consertos').classList).toContain('atual');
      expect(tela.querySelector('mv-aba-problemas-e-consertos')).not.toBeNull();
      expect(navegar).toHaveBeenCalledWith([], {
        queryParams: { aba: 'problemas' },
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    });

    it('RN-7: cada aba nova tem endereço próprio; parâmetro desconhecido abre o Resumo', async () => {
      await montar(doDia('1009'), { aba: 'qualquer' });
      expect(aba('Resumo').classList).toContain('atual');
      aba('Problemas e consertos').click();
      expect(navegar).toHaveBeenCalledWith(['/onibus', doDia('1009').id], { queryParams: { aba: 'problemas' } });
      aba('Custos').click();
      expect(navegar).toHaveBeenCalledWith(['/onibus', doDia('1009').id], { queryParams: { aba: 'custos' } });
    });

    it('CA-7: o Edson não tem "Viagens" e ?aba=viagens abre o Resumo; o tráfego e o administrativo não têm "Abrir conserto"', async () => {
      await montar(doDia('1009'), { perfil: 'manutencao', aba: 'viagens' });
      expect(abas()).toEqual(['Resumo', 'Documentos', 'Problemas e consertos', 'Custos']);
      expect(aba('Resumo').classList).toContain('atual');
      expect(acoes()).toContain('Abrir conserto');

      for (const perfil of ['trafego', 'administrativo']) {
        responderProblemas(http);
        http.verify();
        TestBed.resetTestingModule();
        await montar(doDia('1009'), { perfil });
        expect(acoes()).not.toContain('Abrir conserto');
      }
    });

    it('RN-9: "Abrir conserto" abre a "Nova OS" com o ônibus já escolhido; desativado, não aparece', async () => {
      await montar(doDia('1009'), { perfil: 'administrador' });
      const abrir = vi.spyOn(TestBed.inject(AcoesDaOs), 'abrirNova').mockResolvedValue(null);
      tela.querySelector<HTMLButtonElement>('.acoes .abrir-conserto')!.click();
      expect(abrir).toHaveBeenCalledWith({ onibus: { id: doDia('1009').id, prefixo: '1009' } });

      responderProblemas(http);
      http.verify();
      TestBed.resetTestingModule();
      await montar({ ...doDia('1009'), ativo: false }, { perfil: 'administrador' });
      expect(acoes()).not.toContain('Abrir conserto');
    });
  });

  describe('"Problemas e consertos"', () => {
    it('CA-8: o Edson no 1009: "1 conserto aberto", a quebra com a faixa da OS-0241, as 5 preventivas em dia e o histórico vazio', async () => {
      await montar(doDia('1009'), {
        perfil: 'manutencao',
        aba: 'problemas',
        problemas: [OC_0405],
        manutencao: { os: [OS_0241], plano: PLANO_DO_1009 },
      });
      expect(limpo(tela.querySelector('mv-aba-problemas-e-consertos h2'))).toBe('Problemas e consertos');
      expect(limpo(tela.querySelector('mv-aba-problemas-e-consertos .titulo-da-aba .resumo'))).toBe('1 conserto aberto');

      const agora = itensDe('agora');
      expect(agora).toHaveLength(1);
      const [quebra] = agora;
      expect(limpo(quebra.querySelector('.titulo'))).toBe('Quebra');
      expect(limpo(quebra.querySelector('.meta'))).toBe('06/10 · 05:28 · OC-0405 · gravidade alta');
      expect(limpo(quebra.querySelector('.pilula'))).toBe('Em tratamento');
      expect(quebra.querySelector('.pilula')!.classList).toContain('laranja');
      expect(limpo(quebra.querySelector('.descricao'))).toMatch(/^Pane elétrica: ônibus 1009 não ligou/);
      expect(limpo(quebra.querySelector('.faixa .texto-do-conserto'))).toBe(
        'Conserto: OS-0241, em diagnóstico com Edson Pires · previsão 07/10, 12:00',
      );
      const verOcorrencia = botao(quebra, 'Ver ocorrência')!;
      expect(verOcorrencia.getAttribute('href')).toBe('/ocorrencias/oc-0405');
      expect(verOcorrencia.classList).toContain('contorno');
      const verOs = botao(quebra, 'Ver OS-0241')!;
      expect(verOs.classList).toContain('marca');

      const plano = linhasDoPlano();
      expect(plano).toHaveLength(5);
      for (const linha of plano) {
        expect(limpo(linha.querySelector('.nome-do-item .apoio'))).toMatch(/^a cada /);
        expect(linha.querySelector('[role=progressbar]')).not.toBeNull();
        const selo = linha.querySelector('.prazo .pilula')!;
        expect(limpo(selo)).toMatch(/^Vence em /);
        expect(selo.classList).toContain('cinza');
        expect(limpo(linha.querySelector('.acao-do-plano'))).toBe('—');
      }
      const prazo = (l: Element) => [limpo(l.querySelector('.prazo .pilula')), limpo(l.querySelector('.prazo .apoio'))];
      expect(prazo(plano[2])).toEqual(['Vence em 6.800 km', 'por quilometragem']);
      expect(prazo(plano[3])).toEqual(['Vence em 40 dias', 'em 15/11/2026']);

      expect(limpo(secao('historico').querySelector('.vazio'))).toBe('Nada nos últimos 90 dias.');
      expect(secao('historico').querySelector('.titulo-da-secao .resumo')).toBeNull();

      // "Ver OS-0241" abre o painel sobre a ficha, voltando para ?aba=problemas (RN-15).
      verOs.click();
      expect(navegar).toHaveBeenCalledWith(['/onibus', doDia('1009').id, 'os', 'os-0241'], {
        queryParams: { aba: 'problemas' },
      });
    });

    it('CA-9: o 1006 sem nada em aberto e o histórico com a avaria e o conserto de R$ 800,00', async () => {
      await montar(doDia('1006'), { aba: 'problemas', problemas: [OC_0402], manutencao: { os: [OS_0235_DO_SEED], plano: [] } });
      expect(aba('Problemas e consertos').querySelector('.selo')).toBeNull();
      expect(limpo(secao('agora').querySelector('.vazio'))).toBe('Nenhum problema ou conserto em aberto.');
      expect(limpo(tela.querySelector('mv-aba-problemas-e-consertos .titulo-da-aba .resumo'))).toBe('Nada em aberto');
      expect(limpo(secao('historico').querySelector('.titulo-da-secao .resumo'))).toBe('1 conserto · R$ 800,00');
      const [avaria, ...resto] = itensDe('historico');
      expect(resto).toHaveLength(0);
      expect(limpo(avaria.querySelector('.titulo'))).toBe('Avaria');
      expect(limpo(avaria.querySelector('.meta'))).toBe('03/10 · OC-0402 → OS-0235');
      expect(limpo(avaria.querySelector('.descricao'))).toBe(OC_0402.descricao);
      expect(limpo(avaria.querySelector('.conserto-do-historico'))).toBe(
        'Conserto: Troca do retrovisor direito · concluído em 04/10 · R$ 800,00',
      );
      expect(limpo(avaria.querySelector('.pilula'))).toBe('Resolvido');
      expect(avaria.querySelector('.pilula')!.classList).toContain('verde');
      // A linha abre a ocorrência (RN-14).
      avaria.click();
      expect(navegar).toHaveBeenCalledWith(['/ocorrencias', 'oc-0402']);
    });

    it('CA-9: o 1003 com a OS-0233 "Feito" (sem problema ligado) e o objeto esquecido sem linha de conserto; o 1012 sem a cancelada', () => {
      const do1003 = itensDoHistorico([OC_0403], { os: [OS_0233], plano: [] }, AGORA);
      expect(do1003.map((i) => [i.titulo, i.meta, i.pilulas[0].rotulo, i.conserto])).toEqual([
        ['Objeto esquecido', '05/10 · OC-0403', 'Resolvido', null],
        ['Corretiva · OS-0233', '20/09', 'Feito', null],
      ]);
      expect(do1003[1].descricao).toBe('Troca da embreagem · R$ 4.750,00');
      expect(do1003[1].pilulas[0].tom).toBe('verde');

      const do1012 = { os: [OS_0230], plano: [] };
      expect(itensDoHistorico([], do1012, AGORA)).toEqual([]);
      expect(itensDeAgora([], do1012)).toEqual([]);
      expect(totalDoHistorico(do1012, AGORA)).toBeNull();
    });

    it('CA-10: o 1008 com a OS-0236 aguardando peça em "Agora" e a OS-0231 no histórico', async () => {
      await montar(doDia('1008'), { aba: 'problemas', manutencao: { os: [OS_0236, OS_0231], plano: [] } });
      const [os0236] = itensDe('agora');
      expect(limpo(os0236.querySelector('.titulo'))).toBe('Corretiva · OS-0236');
      expect(limpo(os0236.querySelector('.meta'))).toBe(
        'aberta 02/10 10:20 · previsão 09/10, 18:00 · Terceirizada — Oficina Diesel Forte (fictícia) · Edson Pires',
      );
      expect(Array.from(os0236.querySelectorAll('.pilula')).map((p) => limpo(p))).toEqual(['Aguardando peça']);
      expect(limpo(os0236.querySelector('.descricao'))).toBe('Troca do compressor do ar-condicionado.');
      expect(botao(os0236, 'Ver OS-0236')!.classList).toContain('marca');
      expect(limpo(tela.querySelector('mv-aba-problemas-e-consertos .titulo-da-aba .resumo'))).toBe('1 conserto aberto');

      const [os0231] = itensDe('historico');
      expect(limpo(os0231.querySelector('.titulo'))).toBe('Corretiva · OS-0231');
      expect(limpo(os0231.querySelector('.descricao'))).toBe('Descrição da OS-0231 · R$ 1.550,00');
      expect(limpo(os0231.querySelector('.pilula'))).toBe('Feito');
      os0231.click();
      expect(navegar).toHaveBeenCalledWith(['/onibus', doDia('1008').id, 'os', 'os-0231'], {
        queryParams: { aba: 'problemas' },
      });
    });

    it('CA-10: o 1005 com a OS-0240 em "Agora", a troca de óleo "Vence em 420 km" com o link da OS e o selo "2"', async () => {
      await montar(doDia('1005'), { aba: 'problemas', manutencao: { os: [OS_0240], plano: [OLEO_DO_1005] } });
      expect(limpo(aba('Problemas e consertos').querySelector('.selo'))).toBe('2 em aberto ou perto de vencer');
      expect(limpo(itensDe('agora')[0].querySelector('.titulo'))).toBe('Preventiva · OS-0240');
      const [oleo] = linhasDoPlano();
      const selo = oleo.querySelector('.prazo .pilula')!;
      expect(limpo(selo)).toBe('Vence em 420 km');
      expect(selo.classList).toContain('laranja');
      expect(limpo(oleo.querySelector('.prazo .apoio'))).toBe('por quilometragem');
      expect(oleo.querySelector('.preenchido')!.classList).toContain('proxima');
      const link = oleo.querySelector<HTMLAnchorElement>('.link-da-os')!;
      expect(limpo(link)).toBe('OS-0240');
      expect(link.getAttribute('href')).toBe(`/onibus/${doDia('1005').id}/os/os-0240?aba=problemas`);
      expect(botao(oleo, 'Gerar OS')).toBeUndefined();
    });

    it('CA-10: o Edson no 1003 vê o alinhamento vencido com "Gerar OS" em vermelho, que abre a "Nova OS" com o item', async () => {
      await montar(doDia('1003'), {
        perfil: 'manutencao',
        aba: 'problemas',
        manutencao: { os: [], plano: [ALINHAMENTO_DO_1003] },
      });
      expect(limpo(tela.querySelector('mv-aba-problemas-e-consertos .titulo-da-aba .resumo'))).toBe(
        '1 preventiva vencida',
      );
      const [alinhamento] = linhasDoPlano();
      const selo = alinhamento.querySelector('.prazo .pilula')!;
      expect(limpo(selo)).toBe('Venceu há 1.200 km');
      expect(selo.classList).toContain('vermelho');
      expect(alinhamento.querySelector('[role=progressbar]')!.getAttribute('aria-valuenow')).toBe('100');
      expect(alinhamento.querySelector('.preenchido')!.classList).toContain('vencida');
      const gerar = botao(alinhamento, 'Gerar OS')!;
      expect(gerar.classList).toContain('marca');
      const abrir = vi.spyOn(TestBed.inject(AcoesDaOs), 'abrirNova').mockResolvedValue(null);
      gerar.click();
      expect(abrir).toHaveBeenCalledWith({ item: ALINHAMENTO_DO_1003 });
    });

    it('CA-11: diretor e admin veem "Gerar OS"; tráfego e administrativo veem a aba inteira, com os custos, sem "Gerar OS"', async () => {
      const proxima = item('1003', 'Lubrificação geral', { faltamKm: 300, situacao: 'proxima', progresso: 97 });
      for (const perfil of ['diretor', 'administrador', 'trafego', 'administrativo']) {
        TestBed.resetTestingModule();
        await montar(doDia('1003'), {
          perfil,
          aba: 'problemas',
          problemas: [OC_0403],
          manutencao: { os: [OS_0233], plano: [ALINHAMENTO_DO_1003, proxima] },
        });
        const [vencida, perto] = linhasDoPlano();
        const mexe = perfil === 'diretor' || perfil === 'administrador';
        expect(!!botao(vencida, 'Gerar OS')).toBe(mexe);
        if (mexe) {
          // Vermelho na vencida, contorno branco na próxima (design).
          expect(botao(perto, 'Gerar OS')!.classList).toContain('contorno');
        } else {
          expect(limpo(vencida.querySelector('.acao-do-plano'))).toBe('');
        }
        expect(limpo(secao('historico').querySelector('.titulo-da-secao .resumo'))).toBe('1 conserto · R$ 4.750,00');
        responderProblemas(http);
        http.verify();
      }
    });

    it('CA-12: a rota dos problemas falha: "Agora" e o histórico com o erro e "Tentar de novo"; as preventivas continuam', async () => {
      await montar(doDia('1009'), {
        aba: 'problemas',
        problemas: 'erro',
        manutencao: { os: [OS_0241], plano: PLANO_DO_1009 },
      });
      for (const s of ['agora', 'historico']) {
        expect(limpo(secao(s).querySelector('[role=alert] p'))).toBe(
          'Não foi possível carregar. Verifique sua conexão e tente de novo.',
        );
      }
      expect(linhasDoPlano()).toHaveLength(5);
      secao('agora').querySelector<HTMLButtonElement>('.tentar')!.click();
      await atualizar();
      http.expectOne(`/api/onibus/${doDia('1009').id}/problemas`).flush([OC_0405]);
      await atualizar();
      expect(itensDe('agora')).toHaveLength(1);
    });

    it('CA-12: a rota da manutenção falha: os problemas sem a faixa do conserto e as preventivas com o erro; o Resumo não cai', async () => {
      await montar(doDia('1009'), { problemas: [OC_0405], manutencao: 'erro' });
      expect(tela.querySelector('h1')!.textContent).toBe('1009');
      expect(limpo(aba('Problemas e consertos').querySelector('.selo'))).toBe('1 em aberto ou perto de vencer');

      fixture.componentRef.setInput('aba', 'problemas');
      await atualizar();
      const [quebra] = itensDe('agora');
      expect(quebra.querySelector('.texto-do-conserto')).toBeNull();
      expect(botao(quebra, 'Ver ocorrência')).toBeDefined();
      expect(limpo(secao('preventivas').querySelector('[role=alert] p'))).toBe(
        'Não foi possível carregar. Verifique sua conexão e tente de novo.',
      );
      secao('preventivas').querySelector<HTMLButtonElement>('.tentar')!.click();
      await atualizar();
      http.expectOne(`/api/manutencao/onibus/${doDia('1009').id}`).flush({ os: [OS_0241], plano: PLANO_DO_1009 });
      await atualizar();
      expect(linhasDoPlano()).toHaveLength(5);
      expect(limpo(itensDe('agora')[0].querySelector('.texto-do-conserto'))).toContain('OS-0241');
    });

    it('CA-12: enquanto carrega, cada seção mostra linhas-esqueleto', async () => {
      await montar(doDia('1009'), { aba: 'problemas', problemas: 'esperar', manutencao: 'esperar' });
      for (const s of ['agora', 'preventivas', 'historico']) {
        expect(secao(s).querySelector('.esqueleto[aria-busy=true]')).not.toBeNull();
      }
      expect(tela.querySelector('mv-aba-problemas-e-consertos .titulo-da-aba .resumo')).toBeNull();
    });
  });

  describe('Custos', () => {
    it('CA-13: o 1009 sem conserto concluído em setembro, fora o conserto aberto (OS-0241), e a nota do diesel', async () => {
      await montar(doDia('1009'), { aba: 'custos', manutencao: { os: [OS_0241], plano: [] } });
      const custos = tela.querySelector('mv-aba-custos-do-onibus')!;
      expect(limpo(custos.querySelector('h2'))).toBe('Custos de setembro/2026');
      expect(limpo(custos.querySelector('.subtitulo'))).toBe('Só oficina · fora o conserto aberto (OS-0241)');
      const quadros = Array.from(custos.querySelectorAll('.quadro')).map((q) =>
        Array.from(q.children).map((c) => limpo(c)),
      );
      expect(quadros).toEqual([
        ['Oficina no mês', 'R$ 0,00', 'nenhum conserto concluído em setembro'],
        ['Oficina no ano', 'R$ 0,00', 'janeiro a setembro'],
      ]);
      expect(limpo(custos.querySelector('.nota'))).toBe(
        'Diesel e custo por km entram quando o sistema registrar o abastecimento.',
      );
    });

    it('CA-13: a OS do 1006 de 15/09 (R$ 500,00 + R$ 100,00) entra no mês e no ano; a de 04/10 fica fora', () => {
      const de15 = os('OS-0300', '1006', 'concluida', {
        conclusao: '2026-09-15T15:00:00Z',
        custoPecas: 500,
        custoMaoObra: 100,
      });
      const c = custosDaOficina({ os: [de15, OS_0235_DO_SEED], plano: [] }, AGORA);
      expect(c).toEqual({
        titulo: 'Custos de setembro/2026',
        subtitulo: 'Só oficina',
        noMes: 'R$ 600,00',
        apoioDoMes: '1 conserto concluído em setembro',
        noAno: 'R$ 600,00',
        apoioDoAno: 'janeiro a setembro',
      });
    });

    it('CA-13: com o relógio em 10/01/2027, dezembro/2026 e o ano anterior inteiro', () => {
      const c = custosDaOficina({ os: [], plano: [] }, new Date('2027-01-10T10:00:00-03:00'));
      expect(c.titulo).toBe('Custos de dezembro/2026');
      expect(c.apoioDoAno).toBe('janeiro a dezembro de 2026');
    });

    it('RN-17: a aba Custos mostra o erro e o esqueleto da rota da manutenção', async () => {
      await TestBed.configureTestingModule({
        imports: [AbaCustosDoOnibus],
        providers: [provideHttpClient(), provideHttpClientTesting(), { provide: Relogio, useClass: RelogioDaDemo }],
      }).compileComponents();
      http = TestBed.inject(HttpTestingController);
      const f = TestBed.createComponent(AbaCustosDoOnibus);
      f.componentRef.setInput('estado', 'carregando');
      f.detectChanges();
      const t = f.nativeElement as HTMLElement;
      expect(t.querySelector('.esqueleto[aria-busy=true]')).not.toBeNull();
      const tentar = vi.fn();
      f.componentInstance.tentarDeNovo.subscribe(tentar);
      f.componentRef.setInput('estado', 'erro');
      f.detectChanges();
      expect(limpo(t.querySelector('[role=alert] p'))).toBe(
        'Não foi possível carregar. Verifique sua conexão e tente de novo.',
      );
      t.querySelector<HTMLButtonElement>('.tentar')!.click();
      expect(tentar).toHaveBeenCalled();
    });
  });

  describe('regras puras', () => {
    it('RN-8: o selo soma "Agora" e as preventivas vencidas ou próximas, sem contar duas vezes o problema e a OS', () => {
      expect(seloDaAba([OC_0405], { os: [OS_0241], plano: PLANO_DO_1009 })).toBe(1);
      expect(seloDaAba([], { os: [OS_0240], plano: [OLEO_DO_1005] })).toBe(2);
      expect(seloDaAba([OC_0402], { os: [OS_0235_DO_SEED], plano: [] })).toBe(0);
      expect(seloDaAba(null, null)).toBe(0);
    });

    it('RN-10: o resumo do título, no plural e sem a parte zerada', () => {
      expect(resumoDoTitulo({ os: [OS_0241, OS_0240], plano: [ALINHAMENTO_DO_1003] })).toBe(
        '2 consertos abertos · 1 preventiva vencida',
      );
      expect(resumoDoTitulo({ os: [OS_0235], plano: [OLEO_DO_1005] })).toBe('Nada em aberto');
    });

    it('RN-11: sem previsão, "previsão a definir"; sem responsável, sem o "com …"; o aviso sem OS ligada tem "nenhum aberto"', () => {
      const semNada = { ...OS_0241, previsao: null, responsavel: null };
      const [i] = itensDeAgora([OC_0405], { os: [semNada], plano: [] });
      expect(i.conserto).toBe('OS-0241, em diagnóstico · previsão a definir');
      const aviso: ProblemaDoOnibus = {
        ...OC_0405,
        origem: 'aviso',
        id: 'p1',
        hora: '06:42',
        tipo: null,
        numero: null,
        categoria: 'Pneu furado',
        situacao: 'aberto',
        os: null,
        gravidade: null,
      };
      const [a] = itensDeAgora([aviso], { os: [], plano: [] });
      expect([a.titulo, a.meta, a.pilulas[0].rotulo, a.conserto, a.verProblema]).toEqual([
        'Pneu furado',
        '06/10 · 06:42 · aviso',
        'Em aberto',
        'nenhum aberto',
        { rotulo: 'Ver aviso', rota: ['/pendencias', 'p1'] },
      ]);
    });

    it('RN-13: o selo do prazo por dias: ontem, há N dias, hoje, amanhã e em N dias', () => {
      const porDias = (faltamDias: number, situacao: ItemDoPlano['situacao']) =>
        seloDoPrazo(item('1001', 'X', { medida: 'dias', faltamKm: null, faltamDias, situacao, proximaData: '2026-10-15' }));
      expect(porDias(-1, 'vencida')).toEqual({ texto: 'Venceu ontem', tom: 'vermelho', apoio: 'em 15/10/2026' });
      expect(porDias(-12, 'vencida')!.texto).toBe('Venceu há 12 dias');
      expect(porDias(0, 'proxima')!.texto).toBe('Vence hoje');
      expect(porDias(1, 'proxima')!.texto).toBe('Vence amanhã');
      expect(porDias(9, 'proxima')).toEqual({ texto: 'Vence em 9 dias', tom: 'laranja', apoio: 'em 15/10/2026' });
      expect(seloDoPrazo(item('1001', 'X', { medida: null, faltamKm: null }))).toBeNull();
    });
  });
});
