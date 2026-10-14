import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';

import {
  DocumentoRegistrado,
  DocumentosService,
  DonoDosDocumentos,
  LinhaDeDocumento,
  dataBr,
} from './documento';

export interface DadosDoModal {
  dono: DonoDosDocumentos;
  linha: LinhaDeDocumento;
  /** Hoje no fuso de São Paulo, aaaa-mm-dd. */
  hoje: string;
  /**
   * Aberto pela linha da tela de Alertas (033a, RN-8): na renovação, o subtítulo é o texto da linha
   * ("Seguro APP/RC — ônibus 1003") e o botão, "Salvar e encerrar alerta", com o desenho de Alertas.
   */
  textoDoAlerta?: string;
}

const LIMITE = 10 * 1024 * 1024;
const TIPOS = ['application/pdf', 'image/jpeg', 'image/png'];
const EXTENSOES = /\.(pdf|jpe?g|png)$/i;

/** "01/10/2026" vira "2026-10-01"; data inexistente ou fora do formato, null. */
export function dataDigitada(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) {
    return null;
  }
  const [, dia, mes, ano] = m;
  const d = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  if (d.getUTCDate() !== Number(dia) || d.getUTCMonth() !== Number(mes) - 1) {
    return null;
  }
  return `${ano}-${mes}-${dia}`;
}

export function maisDezAnos(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${Number(ano) + 10}-${mes}-${dia}`;
}

/** PDF, JPG ou PNG até 10 MB (011a, RN-21); o servidor confere de novo pelo conteúdo. */
export function erroDoArquivo(arquivo: File): string | null {
  if (!TIPOS.includes(arquivo.type) && !EXTENSOES.test(arquivo.name)) {
    return 'Envie um PDF ou uma foto (JPG ou PNG).';
  }
  if (arquivo.size > LIMITE) {
    return 'O arquivo passa de 10 MB. Envie um arquivo menor.';
  }
  return null;
}

/**
 * Modal "Anexar documento renovado" / "Informar documento" (design Cadastros-Onibus e Alertas;
 * RN-19 a RN-22 da 011a). Valida na tela com as mesmas mensagens do servidor, que valida de novo.
 */
@Component({
  selector: 'mv-modal-do-documento',
  templateUrl: './modal-do-documento.html',
  styleUrl: './modal-do-documento.scss',
})
export class ModalDoDocumento {
  protected readonly dados = inject<DadosDoModal>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<DocumentoRegistrado>>(DialogRef);
  private readonly servico = inject(DocumentosService);

  protected readonly renovacao = !!this.dados.linha.documentoId;
  /** Aberto pela tela de Alertas (033a). */
  protected readonly deAlertas = this.dados.textoDoAlerta !== undefined;
  protected readonly titulo = this.renovacao ? 'Anexar documento renovado' : 'Informar documento';
  protected readonly subtitulo = this.renovacao
    ? (this.dados.textoDoAlerta ??
      `${this.dados.linha.tipo} ${this.dados.dono.doDono} · validade atual ${dataBr(this.dados.linha.validade!)}.`)
    : `${this.dados.linha.tipo} ${this.dados.dono.doDono} · ainda sem validade.`;
  protected readonly rotuloDaValidade = this.renovacao ? 'Nova validade' : 'Validade';
  protected readonly rotuloDoBotao = this.renovacao
    ? this.deAlertas
      ? 'Salvar e encerrar alerta'
      : 'Salvar e atualizar validade'
    : 'Salvar';

  protected readonly validade = signal('');
  protected readonly tocouValidade = signal(false);
  protected readonly arquivo = signal<File | null>(null);
  protected readonly erroDoArquivo = signal<string | null>(null);
  protected readonly arrastando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erroDoServidor = signal<string | null>(null);
  protected readonly falha = signal<string | null>(null);

  /** aaaa-mm-dd aceita, ou a mensagem de erro (RN-20). */
  private readonly conferida = computed<{ iso: string } | { erro: string }>(() => {
    const iso = dataDigitada(this.validade());
    if (!iso) {
      return { erro: 'Informe uma data válida (dd/mm/aaaa)' };
    }
    const hoje = this.dados.hoje;
    const atual = this.dados.linha.validade;
    if (this.renovacao && iso <= hoje) {
      return { erro: `A nova validade precisa ser depois de hoje (${dataBr(hoje)}).` };
    }
    if (this.renovacao && atual && iso <= atual) {
      return { erro: `A nova validade precisa ser depois da validade atual (${dataBr(atual)}).` };
    }
    if (iso < '2000-01-01') {
      return { erro: 'A validade precisa ser a partir de 01/01/2000.' };
    }
    const maxima = maisDezAnos(hoje);
    if (iso > maxima) {
      return { erro: `A validade pode ser no máximo ${dataBr(maxima)}.` };
    }
    return { iso };
  });

  protected readonly erroDaValidade = computed(() => {
    if (this.erroDoServidor()) {
      return this.erroDoServidor();
    }
    const c = this.conferida();
    const mostrar = this.tocouValidade() || this.validade().trim().length >= 10;
    return mostrar && 'erro' in c ? c.erro : null;
  });

  protected readonly valida = computed(() => 'iso' in this.conferida() && !this.erroDoArquivo());

  /** Informar com data passada num tipo obrigatório: aceito, com o aviso (RN-20). */
  protected readonly avisoDeParado = computed(() => {
    const c = this.conferida();
    return !this.renovacao && this.dados.linha.obrigatorio && 'iso' in c && c.iso < this.dados.hoje
      ? this.dados.dono.avisoDeDataPassada
      : null;
  });

  protected digitar(evento: Event): void {
    this.validade.set((evento.target as HTMLInputElement).value);
    this.erroDoServidor.set(null);
    this.falha.set(null);
  }

  protected escolher(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    this.usar(input.files?.[0] ?? null);
    input.value = '';
  }

  protected soltar(evento: DragEvent): void {
    evento.preventDefault();
    this.arrastando.set(false);
    this.usar(evento.dataTransfer?.files?.[0] ?? null);
  }

  protected arrastar(evento: DragEvent, dentro: boolean): void {
    evento.preventDefault();
    this.arrastando.set(dentro);
  }

  /** PDF, JPG ou PNG até 10 MB (RN-21); o servidor confere de novo pelo conteúdo. */
  protected usar(arquivo: File | null): void {
    this.falha.set(null);
    if (!arquivo) {
      return;
    }
    const erro = erroDoArquivo(arquivo);
    if (erro) {
      this.arquivo.set(null);
      this.erroDoArquivo.set(erro);
      return;
    }
    this.erroDoArquivo.set(null);
    this.arquivo.set(arquivo);
  }

  protected trocarArquivo(): void {
    this.arquivo.set(null);
  }

  /** O arquivo é opcional: tira o escolhido ou o recusado e deixa salvar só a validade. */
  protected removerArquivo(): void {
    this.arquivo.set(null);
    this.erroDoArquivo.set(null);
    this.falha.set(null);
  }

  protected salvar(): void {
    this.tocouValidade.set(true);
    const c = this.conferida();
    if (this.salvando() || !('iso' in c) || this.erroDoArquivo()) {
      return;
    }
    this.salvando.set(true);
    // Esc e clique fora não fecham enquanto salva: a resposta precisa chegar à aba.
    this.dialogo.disableClose = true;
    this.falha.set(null);
    this.servico.registrar(this.dados.dono, this.dados.linha, c.iso, this.arquivo()).subscribe({
      next: (r) => this.dialogo.close(r),
      error: (e: HttpErrorResponse) => this.recusado(e),
    });
  }

  private recusado(erro: HttpErrorResponse): void {
    this.salvando.set(false);
    this.dialogo.disableClose = false;
    const corpo = erro.error as {
      title?: string;
      erros?: { validade?: string; arquivo?: string };
    } | null;
    if (erro.status === 422 && corpo?.erros) {
      this.erroDoServidor.set(corpo.erros.validade ?? null);
      this.erroDoArquivo.set(corpo.erros.arquivo ?? null);
      return;
    }
    if (erro.status === 409 || erro.status === 403) {
      this.falha.set(corpo?.title ?? 'Não foi possível salvar.');
      return;
    }
    this.falha.set('Não foi possível salvar agora. Verifique sua conexão e tente de novo.');
  }
}
