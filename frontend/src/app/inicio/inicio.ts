import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';

/**
 * Início provisório (RN-24 da demanda 002): topo com a empresa, o usuário e o perfil, e o corpo
 * só com "Início". Perfis sem acesso à gestão veem o estado "sem permissão" (RN-25). Será
 * substituído pela Home da demanda 013.
 */
@Component({
  selector: 'mv-inicio',
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
})
export class Inicio implements OnInit {
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly destruir = inject(DestroyRef);

  protected readonly sessao = this.sessaoService.sessao;
  protected readonly semPermissao = computed(() => this.sessao()?.perfil?.acessaGestao === false);

  ngOnInit(): void {
    // Ao voltar para a aba, confere se a sessão ainda vale; se terminou, o interceptor leva ao login.
    const conferir = () => {
      if (this.documento.visibilityState === 'visible') {
        this.sessaoService.carregarInicio().subscribe({ error: () => undefined });
      }
    };
    this.documento.addEventListener('visibilitychange', conferir);
    this.destruir.onDestroy(() => this.documento.removeEventListener('visibilitychange', conferir));
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
