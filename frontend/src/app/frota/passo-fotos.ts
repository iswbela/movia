import { Component, OnDestroy, computed, input, signal } from '@angular/core';

import {
  FotosDoOnibus,
  POSICOES_DAS_FOTOS,
  PosicaoDaFoto,
  enderecoDaFoto,
  erroDaFoto,
} from './fotos-do-onibus';

/** Uma foto escolhida e ainda não salva: o arquivo e a miniatura local. */
interface FotoNova {
  arquivo: File;
  url: string;
}

/**
 * Passo "Fotos" do painel Editar do ônibus (054 RN-2 a RN-4), no padrão do passo Documentos (011c): uma linha por
 * posição, com a miniatura (ou "Sem foto") e "Enviar foto", "Trocar" e "Excluir". Nada vale até "Salvar
 * alterações": a foto nova aparece com o selo "Nova" e a excluída com "Será excluída" e "Desfazer". A foto é
 * conferida pelo conteúdo antes de enviar (JPG ou PNG, até 10 MB), e o servidor confere de novo.
 */
@Component({
  selector: 'mv-passo-fotos',
  templateUrl: './passo-fotos.html',
  styleUrl: './passo-fotos.scss',
})
export class PassoFotos implements OnDestroy {
  readonly onibus = input.required<string>();
  readonly fotos = input<FotosDoOnibus | null>(null);
  /** Os erros do servidor (422), pelo campo `fotos.<posição>`. */
  readonly errosDoServidor = input<Record<string, string>>({});

  protected readonly posicoes = POSICOES_DAS_FOTOS;
  protected readonly novas = signal<Partial<Record<PosicaoDaFoto, FotoNova>>>({});
  protected readonly excluidas = signal<ReadonlySet<PosicaoDaFoto>>(new Set());
  protected readonly erros = signal<Partial<Record<PosicaoDaFoto, string>>>({});
  /** A posição com a área "Arraste a foto aqui" aberta. */
  protected readonly escolhendo = signal<PosicaoDaFoto | null>(null);
  protected readonly arrastando = signal(false);

  /** Alguma mudança pendente (para o painel saber que há o que salvar). */
  readonly mudou = computed(() => Object.keys(this.novas()).length > 0 || this.excluidas().size > 0);

  ngOnDestroy(): void {
    for (const nova of Object.values(this.novas())) {
      URL.revokeObjectURL(nova!.url);
    }
  }

  /** As fotos a enviar (`foto.<posição>`) e as posições a excluir, para o envio junto com o cadastro (RN-4). */
  paraEnviar(): { arquivos: [PosicaoDaFoto, File][]; excluidas: PosicaoDaFoto[] } {
    const novas = this.novas();
    return {
      arquivos: (Object.keys(novas) as PosicaoDaFoto[]).map((p) => [p, novas[p]!.arquivo]),
      excluidas: [...this.excluidas()],
    };
  }

  protected atual(posicao: PosicaoDaFoto) {
    return this.fotos()?.[posicao] ?? null;
  }

  /** A miniatura da linha: a foto nova, a atual, ou nenhuma. */
  protected miniatura(posicao: PosicaoDaFoto): string | null {
    const nova = this.novas()[posicao];
    if (nova) {
      return nova.url;
    }
    const atual = this.atual(posicao);
    return atual ? enderecoDaFoto(this.onibus(), atual) : null;
  }

  protected erro(posicao: PosicaoDaFoto): string | null {
    return this.erros()[posicao] ?? this.errosDoServidor()[`fotos.${posicao}`] ?? null;
  }

  protected abrirEscolha(posicao: PosicaoDaFoto): void {
    this.escolhendo.set(this.escolhendo() === posicao ? null : posicao);
    this.arrastando.set(false);
  }

  protected async escolher(posicao: PosicaoDaFoto, evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0] ?? null;
    campo.value = '';
    await this.usar(posicao, arquivo);
  }

  protected async soltar(posicao: PosicaoDaFoto, evento: DragEvent): Promise<void> {
    evento.preventDefault();
    this.arrastando.set(false);
    await this.usar(posicao, evento.dataTransfer?.files?.[0] ?? null);
  }

  protected arrastar(evento: DragEvent, dentro: boolean): void {
    evento.preventDefault();
    this.arrastando.set(dentro);
  }

  /** "Excluir": a foto nova volta à atual; a atual fica "Será excluída" até salvar. */
  protected excluir(posicao: PosicaoDaFoto): void {
    if (this.novas()[posicao]) {
      this.tirarNova(posicao);
      return;
    }
    this.excluidas.set(new Set([...this.excluidas(), posicao]));
  }

  protected desfazer(posicao: PosicaoDaFoto): void {
    const resto = new Set(this.excluidas());
    resto.delete(posicao);
    this.excluidas.set(resto);
  }

  protected excluida(posicao: PosicaoDaFoto): boolean {
    return this.excluidas().has(posicao);
  }

  protected nova(posicao: PosicaoDaFoto): boolean {
    return !!this.novas()[posicao];
  }

  private async usar(posicao: PosicaoDaFoto, arquivo: File | null): Promise<void> {
    if (!arquivo) {
      return;
    }
    const erro = await erroDaFoto(arquivo);
    if (erro) {
      this.erros.set({ ...this.erros(), [posicao]: erro });
      return;
    }
    const erros = { ...this.erros() };
    delete erros[posicao];
    this.erros.set(erros);
    this.tirarNova(posicao);
    this.novas.set({ ...this.novas(), [posicao]: { arquivo, url: URL.createObjectURL(arquivo) } });
    this.desfazer(posicao);
    this.escolhendo.set(null);
  }

  private tirarNova(posicao: PosicaoDaFoto): void {
    const novas = { ...this.novas() };
    const antiga = novas[posicao];
    if (antiga) {
      URL.revokeObjectURL(antiga.url);
      delete novas[posicao];
      this.novas.set(novas);
    }
  }
}
