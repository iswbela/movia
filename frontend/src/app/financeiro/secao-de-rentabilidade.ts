import { Component, computed, input, model, output, signal } from '@angular/core';

import { nomeDoMes } from './financeiro';
import {
  ChaveDaPremissa,
  GRUPOS_DAS_PREMISSAS,
  Rentabilidade,
  TextosDasPremissas,
  campoInvalido,
  campoMudado,
  premissasDaTela,
  textosDe,
  vistaDaRentabilidade,
} from './rentabilidade';

/**
 * A seção "Os contratos parecem rentáveis?" do Financeiro (demanda 030c; design `Financeiro.dc.html`,
 * `#fin-rent`): a tabela por contrato e o painel das premissas. As premissas digitadas ficam na tela que
 * contém a seção (o item de atenção do prejuízo usa as mesmas): nada é gravado e recarregar volta às de
 * referência (RN-7).
 */
@Component({
  selector: 'mv-secao-de-rentabilidade',
  templateUrl: './secao-de-rentabilidade.html',
  styleUrl: './secao-de-rentabilidade.scss',
})
export class SecaoDeRentabilidade {
  readonly rentabilidade = input<Rentabilidade | null>(null);
  readonly estado = input<'carregando' | 'pronto' | 'erro'>('carregando');
  /** Os textos dos campos; nulos antes de carregar ou sem premissas de referência. */
  readonly textos = model<TextosDasPremissas | null>(null);
  readonly tentarDeNovo = output<void>();
  readonly abrirContrato = output<string>();

  /** RN-6: aberto ao entrar. */
  protected readonly premissasAbertas = signal(true);
  protected readonly grupos = GRUPOS_DAS_PREMISSAS;

  protected readonly referencia = computed(() => this.rentabilidade()?.premissas ?? null);
  /** "setembro". */
  protected readonly mesDoTotal = computed(() => {
    const c = this.rentabilidade()?.competencia;
    return c ? nomeDoMes(c) : '';
  });

  protected readonly vista = computed(() => {
    const r = this.rentabilidade();
    if (!r || !r.competencia) return null;
    const ref = r.premissas;
    const textos = this.textos();
    return vistaDaRentabilidade(r, ref && textos ? premissasDaTela(textos, ref) : ref);
  });

  protected invalido(chave: ChaveDaPremissa): boolean {
    const t = this.textos();
    return !!t && campoInvalido(t[chave]);
  }

  protected mudado(chave: ChaveDaPremissa): boolean {
    const t = this.textos();
    const ref = this.referencia();
    return !!t && !!ref && campoMudado(t[chave], ref[chave]);
  }

  protected mudar(chave: ChaveDaPremissa, valor: string): void {
    const t = this.textos();
    if (t) this.textos.set({ ...t, [chave]: valor });
  }

  protected voltar(): void {
    const ref = this.referencia();
    if (ref) this.textos.set(textosDe(ref));
  }
}
