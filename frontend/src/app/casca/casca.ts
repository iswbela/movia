import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, finalize } from 'rxjs';

import { AlertasService } from '../alertas/alertas-api';
import { Avisos } from '../compartilhado/avisos';
import { enderecoDoLogo } from '../configuracoes/configuracoes-api';
import { SessaoService } from '../nucleo/sessao';
import { AvisarUmProblema } from '../pendencias/avisar-um-problema';
import { podeAvisar } from '../pendencias/pendencia';
import { IconeDoMenu } from './icone-do-menu';
import { ItemDoMenu, barraDoPerfil, iniciais, itemAtual, maisDoPerfil, menuDoPerfil } from './menu';
import { SemPermissao } from './sem-permissao';

/**
 * Casca do sistema (demanda 004): menu lateral e topo do design, em volta das telas da gestão.
 * Perfis sem acesso à gestão veem só o estado "sem permissão", sem menu.
 * No celular (até 768 px), o menu lateral dá lugar à barra inferior, com "Mais" para o resto do menu.
 */
@Component({
  selector: 'mv-casca',
  imports: [
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    CdkMenuTrigger,
    CdkMenu,
    CdkMenuItem,
    IconeDoMenu,
    SemPermissao,
    Avisos,
  ],
  templateUrl: './casca.html',
  styleUrls: ['./casca.scss', './casca-celular.scss'],
  host: { '(document:keydown.escape)': 'fecharMais()' },
})
export class Casca implements OnInit {
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly destruir = inject(DestroyRef);
  private readonly alertas = inject(AlertasService);
  private readonly injetor = inject(Injector);
  private readonly avisarUmProblema = inject(AvisarUmProblema);

  protected readonly sessao = this.sessaoService.sessao;
  protected readonly semPermissao = computed(() => this.sessao()?.perfil?.acessaGestao === false);
  protected readonly menu = computed(() => menuDoPerfil(this.sessao()?.perfil?.codigo ?? ''));
  protected readonly iniciais = computed(() => iniciais(this.sessao()?.usuario.nome ?? ''));
  /** Barra inferior do celular e o que vai em "Mais", pelos perfis. */
  protected readonly barra = computed(() => barraDoPerfil(this.sessao()?.perfil?.codigo ?? ''));
  protected readonly mais = computed(() => maisDoPerfil(this.sessao()?.perfil?.codigo ?? ''));
  protected readonly maisAberto = signal(false);
  protected readonly enderecoDoLogo = enderecoDoLogo;
  /** O logo que não carregou (storage fora do ar): com ele, volta o selo com o código (035, RN-6). */
  protected readonly logoQueFalhou = signal<string | null>(null);
  /** "Avisar um problema" no topo, à esquerda do sino (016b, RN-18). */
  protected readonly podeAvisar = computed(() => podeAvisar(this.sessao()?.perfil?.codigo));
  /** "Mais" fica marcado quando a página aberta não está na barra. */
  protected readonly maisAtual = signal(false);
  private readonly gavetaMais = viewChild<ElementRef<HTMLElement>>('gavetaMais');
  private readonly botaoMais = viewChild<ElementRef<HTMLButtonElement>>('botaoMais');
  /** Grupos abertos, pelo rótulo. */
  protected readonly abertos = signal<ReadonlySet<string>>(new Set());
  /** URL da página aberta, para o cabeçalho do grupo e o sino (038 RN-3 e RN-7). */
  private readonly urlAtual = signal('');
  /** Na tela de Alertas, o sino fica vermelho-claro (038 RN-7). */
  protected readonly naTelaDeAlertas = computed(() => this.urlAtual().startsWith('/alertas'));
  /**
   * Total de alertas do sino e do número do menu (016a; 033a, RN-13); nulo enquanto não chega ou se a
   * consulta falhar (sem número). Fica no serviço para a tela de Alertas atualizá-lo depois de anexar.
   */
  protected readonly totalDeAlertas = this.alertas.totalNoTopo;
  /** Uma contagem do sino por vez: o clique no menu e a navegação que ele causa pedem juntos. */
  private contando = false;

  ngOnInit(): void {
    this.urlAtual.set(this.router.url);
    this.abrirGrupoDaPaginaAtual();
    this.marcarMais();
    if (this.router.navigated) {
      this.contarAlertas();
    }
    // O sino se atualiza ao abrir uma página, sem atualização automática (016a); a mesma consulta
    // confere a sessão.
    const navegacao = this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd))
      .subscribe(() => {
        this.urlAtual.set(this.router.url);
        this.abrirGrupoDaPaginaAtual();
        this.marcarMais();
        this.maisAberto.set(false);
        this.contarAlertas();
      });
    this.destruir.onDestroy(() => navegacao.unsubscribe());

    // Ao voltar para a aba, confere se a sessão ainda vale; se terminou, o interceptor leva ao login.
    const aoVoltar = () => {
      if (this.documento.visibilityState === 'visible') {
        this.conferirSessao();
      }
    };
    this.documento.addEventListener('visibilitychange', aoVoltar);
    this.destruir.onDestroy(() => this.documento.removeEventListener('visibilitychange', aoVoltar));
  }

  /** Item da tela aberta, pelo começo do endereço (042 RN-2: `/linhas` marca Clientes e linhas). */
  protected atual(item: ItemDoMenu): boolean {
    return itemAtual(item, this.urlAtual());
  }

  protected aberto(item: ItemDoMenu): boolean {
    return this.abertos().has(item.rotulo);
  }

  /**
   * Cabeçalho do grupo em destaque (600, escuro) só quando está aberto com a página atual dentro;
   * fechado, ou aberto sem ela, fica como os outros itens (038 RN-3).
   */
  protected comPaginaAtual(item: ItemDoMenu): boolean {
    return this.aberto(item) && contemAUrl(item, this.urlAtual());
  }

  protected alternar(item: ItemDoMenu): void {
    const novos = new Set(this.abertos());
    if (novos.has(item.rotulo)) {
      novos.delete(item.rotulo);
    } else {
      novos.add(item.rotulo);
    }
    this.abertos.set(novos);
  }

  /**
   * Item disponível clicado ou volta para a aba: confere a sessão, para levar ao login se ela tiver
   * terminado. A própria contagem do sino faz a conferência (um 401 nela leva ao login), sem uma
   * consulta a mais.
   */
  protected conferirSessao(): void {
    this.contarAlertas();
  }

  protected abrirMais(): void {
    this.maisAberto.set(true);
    afterNextRender(() => this.gavetaMais()?.nativeElement.focus(), { injector: this.injetor });
  }

  protected fecharMais(): void {
    if (!this.maisAberto()) {
      return;
    }
    this.maisAberto.set(false);
    afterNextRender(() => this.botaoMais()?.nativeElement.focus(), { injector: this.injetor });
  }

  protected avisar(): void {
    void this.avisarUmProblema.abrir();
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  /** Nome acessível do item "Alertas" com o número (033a, RN-13): "Alertas, 10 alertas". */
  protected nomeDoItem(item: ItemDoMenu): string | null {
    const total = item.rota === '/alertas' ? this.totalDeAlertas() : null;
    return total ? `${item.rotulo}, ${total} ${total === 1 ? 'alerta' : 'alertas'}` : null;
  }

  private contarAlertas(): void {
    if (this.semPermissao() || this.contando) {
      return;
    }
    this.contando = true;
    this.alertas
      .total()
      .pipe(finalize(() => (this.contando = false)))
      .subscribe({
        next: (total) => this.totalDeAlertas.set(total),
        error: () => this.totalDeAlertas.set(null),
      });
  }

  private marcarMais(): void {
    const url = this.router.url;
    this.maisAtual.set(!this.barra().some((item) => item.rota && url.startsWith(item.rota)));
  }

  /**
   * Ao abrir uma página, fica aberto só o grupo que a contém: no Início, Operação aparece fechado,
   * como no design (038 CA-3). Na abertura da casca, os grupos abertos pelo usuário continuam.
   */
  private abrirGrupoDaPaginaAtual(): void {
    const url = this.router.url;
    const grupo = this.menu().find((item) => contemAUrl(item, url));
    this.abertos.set(new Set(grupo ? [grupo.rotulo] : []));
  }
}

/** O grupo tem um subitem com a página aberta. */
function contemAUrl(item: ItemDoMenu, url: string): boolean {
  return !!item.filhos?.some((f) => f.rota && url.startsWith(f.rota));
}
