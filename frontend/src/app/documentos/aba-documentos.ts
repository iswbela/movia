import { Dialog } from '@angular/cdk/dialog';
import { Component, inject, input, output, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import {
  AbaDeDocumentos,
  DocumentoRegistrado,
  DocumentosDoOnibusService,
  ICONE_DA_SITUACAO,
  LinhaDeDocumento,
  SituacaoDocumental,
  dataBr,
  naFrase,
  textoDaSituacao,
} from './documento';
import { DadosDoModal, ModalDoDocumento } from './modal-do-documento';

/**
 * Aba Documentos da ficha do ônibus (demanda 011a): uma linha por tipo ativo, com validade,
 * situação, arquivo e, para o admin com o ônibus na frota, "Informar" ou "Anexar renovado".
 */
@Component({
  selector: 'mv-aba-documentos',
  templateUrl: './aba-documentos.html',
  styleUrl: './aba-documentos.scss',
})
export class AbaDocumentos {
  readonly onibusId = input.required<string>();
  readonly prefixo = input.required<string>();
  /** Na frota: desativado não informa nem renova (RN-17). */
  readonly ativo = input.required<boolean>();
  readonly podeAlterar = input.required<boolean>();
  readonly estado = input.required<'carregando' | 'pronto' | 'erro'>();
  readonly aba = input<AbaDeDocumentos | null>(null);
  readonly tentarDeNovo = output<void>();
  readonly registrado = output<DocumentoRegistrado>();

  private readonly dialogo = inject(Dialog);
  private readonly servico = inject(DocumentosDoOnibusService);
  private readonly avisos = inject(AvisosService);
  private readonly relogio = inject(Relogio);

  /** Linha cuja abertura falhou: mostra a mensagem só nela. */
  protected readonly falhaAoAbrir = signal<string | null>(null);

  protected readonly textoDaSituacao = textoDaSituacao;
  protected readonly icone = ICONE_DA_SITUACAO;
  protected readonly dataBr = dataBr;

  protected urlDoArquivo(linha: LinhaDeDocumento): string {
    return this.servico.urlDoArquivo(this.onibusId(), linha.documentoId!);
  }

  /**
   * Abre o arquivo pela API, com a sessão: a aba nova abre na hora (sem bloqueio de pop-up) e
   * recebe o conteúdo depois. Se falhar, a linha mostra a mensagem (RN-15), inclusive no arquivo
   * comum, que é um link só para quem abre com o botão do meio ou "abrir em nova aba".
   */
  protected abrir(linha: LinhaDeDocumento, evento?: Event): void {
    evento?.preventDefault();
    this.falhaAoAbrir.set(null);
    const janela = window.open('', '_blank');
    this.servico.baixar(this.onibusId(), linha.documentoId!).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        if (janela) {
          janela.location.href = url;
        }
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => {
        janela?.close();
        this.falhaAoAbrir.set(linha.tipoId);
      },
    });
  }

  protected async alterar(linha: LinhaDeDocumento): Promise<void> {
    const situacaoAntes = this.aba()?.situacao;
    const ref = this.dialogo.open<DocumentoRegistrado, DadosDoModal>(ModalDoDocumento, {
      data: {
        onibusId: this.onibusId(),
        prefixo: this.prefixo(),
        linha,
        hoje: hojeEmSaoPaulo(this.relogio.agora()),
      },
      ariaLabelledBy: 'mv-titulo-documento',
      backdropClass: 'mv-veu-modal-claro',
    });
    const r = await firstValueFrom(ref.closed);
    if (!r) {
      return;
    }
    this.avisos.mostrar({ texto: avisoDoRegistro(r, this.prefixo(), situacaoAntes) });
    this.registrado.emit(r);
  }
}

/** Aviso depois de salvar (RN-22 da 011a). */
export function avisoDoRegistro(
  r: DocumentoRegistrado,
  prefixo: string,
  antes: SituacaoDocumental | undefined,
): string {
  const tipo = naFrase(r.linha.tipo);
  const estavaParado = !!antes?.indisponivel;
  if (r.renovacao) {
    const base = `Validade de ${tipo} atualizada para ${dataBr(r.linha.validade!)}.`;
    return estavaParado && !r.situacao.indisponivel
      ? `${base} O ${prefixo} não está mais parado por documento.`
      : base;
  }
  const base = `Validade de ${tipo} informada.`;
  return !estavaParado && r.situacao.indisponivel
    ? `${base} O ${prefixo} está parado por documento.`
    : base;
}

/** "2026-10-06" no fuso de São Paulo. */
export function hojeEmSaoPaulo(agora: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora);
}
