import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import {
  Alerta,
  AlertasService,
  SEVERIDADES,
  SeveridadeDoAlerta,
  idDoAviso,
  infracaoDoAlerta,
  rotaDoDono,
} from '../alertas/alertas-api';

/** Quantas notificações o menu do sino mostra (057 RN-9). */
export const MAXIMO_NO_SINO = 10;

const ROTULOS: Record<SeveridadeDoAlerta, string> = {
  vencido: 'Vencido',
  critico: 'Crítico',
  atencao: 'Atenção',
  planejamento: 'Planejamento',
};

/** Uma linha do menu do sino: o alerta, o selo e o destino (o mesmo da linha na tela Alertas). */
export interface Notificacao {
  severidade: SeveridadeDoAlerta;
  rotuloDaSeveridade: string;
  texto: string;
  selo: string;
  rota: string[];
  parametros: Record<string, string> | null;
}

/**
 * As notificações mais urgentes, na ordem da tela Alertas (057 RN-9): vencido, crítico, atenção e planejamento;
 * dentro de cada grupo, a ordem do servidor. No máximo {@link MAXIMO_NO_SINO}.
 */
export function maisUrgentes(alertas: readonly Alerta[], maximo = MAXIMO_NO_SINO): Notificacao[] {
  return SEVERIDADES.flatMap((s) => alertas.filter((a) => a.severidade === s))
    .slice(0, maximo)
    .map((a) => ({
      severidade: a.severidade,
      rotuloDaSeveridade: ROTULOS[a.severidade],
      texto: a.texto,
      selo: seloDoAlerta(a),
      ...destinoDoAlerta(a),
    }));
}

/**
 * O destino da linha (057 RN-10), o mesmo do link da linha na tela Alertas (033a): o aviso, o espelho do ponto
 * no dia, a OS aberta da preventiva (sem OS, o plano na ficha) ou a ficha do dono na aba Documentos.
 */
export function destinoDoAlerta(a: Alerta): { rota: string[]; parametros: Record<string, string> | null } {
  const aviso = idDoAviso(a);
  if (aviso) {
    return { rota: ['/pendencias', aviso], parametros: null };
  }
  const infracao = infracaoDoAlerta(a);
  if (infracao) {
    return { rota: ['/ponto', infracao.motorista], parametros: { mes: infracao.mes, dia: infracao.dia } };
  }
  if (a.categoria === 'preventiva' && a.detalhe) {
    const os = a.detalhe.osAberta;
    return os
      ? { rota: ['/manutencao/os', os.id], parametros: null }
      : { rota: ['/onibus', a.donoId], parametros: { aba: 'problemas' } };
  }
  return { rota: [rotaDoDono(a)], parametros: { aba: 'documentos' } };
}

/**
 * O prazo no selo do revamp (057 RN-9), a partir do texto da tela Alertas: "venceu há 6 dias" → "Venceu há 6
 * dias", "9 dias" → "Vence em 9 dias", "faltam 420 km" → "Vence em 420 km", "vencida há 1.200 km" → "Venceu há
 * 1.200 km". No aviso, a situação ("Em andamento · Júlio Ramos (tráfego)"); o resto, com a inicial maiúscula.
 */
export function seloDoAlerta(a: Alerta): string {
  const prazo = a.prazo.trim();
  const p = prazo.toLowerCase();
  let m: RegExpMatchArray | null;
  if (p === 'venceu ontem' || p === 'vencida há 1 dia' || p === 'vencido há 1 dia') {
    return 'Venceu ontem';
  }
  if ((m = prazo.match(/^(?:venceu|vencida|vencido) há (.+)$/i))) {
    return `Venceu há ${m[1]}`;
  }
  if (p === 'vence hoje' || p === 'faltam 0 dias') {
    return 'Vence hoje';
  }
  if (p === '1 dia' || p === 'falta 1 dia' || p === 'vence amanhã') {
    return 'Vence amanhã';
  }
  if ((m = prazo.match(/^(?:faltam?|vence em) (.+)$/i)) || (m = prazo.match(/^(\d[\d.]* (?:dias|km))$/i))) {
    return `Vence em ${m[1]}`;
  }
  if (p.startsWith('sem data')) {
    return 'Sem data';
  }
  return prazo.charAt(0).toUpperCase() + prazo.slice(1);
}

/**
 * O sino do topo e o menu das notificações (057 RN-8 a RN-13): o número continua o da 033a (RN-13); o clique abre,
 * sem navegar, as notificações mais urgentes da tela Alertas, com "Acessar notificações" fixo no rodapé. O menu é
 * o do CDK, como o menu do nome (038): setas andam entre as linhas, Esc fecha e devolve o foco ao sino, clicar fora
 * fecha. A lista é a mesma consulta da tela Alertas, filtrada no servidor pelo perfil, e é lida a cada abertura.
 */
@Component({
  selector: 'mv-menu-do-sino',
  imports: [CdkMenuTrigger, CdkMenu, CdkMenuItem, RouterLink],
  templateUrl: './menu-do-sino.html',
  styleUrl: './menu-do-sino.scss',
})
export class MenuDoSino {
  private readonly alertas = inject(AlertasService);
  private readonly documento = inject(DOCUMENT);
  private readonly injetor = inject(Injector);

  /** Na tela de Alertas, o sino fica vermelho-claro (038 RN-7). */
  readonly naTela = input(false);

  /** O número do sino (016a; 033a, RN-13), da casca. */
  protected readonly total = this.alertas.totalNoTopo;
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly notificacoes = signal<Notificacao[]>([]);
  protected readonly totalDaLista = signal(0);
  protected readonly aberto = signal(false);
  protected readonly posicoes = signal<ConnectedPosition[]>(posicoesDoMenu(0));

  private readonly botao = viewChild.required<ElementRef<HTMLButtonElement>>('botao');
  private readonly tentar = viewChild<ElementRef<HTMLButtonElement>>('tentar');
  private readonly acessar = viewChild<ElementRef<HTMLAnchorElement>>('acessar');
  private readonly menu = viewChild(CdkMenu);
  private readonly gatilho = viewChild.required(CdkMenuTrigger);
  /** Cada abertura descarta a resposta de uma leitura anterior. */
  private leitura = 0;

  /**
   * Antes de abrir: no celular, o menu ocupa a largura da tela menos 16 px (RN-8) e o deslocamento o mantém
   * dentro dela, com o lado direito a 8 px da borda.
   */
  protected prepararPosicao(): void {
    const janela = this.documento.defaultView;
    const largura = janela?.innerWidth ?? 0;
    if (largura === 0 || largura > 768) {
      this.posicoes.set(posicoesDoMenu(0));
      return;
    }
    const direita = this.botao().nativeElement.getBoundingClientRect().right;
    this.posicoes.set(posicoesDoMenu(Math.round(largura - 8 - direita)));
  }

  /** Abriu: lê de novo (RN-11). */
  protected aoAbrir(): void {
    this.aberto.set(true);
    this.carregar();
  }

  protected aoFechar(): void {
    this.aberto.set(false);
    this.leitura++;
  }

  protected carregar(): void {
    const leitura = ++this.leitura;
    this.estado.set('carregando');
    this.alertas.listar().subscribe({
      next: (painel) => {
        if (leitura !== this.leitura) {
          return;
        }
        this.notificacoes.set(maisUrgentes(painel.alertas));
        this.totalDaLista.set(painel.alertas.length);
        // O total do cabeçalho e o número do sino são o mesmo (CA-9).
        this.total.set(painel.alertas.length);
        this.estado.set('pronto');
        this.focarNaPrimeiraLinha();
      },
      error: () => {
        if (leitura === this.leitura) {
          this.estado.set('erro');
          this.focarNoTentar();
        }
      },
    });
  }

  /**
   * "Tentar de novo" some enquanto lê: antes, o foco passa ao rodapé, porque o menu do CDK fecha quando o foco sai
   * dele (RN-11).
   */
  protected tentarDeNovo(): void {
    if (this.documento.activeElement === this.tentar()?.nativeElement) {
      this.acessar()?.nativeElement.focus();
    }
    this.carregar();
  }

  /** Esc com o foco ainda no sino (antes de a lista chegar) também fecha (RN-12). */
  protected escNoSino(): void {
    if (this.aberto()) {
      this.gatilho().close();
    }
  }

  /** Na falha, com o foco no sino ou no rodapé, ele vai para "Tentar de novo" (RN-11). */
  private focarNoTentar(): void {
    afterNextRender(
      () => {
        if (this.aberto() && this.focoNoSinoOuNoRodape()) {
          this.tentar()?.nativeElement.focus();
        }
      },
      { injector: this.injetor },
    );
  }

  private focoNoSinoOuNoRodape(): boolean {
    const ativo = this.documento.activeElement;
    return (
      ativo === this.botao().nativeElement ||
      (ativo instanceof HTMLElement && (ativo.classList.contains('acessar') || ativo.classList.contains('tentar')))
    );
  }

  /**
   * Quando a lista chega com o menu aberto e o foco no sino ou no rodapé (o único item enquanto carrega), o foco
   * vai para a primeira linha, para as setas andarem a partir dela (RN-12).
   */
  private focarNaPrimeiraLinha(): void {
    afterNextRender(
      () => {
        if (this.aberto() && this.notificacoes().length > 0 && this.focoNoSinoOuNoRodape()) {
          this.menu()?.focusFirstItem('program');
        }
      },
      { injector: this.injetor },
    );
  }

  protected rotuloDoSino(): string {
    const total = this.total();
    return total === null ? 'Alertas' : `Alertas: ${total}`;
  }
}

/** Sob o sino, alinhado à direita (RN-8); no celular, com o deslocamento que o mantém na tela. */
function posicoesDoMenu(deslocamento: number): ConnectedPosition[] {
  return [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 8, offsetX: deslocamento },
  ];
}
