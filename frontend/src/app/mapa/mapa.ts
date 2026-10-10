import { DOCUMENT } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
  Selecao,
  comparar,
  contarOpcao,
  filtrar,
} from '../compartilhado/lista/lista';
import { SessaoService } from '../nucleo/sessao';
import {
  DesenhoDoMapa,
  FABRICA_DO_DESENHO,
  LinhaDesenhada,
  PortariaDesenhada,
  VeiculoDesenhado,
} from './desenho-do-mapa';
import {
  LinhaNoMapa,
  MapaDaEmpresa,
  MapaService,
  VeiculoNoMapa,
  coresDoTema,
  coresDosContratos,
  dicaDoPonto,
  podeVerOMapa,
} from './mapa-api';

/** Filtros de chip guardados no endereço, separados por vírgula: `/mapa?linha=101`. */
const CHAVES_DOS_CHIPS = ['cliente', 'linha'] as const;

/** "101", "101 e 102", "101, 102 e 103". */
function juntar(itens: string[]): string {
  return itens.length > 1
    ? `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}`
    : itens.join('');
}

function lerSelecao(p: ParamMap): Selecao {
  const selecao: Record<string, string[]> = {};
  for (const chave of CHAVES_DOS_CHIPS) {
    const valor = p.get(chave);
    if (valor) {
      selecao[chave] = valor.split(',');
    }
  }
  return selecao;
}

/**
 * Mapa (demanda 025): as linhas com os pontos de embarque e os veículos em viagem agora, na posição
 * **estimada** pelo horário e pelos pontos (ADR-013), com o filtro Cliente e Linha no endereço, a
 * lista "Em viagem agora" e o painel do veículo. O mapa de verdade (Leaflet e OpenStreetMap,
 * ADR-028) fica atrás de {@link FABRICA_DO_DESENHO}.
 */
@Component({
  selector: 'mv-mapa',
  imports: [ChipDeFiltro, SemPermissao, RouterLink],
  templateUrl: './mapa.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './mapa.scss'],
})
export class Mapa implements OnDestroy {
  private readonly servico = inject(MapaService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);
  private readonly fabrica = inject(FABRICA_DO_DESENHO);
  /** As cores por contrato dos tokens do design (`--mv-mapa-contrato-N`). */
  private readonly paleta = coresDoTema(inject(DOCUMENT).documentElement);

  protected readonly permitido = computed(() =>
    podeVerOMapa(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly dados = signal<MapaDaEmpresa | null>(null);
  protected readonly fundoIndisponivel = signal(false);
  /** A viagem do veículo com o painel aberto. */
  protected readonly selecionado = signal<string | null>(null);
  protected readonly filtrosAbertos = signal(true);
  /** Celular: a lista "Em viagem agora" é uma gaveta sobre o mapa, aberta pela alça. */
  protected readonly gavetaAberta = signal(false);

  private readonly selecao = toSignal(this.rota.queryParamMap.pipe(map(lerSelecao)), {
    initialValue: lerSelecao(this.rota.snapshot.queryParamMap),
  });
  private readonly elemento = viewChild<ElementRef<HTMLElement>>('mapa');
  private desenho: DesenhoDoMapa | null = null;
  /** O filtro em que a vista foi ajustada por último: só reajusta quando ele muda. */
  private ajustadoPara: string | null = null;

  private readonly linhas = computed(() => this.dados()?.linhas ?? []);
  protected readonly cores = computed(() => coresDosContratos(this.linhas(), this.paleta));

  protected readonly definicoes = computed<DefinicaoDeFiltro<LinhaNoMapa>[]>(() => {
    const linhas = this.linhas();
    const clientes = [...new Set(linhas.map((l) => l.cliente))].sort(comparar);
    const codigos = [...new Set(linhas.map((l) => l.codigo))].sort(comparar);
    return [
      {
        chave: 'cliente',
        rotulo: 'Cliente',
        opcoes: clientes.map((c) => ({ valor: c, rotulo: c })),
        valoresDo: (l) => [l.cliente],
      },
      {
        chave: 'linha',
        rotulo: 'Linha',
        opcoes: codigos.map((c) => ({ valor: c, rotulo: c })),
        valoresDo: (l) => [l.codigo],
      },
    ];
  });

  protected readonly temFiltro = computed(() =>
    Object.values(this.selecao()).some((v) => v.length > 0),
  );
  protected readonly linhasFiltradas = computed(() =>
    filtrar(this.linhas(), this.definicoes(), this.selecao()),
  );
  /** Os veículos das linhas do filtro, na ordem da API (pela saída prevista). */
  protected readonly veiculos = computed(() => {
    const ids = new Set(this.linhasFiltradas().map((l) => l.id));
    return (this.dados()?.veiculos ?? []).filter((v) => ids.has(v.linhaId));
  });
  protected readonly veiculo = computed(
    () => this.veiculos().find((v) => v.viagemId === this.selecionado()) ?? null,
  );

  protected readonly chips = computed(() =>
    this.definicoes().map((d) => ({
      chave: d.chave,
      rotulo: d.rotulo,
      selecionados: [...(this.selecao()[d.chave] ?? [])],
      opcoes: d.opcoes.map((o): OpcaoComContagem => ({
        ...o,
        quantidade: contarOpcao(this.linhas(), this.definicoes(), this.selecao(), d.chave, o.valor),
      })),
    })),
  );

  /** "Linha: 101 ×", "Cliente: Mineração Pedra Alta ×". */
  protected readonly filtrosAtivos = computed(() =>
    this.definicoes()
      .filter((d) => (this.selecao()[d.chave] ?? []).length > 0)
      .map((d) => ({
        chave: d.chave,
        texto: `${d.rotulo}: ${d.opcoes
          .filter((o) => this.selecao()[d.chave].includes(o.valor))
          .map((o) => o.rotulo)
          .join(', ')}`,
      })),
  );

  /** Uma entrada por contrato, para a legenda das cores. */
  protected readonly legenda = computed(() => {
    const vistos = new Map<string, { cor: string; texto: string }>();
    for (const l of this.linhas()) {
      if (!vistos.has(l.contratoId)) {
        vistos.set(l.contratoId, {
          cor: this.cores().get(l.contratoId)!,
          texto: `${l.cliente} · ${l.contrato}`,
        });
      }
    }
    return [...vistos.values()];
  });

  constructor() {
    if (this.permitido()) {
      this.carregar();
    }
    // Desenha (e redesenha) quando o mapa aparece na tela, os dados chegam ou o filtro muda.
    effect(() => {
      const elemento = this.elemento();
      const dados = this.dados();
      const linhas = this.linhasDesenhadas();
      const portarias = this.portariasDesenhadas();
      const veiculos = this.veiculosDesenhados();
      const filtro = JSON.stringify(this.selecao());
      untracked(() => {
        if (!elemento || !dados) {
          this.desmontar();
          return;
        }
        if (!this.desenho) {
          this.desenho = this.fabrica(elemento.nativeElement, {
            aoClicarNoVeiculo: (id) => this.selecionar(id),
            aoFalharOFundo: () => this.fundoIndisponivel.set(true),
          });
          this.ajustadoPara = null;
        }
        this.desenho.desenhar(linhas, portarias, veiculos);
        if (filtro !== this.ajustadoPara) {
          this.ajustadoPara = filtro;
          this.desenho.ajustar(
            linhas
              .filter((l) => !l.apagada)
              .flatMap((l) => l.pontos.map((p) => [p.latitude, p.longitude] as [number, number])),
          );
        }
      });
    });
  }

  private readonly linhasDesenhadas = computed<LinhaDesenhada[]>(() => {
    const noFiltro = new Set(this.linhasFiltradas().map((l) => l.id));
    return this.linhas().map((l) => ({
      codigo: l.codigo,
      cor: this.cores().get(l.contratoId)!,
      apagada: this.temFiltro() && !noFiltro.has(l.id),
      pontos: l.pontos
        .filter((p) => p.latitude != null && p.longitude != null)
        .map((p) => ({
          latitude: p.latitude!,
          longitude: p.longitude!,
          chegada: p.chegada,
          dica: dicaDoPonto(p),
        })),
    }));
  });

  /**
   * Uma portaria por cliente e nome do ponto: as linhas que chegam ao mesmo cliente dividem o
   * marcador, no meio das coordenadas delas. Apagada só se todas as linhas estão fora do filtro.
   */
  private readonly portariasDesenhadas = computed<PortariaDesenhada[]>(() => {
    const noFiltro = new Set(this.linhasFiltradas().map((l) => l.id));
    const grupos = new Map<
      string,
      {
        cliente: string;
        nome: string;
        coordenadas: [number, number][];
        linhas: string[];
        acesa: boolean;
      }
    >();
    for (const l of this.linhas()) {
      for (const p of l.pontos) {
        if (!p.chegada || p.latitude == null || p.longitude == null) {
          continue;
        }
        const chave = `${l.cliente}|${p.nome}`;
        const grupo = grupos.get(chave) ?? {
          cliente: l.cliente,
          nome: p.nome,
          coordenadas: [],
          linhas: [],
          acesa: false,
        };
        grupo.coordenadas.push([p.latitude, p.longitude]);
        grupo.linhas.push(l.codigo);
        grupo.acesa ||= !this.temFiltro() || noFiltro.has(l.id);
        grupos.set(chave, grupo);
      }
    }
    return [...grupos.values()].map((g) => {
      const media = (i: 0 | 1) =>
        g.coordenadas.reduce((soma, c) => soma + c[i], 0) / g.coordenadas.length;
      const codigos = [...new Set(g.linhas)].sort(comparar);
      return {
        cliente: g.cliente,
        latitude: media(0),
        longitude: media(1),
        apagada: !g.acesa,
        dica: `${g.nome} · ${codigos.length > 1 ? 'Linhas' : 'Linha'} ${juntar(codigos)}`,
      };
    });
  });

  private readonly veiculosDesenhados = computed<VeiculoDesenhado[]>(() =>
    this.veiculos()
      .filter((v) => v.latitude != null && v.longitude != null)
      .map((v) => ({
        id: v.viagemId,
        prefixo: v.veiculo ?? '—',
        latitude: v.latitude!,
        longitude: v.longitude!,
        selecionado: v.viagemId === this.selecionado(),
      })),
  );

  ngOnDestroy(): void {
    this.desmontar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.dados.set(null);
    this.servico.carregar().subscribe({
      next: (d) => {
        this.dados.set(d);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  /** Abre o painel do veículo e centraliza o mapa nele. */
  protected selecionar(viagemId: string): void {
    this.selecionado.set(viagemId);
    const v = this.veiculo();
    if (v && v.latitude != null && v.longitude != null) {
      this.desenho?.centralizar(v.latitude, v.longitude);
    }
  }

  protected fecharPainel(): void {
    this.selecionado.set(null);
  }

  /** A alça da gaveta (celular): abre a lista; aberta (pela lista ou por um veículo), fecha tudo. */
  protected alternarGaveta(): void {
    if (this.gavetaAberta() || this.veiculo()) {
      this.gavetaAberta.set(false);
      this.fecharPainel();
    } else {
      this.gavetaAberta.set(true);
    }
  }

  protected marcar(chave: string, valores: string[]): void {
    this.mudarEndereco({ [chave]: valores.length ? valores.join(',') : null });
  }

  protected remover(chave: string): void {
    this.mudarEndereco({ [chave]: null });
  }

  protected limparTudo(): void {
    this.mudarEndereco({ cliente: null, linha: null });
  }

  protected rotuloDoVeiculo(v: VeiculoNoMapa): string {
    return v.veiculo ?? '—';
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private desmontar(): void {
    this.desenho?.destruir();
    this.desenho = null;
  }

  private mudarEndereco(parametros: Record<string, string | null>): void {
    void this.router.navigate(['/mapa'], {
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
