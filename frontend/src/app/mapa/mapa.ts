import {
  Component,
  ElementRef,
  HostListener,
  Injector,
  OnDestroy,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { SessaoService } from '../nucleo/sessao';
import {
  Cena,
  Coordenada,
  DesenhoDoMapa,
  FABRICA_DO_DESENHO,
  OnibusDesenhado,
} from './desenho-do-mapa';
import {
  MapaDaEmpresa,
  MapaService,
  OnibusNoMapa,
  SITUACOES,
  Situacao,
  combinaComABusca,
  corDaSituacao,
  daSituacao,
  dicaDoPonto,
  podeVerOMapa,
  rotuloDoTipo,
} from './mapa-api';
import { PainelDoLocal } from './painel-do-local';
import { PainelDoOnibus } from './painel-do-onibus';

type Aberto = { tipo: 'onibus'; id: string } | { tipo: 'local'; id: string };

/** Situações que ficam no local da garagem (RN-2). */
const NA_GARAGEM: readonly Situacao[] = ['garagem', 'oficina', 'documento'];

/**
 * Mapa (demandas 025 e 040): onde está cada ônibus da frota, com a situação calculada na leitura, a
 * lista lateral com busca, os chips por situação, as pílulas agrupadas por local e os painéis do ônibus e
 * do local, como o design (`Mapa.html`). A posição dos que estão em viagem é **estimada** pelo horário e
 * pelos pontos (ADR-013). O mapa de verdade (Leaflet e OpenStreetMap, ADR-028) fica atrás de
 * {@link FABRICA_DO_DESENHO}. No endereço, só `?onibus=1009` e `?linha=101` (RN-11).
 */
@Component({
  selector: 'mv-mapa',
  imports: [SemPermissao, PainelDoOnibus, PainelDoLocal],
  templateUrl: './mapa.html',
  styleUrls: ['./mapa.scss', './marcadores-do-mapa.scss'],
})
export class Mapa implements OnDestroy {
  private readonly servico = inject(MapaService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);
  private readonly fabrica = inject(FABRICA_DO_DESENHO);
  private readonly injector = inject(Injector);

  protected readonly situacoes = SITUACOES;
  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly corDaSituacao = corDaSituacao;

  protected readonly permitido = computed(() =>
    podeVerOMapa(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly dados = signal<MapaDaEmpresa | null>(null);
  protected readonly fundoIndisponivel = signal(false);
  /** O chip marcado; nulo em "18 ônibus". */
  protected readonly filtro = signal<Situacao | null>(null);
  protected readonly busca = signal('');
  /** "Trajetos em andamento", desligado ao abrir (RN-7). */
  protected readonly trajetosLigados = signal(false);
  protected readonly aberto = signal<Aberto | null>(null);

  /** A linha do endereço (`?linha=101`, 025 CA-3). */
  protected readonly codigoDaLinha = toSignal(
    this.rota.queryParamMap.pipe(map((p) => p.get('linha'))),
    { initialValue: this.rota.snapshot.queryParamMap.get('linha') },
  );

  private readonly elemento = viewChild<ElementRef<HTMLElement>>('mapa');
  private readonly itens = viewChild<ElementRef<HTMLElement>>('itens');
  private desenho: DesenhoDoMapa | null = null;

  protected readonly frota = computed(() => this.dados()?.onibus ?? []);
  private readonly locais = computed(() => this.dados()?.locais ?? []);

  /** "18 ônibus" e um chip por situação; a que não tem ônibus some, menos "em viagem" (RN-4). */
  protected readonly chips = computed(() => {
    const frota = this.frota();
    return [
      {
        situacao: null as Situacao | null,
        quantos: frota.length,
        texto: 'ônibus',
        cor: null as string | null,
      },
      ...SITUACOES.map((s) => ({
        situacao: s.situacao as Situacao | null,
        quantos: frota.filter((o) => o.situacao === s.situacao).length,
        texto: s.noChip,
        cor: corDaSituacao(s.situacao) as string | null,
      })).filter((c) => c.quantos > 0 || c.situacao === 'em_viagem'),
    ];
  });

  protected readonly visiveis = computed(() => {
    const filtro = this.filtro();
    const busca = this.busca();
    const locais = this.locais();
    return this.frota().filter(
      (o) => (!filtro || o.situacao === filtro) && combinaComABusca(o, busca, locais),
    );
  });

  /** Os grupos da lista, na ordem da RN-1, sem os vazios. */
  protected readonly grupos = computed(() =>
    SITUACOES.map((s) => ({
      ...s,
      onibus: this.visiveis().filter((o) => o.situacao === s.situacao),
    })).filter((g) => g.onibus.length > 0),
  );

  protected readonly onibusAberto = computed(() => {
    const a = this.aberto();
    return a?.tipo === 'onibus' ? (this.frota().find((o) => o.id === a.id) ?? null) : null;
  });

  protected readonly localAberto = computed(() => {
    const a = this.aberto();
    return a?.tipo === 'local' ? (this.locais().find((l) => l.id === a.id) ?? null) : null;
  });

  /** Os ônibus visíveis parados no local aberto (RN-9). */
  protected readonly noLocalAberto = computed(() => {
    const local = this.localAberto();
    return local ? this.visiveis().filter((o) => o.localId === local.id) : [];
  });

  /** O local onde o ônibus aberto está parado. */
  protected readonly localDoAberto = computed(() => {
    const id = this.onibusAberto()?.localId;
    return id ? (this.locais().find((l) => l.id === id) ?? null) : null;
  });

  protected readonly garagem = computed(() => this.locais().find((l) => l.garagem) ?? null);

  /** Ônibus que iriam para a garagem, mas a empresa não tem o local cadastrado (RN-2). */
  protected readonly semGaragem = computed(
    () =>
      !!this.dados() &&
      !this.dados()!.garagemCadastrada &&
      this.frota().some((o) => NA_GARAGEM.includes(o.situacao)),
  );

  protected readonly linhaDoEndereco = computed(() => {
    const codigo = this.codigoDaLinha();
    return codigo ? (this.dados()?.linhas.find((l) => l.codigo === codigo) ?? null) : null;
  });

  private readonly cena = computed<Cena>(() => {
    const aberto = this.onibusAberto();
    const localAberto = this.localAberto();
    const onibus: OnibusDesenhado[] = this.visiveis()
      .filter((o) => o.latitude != null && o.longitude != null)
      .map((o) => ({
        id: o.id,
        prefixo: o.prefixo,
        latitude: o.latitude!,
        longitude: o.longitude!,
        cor: corDaSituacao(o.situacao),
        emViagem: o.situacao === 'em_viagem',
        rumo: o.viagem?.rumo ?? null,
        localId: o.localId,
        selecionado: o.id === aberto?.id,
        titulo: `${o.prefixo} · ${daSituacao(o.situacao).rotulo}`,
      }));
    const trajetos = this.trajetosLigados()
      ? this.frota()
          .filter((o) => o.viagem)
          .map((o) => coordenadas(o.viagem!.itinerario))
          .filter((t) => t.length > 1)
      : [];
    const linha = this.linhaDoEndereco();
    return {
      onibus,
      locais: this.locais().map((l) => ({
        id: l.id,
        nome: l.nome,
        latitude: l.latitude,
        longitude: l.longitude,
        selecionado: l.id === localAberto?.id,
      })),
      trajetos,
      aberto: aberto ? trajetoDoAberto(aberto) : null,
      linha: linha
        ? {
            pontos: [...linha.pontos]
              .sort((a, b) => a.ordem - b.ordem)
              .filter((p) => p.latitude != null && p.longitude != null)
              .map((p) => ({
                latitude: p.latitude!,
                longitude: p.longitude!,
                dica: dicaDoPonto(p),
                chegada: p.chegada,
              })),
          }
        : null,
    };
  });

  constructor() {
    if (this.permitido()) {
      this.carregar();
    }
    // Desenha (e redesenha) quando o mapa aparece na tela, os dados chegam ou a cena muda.
    effect(() => {
      const elemento = this.elemento();
      const dados = this.dados();
      const cena = this.cena();
      untracked(() => {
        if (!elemento || !dados) {
          this.desmontar();
          return;
        }
        const novo = !this.desenho;
        if (novo) {
          this.desenho = this.fabrica(elemento.nativeElement, {
            aoClicarNoOnibus: (id) => this.abrirOnibus(id, true),
            aoClicarNoLocal: (id) => this.abrirLocal(id),
            aoClicarNoMapa: () => this.fecharPainel(),
            aoFalharOFundo: () => this.fundoIndisponivel.set(true),
          });
        }
        this.desenho!.desenhar(cena);
        if (novo) {
          this.vistaInicial();
        }
      });
    });
    // Fechar o chip "Linha: 101 ×" apaga a linha; abrir outra ajusta o mapa a ela.
    effect(() => {
      const linha = this.linhaDoEndereco();
      untracked(() => {
        if (linha && this.desenho) {
          this.ajustar(this.cena().linha!.pontos.map((p) => [p.latitude, p.longitude]));
        }
      });
    });
  }

  ngOnDestroy(): void {
    this.desmontar();
  }

  /** Esc fecha o painel (RN-7). */
  @HostListener('document:keydown.escape')
  protected aoApertarEsc(): void {
    if (this.aberto()) {
      this.fecharPainel();
    }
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

  /** Marca o chip, filtra a lista e o mapa e ajusta o mapa aos filtrados (RN-4). */
  protected escolherFiltro(situacao: Situacao | null): void {
    this.filtro.set(situacao);
    this.verTodaAFrota();
  }

  protected buscar(texto: string): void {
    this.busca.set(texto);
  }

  protected limparBuscaEFiltro(): void {
    this.busca.set('');
    this.filtro.set(null);
  }

  /** Ajusta o mapa aos ônibus visíveis (RN-7). */
  protected verTodaAFrota(): void {
    this.ajustar(posicoes(this.visiveis()));
  }

  protected alternarTrajetos(): void {
    this.trajetosLigados.update((v) => !v);
  }

  /** Abre o painel do ônibus; pelo mapa, a lista rola até ele (RN-5). */
  protected abrirOnibus(id: string, peloMapa = false): void {
    const o = this.frota().find((x) => x.id === id);
    if (!o) {
      return;
    }
    this.aberto.set({ tipo: 'onibus', id });
    this.mudarEndereco({ onibus: o.prefixo });
    if (o.viagem) {
      this.ajustar(coordenadas(o.viagem.itinerario).concat(posicoes([o])));
    } else if (o.latitude != null && o.longitude != null) {
      this.desenho?.focar(o.latitude, o.longitude, 16, true);
    }
    if (peloMapa) {
      afterNextRender(
        () => {
          const item = this.itens()?.nativeElement.querySelector<HTMLElement>(
            `[data-id="${o.id}"]`,
          );
          item?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
        },
        { injector: this.injector },
      );
    }
  }

  protected abrirLocal(id: string): void {
    const local = this.locais().find((l) => l.id === id);
    if (!local) {
      return;
    }
    this.aberto.set({ tipo: 'local', id });
    this.mudarEndereco({ onibus: null });
    this.desenho?.focar(local.latitude, local.longitude, 15, true);
  }

  protected fecharPainel(): void {
    if (!this.aberto()) {
      return;
    }
    this.aberto.set(null);
    this.mudarEndereco({ onibus: null });
  }

  protected tirarALinha(): void {
    this.mudarEndereco({ linha: null });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  protected selecionado(o: OnibusNoMapa): boolean {
    return this.aberto()?.tipo === 'onibus' && this.aberto()!.id === o.id;
  }

  /** Ao abrir: o ônibus do endereço, a linha do endereço ou a frota inteira (RN-6 e RN-11). */
  private vistaInicial(): void {
    const prefixo = this.rota.snapshot.queryParamMap.get('onibus');
    const doEndereco = prefixo ? this.frota().find((o) => o.prefixo === prefixo) : undefined;
    const linha = this.cena().linha;
    if (doEndereco) {
      this.abrirOnibus(doEndereco.id);
    } else if (linha && linha.pontos.length > 0) {
      this.ajustar(linha.pontos.map((p) => [p.latitude, p.longitude]));
    } else {
      this.ajustar(posicoes(this.frota()));
    }
  }

  private ajustar(coordenadasDaVista: Coordenada[]): void {
    this.desenho?.ajustar(coordenadasDaVista, !!this.aberto());
  }

  private desmontar(): void {
    this.desenho?.destruir();
    this.desenho = null;
  }

  private mudarEndereco(parametros: Record<string, string | null>): void {
    const atual = this.rota.snapshot.queryParamMap;
    if (Object.entries(parametros).every(([k, v]) => atual.get(k) === v)) {
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.rota,
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}

function posicoes(onibus: OnibusNoMapa[]): Coordenada[] {
  return onibus
    .filter((o) => o.latitude != null && o.longitude != null)
    .map((o) => [o.latitude!, o.longitude!]);
}

function coordenadas(
  pontos: { latitude: number | null; longitude: number | null }[],
): Coordenada[] {
  return pontos
    .filter((p) => p.latitude != null && p.longitude != null)
    .map((p) => [p.latitude!, p.longitude!]);
}

/** O trajeto do ônibus aberto em viagem: feito em cinza até a posição e o resto tracejado (CA-5). */
function trajetoDoAberto(o: OnibusNoMapa) {
  if (!o.viagem || o.latitude == null || o.longitude == null) {
    return null;
  }
  const comCoordenada = o.viagem.itinerario.filter(
    (p) => p.latitude != null && p.longitude != null,
  );
  const aqui: Coordenada = [o.latitude, o.longitude];
  return {
    feito: coordenadas(comCoordenada.filter((p) => p.passado)).concat([aqui]),
    falta: [aqui as Coordenada].concat(coordenadas(comCoordenada.filter((p) => !p.passado))),
    paradas: comCoordenada.map((p, i) => ({
      latitude: p.latitude!,
      longitude: p.longitude!,
      passada: p.passado,
      fim: i === comCoordenada.length - 1,
    })),
  };
}
