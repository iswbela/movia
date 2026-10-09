import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterOutlet } from '@angular/router';
import { map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
  Selecao,
  comparar,
  contarOpcao,
  filtrar,
  paginar,
} from '../compartilhado/lista/lista';
import { Paginacao } from '../compartilhado/lista/paginacao';
import { SessaoService } from '../nucleo/sessao';
import {
  GRAVIDADES,
  OcorrenciasService,
  ResumoDaOcorrencia,
  STATUS,
  TIPOS,
  estaAberta,
  plural,
  podeVerOcorrencias,
  rotuloDoTipo,
  seloDaGravidade,
  seloDoStatus,
  textoDoQuando,
} from './ocorrencia';

const POR_PAGINA = 20;
/** Filtros do B3 guardados no endereço, separados por vírgula. */
const CHAVES = ['tipo', 'gravidade', 'status', 'onibus', 'linha'] as const;

function lerSelecao(p: ParamMap): Selecao {
  const selecao: Record<string, string[]> = {};
  for (const chave of CHAVES) {
    const valor = p.get(chave);
    if (valor) {
      selecao[chave] = valor.split(',');
    }
  }
  return selecao;
}

/**
 * Ocorrências só para ver (demanda 023): a lista da mais recente para a mais antiga, com os filtros
 * Tipo, Gravidade, Status, Ônibus e Linha no endereço, no padrão de listas (ADR-008). O detalhe abre
 * no painel lateral, na rota filha `/ocorrencias/:id`.
 */
@Component({
  selector: 'mv-lista-de-ocorrencias',
  imports: [ChipDeFiltro, Paginacao, SemPermissao, RouterOutlet],
  templateUrl: './lista-de-ocorrencias.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './ocorrencias.scss'],
})
export class ListaDeOcorrencias implements OnInit {
  private readonly servico = inject(OcorrenciasService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);

  protected readonly permitido = computed(() =>
    podeVerOcorrencias(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly ocorrencias = signal<ResumoDaOcorrencia[]>([]);
  protected readonly filtrosAbertos = signal(true);
  protected readonly indiceDaPagina = signal(0);

  protected readonly selecao = toSignal(this.rota.queryParamMap.pipe(map(lerSelecao)), {
    initialValue: lerSelecao(this.rota.snapshot.queryParamMap),
  });

  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly seloDoStatus = seloDoStatus;
  protected readonly seloDaGravidade = seloDaGravidade;
  protected readonly textoDoQuando = textoDoQuando;

  /** Tipo, Gravidade e Status com os valores fixos; Ônibus e Linha com os da lista (RN-3). */
  protected readonly definicoes = computed<DefinicaoDeFiltro<ResumoDaOcorrencia>[]>(() => {
    const lista = this.ocorrencias();
    const valores = (de: (o: ResumoDaOcorrencia) => string | null) =>
      [...new Set(lista.map(de).filter((v): v is string => v != null))]
        .sort(comparar)
        .map((v) => ({ valor: v, rotulo: v }));
    return [
      { chave: 'tipo', rotulo: 'Tipo', opcoes: TIPOS, valoresDo: (o) => [o.tipo] },
      {
        chave: 'gravidade',
        rotulo: 'Gravidade',
        opcoes: GRAVIDADES,
        valoresDo: (o) => [o.gravidade],
      },
      { chave: 'status', rotulo: 'Status', opcoes: STATUS, valoresDo: (o) => [o.status] },
      {
        chave: 'onibus',
        rotulo: 'Ônibus',
        opcoes: valores((o) => o.veiculo),
        valoresDo: (o) => (o.veiculo ? [o.veiculo] : []),
      },
      {
        chave: 'linha',
        rotulo: 'Linha',
        opcoes: valores((o) => o.linha),
        valoresDo: (o) => (o.linha ? [o.linha] : []),
      },
    ];
  });

  protected readonly filtradas = computed(() =>
    filtrar(this.ocorrencias(), this.definicoes(), this.selecao()),
  );

  protected readonly chips = computed(() =>
    this.definicoes().map((d) => ({
      chave: d.chave,
      rotulo: d.rotulo,
      selecionados: this.selecao()[d.chave] ?? [],
      opcoes: d.opcoes.map((o): OpcaoComContagem => ({
        ...o,
        quantidade: contarOpcao(
          this.ocorrencias(),
          this.definicoes(),
          this.selecao(),
          d.chave,
          o.valor,
        ),
      })),
    })),
  );

  /** "Ônibus: 1009 ×", cada um removível. */
  protected readonly filtrosAtivos = computed(() => {
    const s = this.selecao();
    return this.definicoes()
      .filter((d) => (s[d.chave] ?? []).length > 0)
      .map((d) => ({
        chave: d.chave,
        texto: `${d.rotulo}: ${d.opcoes
          .filter((o) => s[d.chave].includes(o.valor))
          .map((o) => o.rotulo)
          .join(', ')}`,
      }));
  });

  /** "6 ocorrências · 3 abertas"; com filtro, "1 ocorrência de 6 · 1 aberta". */
  protected readonly contador = computed(() => {
    const l = this.filtradas();
    const total = plural(l.length, 'ocorrência', 'ocorrências');
    const de = this.filtrosAtivos().length > 0 ? ` de ${this.ocorrencias().length}` : '';
    return `${total}${de} · ${plural(l.filter(estaAberta).length, 'aberta', 'abertas')}`;
  });
  protected readonly pagina = computed(() =>
    paginar(this.filtradas(), this.indiceDaPagina(), POR_PAGINA),
  );

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.listar().subscribe({
      next: (lista) => {
        this.ocorrencias.set(lista);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected marcar(chave: string, valores: string[]): void {
    this.mudarEndereco({ [chave]: valores.length ? valores.join(',') : null });
  }

  protected remover(chave: string): void {
    this.mudarEndereco({ [chave]: null });
  }

  protected limparTudo(): void {
    this.mudarEndereco(Object.fromEntries(CHAVES.map((c) => [c, null])));
  }

  protected irParaPagina(indice: number): void {
    this.indiceDaPagina.set(indice);
  }

  protected abrir(o: ResumoDaOcorrencia): void {
    void this.router.navigate(['/ocorrencias', o.id], { queryParamsHandling: 'preserve' });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private mudarEndereco(parametros: Record<string, string | null>): void {
    this.indiceDaPagina.set(0);
    void this.router.navigate(['/ocorrencias'], {
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
