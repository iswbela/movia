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
  seloDaGravidade,
  seloDoStatus,
  textoDoQuando,
} from '../ocorrencias/ocorrencia';
import { AcoesDasViagens } from './acoes-da-viagem';
import {
  EntradaDoHistoricoDaViagem,
  SEM_ACOES,
  Viagem,
  ViagensService,
  acoesDaViagem,
  edicaoDaViagem,
  faixaDeExcluida,
  fraseDaEntrada,
  linhasDaEntradaDaViagem,
  pontosComHorario,
  quemEQuandoNaViagem,
  statusNaTela,
  textoDaData,
  textoDoKm,
  textoDosPassageiros,
} from './viagem';

/** O que ainda não existe no detalhe, sem número (plano acelerado: nada de dado inventado). */
const EM_BREVE = ['Lista de passageiros', 'Checklist'];

/**
 * Detalhe da viagem no painel lateral (018a), na rota `/viagens/:id`, sobre a lista: cabeçalho com
 * nº, data, status, atraso e "Extra"; contrato, linha, turno e sentido; horários; ônibus e
 * motorista; trechos; passageiros; km; observação e motivo; pontos da linha com o horário previsto;
 * as ocorrências da viagem (023), com hora e gravidade; e o que vem depois como "Em breve". Fecha com "Fechar", Esc ou clique fora, mantendo os filtros da lista.
 * Com a 018b: as ações no cabeçalho (as mesmas do "⋯"), a faixa da viagem excluída, sem ações, e o
 * "Histórico de alterações", que carrega à parte e não derruba o painel se falhar.
 */
@Component({
  selector: 'mv-painel-da-viagem',
  imports: [RouterLink, A11yModule],
  templateUrl: './painel-da-viagem.html',
  styleUrls: ['./painel-da-viagem.scss', '../ocorrencias/ocorrencias.scss'],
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
  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly seloDoStatus = seloDoStatus;
  protected readonly seloDaGravidade = seloDaGravidade;
  protected readonly textoDoQuando = textoDoQuando;
  protected readonly pontosComHorario = pontosComHorario;
  protected readonly emBreve = EM_BREVE;
  /** O histórico (RN-12); nulo enquanto carrega. */
  protected readonly historico = signal<EntradaDoHistoricoDaViagem[] | null>(null);
  protected readonly erroNoHistorico = signal(false);
  protected readonly quemEQuando = quemEQuandoNaViagem;
  protected readonly fraseDaEntrada = fraseDaEntrada;
  protected readonly linhasDaEntrada = linhasDaEntradaDaViagem;
  protected readonly faixaDeExcluida = faixaDeExcluida;
  /** As ações do cabeçalho; a excluída não tem nenhuma (RN-10 e RN-13). */
  protected readonly acoesDaViagem = computed(() => {
    const v = this.viagem();
    if (!v || v.exclusao) {
      return SEM_ACOES;
    }
    return acoesDaViagem(
      v.resumo,
      diaEmSaoPaulo(this.relogio.agora()),
      this.sessaoService.sessao()?.perfil?.codigo,
    );
  });
  /** "Editar" na marcada ou "Corrigir" na concluída, primeira ação do painel (018d, RN-17). */
  protected readonly edicao = computed(() => {
    const v = this.viagem();
    if (!v || v.exclusao) {
      return null;
    }
    return edicaoDaViagem(
      v.resumo,
      diaEmSaoPaulo(this.relogio.agora()),
      this.sessaoService.sessao()?.perfil?.codigo,
    );
  });
  protected readonly statusNaTela = statusNaTela;
  protected readonly textoDaData = textoDaData;
  protected readonly textoDoKm = textoDoKm;
  protected readonly textoDosPassageiros = textoDosPassageiros;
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
    void (this.edicao() === 'corrigir'
      ? this.acoes.corrigir(v.resumo)
      : this.acoes.editar(v.resumo));
  }

  protected cancelar(v: Viagem): void {
    void this.acoes.cancelar(v.resumo);
  }

  protected naoRealizada(v: Viagem): void {
    void this.acoes.naoRealizada(v.resumo);
  }

  protected excluir(v: Viagem): void {
    void this.acoes.excluir(v.resumo, this.acoesDaViagem());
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
