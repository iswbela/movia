import {
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';
import { AcoesDaOs } from './acoes-da-os';

import {
  ManutencaoDoOnibus,
  ItemDoPlano,
  ManutencaoService,
  OrdemDeServico,
  ROTULO_DA_SITUACAO,
  ROTULO_DO_STATUS,
  ROTULO_DO_TIPO_DA_OS,
  podeGerarOs,
  podeMexerNaOs,
  quando,
  textoDoFaltam,
  textoDoIntervalo,
  textoDoParado,
  textoDoProximo,
  textoDoUltimo,
} from './manutencao';

/**
 * Aba Manutenção da ficha do ônibus (024, `?aba=manutencao`): as OS do ônibus, da mais recente para
 * a mais antiga, cada uma abrindo o detalhe, e o plano preventivo dele com as barras. Quem mexe na OS
 * (024c RN-11) tem "Nova OS", com o ônibus já escolhido, e "Gerar OS" nas linhas vencidas ou
 * próximas do plano; a aba recarrega quando uma OS do ônibus muda ou é aberta.
 */
@Component({
  selector: 'mv-aba-manutencao',
  imports: [RouterLink],
  templateUrl: './aba-manutencao.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './manutencao.scss'],
})
export class AbaManutencao implements OnInit {
  readonly onibus = input.required<string>();
  /** Prefixo, para o ônibus já escolhido no painel "Nova OS". */
  readonly prefixo = input('');
  /** Uma OS do ônibus mudou ou foi aberta: a ficha atualiza o "Na oficina" (024 RN-3). */
  readonly mudou = output<void>();

  private readonly servico = inject(ManutencaoService);
  private readonly router = inject(Router);
  private readonly acoes = inject(AcoesDaOs);
  private readonly sessaoService = inject(SessaoService);

  protected readonly podeMexer = computed(() =>
    podeMexerNaOs(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly podeGerarOs = podeGerarOs;

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly dados = signal<ManutencaoDoOnibus | null>(null);
  protected readonly rotuloDoStatus = ROTULO_DO_STATUS;
  protected readonly rotuloDoTipo = ROTULO_DO_TIPO_DA_OS;
  protected readonly rotuloDaSituacao = ROTULO_DA_SITUACAO;
  protected readonly quando = quando;
  protected readonly textoDoParado = textoDoParado;
  protected readonly textoDoFaltam = textoDoFaltam;
  protected readonly textoDoIntervalo = textoDoIntervalo;
  protected readonly textoDoUltimo = textoDoUltimo;
  protected readonly textoDoProximo = textoDoProximo;

  constructor() {
    // Só as mudanças depois de a aba abrir, e só as do ônibus dela.
    let anterior = this.acoes.mudou();
    effect(() => {
      const mudou = this.acoes.mudou();
      if (mudou && mudou !== anterior) {
        anterior = mudou;
        if (mudou.veiculoId === untracked(() => this.onibus())) {
          untracked(() => {
            this.recarregar();
            this.mudou.emit();
          });
        }
      }
    });
  }

  ngOnInit(): void {
    this.carregar();
  }

  /** "Nova OS" com o ônibus da ficha já escolhido (024c RN-1, CA-4). */
  protected novaOs(): void {
    void this.acoes.abrirNova({ onibus: { id: this.onibus(), prefixo: this.prefixo() } });
  }

  /** "Gerar OS" na linha do plano (024c RN-4). */
  protected gerarOs(item: ItemDoPlano): void {
    void this.acoes.abrirNova({ item });
  }

  /** Sem o esqueleto: a aba continua na tela enquanto recarrega. */
  private recarregar(): void {
    this.servico.doOnibus(this.onibus()).subscribe({
      next: (d) => this.dados.set(d),
      error: () => this.estado.set('erro'),
    });
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.doOnibus(this.onibus()).subscribe({
      next: (d) => {
        this.dados.set(d);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  /** Concluída mostra a conclusão; as outras, a previsão. */
  protected rotuloDaData(os: OrdemDeServico): string {
    return os.status === 'concluida'
      ? `Concluída em ${quando(os.conclusao)}`
      : `Previsão ${quando(os.previsao)}`;
  }

  /** Abre o painel da OS sobre a ficha; ao fechar, volta para a aba Manutenção da ficha. */
  protected abrir(os: OrdemDeServico): void {
    void this.router.navigate(['/cadastros/onibus', this.onibus(), 'os', os.id], {
      queryParams: { aba: 'manutencao' },
    });
  }
}
