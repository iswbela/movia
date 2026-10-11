import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';

import {
  Ausencia,
  AusenciasService,
  PedidoDeAusencia,
  TIPOS_DE_AUSENCIA,
  TipoDeAusencia,
} from './ausencia';
import { dataDigitada, textoDaData } from './motorista';

export interface DadosDoPainelDaAusencia {
  motorista: { id: string; nome: string };
  /** A ausência em edição; ausente no "Registrar ausência". */
  ausencia?: Ausencia;
  /** aaaa-mm-dd, hoje em São Paulo. */
  hoje: string;
}

type Campo = 'tipo' | 'inicio' | 'fim' | 'observacao';

const DIA = 24 * 60 * 60 * 1000;

/** Dias entre duas datas aaaa-mm-dd, contando as duas pontas. */
function diasDoPeriodo(inicio: string, fim: string): number {
  return Math.round((Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / DIA) + 1;
}

function menosDias(data: string, dias: number): string {
  return new Date(Date.parse(`${data}T00:00:00Z`) - dias * DIA).toISOString().slice(0, 10);
}

/**
 * Painel lateral "Registrar ausência" / "Editar ausência" (034, RN-13): o tipo em três botões, início,
 * fim e "Motivo ou observação" com a dica de LGPD (RN-2). Na ausência em curso só o fim e o motivo mudam
 * (RN-6). Antes de gravar, mostra as viagens programadas do motorista no período (RN-12); o botão continua
 * "Salvar" e nada é trocado na escala. Valida na tela com as mesmas mensagens do servidor, que valida de
 * novo; se salvar falha, o painel continua aberto com a mensagem.
 */
@Component({
  selector: 'mv-painel-da-ausencia',
  templateUrl: './painel-da-ausencia.html',
  styleUrls: ['../frota/painel-do-onibus.scss', './painel-da-ausencia.scss'],
})
export class PainelDaAusencia {
  private readonly dados = inject<DadosDoPainelDaAusencia>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<Ausencia>>(DialogRef);
  private readonly servico = inject(AusenciasService);

  protected readonly tipos = TIPOS_DE_AUSENCIA;
  protected readonly edicao = this.dados.ausencia;
  protected readonly motorista = this.dados.motorista;
  protected readonly titulo = this.edicao ? 'Editar ausência' : 'Registrar ausência';
  /** Em curso: o tipo e o início ficam como estão (RN-6). */
  protected readonly emCurso = this.edicao?.situacao === 'EM_CURSO';

  protected readonly tipo = signal<TipoDeAusencia | null>(this.edicao?.tipo ?? null);
  protected readonly inicio = signal(this.edicao ? textoDaData(this.edicao.inicio) : '');
  protected readonly fim = signal(this.edicao ? textoDaData(this.edicao.fim) : '');
  protected readonly observacao = signal(this.edicao?.observacao ?? '');

  protected readonly tentouSalvar = signal(false);
  private readonly tocados = signal<ReadonlySet<Campo>>(new Set());
  protected readonly salvando = signal(false);
  protected readonly errosDoServidor = signal<Partial<Record<Campo, string>>>({});
  protected readonly falha = signal<string | null>(null);
  /** O aviso da RN-12, ou null. */
  protected readonly aviso = signal<string | null>(null);
  private consultaDoAviso = '';

  private readonly erros = computed<Partial<Record<Campo, string>>>(() => {
    const erros: Partial<Record<Campo, string>> = {};
    const hoje = this.dados.hoje;
    if (!this.tipo()) {
      erros.tipo = 'Escolha o tipo.';
    }
    const inicioTexto = this.inicio().trim();
    const fimTexto = this.fim().trim();
    const inicio = dataDigitada(inicioTexto);
    const fim = dataDigitada(fimTexto);
    if (!inicioTexto) {
      erros.inicio = 'Informe o início.';
    } else if (!inicio) {
      erros.inicio = 'Informe uma data válida (dd/mm/aaaa).';
    } else if (
      !(this.emCurso && inicio === this.edicao?.inicio) &&
      inicio < menosDias(hoje, 30)
    ) {
      erros.inicio = 'O início pode ser no máximo 30 dias antes de hoje.';
    }
    if (!fimTexto) {
      erros.fim = 'Informe o fim.';
    } else if (!fim) {
      erros.fim = 'Informe uma data válida (dd/mm/aaaa).';
    } else if (inicio && fim < inicio) {
      erros.fim = 'O fim não pode ser antes do início.';
    } else if (inicio && diasDoPeriodo(inicio, fim) > 366) {
      erros.fim = 'O período pode ter no máximo 366 dias.';
    } else if (this.emCurso && fim < hoje) {
      erros.fim = 'O fim não pode ser antes de hoje.';
    }
    const observacao = this.observacao().trim();
    if (observacao.length > 200) {
      erros.observacao = 'Use até 200 caracteres.';
    } else if (this.tipo() === 'afastamento' && observacao.length < 3) {
      erros.observacao = 'Informe o motivo do afastamento.';
    }
    return erros;
  });

  protected readonly temErro = computed(() => Object.keys(this.erros()).length > 0);

  protected erroDe(campo: Campo): string | null {
    const servidor = this.errosDoServidor()[campo];
    if (servidor) {
      return servidor;
    }
    return this.tentouSalvar() || this.tocados().has(campo) ? (this.erros()[campo] ?? null) : null;
  }

  protected escolherTipo(tipo: TipoDeAusencia): void {
    if (this.emCurso) {
      return;
    }
    this.tipo.set(tipo);
    this.digitou('tipo');
  }

  protected digitou(campo: Campo, valor?: string): void {
    if (valor !== undefined) {
      const alvo = { inicio: this.inicio, fim: this.fim, observacao: this.observacao }[
        campo as 'inicio' | 'fim' | 'observacao'
      ];
      alvo.set(valor);
    }
    if (this.errosDoServidor()[campo]) {
      const resto = { ...this.errosDoServidor() };
      delete resto[campo];
      this.errosDoServidor.set(resto);
    }
    this.falha.set(null);
  }

  /** Ao sair do campo: a folga de um dia já leva o fim igual ao início (RN-2) e o aviso é conferido. */
  protected saiu(campo: Campo): void {
    this.tocados.set(new Set([...this.tocados(), campo]));
    if (campo === 'inicio' && !this.fim().trim() && dataDigitada(this.inicio().trim())) {
      this.fim.set(this.inicio().trim());
    }
    if (campo === 'inicio' || campo === 'fim') {
      this.conferirAviso();
    }
  }

  /** RN-12: só na ausência nova ou quando o período muda. */
  private conferirAviso(): void {
    const inicio = dataDigitada(this.inicio().trim());
    const fim = dataDigitada(this.fim().trim());
    if (!inicio || !fim || fim < inicio || diasDoPeriodo(inicio, fim) > 366) {
      this.aviso.set(null);
      this.consultaDoAviso = '';
      return;
    }
    if (this.edicao && inicio === this.edicao.inicio && fim === this.edicao.fim) {
      this.aviso.set(null);
      this.consultaDoAviso = '';
      return;
    }
    const consulta = `${inicio}|${fim}`;
    if (consulta === this.consultaDoAviso) {
      return;
    }
    this.consultaDoAviso = consulta;
    this.servico.aviso(this.motorista.id, inicio, fim).subscribe({
      next: (a) => {
        if (this.consultaDoAviso === consulta) {
          this.aviso.set(a.texto);
        }
      },
      // Sem o aviso, o painel continua: a escala mostra o conflito depois de salvar (RN-10).
      error: () => this.aviso.set(null),
    });
  }

  protected cancelar(): void {
    this.dialogo.close();
  }

  protected salvar(): void {
    if (this.salvando()) {
      return;
    }
    this.tentouSalvar.set(true);
    if (this.temErro()) {
      return;
    }
    const observacao = this.observacao().trim();
    const pedido: PedidoDeAusencia = {
      tipo: this.tipo()!,
      inicio: dataDigitada(this.inicio().trim()),
      fim: dataDigitada(this.fim().trim()),
      observacao: observacao || null,
    };
    this.salvando.set(true);
    this.falha.set(null);
    const pedidoAoServidor = this.edicao
      ? this.servico.editar(this.motorista.id, this.edicao, pedido)
      : this.servico.registrar(this.motorista.id, pedido);
    pedidoAoServidor.subscribe({
      next: (a) => this.dialogo.close(a),
      error: (e: HttpErrorResponse) => this.recusado(e),
    });
  }

  private recusado(erro: HttpErrorResponse): void {
    this.salvando.set(false);
    const corpo = erro.error as { title?: string; erros?: Partial<Record<Campo, string>> } | null;
    if (erro.status === 422 && corpo?.erros && Object.keys(corpo.erros).length > 0) {
      this.errosDoServidor.set(corpo.erros);
      return;
    }
    if ([403, 404, 409, 422].includes(erro.status) && corpo?.title) {
      this.falha.set(corpo.title);
      return;
    }
    this.falha.set('Não foi possível salvar agora. Verifique sua conexão e tente de novo.');
  }
}
