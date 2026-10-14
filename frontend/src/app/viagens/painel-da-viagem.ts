import { A11yModule } from '@angular/cdk/a11y';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  OnInit,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { diaEmSaoPaulo } from '../compartilhado/lista/periodo';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import {
  OcorrenciasService,
  ResumoDaOcorrencia,
  rotuloDoTipo,
  seloDoStatus,
} from '../ocorrencias/ocorrencia';
import { AcoesDasViagens } from './acoes-da-viagem';
import {
  cartoesDaViagem,
  etapasDaViagem,
  fatosDaViagem,
  linhaDoCabecalho,
  pilulaDoAtraso,
  problemasDaViagem,
  rotuloDoDia,
  situacaoDoPainel,
} from './painel-no-design';
import {
  EntradaDoHistoricoDaViagem,
  SEM_ACOES,
  Viagem,
  ViagensService,
  acoesDaViagem,
  edicaoDaViagem,
  fraseDaEntrada,
  linhasDaEntradaDaViagem,
  quemEQuandoNaViagem,
} from './viagem';

const HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/**
 * Detalhe da viagem no painel lateral (018a), na rota `/viagens/:id`, sobre a lista, no design 1b (032b): o
 * cabeçalho com o dia, o nº, o status, o atraso e "nova"; a linha do tempo; os cartões de ônibus e
 * motorista; os fatos; os problemas ligados à viagem (atraso, não realizada e as ocorrências da 023); o
 * histórico (018b), que carrega à parte; e as ações no rodapé, para quem pode. Fecha pelo "×", pelo Esc e
 * pelo clique fora, mantendo os filtros da lista.
 */
@Component({
  selector: 'mv-painel-da-viagem',
  imports: [RouterLink, A11yModule],
  templateUrl: './painel-da-viagem.html',
  styleUrl: './painel-da-viagem.scss',
  host: { '(document:keydown.escape)': 'fechar()' },
})
export class PainelDaViagem implements OnInit {
  private readonly servico = inject(ViagensService);
  private readonly ocorrenciasService = inject(OcorrenciasService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly acoes = inject(AcoesDasViagens);
  private readonly sessaoService = inject(SessaoService);
  private readonly relogio = inject(Relogio);
  private ultimaMudanca = this.acoes.mudou();

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'nao-encontrada'>(
    'carregando',
  );
  protected readonly viagem = signal<Viagem | null>(null);
  /** As ocorrências da viagem (023); nulo enquanto carrega. */
  protected readonly ocorrencias = signal<ResumoDaOcorrencia[] | null>(null);
  protected readonly erroNasOcorrencias = signal(false);
  /** O histórico (018b, RN-12); nulo enquanto carrega. */
  protected readonly historico = signal<EntradaDoHistoricoDaViagem[] | null>(null);
  protected readonly erroNoHistorico = signal(false);

  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly seloDoStatus = seloDoStatus;
  protected readonly quemEQuando = quemEQuandoNaViagem;
  protected readonly fraseDaEntrada = fraseDaEntrada;
  protected readonly linhasDaEntrada = linhasDaEntradaDaViagem;

  private readonly hoje = computed(() => diaEmSaoPaulo(this.relogio.agora()));

  /** O que o painel mostra, já nas contas do design (RN-2 a RN-6). */
  protected readonly tela = computed(() => {
    const v = this.viagem();
    if (!v) {
      return null;
    }
    return {
      dia: rotuloDoDia(v.resumo.data),
      situacao: situacaoDoPainel(v),
      atraso: pilulaDoAtraso(v),
      linha: linhaDoCabecalho(v),
      etapas: etapasDaViagem(v, this.hoje(), HORA.format(this.relogio.agora())),
      cartoes: cartoesDaViagem(v),
      fatos: fatosDaViagem(v),
      problemas: problemasDaViagem(v),
    };
  });

  /** As ações do rodapé; a excluída não tem nenhuma (018b, RN-10 e RN-13). */
  protected readonly acoesDaViagem = computed(() => {
    const v = this.viagem();
    if (!v || v.exclusao) {
      return SEM_ACOES;
    }
    return acoesDaViagem(v.resumo, this.hoje(), this.sessaoService.sessao()?.perfil?.codigo);
  });
  /** "Editar" abre a edição na marcada e a correção na concluída (RN-8). */
  protected readonly edicao = computed(() => {
    const v = this.viagem();
    if (!v || v.exclusao) {
      return null;
    }
    return edicaoDaViagem(v.resumo, this.hoje(), this.sessaoService.sessao()?.perfil?.codigo);
  });
  /** Sem nenhuma ação, o rodapé não aparece (RN-8). */
  protected readonly comRodape = computed(() => {
    const a = this.acoesDaViagem();
    return !!this.edicao() || a.cancelar || a.naoRealizada || a.excluir !== null;
  });

  private id = '';

  constructor() {
    // 018b: depois de uma ação, o painel recarrega a viagem e o histórico, sem o esqueleto.
    effect(() => {
      const n = this.acoes.mudou();
      if (n !== this.ultimaMudanca) {
        this.ultimaMudanca = n;
        untracked(() => {
          this.carregar(true);
          this.carregarHistorico();
        });
      }
    });
  }

  ngOnInit(): void {
    this.rota.paramMap.pipe(takeUntilDestroyed(this.destroy)).subscribe((p) => {
      this.id = p.get('id') ?? '';
      this.carregar();
      this.carregarOcorrencias();
      this.carregarHistorico();
    });
  }

  protected editar(v: Viagem): void {
    void (this.edicao() === 'corrigir' ? this.acoes.corrigir(v) : this.acoes.editar(v));
  }

  protected cancelar(v: Viagem): void {
    void this.acoes.cancelar(v.resumo);
  }

  protected naoRealizada(v: Viagem): void {
    void this.acoes.naoRealizada(v.resumo);
  }

  protected excluir(v: Viagem): void {
    const qual = this.acoesDaViagem();
    void this.acoes.excluir(v.resumo, qual).then((excluida) => {
      // A marcada sai da lista e da escala (RN-17): o painel fecha. A que já aconteceu fica, com a etapa.
      if (excluida && qual.excluir === 'marcada') {
        this.fechar();
      }
    });
  }

  protected carregarHistorico(): void {
    this.historico.set(null);
    this.erroNoHistorico.set(false);
    this.servico.historico(this.id).subscribe({
      next: (lista) => this.historico.set(lista),
      error: () => this.erroNoHistorico.set(true),
    });
  }

  protected carregar(silencioso = false): void {
    if (!silencioso) {
      this.estado.set('carregando');
    }
    this.servico.buscar(this.id).subscribe({
      next: (v) => {
        this.viagem.set(v);
        this.estado.set('pronto');
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 || e.status === 400 ? 'nao-encontrada' : 'erro'),
    });
  }

  protected carregarOcorrencias(): void {
    this.ocorrencias.set(null);
    this.erroNasOcorrencias.set(false);
    this.ocorrenciasService.daViagem(this.id).subscribe({
      next: (lista) => this.ocorrencias.set(lista),
      error: () => this.erroNasOcorrencias.set(true),
    });
  }

  protected fechar(): void {
    void this.router.navigate(['/viagens'], { queryParamsHandling: 'preserve' });
  }
}
