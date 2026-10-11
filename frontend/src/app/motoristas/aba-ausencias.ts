import { Dialog } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import {
  Ausencia,
  AusenciasService,
  alteravel,
  notaDoCancelamento,
  periodoDaAusencia,
  situacaoDaAusencia,
} from './ausencia';
import { DadosDoCancelamento, ModalCancelarAusencia } from './modal-cancelar-ausencia';
import { textoDaData } from './motorista';
import { DadosDoPainelDaAusencia, PainelDaAusencia } from './painel-da-ausencia';

/** Quantas anteriores aparecem por vez (RN-13). */
const POR_VEZ = 10;

/**
 * Aba Ausências da ficha do motorista (demanda 034, RN-13): "Em curso e marcadas" e, recolhidas, as
 * "Anteriores" (encerradas e canceladas), 10 por vez. Quem pode (RN-15) registra, edita e cancela; o
 * administrativo só consulta. Carrega sozinha: o erro fica na aba, sem derrubar o resto da ficha (CA-11).
 */
@Component({
  selector: 'mv-aba-ausencias',
  imports: [NgTemplateOutlet],
  templateUrl: './aba-ausencias.html',
  styleUrl: './aba-ausencias.scss',
})
export class AbaAusencias implements OnInit {
  readonly motorista = input.required<{ id: string; nome: string; ativo: boolean }>();
  readonly podeAlterar = input.required<boolean>();
  /** Depois de registrar, editar ou cancelar: a ficha recarrega o chip e o histórico. */
  readonly alterado = output<void>();

  private readonly servico = inject(AusenciasService);
  private readonly dialogo = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly avisos = inject(AvisosService);
  private readonly relogio = inject(Relogio);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly ausencias = signal<Ausencia[]>([]);
  protected readonly abertas = signal(false);
  protected readonly quantasAnteriores = signal(POR_VEZ);

  protected readonly atuais = computed(() => this.ausencias().filter(alteravel));
  protected readonly anteriores = computed(() => this.ausencias().filter((a) => !alteravel(a)));
  protected readonly anterioresVisiveis = computed(() =>
    this.anteriores().slice(0, this.quantasAnteriores()),
  );

  protected readonly periodo = periodoDaAusencia;
  protected readonly situacao = situacaoDaAusencia;
  protected readonly nota = notaDoCancelamento;
  protected readonly alteravel = alteravel;
  protected readonly textoDaData = textoDaData;

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    if (this.ausencias().length === 0) {
      this.estado.set('carregando');
    }
    this.servico.listar(this.motorista().id).subscribe({
      next: (lista) => {
        this.ausencias.set(lista);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected verMaisAnteriores(): void {
    this.quantasAnteriores.set(this.quantasAnteriores() + POR_VEZ);
  }

  protected async registrar(): Promise<void> {
    const r = await this.abrirPainel(undefined);
    if (r) {
      this.avisos.mostrar({ texto: `Ausência de ${this.motorista().nome} registrada (${r.rotulo.toLowerCase()}).` });
      this.depois();
    }
  }

  protected async editar(a: Ausencia): Promise<void> {
    const r = await this.abrirPainel(a);
    if (r) {
      this.avisos.mostrar({ texto: `Ausência de ${this.motorista().nome} salva.` });
      this.depois();
    }
  }

  protected async cancelar(a: Ausencia): Promise<void> {
    const m = this.motorista();
    const ref = this.dialogo.open<Ausencia, DadosDoCancelamento>(ModalCancelarAusencia, {
      data: { motorista: { id: m.id, nome: m.nome }, ausencia: a },
      ariaLabelledBy: 'mv-titulo-cancelar-ausencia',
      backdropClass: 'mv-veu-modal-claro',
    });
    if (await firstValueFrom(ref.closed)) {
      this.avisos.mostrar({ texto: `Ausência de ${m.nome} cancelada.` });
      this.depois();
    }
  }

  private depois(): void {
    this.carregar();
    this.alterado.emit();
  }

  private abrirPainel(ausencia: Ausencia | undefined): Promise<Ausencia | undefined> {
    const m = this.motorista();
    const ref = this.dialogo.open<Ausencia, DadosDoPainelDaAusencia>(PainelDaAusencia, {
      data: {
        motorista: { id: m.id, nome: m.nome },
        ausencia,
        hoje: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
          this.relogio.agora(),
        ),
      },
      ariaLabelledBy: 'mv-titulo-ausencia',
      positionStrategy: this.overlay.position().global().top('0').right('0'),
      width: 'min(620px, 100vw)',
      height: '100vh',
      backdropClass: 'mv-veu-painel',
    });
    return firstValueFrom(ref.closed);
  }
}
