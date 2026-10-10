import { Component, OnInit, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';

import {
  ManutencaoDoOnibus,
  ManutencaoService,
  OrdemDeServico,
  ROTULO_DA_SITUACAO,
  ROTULO_DO_STATUS,
  ROTULO_DO_TIPO_DA_OS,
  quando,
  textoDoFaltam,
  textoDoIntervalo,
  textoDoParado,
  textoDoProximo,
  textoDoUltimo,
} from './manutencao';

/**
 * Aba Manutenção da ficha do ônibus (024, `?aba=manutencao`): as OS do ônibus, da mais recente para
 * a mais antiga, cada uma abrindo o detalhe, e o plano preventivo dele com as barras. Só leitura.
 */
@Component({
  selector: 'mv-aba-manutencao',
  templateUrl: './aba-manutencao.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './manutencao.scss'],
})
export class AbaManutencao implements OnInit {
  readonly onibus = input.required<string>();

  private readonly servico = inject(ManutencaoService);
  private readonly router = inject(Router);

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

  ngOnInit(): void {
    this.carregar();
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
