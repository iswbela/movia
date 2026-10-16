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
import { ActivatedRoute, Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import {
  EventoDaFadiga,
  FadigaService,
  GRAFICO,
  GRAVIDADES,
  SITUACOES,
  SituacaoDoEvento,
  duracaoDoTrecho,
  enderecoDoVideo,
  escalaDoGrafico,
  faixaDoEvento,
  fonteDoTipo,
  podeTratarFadiga,
  podeVerFadiga,
  pontosDoGrafico,
  posicaoEm,
  rotuloDoTipo,
  textoDaVelocidade,
  textoDaViagem,
  textoDoQuando,
  textoDoTempo,
  velocidadeEm,
  xDoGrafico,
  yDoGrafico,
} from './fadiga-api';
import { IconeDoEvento } from './icone-do-evento';
import { FABRICA_DO_MAPA_DO_TRECHO, MapaDoTrecho } from './mapa-do-trecho';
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

/**
 * O detalhe de um evento da Fadiga (demanda 045, RN-7 a RN-9): o que houve, a evidência conforme o tipo e uma
 * linha do tempo só, que move os vídeos, o ônibus no mapa e a agulha do gráfico de velocidade. Abre 3 segundos
 * antes do evento. Na lateral, a situação com a tratativa (RN-3) e o histórico.
 */
@Component({
  selector: 'mv-detalhe-do-evento',
  imports: [SemPermissao, IconeDoEvento],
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
  protected readonly textoDaViagem = textoDaViagem;
  protected readonly textoDaVelocidade = textoDaVelocidade;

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
  protected readonly quando = computed(() => {
    const e = this.evento();
    return e ? textoDoQuando(e.quando, this.relogio.agora()) : '';
  });
  protected readonly textoDoTempo = computed(() => textoDoTempo(this.t(), this.duracao()));

  // Gráfico de velocidade.
  protected readonly maximo = computed(() => escalaDoGrafico(this.evento()?.serie ?? []));
  protected readonly polilinha = computed(() => pontosDoGrafico(this.evento()?.serie ?? []));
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
  protected readonly agulha = computed(() => {
    const e = this.evento();
    const v = velocidadeEm(e?.serie ?? [], this.t());
    return { x: xDoGrafico(this.t(), this.duracao()), y: yDoGrafico(v, this.maximo()) };
  });
  protected readonly rotuloDaFaixa = computed(() => {
    const e = this.evento();
    if (!e) {
      return '';
    }
    const segundos = ((e.duracaoMs ?? 0) / 1000).toFixed(1).replace('.', ',');
    switch (e.tipo) {
      case 'freada':
        return `Freada: ${textoDaVelocidade(e)}`;
      case 'cochilo':
        return `Olhos fechados ${segundos} s`;
      case 'celular':
        return `Celular na mão ${segundos} s`;
      default:
        return 'Bocejos';
    }
  });
  protected readonly faixaNaTrilha = computed(() => {
    const [a, b] = this.faixa();
    const d = this.duracao();
    return { esquerda: (a / d) * 100, largura: Math.max(0.5, ((b - a) / d) * 100) };
  });

  constructor() {
    const destruir = inject(DestroyRef);
    this.rota.paramMap.subscribe((p) => {
      const id = p.get('id');
      if (id && this.permitido()) {
        this.carregar(id);
      }
    });
    effect(() => this.desenhar());
    effect(() => {
      const alvo = this.alvoDoMapa();
      const e = this.evento();
      this.mapa?.destruir();
      this.mapa = null;
      if (alvo && e && this.temMapa()) {
        const trajeto = e.serie
          .filter((p) => p.lat != null && p.lon != null)
          .map((p) => [p.lat as number, p.lon as number] as [number, number]);
        const ponto =
          posicaoEm(e.serie, e.noTrecho) ??
          (e.latitude != null && e.longitude != null
            ? ([e.latitude, e.longitude] as [number, number])
            : null);
        this.mapa = this.fabricaDoMapa(alvo.nativeElement, trajeto, ponto, rotuloDoTipo(e.tipo));
        // O instante não recria o mapa: só move o ônibus (desenhar()).
        this.mapa.mover(posicaoEm(e.serie, untracked(this.t)));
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
    this.mapa?.mover(posicaoEm(e.serie, t));
    for (const video of [this.videoFrontal(), this.videoCabine()]) {
      const v = video?.nativeElement;
      if (v && Math.abs(v.currentTime - t) > 0.3) {
        v.currentTime = t;
      }
    }
  }

  private quadroEm(e: EventoDaFadiga, t: number): QuadroDoExemplo {
    const [inicio, fim] = this.faixa();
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

  protected enderecoDoVideo(video: string): string {
    return enderecoDoVideo(this.evento()?.id ?? '', video);
  }

  protected quandoNoHistorico(iso: string): string {
    return DIA_E_HORA.format(new Date(iso)).replace(',', '');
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

  protected voltar(): void {
    void this.router.navigate(['/fadiga']);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
