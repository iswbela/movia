import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { Overlay } from '@angular/cdk/overlay';
import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, Injector, inject } from '@angular/core';
import { CanActivateFn, NavigationCancel, NavigationEnd, NavigationStart, Router, UrlTree } from '@angular/router';
import { filter, firstValueFrom, take, timeout } from 'rxjs';

import type { DadosDaGaveta, PainelDaPendencia } from './painel-da-pendencia';
import { Pendencia, PendenciasService } from './pendencia';

/** Quanto o endereço aberto direto espera o aviso para saber o dono, antes de abrir sobre Alertas (058 RN-5). */
const ESPERA_PELO_DONO_MS = 4_000;

/**
 * A gaveta do aviso (058 RN-2 a RN-5): abre por cima da tela em que a pessoa está, que continua desenhada atrás do
 * véu; o endereço passa a ser o do aviso (`/pendencias/:id`, empilhado no histórico), e fechar (×, Esc, véu) volta
 * ao endereço da tela. "Voltar" do navegador fecha a gaveta; ir para outra tela também.
 */
@Injectable({ providedIn: 'root' })
export class GavetaDoAviso {
  private readonly dialogo = inject(Dialog);
  private readonly overlay = inject(Overlay);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly injetor = inject(Injector);

  private ref: DialogRef<unknown, PainelDaPendencia> | null = null;
  /** O id do aviso aberto e se o endereço dele foi empilhado no histórico (fechar volta um passo). */
  private aberto: { id: string; empilhou: boolean } | null = null;

  constructor() {
    // "Voltar" do navegador (RN-4): o endereço sai do aviso, a gaveta fecha.
    this.location.subscribe((ev) => {
      if (this.aberto && ev.url !== enderecoDoAviso(this.aberto.id)) {
        this.aberto.empilhou = false;
        this.fecharSemMexerNoEndereco();
      }
    });
    this.router.events.subscribe((ev) => {
      if (ev instanceof NavigationStart && this.aberto && !idDoEndereco(ev.url)) {
        // Outra tela (um link dentro da gaveta, o menu): a gaveta fecha e a navegação segue.
        this.aberto.empilhou = false;
        this.fecharSemMexerNoEndereco();
      }
      if (ev instanceof NavigationCancel && this.aberto && idDoEndereco(ev.url) === this.aberto.id) {
        // A navegação para /pendencias/:id foi trocada pela gaveta: o endereço passa a ser o do aviso, depois de o
        // roteador devolver o da tela (no "Avançar" do navegador).
        const id = this.aberto.id;
        setTimeout(() => this.mostrarEndereco(id));
      }
    });
  }

  /** Abre o aviso sobre a tela atual (RN-2). Outro aviso aberto dá lugar a este. */
  abrir(id: string): void {
    if (this.aberto?.id === id) {
      return;
    }
    const empilhou = this.aberto?.empilhou ?? false;
    this.fecharSemMexerNoEndereco();
    this.aberto = { id, empilhou };
    this.mostrarEndereco(id);
    void this.abrirGaveta(id);
  }

  /** A gaveta é carregada sob demanda, como a rota antiga, para não pesar a primeira tela. */
  private async abrirGaveta(id: string): Promise<void> {
    const { PainelDaPendencia: Painel } = await import('./painel-da-pendencia');
    if (this.aberto?.id !== id || this.ref) {
      return;
    }
    const ref = this.dialogo.open<unknown, DadosDaGaveta, PainelDaPendencia>(Painel, {
      data: { id },
      ariaLabelledBy: 'titulo-da-pendencia',
      positionStrategy: this.overlay.position().global().top('0').right('0'),
      width: 'min(560px, 100vw)',
      height: '100vh',
      maxWidth: '100vw',
      backdropClass: 'mv-veu-painel',
      panelClass: 'mv-gaveta-do-aviso',
      // Esc e o véu passam pela gaveta, que não fecha no meio de uma ação (016b).
      disableClose: true,
      injector: this.injetor,
    });
    this.ref = ref;
    ref.backdropClick.subscribe(() => ref.componentInstance?.fechar());
    ref.keydownEvents.pipe(filter((e) => e.key === 'Escape')).subscribe((e) => {
      e.preventDefault();
      ref.componentInstance?.fechar();
    });
    ref.closed.subscribe(() => {
      if (this.ref === ref) {
        this.ref = null;
        this.aberto = null;
      }
    });
  }

  /** "×", Esc ou o véu (RN-2): fecha e volta ao endereço da tela de baixo, sem recarregá-la. */
  fechar(): void {
    const aberto = this.aberto;
    this.fecharSemMexerNoEndereco();
    if (aberto?.empilhou && this.location.path() === enderecoDoAviso(aberto.id)) {
      this.location.back();
    }
  }

  /**
   * O endereço aberto direto (RN-3): a gaveta abre sobre a ficha do dono (o ônibus na aba "Problemas e
   * consertos" ou o operador); sem dono, não encontrado, sem permissão, lento ou com falha, sobre Alertas, com o
   * estado dentro da gaveta (RN-5).
   */
  async abrirDireto(id: string): Promise<UrlTree> {
    let destino = this.router.parseUrl('/alertas');
    try {
      const p = await firstValueFrom(
        this.injetor.get(PendenciasService).buscar(id).pipe(timeout(ESPERA_PELO_DONO_MS)),
      );
      destino = fichaDoDono(this.router, p) ?? destino;
    } catch (e) {
      // Não encontrado, sem permissão, falha ou demora: Alertas, e a gaveta mostra o estado.
      void (e as HttpErrorResponse);
    }
    this.router.events
      .pipe(
        filter((ev) => ev instanceof NavigationEnd),
        take(1),
      )
      .subscribe(() => this.abrir(id));
    return destino;
  }

  private fecharSemMexerNoEndereco(): void {
    const ref = this.ref;
    this.ref = null;
    this.aberto = null;
    ref?.close();
  }

  /** O endereço identifica o aviso (RN-4): empilhado uma vez, trocado se já está num aviso. */
  private mostrarEndereco(id: string): void {
    if (!this.aberto || this.aberto.id !== id) {
      return;
    }
    const endereco = enderecoDoAviso(id);
    if (this.location.path() === endereco) {
      return;
    }
    if (this.aberto.empilhou) {
      this.location.replaceState(endereco);
    } else {
      this.location.go(endereco);
      this.aberto.empilhou = true;
    }
  }
}

/**
 * A rota `/pendencias/:id` (058 RN-2 e RN-3): dentro do Movia (um link, a mensagem final, o cartão do Início), a
 * gaveta abre sobre a tela atual e a navegação para; aberto direto (página carregada do zero), vai para a ficha do
 * dono com a gaveta aberta.
 */
export const abrirAvisoSobreATela: CanActivateFn = (rota) => {
  const id = rota.paramMap.get('id') ?? '';
  const router = inject(Router);
  const gaveta = inject(GavetaDoAviso);
  if (router.navigated) {
    gaveta.abrir(id);
    return false;
  }
  return gaveta.abrirDireto(id);
};

export function enderecoDoAviso(id: string): string {
  return `/pendencias/${id}`;
}

function idDoEndereco(url: string): string | null {
  const m = /^\/pendencias\/([^/?#]+)/.exec(url);
  return m ? decodeURIComponent(m[1]) : null;
}

function fichaDoDono(router: Router, p: Pendencia): UrlTree | null {
  if (!p.alvo?.id) {
    return null;
  }
  return p.alvo.tipo === 'veiculo'
    ? router.createUrlTree(['/onibus', p.alvo.id], { queryParams: { aba: 'problemas' } })
    : router.createUrlTree(['/motoristas', p.alvo.id]);
}
