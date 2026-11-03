import { A11yModule } from '@angular/cdk/a11y';
import { Component, computed, input, output, signal } from '@angular/core';

import { normalizar } from '../compartilhado/texto';
import { OpcaoDeEmpresa } from '../nucleo/sessao';

/**
 * Modal "Selecione o cliente" (design 3a, textos da RN-20 da 002 e da RN-2 da 050f). No login, só fecha por
 * "Acessar", duplo clique num item ou "Sair": Esc e clique fora não fazem nada (RN-22 da 002). Na troca de cliente
 * pelo menu do nome (050f, RN-4), o cliente atual vem marcado "Atual" e sem ação, e "Cancelar" ou Esc fecham sem
 * mudar nada. O foco fica preso no modal.
 */
@Component({
  selector: 'mv-selecao-de-empresa',
  imports: [A11yModule],
  templateUrl: './selecao-de-empresa.html',
  styleUrl: './selecao-de-empresa.scss',
  host: { '(document:keydown.escape)': 'aoApertarEsc()' },
})
export class SelecaoDeEmpresa {
  readonly empresas = input.required<OpcaoDeEmpresa[]>();
  readonly ocupado = input(false);
  /** Na troca de cliente (050f): o id do cliente atual, marcado "Atual" e sem ação. */
  readonly atual = input<string | null>(null);
  /** Recusa da escolha, mostrada no modal (050f, RN-6). */
  readonly erro = input<string | null>(null);
  readonly acessar = output<OpcaoDeEmpresa>();
  readonly sair = output<void>();
  /** "Cancelar" ou Esc na troca de cliente (050f, RN-4). */
  readonly cancelar = output<void>();

  protected readonly busca = signal('');
  protected readonly escolhida = signal<OpcaoDeEmpresa | null>(null);
  protected readonly naTroca = computed(() => this.atual() !== null);

  protected readonly filtradas = computed(() => {
    const termo = normalizar(this.busca());
    if (!termo) {
      return this.empresas();
    }
    return this.empresas().filter(
      (e) => normalizar(e.nome).includes(termo) || normalizar(e.codigo).includes(termo),
    );
  });

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
  }

  protected escolher(empresa: OpcaoDeEmpresa): void {
    if (empresa.id !== this.atual()) {
      this.escolhida.set(empresa);
    }
  }

  protected entrarDireto(empresa: OpcaoDeEmpresa): void {
    if (empresa.id === this.atual()) {
      return;
    }
    this.escolhida.set(empresa);
    this.confirmar();
  }

  protected confirmar(): void {
    const empresa = this.escolhida();
    if (empresa && empresa.id !== this.atual() && !this.ocupado()) {
      this.acessar.emit(empresa);
    }
  }

  protected aoApertarEsc(): void {
    if (this.naTroca() && !this.ocupado()) {
      this.cancelar.emit();
    }
  }
}
