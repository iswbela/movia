import { CdkMenu, CdkMenuItem, CdkMenuItemCheckbox, CdkMenuTrigger } from '@angular/cdk/menu';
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
import { HttpErrorResponse } from '@angular/common/http';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, finalize } from 'rxjs';

import { AlertasService } from '../alertas/alertas-api';
import { Avisos, AvisosService } from '../compartilhado/avisos';
import { enderecoDoLogo } from '../configuracoes/configuracoes-api';
import { Carregamento } from '../entrar/carregamento';
import { SelecaoDeEmpresa } from '../entrar/selecao-de-empresa';
import { OpcaoDeEmpresa, Problema, SessaoService } from '../nucleo/sessao';
import { AvisarUmProblema } from '../pendencias/avisar-um-problema';
import { podeAvisar } from '../pendencias/pendencia';
import { EscolhaDoResumo, ResumoDiarioService, TEXTOS_DO_RESUMO } from '../resumo/resumo-api';
import { IconeDoMenu } from './icone-do-menu';
import { MenuDoSino } from './menu-do-sino';
import { AcessoDoMenu, ItemDoMenu, MENU, barraDoAcesso, iniciais, itemAtual, maisDoAcesso, menuDoAcesso } from './menu';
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
    CdkMenuItemCheckbox,
    IconeDoMenu,
    MenuDoSino,
    SemPermissao,
    Avisos,
    SelecaoDeEmpresa,
    Carregamento,
  ],
  templateUrl: './casca.html',
  styleUrls: ['./casca.scss', './casca-celular.scss'],
  host: {
    '(document:keydown.escape)': 'aoApertarEsc()',
    '(document:click)': 'cliqueNaJanela($event)',
    '(window:resize)': 'fecharGrupo()',
  },
})
export class Casca implements OnInit {
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly documento = inject(DOCUMENT);
  private readonly destruir = inject(DestroyRef);
  private readonly alertas = inject(AlertasService);
  private readonly injetor = inject(Injector);
  private readonly avisarUmProblema = inject(AvisarUmProblema);
  private readonly resumoDiario = inject(ResumoDiarioService);
  private readonly avisos = inject(AvisosService);

  protected readonly sessao = this.sessaoService.sessao;
  protected readonly semPermissao = computed(() => this.sessao()?.perfil?.acessaGestao === false);
  /**
   * O que decide o menu (050a): as permissões da sessão, se é Administrador (Usuários e Configurações) e se é
   * admin do sistema (a Plataforma, 046).
   */
  private readonly acessoDoMenu = computed<AcessoDoMenu>(() => ({
    permissoes: this.sessao()?.permissoes ?? [],
    administrador: !!this.sessao()?.administrador,
    adminDoSistema: !!this.sessao()?.adminDoSistema,
  }));
  protected readonly menu = computed(() => menuDoAcesso(this.acessoDoMenu(), MENU));
  protected readonly iniciais = computed(() => iniciais(this.sessao()?.usuario.nome ?? ''));
  /** Barra inferior do celular e o que vai em "Mais", pelas permissões. */
  protected readonly barra = computed(() => barraDoAcesso(this.acessoDoMenu(), MENU));
  protected readonly mais = computed(() => maisDoAcesso(this.acessoDoMenu(), MENU));
  protected readonly maisAberto = signal(false);
  protected readonly enderecoDoLogo = enderecoDoLogo;
  /** O logo que não carregou (storage fora do ar): com ele, volta o selo com o código (035, RN-6). */
  protected readonly logoQueFalhou = signal<string | null>(null);
  /** "Reportar um problema" no topo, à esquerda do sino (016b, RN-18; 058, RN-1). */
  protected readonly podeAvisar = computed(() => podeAvisar(this.sessao()?.permissoes));
  /** "Mais" fica marcado quando a página aberta não está na barra. */
  protected readonly maisAtual = signal(false);
  private readonly gavetaMais = viewChild<ElementRef<HTMLElement>>('gavetaMais');
  private readonly botaoMais = viewChild<ElementRef<HTMLButtonElement>>('botaoMais');
  /** O grupo com o painel flutuante aberto, pelo rótulo (057 RN-3: um por vez). */
  protected readonly grupoAberto = signal<string | null>(null);
  /**
   * O grupo cujos subitens estão no painel: continua depois de fechar, para a animação de saída mostrar o
   * mesmo conteúdo (057 RN-2).
   */
  protected readonly grupoNoPainel = signal<ItemDoMenu | null>(null);
  /** Posição do painel na janela (057 RN-1): o topo do grupo, à direita do menu lateral. */
  protected readonly topoDoPainel = signal(0);
  protected readonly esquerdaDoPainel = signal(0);
  private readonly painelDoGrupo = viewChild<ElementRef<HTMLElement>>('painelDoGrupo');
  /** O botão do grupo aberto, para devolver o foco no Esc e calcular a posição. */
  private botaoDoGrupo: HTMLElement | null = null;
  /** URL da página aberta, para o cabeçalho do grupo e o sino (038 RN-3 e RN-7). */
  private readonly urlAtual = signal('');
  /** Na tela de Alertas, o sino fica vermelho-claro (038 RN-7). */
  protected readonly naTelaDeAlertas = computed(() => this.urlAtual().startsWith('/alertas'));
  /**
   * Total de alertas do sino e do número do menu (016a; 033a, RN-13); nulo enquanto não chega ou se a
   * consulta falhar (sem número). Fica no serviço para a tela de Alertas atualizá-lo depois de anexar.
   */
  protected readonly totalDeAlertas = this.alertas.totalNoTopo;
  /** "Resumo diário por e-mail" no menu do usuário (020, RN-3): lido ao abrir o menu. */
  protected readonly escolhaDoResumo = signal<EscolhaDoResumo | null>(null);
  protected readonly estadoDoResumo = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly salvandoResumo = signal(false);
  protected readonly textosDoResumo = TEXTOS_DO_RESUMO;
  /** "Trocar de cliente" (050f, RN-4): o modal aberto, com a lista lida ao abrir. */
  protected readonly trocando = signal(false);
  protected readonly clientesDaTroca = signal<OpcaoDeEmpresa[]>([]);
  protected readonly ocupadoNaTroca = signal(false);
  protected readonly erroDaTroca = signal<string | null>(null);
  /** O cliente novo sendo carregado depois da troca (050f, RN-5), com a tela de carregamento do login. */
  protected readonly carregandoCliente = signal<string | null>(null);
  protected readonly falhaAoCarregar = signal(false);
  /** Uma contagem do sino por vez: o clique no menu e a navegação que ele causa pedem juntos. */
  private contando = false;

  ngOnInit(): void {
    this.urlAtual.set(this.router.url);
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
        // 057 RN-3: escolher um subitem (e navegar) fecha o painel.
        this.fecharGrupo();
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
    return this.grupoAberto() === item.rotulo;
  }

  /** O grupo fica destacado quando a página aberta é de um subitem dele, com o painel aberto ou não (057 RN-5). */
  protected comPaginaAtual(item: ItemDoMenu): boolean {
    return contemAUrl(item, this.urlAtual());
  }

  /**
   * Clique (ou Enter/Espaço) no grupo (057 RN-1 e RN-3): abre o painel ao lado, alinhado ao grupo; clicar de
   * novo fecha; abrir outro fecha o anterior. Pelo teclado (clique sem ponteiro), o foco vai ao primeiro
   * subitem (RN-4).
   */
  protected alternar(item: ItemDoMenu, evento: MouseEvent): void {
    if (this.aberto(item)) {
      this.fecharGrupo();
      return;
    }
    const botao = evento.currentTarget as HTMLElement;
    this.botaoDoGrupo = botao;
    this.grupoNoPainel.set(item);
    this.grupoAberto.set(item.rotulo);
    this.posicionarPainel(botao, null);
    const peloTeclado = evento.detail === 0;
    afterNextRender(
      () => {
        const painel = this.painelDoGrupo()?.nativeElement;
        if (!painel) {
          return;
        }
        this.posicionarPainel(botao, painel.offsetHeight);
        if (peloTeclado) {
          this.subitens()[0]?.focus();
        }
      },
      { injector: this.injetor },
    );
  }

  /** Com o menu lateral rolando, o painel acompanha o grupo (057 RN-1). */
  protected acompanharRolagem(): void {
    if (this.grupoAberto() !== null && this.botaoDoGrupo) {
      this.posicionarPainel(this.botaoDoGrupo, this.painelDoGrupo()?.nativeElement.offsetHeight ?? null);
    }
  }

  protected fecharGrupo(): void {
    this.grupoAberto.set(null);
  }

  protected escolherSubitem(): void {
    this.fecharGrupo();
    this.conferirSessao();
  }

  /** Esc fecha o que estiver aberto: o painel do grupo (foco volta ao grupo, 057 RN-3) ou o "Mais". */
  protected aoApertarEsc(): void {
    if (this.grupoAberto() !== null) {
      this.fecharGrupo();
      this.botaoDoGrupo?.focus();
      return;
    }
    this.fecharMais();
  }

  /** Clicar fora do painel e do grupo fecha o painel (057 RN-3). */
  protected cliqueNaJanela(evento: MouseEvent): void {
    if (this.grupoAberto() === null) {
      return;
    }
    const alvo = evento.target as Node | null;
    const painel = this.painelDoGrupo()?.nativeElement;
    if (alvo && (painel?.contains(alvo) || this.botaoDoGrupo?.contains(alvo))) {
      return;
    }
    this.fecharGrupo();
  }

  /**
   * Teclado no painel (057 RN-4): setas andam entre os subitens (dão a volta); Tab sai do painel e o fecha,
   * indo ao item do menu depois do grupo (Shift+Tab volta ao grupo).
   */
  protected teclaNoPainel(evento: KeyboardEvent): void {
    const itens = this.subitens();
    const atual = itens.indexOf(this.documento.activeElement as HTMLElement);
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      const passo = evento.key === 'ArrowDown' ? 1 : -1;
      const proximo = atual < 0 ? 0 : (atual + passo + itens.length) % itens.length;
      itens[proximo]?.focus();
      return;
    }
    if (evento.key === 'Home' || evento.key === 'End') {
      evento.preventDefault();
      (evento.key === 'Home' ? itens[0] : itens[itens.length - 1])?.focus();
      return;
    }
    if (evento.key === 'Tab') {
      evento.preventDefault();
      const grupo = this.botaoDoGrupo;
      this.fecharGrupo();
      if (evento.shiftKey) {
        grupo?.focus();
      } else {
        this.depoisDoGrupo(grupo)?.focus();
      }
    }
  }

  private subitens(): HTMLElement[] {
    const painel = this.painelDoGrupo()?.nativeElement;
    return painel ? Array.from(painel.querySelectorAll<HTMLElement>('.subitem')) : [];
  }

  /** O próximo elemento focável do menu lateral depois do grupo (ou o primeiro do topo, se for o último). */
  private depoisDoGrupo(grupo: HTMLElement | null): HTMLElement | null {
    if (!grupo) {
      return null;
    }
    const focaveis = Array.from(
      this.documento.querySelectorAll<HTMLElement>('aside.lateral nav [tabindex="0"], aside.lateral nav a[href], aside.lateral nav button, header.topo a[href], header.topo button'),
    );
    const indice = focaveis.indexOf(grupo);
    return indice >= 0 ? (focaveis[indice + 1] ?? null) : null;
  }

  /**
   * O topo do painel no do grupo, subindo se não couber na altura da janela (057 RN-1); à direita do menu
   * lateral, com 8 px de folga.
   */
  private posicionarPainel(botao: HTMLElement, alturaDoPainel: number | null): void {
    const caixa = botao.getBoundingClientRect();
    const lateral = botao.closest('aside')?.getBoundingClientRect();
    const janela = this.documento.defaultView?.innerHeight ?? 0;
    let topo = caixa.top;
    if (alturaDoPainel !== null && janela > 0 && topo + alturaDoPainel > janela - 8) {
      topo = Math.max(8, janela - 8 - alturaDoPainel);
    }
    this.topoDoPainel.set(Math.round(topo));
    this.esquerdaDoPainel.set(Math.round((lateral?.right ?? caixa.right) + 8));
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

  /** Ao abrir o menu do usuário: a escolha do resumo diário da própria pessoa (020, RN-3). */
  protected carregarResumo(): void {
    if (this.salvandoResumo()) {
      return;
    }
    // Sem a permissão de receber o resumo (050a), o menu do nome não mostra a escolha.
    if (!this.sessaoService.pode('receber_resumo_diario')) {
      this.escolhaDoResumo.set(null);
      this.estadoDoResumo.set('pronto');
      return;
    }
    if (this.escolhaDoResumo() === null) {
      this.estadoDoResumo.set('carregando');
    }
    this.resumoDiario.escolha().subscribe({
      next: (e) => {
        this.escolhaDoResumo.set(e);
        this.estadoDoResumo.set('pronto');
      },
      error: () => {
        this.escolhaDoResumo.set(null);
        this.estadoDoResumo.set('erro');
      },
    });
  }

  /**
   * Liga ou desliga o resumo da própria pessoa: o interruptor muda na hora e volta à posição anterior se a
   * gravação falhar (020, CA-11).
   */
  protected alternarResumo(): void {
    const atual = this.escolhaDoResumo();
    if (!atual || this.salvandoResumo()) {
      return;
    }
    const ligado = !atual.ligado;
    this.escolhaDoResumo.set({ ...atual, ligado });
    this.salvandoResumo.set(true);
    this.resumoDiario
      .gravar(ligado)
      .pipe(finalize(() => this.salvandoResumo.set(false)))
      .subscribe({
        next: (e) => {
          this.escolhaDoResumo.set(e);
          this.avisos.mostrar({
            texto: e.ligado ? TEXTOS_DO_RESUMO.ligado : TEXTOS_DO_RESUMO.desligado,
          });
        },
        error: () => {
          this.escolhaDoResumo.set(atual);
          this.avisos.mostrar({ texto: TEXTOS_DO_RESUMO.naoSalvou });
        },
      });
  }

  /** "Trocar de cliente" no menu do nome (050f, RN-4): abre o modal do login e lê a lista. */
  protected abrirTroca(): void {
    this.fecharGrupo();
    this.maisAberto.set(false);
    this.erroDaTroca.set(null);
    this.ocupadoNaTroca.set(false);
    this.clientesDaTroca.set([]);
    this.trocando.set(true);
    this.lerClientesDaTroca();
  }

  /** "Cancelar" ou Esc: continua na mesma tela e no mesmo cliente (050f, CA-6). */
  protected fecharTroca(): void {
    this.trocando.set(false);
  }

  /**
   * Passa a sessão para o cliente escolhido (050f, RN-5) e mostra "Carregando <cliente>…". Recusado (cliente
   * inativado ou vínculo desativado no meio do caminho), avisa no modal, relê a lista e continua no cliente atual
   * (RN-6).
   */
  protected trocarPara(cliente: OpcaoDeEmpresa): void {
    if (this.ocupadoNaTroca()) {
      return;
    }
    this.ocupadoNaTroca.set(true);
    this.erroDaTroca.set(null);
    this.sessaoService.escolherEmpresa(cliente.id).subscribe({
      next: (s) => {
        this.trocando.set(false);
        this.ocupadoNaTroca.set(false);
        this.carregarNovoCliente(s.empresa?.nome ?? cliente.nome);
      },
      error: (erro: HttpErrorResponse) => {
        this.ocupadoNaTroca.set(false);
        const problema = erro.error as Problema | null;
        this.erroDaTroca.set(
          erro.status === 403 && problema?.title ? problema.title : 'Não foi possível trocar de cliente agora.',
        );
        if (erro.status === 403) {
          this.lerClientesDaTroca();
          this.sessaoService.carregar().subscribe({ error: () => undefined });
        }
      },
    });
  }

  /**
   * Carrega o Início do novo cliente e abre a página de novo nele (050f, RN-5): painéis, modais, listas guardadas e
   * tudo o que era do cliente anterior saem da tela.
   */
  protected carregarNovoCliente(nome: string): void {
    this.falhaAoCarregar.set(false);
    this.carregandoCliente.set(nome);
    this.sessaoService.carregarInicio().subscribe({
      next: () => this.abrirOInicio(),
      error: () => this.falhaAoCarregar.set(true),
    });
  }

  /** Abre o Início numa página nova; separado para os testes. */
  protected abrirOInicio(): void {
    this.documento.location.assign('/inicio');
  }

  private lerClientesDaTroca(): void {
    this.sessaoService.clientes().subscribe({
      next: (lista) => this.clientesDaTroca.set(lista),
      error: () => this.erroDaTroca.set('Não foi possível carregar os clientes agora.'),
    });
  }

  protected sair(): void {
    this.carregandoCliente.set(null);
    this.trocando.set(false);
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
}

/** O grupo tem um subitem com a página aberta. */
function contemAUrl(item: ItemDoMenu, url: string): boolean {
  return !!item.filhos?.some((f) => f.rota && url.startsWith(f.rota));
}
