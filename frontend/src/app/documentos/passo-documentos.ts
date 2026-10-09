import { Component, computed, input, signal } from '@angular/core';

import { LinhaDeDocumento, dataBr } from './documento';
import { dataDigitada, erroDoArquivo, maisDezAnos } from './modal-do-documento';

/** Uma linha como vai para a API (parte {@code dados} do envio do painel, 011c). */
export interface LinhaDoPainel {
  tipoId: string;
  documentoAtual: string | null;
  versao: number | null;
  /** aaaa-mm-dd, ou vazio numa linha sem documento. */
  validade: string;
}

interface Estado {
  texto: string;
  arquivo: File | null;
  erroDoArquivo: string | null;
  tocado: boolean;
}

/**
 * Passo Documentos do painel Novo / Editar (011c, RN-8 a RN-10 e RN-12): uma linha por tipo ativo,
 * com a validade e o arquivo. Linha sem documento: informar. Linha com documento: corrigir a validade
 * ou substituir o arquivo (renovar continua pela aba). O painel lê o que foi digitado por
 * {@link paraEnviar} e grava tudo junto com o cadastro.
 */
@Component({
  selector: 'mv-passo-documentos',
  templateUrl: './passo-documentos.html',
  styleUrl: './passo-documentos.scss',
})
export class PassoDocumentos {
  readonly linhas = input<LinhaDeDocumento[]>([]);
  /** Hoje no fuso de São Paulo, aaaa-mm-dd. */
  readonly hoje = input('');
  /** Aviso de data já passada num tipo obrigatório, com o nome do dono. */
  readonly avisoDeDataPassada = input('');
  /** Mensagens da API por linha: {@code documentos.<tipoId>.validade} e {@code .arquivo}. */
  readonly errosDoServidor = input<Record<string, string>>({});

  private readonly estados = signal<Record<string, Estado>>({});
  protected readonly tentouSalvar = signal(false);

  protected estado(linha: LinhaDeDocumento): Estado {
    return (
      this.estados()[linha.tipoId] ?? {
        texto: linha.validade ? dataBr(linha.validade) : '',
        arquivo: null,
        erroDoArquivo: null,
        tocado: false,
      }
    );
  }

  private mudar(linha: LinhaDeDocumento, parcial: Partial<Estado>): void {
    this.estados.set({ ...this.estados(), [linha.tipoId]: { ...this.estado(linha), ...parcial } });
  }

  /** Erro de validade da linha (011c, RN-9), com as mensagens do servidor. */
  private conferir(linha: LinhaDeDocumento, e: Estado): string | null {
    const texto = e.texto.trim();
    if (!texto) {
      if (linha.documentoId) {
        return 'Informe a validade. Um documento informado não volta a ficar sem data.';
      }
      return e.arquivo ? 'Informe a validade para anexar o arquivo.' : null;
    }
    const iso = dataDigitada(texto);
    if (!iso) {
      return 'Informe uma data válida (dd/mm/aaaa)';
    }
    if (iso < '2000-01-01') {
      return 'A validade precisa ser a partir de 01/01/2000.';
    }
    const maxima = maisDezAnos(this.hoje());
    if (iso > maxima) {
      return `A validade pode ser no máximo ${dataBr(maxima)}.`;
    }
    return null;
  }

  protected erroDaValidade(linha: LinhaDeDocumento): string | null {
    const servidor = this.errosDoServidor()[`documentos.${linha.tipoId}.validade`];
    const e = this.estado(linha);
    if (servidor && !e.tocado) {
      return servidor;
    }
    const completo = e.texto.trim().length >= 10;
    return this.tentouSalvar() || e.tocado || completo ? this.conferir(linha, e) : null;
  }

  protected erroDoArquivo(linha: LinhaDeDocumento): string | null {
    return (
      this.estado(linha).erroDoArquivo ??
      this.errosDoServidor()[`documentos.${linha.tipoId}.arquivo`] ??
      null
    );
  }

  /** Data já passada num tipo obrigatório: aceita, com o aviso (011c, RN-9). */
  protected avisoDaLinha(linha: LinhaDeDocumento): string | null {
    const iso = dataDigitada(this.estado(linha).texto);
    return linha.obrigatorio && iso && iso !== linha.validade && iso < this.hoje()
      ? this.avisoDeDataPassada()
      : null;
  }

  protected digitar(linha: LinhaDeDocumento, evento: Event): void {
    this.mudar(linha, { texto: (evento.target as HTMLInputElement).value });
  }

  protected sair(linha: LinhaDeDocumento): void {
    this.mudar(linha, { tocado: true });
  }

  protected escolher(linha: LinhaDeDocumento, evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0] ?? null;
    campo.value = '';
    if (!arquivo) {
      return;
    }
    const erro = erroDoArquivo(arquivo);
    this.mudar(linha, { arquivo: erro ? null : arquivo, erroDoArquivo: erro });
  }

  protected trocarArquivo(linha: LinhaDeDocumento): void {
    this.mudar(linha, { arquivo: null, erroDoArquivo: null });
  }

  /** Obrigatórios que vão ficar sem data, para a dica do rodapé. */
  readonly semData = computed(
    () =>
      this.linhas().filter((l) => l.obrigatorio && !this.estado(l).texto.trim() && !l.documentoId)
        .length,
  );

  /** Mostra os erros de todas as linhas e diz se dá para salvar. */
  conferirTudo(): boolean {
    this.tentouSalvar.set(true);
    return this.linhas().every(
      (l) => !this.conferir(l, this.estado(l)) && !this.estado(l).erroDoArquivo,
    );
  }

  /** O que a tela mostrava e o que foi digitado, mais os arquivos escolhidos, por tipo. */
  paraEnviar(): { linhas: LinhaDoPainel[]; arquivos: [string, File][] } {
    const linhas = this.linhas().map((l) => {
      const e = this.estado(l);
      return {
        tipoId: l.tipoId,
        documentoAtual: l.documentoId,
        versao: l.versao ?? null,
        validade: dataDigitada(e.texto) ?? '',
      };
    });
    const arquivos = this.linhas()
      .map((l): [string, File | null] => [l.tipoId, this.estado(l).arquivo])
      .filter((p): p is [string, File] => p[1] !== null);
    return { linhas, arquivos };
  }
}
