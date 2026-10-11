import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
  Selecao,
  buscar,
  contarOpcao,
  filtrar,
  ordenar,
  paginar,
} from '../compartilhado/lista/lista';
import { Paginacao } from '../compartilhado/lista/paginacao';
import { diaEmSaoPaulo } from '../compartilhado/lista/periodo';
import { Relogio } from '../compartilhado/relogio';
import { notaDoParadoHaDias } from '../documentos/documento';
import { textoDoFaltam } from '../manutencao/manutencao';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDoOnibus } from './acoes-do-onibus';
import { ColunaDaFrota, EstadoDaListaDeOnibus } from './estado-da-lista';
import {
  Onibus,
  OnibusService,
  ROTULO_DO_TIPO,
  SituacaoDoDia,
  diaEMes,
  idade,
  textoDaIdade,
  textoDoKm,
} from './onibus';

const POR_PAGINA = 12;

/** Uma linha da lista, com o que os filtros, os contadores e a ordenação usam. */
interface Linha {
  onibus: Onibus;
  idade: number;
  situacao: SituacaoDoDia;
  /** O id do cliente da linha padrão, ou "reserva". */
  cliente: string;
  documentos: string;
  manutencao: string[];
  pendencia: boolean;
}

/** Um texto de duas linhas da tabela: o rótulo em cinza e o valor com a cor da situação. */
interface Celula {
  rotulo: string;
  texto: string;
  tom: 'vencido' | 'alerta' | 'normal' | 'vazio';
}

/** Chip, ícone e ordem de cada situação do dia (037a, RN-2 e RN-15). */
const SITUACOES: Record<SituacaoDoDia, { rotulo: string; icone: string; ordem: number }> = {
  parado: { rotulo: 'Parado (documento)', icone: '■', ordem: 0 },
  oficina: { rotulo: 'Na oficina', icone: '◔', ordem: 1 },
  viagem: { rotulo: 'Em viagem', icone: '▶', ordem: 2 },
  pronto: { rotulo: 'Pronto para rodar', icone: '✓', ordem: 3 },
  desativado: { rotulo: 'Desativado', icone: '–', ordem: 4 },
};

/** Visões salvas fixas do design (037a, RN-9). */
const VISOES: { rotulo: string; selecao: Record<string, string[]>; precisaDeLinhas: boolean }[] = [
  { rotulo: 'Parados agora', selecao: { situacao: ['oficina', 'parado'] }, precisaDeLinhas: false },
  {
    rotulo: 'Reservas livres',
    selecao: { situacao: ['pronto'], cliente: ['reserva'] },
    precisaDeLinhas: true,
  },
  {
    rotulo: 'Documentos vencendo',
    selecao: { documentos: ['vencendo', 'vencido'] },
    precisaDeLinhas: false,
  },
];

/**
 * Cadastros › Ônibus no desenho do design atual (demanda 037a), sobre a lista da 005, as ações da 006,
 * o "Parado (documento)" da 011a, a oficina e a preventiva da 024 e o problema avisado da 016b: a
 * situação do dia (calculada pela API), os cinco contadores, "Só com pendência", os sete filtros, as
 * visões salvas, os filtros ativos por valor e as colunas Foto, Linha padrão e Próximo vencimento.
 */
@Component({
  selector: 'mv-lista-de-onibus',
  imports: [ChipDeFiltro, Paginacao, CdkMenuTrigger, CdkMenu, CdkMenuItem],
  templateUrl: './lista-de-onibus.html',
  styleUrl: './lista-de-onibus.scss',
})
export class ListaDeOnibus implements OnInit {
  private readonly servico = inject(OnibusService);
  private readonly acoes = inject(AcoesDoOnibus);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute, { optional: true });
  private readonly relogio = inject(Relogio);
  private readonly anoAtual = this.relogio.anoAtual();
  private readonly sessao = inject(SessaoService);
  protected readonly podeAdministrar = this.sessao.podeAdministrar;
  /** A manutenção não vê linhas nem contratos (014b RN-3; 037a RN-18). */
  protected readonly veLinhas = computed(
    () => this.sessao.sessao()?.perfil?.codigo !== 'manutencao',
  );
  private readonly lista = inject(EstadoDaListaDeOnibus);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly frota = signal<Linha[]>([]);
  private readonly atencaoDias = signal(30);
  protected readonly busca = this.lista.busca;
  protected readonly filtrosAbertos = this.lista.filtrosAbertos;
  protected readonly selecao = this.lista.selecao;
  protected readonly soComPendencia = this.lista.soComPendencia;
  protected readonly ordem = this.lista.ordem;
  private readonly indiceDaPagina = this.lista.pagina;

  protected readonly rotuloDoTipo = ROTULO_DO_TIPO;
  protected readonly situacoes = SITUACOES;
  protected readonly textoDaIdade = textoDaIdade;
  protected readonly textoDoKm = textoDoKm;

  protected readonly colunas = computed(() =>
    (
      [
        { chave: 'prefixo', rotulo: 'Prefixo' },
        { chave: 'placa', rotulo: 'Placa' },
        { chave: 'tipo', rotulo: 'Tipo' },
        { chave: 'modelo', rotulo: 'Modelo / carroceria' },
        { chave: 'ano', rotulo: 'Ano' },
        { chave: 'lugares', rotulo: 'Lugares' },
        { chave: 'linha', rotulo: 'Linha padrão' },
        { chave: 'km', rotulo: 'Km atual' },
        { chave: 'situacao', rotulo: 'Situação' },
        { chave: 'vencimento', rotulo: 'Próximo vencimento' },
        { chave: 'preventiva', rotulo: 'Próxima preventiva' },
      ] as { chave: ColunaDaFrota; rotulo: string }[]
    ).filter((c) => c.chave !== 'linha' || this.veLinhas()),
  );

  /**
   * Uma opção por cliente das linhas padrão, "Mineração Pedra Alta (101–104)" ou "(501)", pela menor
   * linha, e "Reserva" no fim.
   */
  private readonly opcoesDeCliente = computed(() => {
    const clientes = new Map<string, { rotulo: string; menor: string }>();
    for (const { onibus } of this.frota()) {
      const l = onibus.linhaPadrao;
      if (l && !clientes.has(l.clienteId)) {
        const faixa =
          l.menorLinhaDoCliente === l.maiorLinhaDoCliente
            ? l.menorLinhaDoCliente
            : `${l.menorLinhaDoCliente}–${l.maiorLinhaDoCliente}`;
        clientes.set(l.clienteId, {
          rotulo: `${l.cliente} (${faixa})`,
          menor: l.menorLinhaDoCliente,
        });
      }
    }
    return [
      ...[...clientes.entries()]
        .sort(([, a], [, b]) => a.menor.localeCompare(b.menor, 'pt-BR', { numeric: true }))
        .map(([valor, c]) => ({ valor, rotulo: c.rotulo })),
      { valor: 'reserva', rotulo: 'Reserva' },
    ];
  });

  /** Os sete filtros do design, nesta ordem (037a, RN-8); sem Cliente / linha para a manutenção. */
  protected readonly filtros = computed<DefinicaoDeFiltro<Linha>[]>(() => {
    const filtros: DefinicaoDeFiltro<Linha>[] = [
      {
        chave: 'tipo',
        rotulo: 'Tipo',
        opcoes: [
          { valor: 'onibus', rotulo: 'Ônibus' },
          { valor: 'micro', rotulo: 'Micro' },
          { valor: 'van', rotulo: 'Van' },
        ],
        valoresDo: (l) => [l.onibus.tipo],
      },
      {
        chave: 'situacao',
        rotulo: 'Situação',
        opcoes: [
          { valor: 'pronto', rotulo: 'Pronto para rodar' },
          { valor: 'viagem', rotulo: 'Em viagem' },
          { valor: 'oficina', rotulo: 'Na oficina' },
          { valor: 'parado', rotulo: 'Parado (documento)' },
          { valor: 'desativado', rotulo: 'Desativados' },
        ],
        // "ativo" não é opção: é o que vale sem filtro Situação (006, RN-2).
        valoresDo: (l) => (l.situacao === 'desativado' ? ['desativado'] : [l.situacao, 'ativo']),
      },
      {
        chave: 'cliente',
        rotulo: 'Cliente / linha',
        opcoes: this.opcoesDeCliente(),
        valoresDo: (l) => [l.cliente],
      },
      {
        chave: 'documentos',
        rotulo: 'Documentos',
        opcoes: [
          { valor: 'em_dia', rotulo: 'Em dia' },
          { valor: 'vencendo', rotulo: `Vence em até ${this.atencaoDias()} dias` },
          { valor: 'vencido', rotulo: 'Vencido' },
          { valor: 'sem_data', rotulo: 'Sem data' },
        ],
        valoresDo: (l) => [l.documentos],
      },
      {
        chave: 'manutencao',
        rotulo: 'Manutenção',
        opcoes: [
          { valor: 'em_dia', rotulo: 'Em dia' },
          { valor: 'proxima', rotulo: 'Preventiva próxima' },
          { valor: 'vencida', rotulo: 'Preventiva vencida' },
          { valor: 'conserto', rotulo: 'Conserto aberto' },
        ],
        valoresDo: (l) => l.manutencao,
      },
      {
        chave: 'idade',
        rotulo: 'Idade',
        opcoes: [
          { valor: 'ate5', rotulo: 'Até 5 anos' },
          { valor: '6a8', rotulo: '6 a 8 anos' },
          { valor: 'mais8', rotulo: 'Mais de 8 anos' },
        ],
        valoresDo: (l) => [l.idade <= 5 ? 'ate5' : l.idade <= 8 ? '6a8' : 'mais8'],
      },
      {
        chave: 'ar',
        rotulo: 'Ar-condicionado',
        opcoes: [
          { valor: 'com', rotulo: 'Com' },
          { valor: 'sem', rotulo: 'Sem' },
        ],
        valoresDo: (l) => [l.onibus.arCondicionado ? 'com' : 'sem'],
      },
    ];
    return filtros.filter((f) => f.chave !== 'cliente' || this.veLinhas());
  });

  /** Sem o filtro Situação, os desativados ficam de fora (RN-2 da demanda 006). */
  private readonly selecaoEfetiva = computed<Selecao>(() => {
    const s = this.selecao();
    return (s['situacao'] ?? []).length ? s : { ...s, situacao: ['ativo'] };
  });
  private readonly totalAtivos = computed(() => this.frota().filter((l) => l.onibus.ativo).length);
  /** Depois da busca e do "Só com pendência" (037a, RN-7): a base dos filtros e das contagens. */
  private readonly buscados = computed(() => {
    const achados = buscar(this.frota(), this.busca(), (l) => [
      l.onibus.prefixo,
      l.onibus.placa,
      l.onibus.modelo,
      l.onibus.carroceria,
    ]);
    return this.soComPendencia() ? achados.filter((l) => l.pendencia) : achados;
  });
  protected readonly filtrados = computed(() =>
    filtrar(this.buscados(), this.filtros(), this.selecaoEfetiva()),
  );
  protected readonly frotaVazia = computed(() => this.frota().length === 0);

  /** Os cinco contadores do design, depois da busca e dos filtros (037a, RN-4). */
  protected readonly contadores = computed(() => {
    const itens = this.filtrados();
    const contar = (...s: SituacaoDoDia[]) => itens.filter((l) => s.includes(l.situacao)).length;
    const marcados = [...(this.selecao()['situacao'] ?? [])].sort().join(',');
    const prontos = contar('pronto', 'viagem');
    const parados = contar('parado');
    return [
      {
        chave: 'todos',
        quantidade: itens.length,
        texto: 'ônibus',
        situacoes: [] as string[],
        dica: 'Mostrar todos',
      },
      {
        chave: 'prontos',
        quantidade: prontos,
        texto: prontos === 1 ? 'pronto para rodar' : 'prontos para rodar',
        situacoes: ['pronto', 'viagem'],
        dica: 'Inclui os que estão em viagem agora',
      },
      {
        chave: 'viagem',
        quantidade: contar('viagem'),
        texto: 'em viagem agora',
        situacoes: ['viagem'],
        dica: 'Saíram e ainda não chegaram',
      },
      {
        chave: 'oficina',
        quantidade: contar('oficina'),
        texto: 'na oficina',
        situacoes: ['oficina'],
        dica: 'Com conserto aberto que impede de rodar',
      },
      {
        chave: 'parados',
        quantidade: parados,
        texto: parados === 1 ? 'parado por documento' : 'parados por documento',
        situacoes: ['parado'],
        dica: 'Documento vencido: não pode entrar na escala',
      },
    ].map((c) => ({
      ...c,
      ativo: c.chave !== 'todos' && marcados === [...c.situacoes].sort().join(','),
    }));
  });

  protected readonly chips = computed(() =>
    this.filtros().map((f) => ({
      chave: f.chave,
      rotulo: f.rotulo,
      selecionados: this.selecao()[f.chave] ?? [],
      opcoes: f.opcoes.map((o): OpcaoComContagem => ({
        ...o,
        quantidade: contarOpcao(
          this.buscados(),
          this.filtros(),
          this.selecaoEfetiva(),
          f.chave,
          o.valor,
        ),
      })),
    })),
  );

  /** Um chip por valor, "Tipo: Micro ×", e "Só com pendência ×" (037a, RN-10). */
  protected readonly filtrosAtivos = computed(() => {
    const ativos: { chave: string; valor: string | null; texto: string }[] = [];
    for (const f of this.filtros()) {
      for (const valor of this.selecao()[f.chave] ?? []) {
        const opcao = f.opcoes.find((o) => o.valor === valor);
        ativos.push({ chave: f.chave, valor, texto: `${f.rotulo}: ${opcao?.rotulo ?? valor}` });
      }
    }
    if (this.soComPendencia()) {
      ativos.push({ chave: 'pendencia', valor: null, texto: 'Só com pendência' });
    }
    return ativos;
  });
  protected readonly quantosFiltros = computed(() => this.filtrosAtivos().length);

  /** As visões salvas; a ativa é a que tem exatamente os filtros dela, sem busca nem pendência (RN-9). */
  protected readonly visoes = computed(() => {
    const atual = chaveDaSelecao(this.selecao());
    const limpo = !this.soComPendencia() && this.busca().trim() === '';
    return VISOES.filter((v) => !v.precisaDeLinhas || this.veLinhas()).map((v) => ({
      ...v,
      ativa: limpo && atual === chaveDaSelecao(v.selecao),
    }));
  });

  /** "18 ônibus", ou "1 ônibus de 18" quando a lista não mostra todos os ativos (design). */
  protected readonly rotuloDoTotal = computed(() => {
    const n = this.filtrados().length;
    const total = this.totalAtivos();
    return n !== total ? `${n} ônibus de ${total}` : `${n} ônibus`;
  });

  protected readonly pagina = computed(() => {
    const { coluna, direcao } = this.ordem();
    const ordenados = ordenar(
      this.filtrados(),
      (l) => valorDaColuna(l, coluna),
      direcao,
      (l) => l.onibus.prefixo,
    );
    return paginar(ordenados, this.indiceDaPagina(), POR_PAGINA);
  });

  ngOnInit(): void {
    this.aplicarSituacaoDaUrl();
    this.carregar();
  }

  /**
   * `?situacao=` vindo do Início (019a, RN-7): substitui o filtro guardado, limpa a busca e a
   * pendência e volta para a página 1. `parado` e `oficina` aplicam a opção; `frota` vale como "sem
   * filtro Situação" (037a, RN-8). Valor fora das opções é ignorado.
   */
  private aplicarSituacaoDaUrl(): void {
    const valor = this.rota?.snapshot.queryParamMap.get('situacao');
    const opcoes = this.filtros().find((f) => f.chave === 'situacao')?.opcoes ?? [];
    if (valor && (valor === 'frota' || opcoes.some((o) => o.valor === valor))) {
      this.busca.set('');
      this.soComPendencia.set(false);
      this.selecao.set(valor === 'frota' ? {} : { situacao: [valor] });
      this.indiceDaPagina.set(0);
    }
  }

  protected carregar(): void {
    if (this.frota().length === 0) {
      this.estado.set('carregando');
    }
    this.servico.listarComFaixa().subscribe({
      next: ({ onibus, atencaoDias }) => {
        this.atencaoDias.set(atencaoDias);
        this.frota.set(onibus.map((o) => linhaDa(o, idade(o.ano, this.anoAtual))));
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
    this.indiceDaPagina.set(0);
  }

  protected marcar(chave: string, valores: readonly string[]): void {
    this.selecao.set({ ...this.selecao(), [chave]: [...valores] });
    this.indiceDaPagina.set(0);
  }

  /** "N ônibus" tira o filtro Situação; os outros aplicam o deles e, de novo, tiram (RN-4). */
  protected clicarNoContador(c: { situacoes: string[]; ativo: boolean }): void {
    this.marcar('situacao', c.ativo ? [] : c.situacoes);
  }

  protected alternarPendencia(): void {
    this.soComPendencia.set(!this.soComPendencia());
    this.indiceDaPagina.set(0);
  }

  /** O "×" tira só aquele valor (RN-10). */
  protected removerFiltro(ativo: { chave: string; valor: string | null }): void {
    if (ativo.valor === null) {
      this.alternarPendencia();
      return;
    }
    this.marcar(
      ativo.chave,
      (this.selecao()[ativo.chave] ?? []).filter((v) => v !== ativo.valor),
    );
  }

  /** Substitui os filtros pelos da visão e limpa a busca e a pendência; de novo na ativa, limpa (RN-9). */
  protected aplicarVisao(v: { selecao: Record<string, string[]>; ativa: boolean }): void {
    this.busca.set('');
    this.soComPendencia.set(false);
    this.selecao.set(v.ativa ? {} : structuredClone(v.selecao));
    this.indiceDaPagina.set(0);
  }

  protected limparTudo(): void {
    this.busca.set('');
    this.soComPendencia.set(false);
    this.selecao.set({});
    this.indiceDaPagina.set(0);
  }

  protected ordenarPor(coluna: ColunaDaFrota): void {
    const atual = this.ordem();
    this.ordem.set({
      coluna,
      direcao: atual.coluna === coluna && atual.direcao === 'asc' ? 'desc' : 'asc',
    });
    this.indiceDaPagina.set(0);
  }

  protected setaDa(coluna: ColunaDaFrota): string {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? '↕' : direcao === 'asc' ? '↑' : '↓';
  }

  protected ariaSortDa(coluna: ColunaDaFrota): 'ascending' | 'descending' | 'none' {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? 'none' : direcao === 'asc' ? 'ascending' : 'descending';
  }

  protected irParaPagina(indice: number): void {
    this.indiceDaPagina.set(indice);
  }

  /** A idade fica laranja quando chega à idade máxima do contrato da linha padrão (RN-12). */
  protected idadeNoLimite(l: Linha): boolean {
    const maxima = this.veLinhas() ? l.onibus.linhaPadrao?.idadeMaxima : null;
    return maxima != null && l.idade >= maxima;
  }

  /** A nota abaixo do chip da situação (037a, RN-3). */
  protected notaDa(l: Linha): string {
    const o = l.onibus;
    switch (l.situacao) {
      case 'parado':
        return notaDoParadoHaDias(o.situacaoDocumental, this.hoje());
      case 'oficina':
        if (o.oficina) {
          return o.oficina.abertura
            ? `${o.oficina.numero} · desde ${this.desde(o.oficina.abertura)}`
            : o.oficina.numero;
        }
        return o.problema ? `não roda: ${o.problema.nomeDaCategoria}` : '';
      case 'desativado':
        return o.desativadoEm && o.motivoDesativacao
          ? `${o.motivoDesativacao.toLowerCase()} em ${diaEMes(o.desativadoEm)}`
          : '';
      default:
        return '';
    }
  }

  /** "Próximo vencimento" (037a, RN-13). */
  protected vencimentoDa(l: Linha): Celula {
    const v = l.onibus.proximoVencimento;
    if (!v) {
      return { rotulo: '', texto: '—', tom: 'vazio' };
    }
    switch (v.situacao) {
      case 'SEM_DATA':
        return { rotulo: v.tipo, texto: 'sem data — completar', tom: 'alerta' };
      case 'VENCIDO':
        return { rotulo: v.tipo, texto: `venceu ${diaMes(v.validade!)}`, tom: 'vencido' };
      case 'CRITICO':
      case 'ATENCAO':
        return {
          rotulo: v.tipo,
          texto:
            v.dias === 0
              ? 'vence hoje'
              : `vence ${diaMes(v.validade!)} · em ${v.dias} ${v.dias === 1 ? 'dia' : 'dias'}`,
          tom: 'alerta',
        };
      default:
        return { rotulo: v.tipo, texto: diaMesAno(v.validade!), tom: 'normal' };
    }
  }

  /** "Próxima preventiva" sem o "Próxima ·" (037a, RN-14); "—" no desativado ou sem plano. */
  protected preventivaDa(l: Linha): Celula {
    const p = l.onibus.ativo ? l.onibus.proximaPreventiva : null;
    if (!p) {
      return { rotulo: '', texto: '—', tom: 'vazio' };
    }
    return {
      rotulo: p.item,
      texto: textoDoFaltam(p),
      tom: p.situacao === 'vencida' ? 'vencido' : p.situacao === 'proxima' ? 'alerta' : 'normal',
    };
  }

  protected abrirFicha(onibus: Onibus): void {
    void this.router.navigate(['/cadastros/onibus', onibus.id]);
  }

  protected async novo(): Promise<void> {
    if (await this.acoes.novo(this.frota().map((l) => l.onibus))) {
      this.carregar();
    }
  }

  /** "Importar planilha" (demanda 012): a lista recarrega depois de cada importação. */
  protected importar(): void {
    void this.acoes.importar(() => this.carregar());
  }

  protected async editar(onibus: Onibus): Promise<void> {
    if (
      await this.acoes.editar(
        onibus,
        this.frota().map((l) => l.onibus),
      )
    ) {
      this.carregar();
    }
  }

  protected async desativar(onibus: Onibus): Promise<void> {
    if (await this.acoes.desativar(onibus)) {
      this.carregar();
    }
  }

  protected async reativar(onibus: Onibus): Promise<void> {
    if (await this.acoes.reativar(onibus)) {
      this.carregar();
    }
  }

  private hoje(): string {
    return diaEmSaoPaulo(this.relogio.agora());
  }

  /** "05:40" se a OS foi aberta hoje; "05/10" se antes (RN-3). */
  private desde(abertura: string): string {
    const quando = new Date(abertura);
    return diaEmSaoPaulo(quando) === this.hoje() ? HORA.format(quando) : diaEMes(abertura);
  }
}

const HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "2026-10-15" vira "15/10". */
function diaMes(iso: string): string {
  const [, mes, dia] = iso.split('-');
  return `${dia}/${mes}`;
}

/** "2027-04-01" vira "01/04/27". */
function diaMesAno(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano.slice(2)}`;
}

/** A seleção sem filtros vazios, com os valores em ordem, para comparar com a de uma visão. */
function chaveDaSelecao(s: Selecao): string {
  return JSON.stringify(
    Object.keys(s)
      .filter((k) => (s[k] ?? []).length > 0)
      .sort()
      .map((k) => [k, [...s[k]].sort()]),
  );
}

/**
 * A linha da lista. A situação vem da API, que é quem decide (037a, RN-19); sem ela (resposta antiga),
 * o ônibus aparece só como ativo ou desativado.
 */
function linhaDa(o: Onibus, anos: number): Linha {
  const situacao: SituacaoDoDia = o.situacao ?? (o.ativo ? 'pronto' : 'desativado');
  const m = o.manutencao;
  const manutencao = [
    ...(m?.preventivaVencida ? ['vencida'] : []),
    ...(m?.preventivaProxima ? ['proxima'] : []),
    ...(m && m.consertosAbertos > 0 ? ['conserto'] : []),
  ];
  const documentos = o.documentos ?? 'em_dia';
  return {
    onibus: o,
    idade: anos,
    situacao,
    cliente: o.linhaPadrao?.clienteId ?? 'reserva',
    documentos,
    manutencao: manutencao.length ? manutencao : ['em_dia'],
    // RN-7: ativo com documento fora de "em dia", preventiva vencida ou próxima, conserto ou problema aberto.
    pendencia:
      o.ativo && (documentos !== 'em_dia' || manutencao.length > 0 || !!o.problemaEmAberto),
  };
}

function valorDaColuna(l: Linha, coluna: ColunaDaFrota): string | number | null {
  const o = l.onibus;
  switch (coluna) {
    case 'prefixo':
      return o.prefixo;
    case 'placa':
      return o.placa;
    case 'tipo':
      return ROTULO_DO_TIPO[o.tipo];
    case 'modelo':
      return `${o.modelo} ${o.carroceria ?? ''}`;
    case 'ano':
      return o.ano;
    case 'lugares':
      return o.lugares;
    case 'linha':
      // Reserva no fim (RN-15).
      return o.linhaPadrao?.codigo ?? 'zzz';
    case 'km':
      return o.kmAtual;
    case 'situacao':
      return SITUACOES[l.situacao].ordem;
    case 'vencimento':
      // "sem data" primeiro, depois pelos dias para vencer (RN-15).
      if (!o.proximoVencimento) {
        return null;
      }
      return o.proximoVencimento.situacao === 'SEM_DATA' ? -100_000 : o.proximoVencimento.dias;
    case 'preventiva':
      return urgenciaDaPreventiva(o);
  }
}

const ORDEM_DA_PREVENTIVA = { vencida: 0, proxima: 1, em_dia: 2 } as const;

/** Vencida antes de próxima antes de em dia; na mesma situação, a que percorreu mais do intervalo. */
function urgenciaDaPreventiva(o: Onibus): number | null {
  const p = o.ativo ? o.proximaPreventiva : null;
  return p ? ORDEM_DA_PREVENTIVA[p.situacao] * 1000 + (100 - p.progresso) : null;
}
