import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { distinctUntilChanged, map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import {
  EVIDENCIAS,
  FadigaService,
  GRAVIDADES,
  GrupoDaSituacao,
  ItemDaFadiga,
  ListaDeEventos,
  Periodo,
  SITUACOES,
  TIPOS,
  TipoDeEvento,
  diaDoItem,
  grupoDaSituacao,
  horaEmSP,
  nomeDaViagem,
  paraTratar,
  podeVerFadiga,
  rotuloDoDia,
  rotuloDoTipo,
  textoDosOutros,
  textoDoQuando,
} from './fadiga-api';
import { IconeDaEvidencia } from './icone-da-evidencia';
import { IconeDoEvento } from './icone-do-evento';

const PERIODOS: { chave: Periodo; rotulo: string }[] = [
  { chave: 'hoje', rotulo: 'Hoje' },
  { chave: '7', rotulo: '7 dias' },
  { chave: '30', rotulo: '30 dias' },
];

const GRUPOS: { chave: GrupoDaSituacao; nome: string; filtro: string }[] = [
  { chave: 'novo', nome: 'Para tratar', filtro: 'Só para tratar' },
  { chave: 'em_analise', nome: 'Em análise', filtro: 'Só em análise' },
  { chave: 'tratado', nome: 'Tratados', filtro: 'Só tratados' },
  { chave: 'escala', nome: 'Descanso curto', filtro: 'Só descanso curto' },
];

/**
 * Fadiga, a lista (demandas 045 e 045c): o resumo pela situação, "Para tratar agora" do mais grave para o mais
 * leve, o descanso curto à parte e todos os eventos do período por dia. O período, o tipo e a situação ficam
 * no endereço.
 */
@Component({
  selector: 'mv-lista-da-fadiga',
  imports: [SemPermissao, IconeDoEvento, IconeDaEvidencia, RouterLink],
  templateUrl: './lista-da-fadiga.html',
  styleUrl: './fadiga.scss',
})
export class ListaDaFadiga implements OnInit {
  private readonly servico = inject(FadigaService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly relogio = inject(Relogio);

  protected readonly permitido = computed(() =>
    podeVerFadiga(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly lista = signal<ListaDeEventos | null>(null);

  private readonly parametros = toSignal(this.rota.queryParamMap, {
    initialValue: this.rota.snapshot.queryParamMap,
  });
  protected readonly periodo = computed<Periodo>(() => {
    const p = this.parametros().get('periodo');
    return p === '7' || p === '30' ? p : 'hoje';
  });
  protected readonly tipo = computed<TipoDeEvento | null>(() => {
    const t = this.parametros().get('tipo');
    return TIPOS.some((x) => x.chave === t) ? (t as TipoDeEvento) : null;
  });
  protected readonly situacao = computed<GrupoDaSituacao | null>(() => {
    const s = this.parametros().get('situacao');
    return GRUPOS.find((g) => g.chave === s)?.chave ?? null;
  });

  private readonly todos = computed(() => this.lista()?.itens ?? []);

  /** Os quatro cartões do resumo (RN-2). */
  protected readonly resumo = computed(() => {
    const itens = this.todos();
    return GRUPOS.map((g) => {
      const doGrupo = itens.filter((i) => grupoDaSituacao(i) === g.chave);
      let apoio: string;
      switch (g.chave) {
        case 'novo': {
          const graves = doGrupo.filter((i) => i.gravidade === 'grave').length;
          apoio =
            graves === 0
              ? 'Nenhum grave'
              : graves === 1
                ? '1 grave entre eles'
                : `${graves} graves entre eles`;
          break;
        }
        case 'em_analise':
          apoio = 'Alguém já está olhando';
          break;
        case 'tratado':
          apoio = 'Com tratativa ou falso alarme';
          break;
        default:
          apoio = 'Resolve-se trocando o motorista na escala';
      }
      return { ...g, numero: doGrupo.length, apoio };
    });
  });

  protected readonly paraTratar = computed(() => paraTratar(this.todos()));
  protected readonly contagemDosNovos = computed(() => {
    const n = this.todos().filter((i) => grupoDaSituacao(i) === 'novo').length;
    return n === 1 ? '1 evento novo' : `${n} eventos novos`;
  });
  protected readonly descansos = computed(() => this.todos().filter((i) => i.tipo === 'descanso'));

  private readonly daSituacao = computed(() => {
    const s = this.situacao();
    return this.todos().filter((i) => !s || grupoDaSituacao(i) === s);
  });

  /** Os chips de tipo, com a quantidade na situação escolhida (RN-7). */
  protected readonly chips = computed(() => {
    const itens = this.daSituacao();
    return [
      { chave: null, nome: 'Todos', numero: itens.length },
      ...TIPOS.map((t) => ({
        chave: t.chave,
        nome: t.curto,
        numero: itens.filter((i) => i.tipo === t.chave).length,
      })),
    ];
  });

  protected readonly filtrados = computed(() => {
    const tipo = this.tipo();
    return this.daSituacao().filter((i) => !tipo || i.tipo === tipo);
  });

  /** "Todos os eventos", por dia, do mais recente para o mais antigo (RN-7). */
  protected readonly dias = computed(() => {
    const agora = this.relogio.agora();
    const dias: { dia: string; rotulo: string; itens: ItemDaFadiga[] }[] = [];
    for (const item of this.filtrados()) {
      const dia = diaDoItem(item);
      let grupo = dias.find((d) => d.dia === dia);
      if (!grupo) {
        grupo = { dia, rotulo: rotuloDoDia(dia, agora), itens: [] };
        dias.push(grupo);
      }
      grupo.itens.push(item);
    }
    return dias.sort((a, b) => b.dia.localeCompare(a.dia));
  });

  protected readonly nomeDoFiltro = computed(
    () => GRUPOS.find((g) => g.chave === this.situacao())?.filtro ?? '',
  );

  protected readonly periodos = PERIODOS;
  protected readonly gravidades = GRAVIDADES;
  protected readonly situacoes = SITUACOES;
  protected readonly evidencias = EVIDENCIAS;
  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly textoDosOutros = textoDosOutros;
  protected readonly horaEmSP = horaEmSP;
  protected readonly grupoDaSituacao = grupoDaSituacao;

  constructor() {
    this.rota.queryParamMap
      .pipe(
        map((p) => p.get('periodo')),
        distinctUntilChanged(),
      )
      .subscribe(() => {
        if (this.permitido()) {
          this.carregar();
        }
      });
  }

  ngOnInit(): void {
    if (!this.permitido()) {
      this.estado.set('pronto');
    }
  }

  carregar(): void {
    this.estado.set('carregando');
    this.servico.lista(this.periodo()).subscribe({
      next: (l) => {
        this.lista.set(l);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  /** "Hoje, 04:31 · ônibus 1014 · volta 001 · Trevo da MG-424". */
  protected meta(item: ItemDaFadiga): string {
    return [
      textoDoQuando(item.quando, this.relogio.agora()),
      item.veiculo ? `ônibus ${item.veiculo}` : null,
      nomeDaViagem(item.viagem),
      item.local,
    ]
      .filter(Boolean)
      .join(' · ');
  }

  /** "1014 · 001", ou só a viagem no descanso. */
  protected onibusEViagem(item: ItemDaFadiga): string {
    const viagem = item.viagem ? item.viagem.numero : '—';
    return item.veiculo ? `${item.veiculo} · ${viagem}` : nomeDaViagem(item.viagem);
  }

  /** "Na escala de hoje" ou "Na escala de 05/10". */
  protected naEscala(item: ItemDaFadiga): string {
    const dia = diaDoItem(item);
    const hoje = diaDoItem({ dia: null, quando: this.relogio.agora().toISOString() });
    return dia === hoje
      ? 'Na escala de hoje'
      : `Na escala de ${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  }

  protected verRotulo(item: ItemDaFadiga): string {
    if (item.evidencias.includes('mapa') || item.evidencias.includes('frontal')) {
      return 'Ver vídeo e mapa';
    }
    return item.evidencias.includes('cabine') ? 'Ver vídeo' : 'Ver evidência';
  }

  protected link(item: ItemDaFadiga): unknown[] {
    return item.tipo === 'descanso'
      ? ['/fadiga/descanso', item.motoristaId, item.dia]
      : ['/fadiga', item.id];
  }

  protected escolherPeriodo(periodo: Periodo): void {
    void this.router.navigate([], {
      relativeTo: this.rota,
      queryParams: { periodo: periodo === 'hoje' ? null : periodo },
      queryParamsHandling: 'merge',
    });
  }

  protected escolherTipo(tipo: TipoDeEvento | null): void {
    void this.router.navigate([], {
      relativeTo: this.rota,
      queryParams: { tipo },
      queryParamsHandling: 'merge',
    });
  }

  protected escolherSituacao(situacao: GrupoDaSituacao | null): void {
    void this.router.navigate([], {
      relativeTo: this.rota,
      queryParams: { situacao: this.situacao() === situacao ? null : situacao },
      queryParamsHandling: 'merge',
    });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
