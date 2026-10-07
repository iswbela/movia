import { A11yModule } from '@angular/cdk/a11y';
import { Component, computed, input, output, signal } from '@angular/core';

import { normalizar } from '../compartilhado/texto';
import { OpcaoDeEmpresa } from '../nucleo/sessao';

/**
 * Modal "Selecione a empresa" (design 3a, textos da RN-20). Só fecha por "Acessar", duplo clique
 * num item ou "Sair": Esc e clique fora não fazem nada (RN-22). O foco fica preso no modal.
 */
@Component({
  selector: 'mv-selecao-de-empresa',
  imports: [A11yModule],
  templateUrl: './selecao-de-empresa.html',
  styleUrl: './selecao-de-empresa.scss',
})
export class SelecaoDeEmpresa {
  readonly empresas = input.required<OpcaoDeEmpresa[]>();
  readonly ocupado = input(false);
  readonly acessar = output<OpcaoDeEmpresa>();
  readonly sair = output<void>();

  protected readonly busca = signal('');
  protected readonly escolhida = signal<OpcaoDeEmpresa | null>(null);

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
    this.escolhida.set(empresa);
  }

  protected entrarDireto(empresa: OpcaoDeEmpresa): void {
    this.escolhida.set(empresa);
    this.confirmar();
  }

  protected confirmar(): void {
    const empresa = this.escolhida();
    if (empresa && !this.ocupado()) {
      this.acessar.emit(empresa);
    }
  }
}
