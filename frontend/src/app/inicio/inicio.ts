import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { LinhaDoTempo } from './cartoes/linha-do-tempo';
import { MiniMapa } from './cartoes/mapa';
import {
  Bloco,
  Cartao,
  InicioService,
  LinkDoTitulo,
  Numero,
  PainelDoInicio,
  Trecho,
  linhaDaData,
  rotaDoLink,
  saudacao,
  textoDoNumero,
  trechosDaFrase,
  valorDoNumero,
} from './inicio-api';

/** De quanto em quanto tempo o Início se atualiza sozinho ("atualiza sozinho", design A1). */
export const ATUALIZACAO_AUTOMATICA_MS = 60_000;

/** Um cartão na tela: o lugar inteiro ou, em lugar "separado", um bloco dele (Frota, Motoristas). */
interface CartaoNaTela {
  chave: string;
  titulo: string;
  blocos: Bloco[];
  /** Vários blocos no mesmo cartão (Alertas e ocorrências): o "em breve" vira chip com o título. */
  composto: boolean;
  link: LinkDoTitulo | null;
}

/**
 * Início (Home) do A1, só para ver (demanda 019a): saudação, "Precisa de você agora" e os cartões
 * que o perfil vê, desenhados a partir de `GET /api/inicio`. O que ainda não tem dado aparece "Em
 * breve", sem número. Cada número com lista leva à lista já filtrada. Os cartões Viagens de hoje,
 * Em viagem agora, do mês anterior e dos próximos 30 dias têm a disposição do design; os outros são
 * genéricos. A tela se atualiza sozinha a cada minuto, sem o esqueleto.
 */
@Component({
  selector: 'mv-inicio',
  imports: [RouterLink, NgTemplateOutlet, SemPermissao, LinhaDoTempo, MiniMapa],
  templateUrl: './inicio.html',
  styleUrl: './inicio.scss',
})
export class Inicio implements OnInit {
  private readonly servico = inject(InicioService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly relogio = inject(Relogio);
  private readonly documento = inject(DOCUMENT);
  private readonly destruir = inject(DestroyRef);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'sem-permissao'>(
    'carregando',
  );
  protected readonly painel = signal<PainelDoInicio | null>(null);
  protected readonly esqueletos = [1, 2, 3, 4, 5, 6];

  protected readonly titulo = computed(() => {
    const nome = this.sessaoService.sessao()?.usuario.nome;
    const hora = saudacao(this.painel()?.atualizadoEm ?? this.relogio.agora().toISOString());
    return nome ? `${hora}, ${nome}` : hora;
  });
  protected readonly data = computed(() => {
    const p = this.painel();
    return p ? `${linhaDaData(p.atualizadoEm)} · atualiza sozinho` : '';
  });
  protected readonly itens = computed(
    () => this.painel()?.cartoes.find((c) => c.chave === 'precisa-de-voce')?.itens ?? [],
  );
  protected readonly cartoes = computed<CartaoNaTela[]>(() =>
    (this.painel()?.cartoes ?? []).filter((c) => c.chave !== 'precisa-de-voce').flatMap(naTela),
  );
  /** Sem o cartão Motoristas (manutenção), Alertas ocupa o espaço dele na linha da Frota. */
  protected readonly semMotoristas = computed(() => {
    const chaves = this.cartoes().map((c) => c.chave);
    return chaves.includes('frota') && !chaves.includes('motoristas');
  });

  ngOnInit(): void {
    this.carregar(true);
    const relogio = setInterval(() => this.atualizarSozinho(), ATUALIZACAO_AUTOMATICA_MS);
    this.destruir.onDestroy(() => clearInterval(relogio));
  }

  /** Carga com o esqueleto; ao abrir, aproveita a resposta que a tela de carregamento acabou de pedir. */
  protected carregar(aproveitar = false): void {
    this.estado.set('carregando');
    this.servico.carregar(aproveitar).subscribe({
      next: (p) => {
        this.painel.set(p);
        this.estado.set('pronto');
      },
      error: (erro: HttpErrorResponse) =>
        this.estado.set(erro.status === 403 ? 'sem-permissao' : 'erro'),
    });
  }

  /**
   * Atualização periódica, sem esqueleto: só com a tela pronta e a aba visível. Se falhar, a tela fica
   * como estava ("atualizado às" segue com a hora da última resposta).
   */
  private atualizarSozinho(): void {
    if (this.estado() !== 'pronto' || this.documento.visibilityState === 'hidden') {
      return;
    }
    this.servico.carregar().subscribe({
      next: (p) => this.painel.set(p),
      error: () => undefined,
    });
  }

  protected texto(n: Numero): string {
    return textoDoNumero(n);
  }

  protected valor(n: Numero): string {
    return valorDoNumero(n);
  }

  /** "a receber" vira "A receber" (rótulo dos quadros dos próximos 30 dias). */
  protected rotuloDoQuadro(n: Numero): string {
    return n.rotulo.charAt(0).toUpperCase() + n.rotulo.slice(1);
  }

  protected trechos(texto: string, destaques: readonly string[] | undefined): Trecho[] {
    return trechosDaFrase(texto, destaques ?? []);
  }

  protected segmentos(total: number, cheios: number): boolean[] {
    return Array.from({ length: total }, (_, i) => i < cheios);
  }

  protected rota(link: string): { caminho: string; parametros: Record<string, string> } {
    return rotaDoLink(link);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}

function naTela(c: Cartao): CartaoNaTela[] {
  if (c.separado) {
    return c.blocos.map((b) => ({
      chave: b.chave,
      titulo: b.titulo ?? c.titulo,
      blocos: [b],
      composto: false,
      link: null,
    }));
  }
  return [
    {
      chave: c.chave,
      titulo: c.titulo,
      blocos: c.blocos,
      composto: c.blocos.length > 1,
      link: c.link ?? null,
    },
  ];
}
