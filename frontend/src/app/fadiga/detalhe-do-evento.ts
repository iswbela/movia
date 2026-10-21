import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import {
  EntradaDoHistorico,
  EventoDaFadiga,
  FadigaService,
  GRAFICO,
  GRAVIDADES,
  ItemDaFadiga,
  SITUACOES,
  SituacaoDoEvento,
  TipoDeEvento,
  areaDoGrafico,
  duracaoDoTrecho,
  enderecoDoVideo,
  escalaDoGrafico,
  faixaDoEvento,
  fonteDoTipo,
  horaEmSP,
  metrosNoEvento,
  nomeDaViagem,
  paraTratar,
  pedacosDaFrase,
  podeTratarFadiga,
  podeVerFadiga,
  pontosDoGrafico,
  posicaoEm,
  posicaoNaReguaDeG,
  rotuloDoTipo,
  textoDaVelocidade,
  textoDoQuando,
  textoDoTempo,
  velocidadeEm,
  xDoGrafico,
  yDoGrafico,
} from './fadiga-api';
import { IconeDoEvento } from './icone-do-evento';
import { Coordenada, FABRICA_DO_MAPA_DO_TRECHO, MapaDoTrecho } from './mapa-do-trecho';
import { QuadroDoExemplo, desenharCabine, desenharEstrada } from './video-de-exemplo';

const HORA_COM_SEGUNDOS = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const DIA_E_HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "a freada", "o cochilo"… para "Ir para…" e "Próximo para tratar: … de Reginaldo". */
const O_EVENTO: Record<Exclude<TipoDeEvento, 'descanso'>, string> = {
  freada: 'a freada',
  cochilo: 'o cochilo',
  celular: 'o celular',
  bocejo: 'os bocejos',
};

const ROTULO_DA_FAIXA: Record<Exclude<TipoDeEvento, 'descanso'>, string> = {
  freada: 'Freada',
  cochilo: 'Olhos fechados',
  celular: 'Celular na mão',
  bocejo: 'Bocejos',
};

function primeiroNome(nome: string | null): string {
  return (nome ?? '').split(' ')[0];
}

/**
 * O detalhe de um evento da Fadiga (demandas 045 e 045c): a frase "O que houve" em destaque, as câmeras e o mapa
 * num só player e o gráfico de velocidade como linha do tempo, que move os vídeos, o ônibus no mapa e a agulha.
 * Abre 3 segundos antes do evento. Na lateral, a tratativa (RN-3 da 045), o histórico e os outros sinais do
 * motorista; no topo, o próximo evento para tratar. Os dois últimos vêm da lista dos últimos 7 dias.
 */
@Component({
  selector: 'mv-detalhe-do-evento',
  imports: [SemPermissao, IconeDoEvento, RouterLink],
  templateUrl: './detalhe-do-evento.html',
  styleUrls: ['./fadiga.scss', './fadiga-detalhe.scss'],
})
export class DetalheDoEvento {
  private readonly servico = inject(FadigaService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly relogio = inject(Relogio);
  private readonly avisos = inject(AvisosService);
  private readonly fabricaDoMapa = inject(FABRICA_DO_MAPA_DO_TRECHO);

  protected readonly permitido = computed(() =>
    podeVerFadiga(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly podeTratar = computed(() =>
    podeTratarFadiga(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'nao_encontrado'>(
    'carregando',
  );
  protected readonly evento = signal<EventoDaFadiga | null>(null);
  /** Os eventos dos últimos 7 dias, para o próximo, os outros sinais e "Nesta viagem". */
  private readonly semana = signal<ItemDaFadiga[]>([]);

  /** Segundo do trecho na linha do tempo. */
  protected readonly t = signal(0);
  protected readonly tocando = signal(false);
  protected readonly texto = signal('');
  protected readonly erroDoTexto = signal<string | null>(null);
  protected readonly salvando = signal(false);

  protected readonly gravidades = GRAVIDADES;
  protected readonly situacoes = SITUACOES;
  protected readonly grafico = GRAFICO;
  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly fonteDoTipo = fonteDoTipo;
  protected readonly textoDaVelocidade = textoDaVelocidade;
  protected readonly horaEmSP = horaEmSP;

  private readonly canvasFrontal = viewChild<ElementRef<HTMLCanvasElement>>('frontal');
  private readonly canvasCabine = viewChild<ElementRef<HTMLCanvasElement>>('cabine');
  private readonly videoFrontal = viewChild<ElementRef<HTMLVideoElement>>('videoFrontal');
  private readonly videoCabine = viewChild<ElementRef<HTMLVideoElement>>('videoCabine');
  private readonly alvoDoMapa = viewChild<ElementRef<HTMLElement>>('mapa');
  private mapa: MapaDoTrecho | null = null;
  private quadro: number | null = null;
  private ultimo: number | null = null;

  protected readonly duracao = computed(() => duracaoDoTrecho(this.evento()?.serie ?? []));
  protected readonly faixa = computed(() => {
    const e = this.evento();
    return e ? faixaDoEvento(e) : ([0, 0] as [number, number]);
  });
  protected readonly noEvento = computed(() => {
    const [a, b] = this.faixa();
    return this.t() >= a && this.t() <= b;
  });
  protected readonly cabine = computed(
    () => this.evento()?.videos.find((v) => v.camera === 'cabine') ?? null,
  );
  protected readonly frontal = computed(
    () => this.evento()?.videos.find((v) => v.camera === 'frontal') ?? null,
  );
  protected readonly temMapa = computed(() => {
    const e = this.evento();
    return !!e && (e.latitude != null || e.serie.some((p) => p.lat != null));
  });
  /** A freada tem frontal, cabine e mapa; os eventos da cabine, a câmera e "Nesta viagem" (RN-11). */
  protected readonly daTelemetria = computed(() => !!this.frontal() || this.temMapa());

  // "O que houve" (RN-10).
  protected readonly frase = computed(() => {
    const e = this.evento();
    return e ? pedacosDaFrase(e.oQueHouve[0] ?? '', e.tipo) : [];
  });
  protected readonly extras = computed(() => this.evento()?.oQueHouve.slice(1) ?? []);
  protected readonly metros = computed(() => {
    const e = this.evento();
    return e?.tipo === 'cochilo' ? metrosNoEvento(e.velocidadeKmh, e.duracaoMs) : null;
  });
  protected readonly reguaDeG = computed(() => {
    const e = this.evento();
    return e?.tipo === 'freada' && e.desaceleracaoG != null
      ? {
          posicao: posicaoNaReguaDeG(e.desaceleracaoG),
          texto: e.desaceleracaoG.toFixed(2).replace('.', ','),
        }
      : null;
  });
  protected readonly quando = computed(() => {
    const e = this.evento();
    return e
      ? `${textoDoQuando(e.quando, this.relogio.agora())}:${HORA_COM_SEGUNDOS.format(new Date(e.quando)).slice(6)}`
      : '';
  });
  protected readonly viagem = computed(() => {
    const v = this.evento()?.viagem;
    if (!v) {
      return 'Sem viagem';
    }
    const nome = nomeDaViagem(v);
    const linha = [v.linha, v.turno].filter(Boolean).join(' ');
    return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}${linha ? ` · linha ${linha}` : ''}`;
  });

  // A linha do tempo (RN-12).
  protected readonly textoDoTempo = computed(() => textoDoTempo(this.t(), this.duracao()));
  protected readonly velocidadeAgora = computed(
    () => `${Math.round(velocidadeEm(this.evento()?.serie ?? [], this.t()))} km/h`,
  );
  protected readonly horaAgora = computed(() => {
    const e = this.evento();
    return e ? this.quadroEm(e, this.t()).hora : '';
  });
  protected readonly irPara = computed(() => {
    const e = this.evento();
    return e ? `Ir para ${O_EVENTO[e.tipo]}` : '';
  });
  protected readonly maximo = computed(() => escalaDoGrafico(this.evento()?.serie ?? []));
  protected readonly polilinha = computed(() => pontosDoGrafico(this.evento()?.serie ?? []));
  protected readonly area = computed(() => areaDoGrafico(this.evento()?.serie ?? []));
  protected readonly gradeY = computed(() => {
    const max = this.maximo();
    const linhas: { v: number; y: number }[] = [];
    for (let v = 0; v <= max; v += 20) {
      linhas.push({ v, y: yDoGrafico(v, max) });
    }
    return linhas;
  });
  protected readonly marcasX = computed(() => {
    const d = this.duracao();
    const marcas: { s: number; x: number }[] = [];
    for (let s = 0; s <= d; s += 5) {
      marcas.push({ s, x: xDoGrafico(s, d) });
    }
    return marcas;
  });
  protected readonly faixaNoGrafico = computed(() => {
    const [a, b] = this.faixa();
    const d = this.duracao();
    return { x: xDoGrafico(a, d), largura: Math.max(2, xDoGrafico(b, d) - xDoGrafico(a, d)) };
  });
  protected readonly rotuloDaFaixa = computed(() => {
    const e = this.evento();
    if (!e) {
      return '';
    }
    const segundos = ((e.duracaoMs ?? 0) / 1000).toFixed(1).replace('.', ',');
    return `${ROTULO_DA_FAIXA[e.tipo]} · ${segundos} s`;
  });
  protected readonly agulha = computed(() => {
    const e = this.evento();
    const v = velocidadeEm(e?.serie ?? [], this.t());
    return { x: xDoGrafico(this.t(), this.duracao()), y: yDoGrafico(v, this.maximo()) };
  });
  /** O controle da linha do tempo fica sobre a área do gráfico, sem os eixos. */
  protected readonly controleNoGrafico = {
    esquerda: (GRAFICO.x0 / GRAFICO.largura) * 100,
    largura: ((GRAFICO.x1 - GRAFICO.x0) / GRAFICO.largura) * 100,
  };

  // Da lista dos 7 dias (RN-9, RN-11 e RN-14).
  protected readonly proximo = computed(() => {
    const e = this.evento();
    if (!e) {
      return null;
    }
    const fila = paraTratar(this.semana()).map((g) => g.principal);
    const aqui = fila.findIndex((i) => i.id === e.id);
    const candidatos = aqui >= 0 ? [...fila.slice(aqui + 1), ...fila.slice(0, aqui)] : fila;
    const proximo = candidatos.find((i) => i.id !== e.id);
    if (!proximo || proximo.tipo === 'descanso') {
      return null;
    }
    return {
      id: proximo.id,
      texto: `Próximo para tratar: ${O_EVENTO[proximo.tipo].split(' ')[1]} de ${primeiroNome(proximo.motorista)}`,
    };
  });
  protected readonly nestaViagem = computed(() => {
    const e = this.evento();
    if (!e?.viagem || !e.motoristaId) {
      return [];
    }
    return this.semana()
      .filter(
        (i) =>
          i.tipo !== 'descanso' && i.viagem?.id === e.viagem!.id && i.motoristaId === e.motoristaId,
      )
      .sort((a, b) => Date.parse(a.quando) - Date.parse(b.quando));
  });
  protected readonly outrosSinais = computed(() => {
    const e = this.evento();
    if (!e?.motoristaId) {
      return [];
    }
    return this.semana()
      .filter((i) => i.motoristaId === e.motoristaId && i.id !== e.id)
      .slice(0, 3);
  });
  protected readonly primeiroNome = computed(() => primeiroNome(this.evento()?.motorista ?? null));

  constructor() {
    const destruir = inject(DestroyRef);
    this.rota.paramMap.subscribe((p) => {
      const id = p.get('id');
      if (id && this.permitido()) {
        this.carregar(id);
        this.servico.lista('7').subscribe({
          next: (l) => this.semana.set(l.itens),
          error: () => this.semana.set([]),
        });
      }
    });
    effect(() => this.desenhar());
    effect(() => {
      const alvo = this.alvoDoMapa();
      const e = this.evento();
      this.mapa?.destruir();
      this.mapa = null;
      if (alvo && e && this.temMapa()) {
        const [a, b] = untracked(this.faixa);
        const ponto =
          posicaoEm(e.serie, e.noTrecho) ??
          (e.latitude != null && e.longitude != null
            ? ([e.latitude, e.longitude] as Coordenada)
            : null);
        this.mapa = this.fabricaDoMapa(
          alvo.nativeElement,
          this.trajeto(e, () => true),
          ponto,
          rotuloDoTipo(e.tipo),
          this.trajeto(e, (t) => t >= a && t <= b),
        );
        // O instante não recria o mapa: só move o ônibus (desenhar()).
        const t = untracked(this.t);
        this.mapa.mover(
          posicaoEm(e.serie, t),
          this.trajeto(e, (s) => s <= t),
        );
      }
    });
    destruir.onDestroy(() => {
      this.pausar();
      this.mapa?.destruir();
    });
  }

  carregar(id: string): void {
    this.estado.set('carregando');
    this.servico.detalhe(id).subscribe({
      next: (e) => this.mostrar(e),
      error: (erro: HttpErrorResponse) =>
        this.estado.set(erro.status === 404 ? 'nao_encontrado' : 'erro'),
    });
  }

  private mostrar(e: EventoDaFadiga): void {
    this.pausar();
    this.evento.set(e);
    this.t.set(Math.max(0, e.noTrecho - 3));
    this.texto.set('');
    this.erroDoTexto.set(null);
    this.estado.set('pronto');
  }

  private trajeto(e: EventoDaFadiga, noTrecho: (t: number) => boolean): Coordenada[] {
    return e.serie
      .filter((p) => p.lat != null && p.lon != null && noTrecho(p.t))
      .map((p) => [p.lat as number, p.lon as number] as Coordenada);
  }

  /** Redesenha as câmeras de exemplo, move o ônibus no mapa e acerta os vídeos reais no instante. */
  private desenhar(): void {
    const e = this.evento();
    const t = this.t();
    if (!e) {
      return;
    }
    const quadro = this.quadroEm(e, t);
    const frontal = this.canvasFrontal()?.nativeElement.getContext('2d');
    if (frontal) {
      desenharEstrada(frontal, quadro);
    }
    const cabine = this.canvasCabine()?.nativeElement.getContext('2d');
    if (cabine) {
      desenharCabine(cabine, quadro);
    }
    this.mapa?.mover(
      posicaoEm(e.serie, t),
      this.trajeto(e, (s) => s <= t),
    );
    for (const video of [this.videoFrontal(), this.videoCabine()]) {
      const v = video?.nativeElement;
      if (v && Math.abs(v.currentTime - t) > 0.3) {
        v.currentTime = t;
      }
    }
  }

  private quadroEm(e: EventoDaFadiga, t: number): QuadroDoExemplo {
    const [inicio, fim] = faixaDoEvento(e);
    let metros = 0;
    for (let i = 1; i < e.serie.length && e.serie[i - 1].t < t; i++) {
      const a = e.serie[i - 1];
      const b = e.serie[i];
      const ate = Math.min(t, b.t);
      metros += ((a.v + b.v) / 2 / 3.6) * (ate - a.t);
    }
    const inicioDoTrecho = e.inicioDoTrecho
      ? new Date(e.inicioDoTrecho).getTime()
      : new Date(e.quando).getTime();
    return {
      tipo: e.tipo,
      t,
      inicio,
      fim,
      velocidade: velocidadeEm(e.serie, t),
      metros,
      prefixo: e.veiculo ?? '',
      hora: HORA_COM_SEGUNDOS.format(new Date(inicioDoTrecho + t * 1000)),
    };
  }

  protected alternar(): void {
    if (this.tocando()) {
      this.pausar();
      return;
    }
    if (this.t() >= this.duracao()) {
      this.t.set(0);
    }
    this.tocando.set(true);
    this.ultimo = null;
    for (const video of [this.videoFrontal(), this.videoCabine()]) {
      void video?.nativeElement.play().catch(() => undefined);
    }
    const passo = (agora: number) => {
      if (!this.tocando()) {
        return;
      }
      if (this.ultimo !== null) {
        this.t.set(Math.min(this.duracao(), this.t() + (agora - this.ultimo) / 1000));
      }
      this.ultimo = agora;
      if (this.t() >= this.duracao()) {
        this.pausar();
        return;
      }
      this.quadro = requestAnimationFrame(passo);
    };
    this.quadro = requestAnimationFrame(passo);
  }

  private pausar(): void {
    this.tocando.set(false);
    if (this.quadro !== null) {
      cancelAnimationFrame(this.quadro);
      this.quadro = null;
    }
    for (const video of [this.videoFrontal(), this.videoCabine()]) {
      video?.nativeElement.pause();
    }
  }

  protected mover(valor: string): void {
    this.t.set(Number(valor));
  }

  /** Leva a agulha a meio segundo antes do início do evento (RN-12). */
  protected irAoEvento(): void {
    this.pausar();
    this.t.set(Math.max(0, this.faixa()[0] - 0.5));
  }

  protected enderecoDoVideo(video: string): string {
    return enderecoDoVideo(this.evento()?.id ?? '', video);
  }

  protected quandoNoHistorico(iso: string): string {
    return DIA_E_HORA.format(new Date(iso)).replace(',', '');
  }

  /** "Telemetria do ônibus 1001" ou "Câmera da cabine do 1002" no registro do evento (RN-14). */
  protected autor(h: EntradaDoHistorico): string {
    const veiculo = this.evento()?.veiculo;
    if (h.para || !veiculo) {
      return h.autor;
    }
    return h.autor === 'Telemetria'
      ? `Telemetria do ônibus ${veiculo}`
      : `${h.autor} do ${veiculo}`;
  }

  /** "Tipo · Situação" de um outro sinal; "Descanso curto hoje" no descanso. */
  protected tituloDoSinal(i: ItemDaFadiga): string {
    if (i.tipo === 'descanso') {
      const hoje = textoDoQuando(i.quando, this.relogio.agora()).split(',')[0];
      return `Descanso curto ${hoje === 'Hoje' ? 'hoje' : hoje === 'Ontem' ? 'ontem' : `em ${hoje}`}`;
    }
    return `${rotuloDoTipo(i.tipo)} · ${SITUACOES[i.situacao]}`;
  }

  protected apoioDoSinal(i: ItemDaFadiga): string {
    if (i.tipo === 'descanso') {
      return i.resumo ?? nomeDaViagem(i.viagem);
    }
    return `${textoDoQuando(i.quando, this.relogio.agora())}, ${nomeDaViagem(i.viagem)}`;
  }

  protected linkDoSinal(i: ItemDaFadiga): unknown[] {
    return i.tipo === 'descanso' ? ['/fadiga/descanso', i.motoristaId, i.dia] : ['/fadiga', i.id];
  }

  protected mudar(situacao: Exclude<SituacaoDoEvento, 'novo'>): void {
    const e = this.evento();
    if (!e || this.salvando()) {
      return;
    }
    this.salvando.set(true);
    this.erroDoTexto.set(null);
    this.servico.mudarSituacao(e.id, situacao, this.texto(), e.versao).subscribe({
      next: (novo) => {
        this.salvando.set(false);
        this.evento.set(novo);
        this.texto.set('');
        this.semana.update((itens) =>
          itens.map((i) => (i.id === novo.id ? { ...i, situacao: novo.situacao } : i)),
        );
        this.avisos.mostrar({ texto: `Evento marcado como ${SITUACOES[situacao].toLowerCase()}.` });
      },
      error: (erro: HttpErrorResponse) => {
        this.salvando.set(false);
        const doCampo = erro.error?.erros?.texto as string | undefined;
        if (erro.status === 422 && doCampo) {
          this.erroDoTexto.set(doCampo);
        } else if (erro.status === 409) {
          this.avisos.mostrar({
            texto: 'Este evento foi alterado por outra pessoa. Atualizamos a tela.',
          });
          this.carregar(e.id);
        } else {
          this.avisos.mostrar({ texto: 'Não foi possível salvar agora. Tente de novo.' });
        }
      },
    });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
