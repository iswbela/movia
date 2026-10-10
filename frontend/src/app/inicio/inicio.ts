import { NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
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
  Numero,
  PainelDoInicio,
  linhaDaData,
  rotaDoLink,
  saudacao,
  valorDoNumero,
} from './inicio-api';

/** Um cartão na tela: o lugar inteiro ou, em lugar "separado", um bloco dele (Frota, Motoristas). */
interface CartaoNaTela {
  chave: string;
  titulo: string;
  blocos: Bloco[];
  /** Vários blocos no mesmo cartão (Alertas e ocorrências): o "em breve" vira chip com o título. */
  composto: boolean;
}

/**
 * Início (Home) do A1, só para ver (demanda 019a): saudação, "Precisa de você agora" e os cartões
 * que o perfil vê, desenhados de forma genérica a partir de `GET /api/inicio`. O que ainda não tem
 * dado aparece "Em breve", sem número. Cada número com lista leva à lista já filtrada.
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
    return p ? linhaDaData(p.atualizadoEm) : '';
  });
  protected readonly itens = computed(
    () => this.painel()?.cartoes.find((c) => c.chave === 'precisa-de-voce')?.itens ?? [],
  );
  protected readonly cartoes = computed<CartaoNaTela[]>(() =>
    (this.painel()?.cartoes ?? []).filter((c) => c.chave !== 'precisa-de-voce').flatMap(naTela),
  );

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.carregar().subscribe({
      next: (p) => {
        this.painel.set(p);
        this.estado.set('pronto');
      },
      error: (erro: HttpErrorResponse) =>
        this.estado.set(erro.status === 403 ? 'sem-permissao' : 'erro'),
    });
  }

  protected texto(n: Numero): string {
    return `${valorDoNumero(n)} ${n.rotulo}`;
  }

  protected valor(n: Numero): string {
    return valorDoNumero(n);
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
    }));
  }
  return [{ chave: c.chave, titulo: c.titulo, blocos: c.blocos, composto: c.blocos.length > 1 }];
}
