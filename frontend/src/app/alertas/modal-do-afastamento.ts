import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  AfastamentoFeito,
  AfastarService,
  ESCALA_MUDOU,
  PreviaDoAfastamento,
  descricaoDaViagem,
  notaDasMensagens,
} from './afastar-api';

/** O motorista da linha de Alertas: o id e o nome, para o título enquanto a prévia carrega. */
export interface DadosDoAfastamento {
  motorista: string;
  nome: string;
}

export const NAO_CALCULOU =
  'Não foi possível calcular as trocas. Verifique sua conexão e tente de novo.';
export const NAO_AFASTOU = 'Não foi possível afastar agora. Verifique sua conexão e tente de novo.';

/**
 * Modal "Afastar Rogério Campos" (demanda 044, RN-4 a RN-8; design Afastar-alertas): o documento vencido, a faixa
 * de quem está dirigindo agora, as viagens de hoje com o substituto sugerido, a prévia da mensagem ao afastado e a
 * confirmação. Nada é gravado antes do botão principal; se a escala mudou, a prévia é recalculada e o modal avisa.
 * Fecha com "×", "Cancelar" e Esc, e o foco volta ao "Afastar" da linha (o diálogo devolve o foco).
 */
@Component({
  selector: 'mv-modal-do-afastamento',
  imports: [RouterLink],
  templateUrl: './modal-do-afastamento.html',
  styleUrl: './modal-do-afastamento.scss',
})
export class ModalDoAfastamento implements OnInit {
  protected readonly dados = inject<DadosDoAfastamento>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<AfastamentoFeito>>(DialogRef);
  private readonly servico = inject(AfastarService);

  protected readonly descricaoDaViagem = descricaoDaViagem;
  protected readonly NAO_CALCULOU = NAO_CALCULOU;

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly previa = signal<PreviaDoAfastamento | null>(null);
  protected readonly gravando = signal(false);
  /** "A escala mudou enquanto você decidia. As trocas foram atualizadas." (RN-8). */
  protected readonly mudou = signal<string | null>(null);
  /** A falha ao confirmar (rede ou recusa): o modal continua aberto. */
  protected readonly falha = signal<string | null>(null);

  protected readonly nome = computed(() => this.previa()?.motorista ?? this.dados.nome);
  protected readonly nota = computed(() => {
    const p = this.previa();
    return p ? notaDasMensagens(p) : '';
  });
  protected readonly podeConfirmar = computed(
    () => this.estado() === 'pronto' && !!this.previa()?.podeConfirmar && !this.gravando(),
  );

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.previa(this.dados.motorista).subscribe({
      next: (p) => {
        this.previa.set(p);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected fechar(): void {
    this.dialogo.close();
  }

  /** RN-8: uma confirmação só, mesmo com dois cliques; tudo ou nada no servidor. */
  protected confirmar(): void {
    const p = this.previa();
    if (!p || !this.podeConfirmar()) {
      return;
    }
    this.gravando.set(true);
    this.falha.set(null);
    this.mudou.set(null);
    this.servico.confirmar(p).subscribe({
      next: (feito) => this.dialogo.close(feito),
      error: (e: HttpErrorResponse) => {
        this.gravando.set(false);
        const titulo = (e.error as { title?: string } | null)?.title;
        if (e.status === 409) {
          // A escala mudou: as viagens e os substitutos são recalculados.
          this.mudou.set(ESCALA_MUDOU);
          this.carregar();
        } else if ([403, 404, 422].includes(e.status) && titulo) {
          this.falha.set(titulo);
        } else {
          this.falha.set(NAO_AFASTOU);
        }
      },
    });
  }
}
