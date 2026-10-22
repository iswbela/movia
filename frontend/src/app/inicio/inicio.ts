import { DOCUMENT } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Observable, catchError, of } from 'rxjs';

import { AlertasService, PainelDeAlertas } from '../alertas/alertas-api';
import { SemPermissao } from '../casca/sem-permissao';
import { Relogio } from '../compartilhado/relogio';
import { Caixa } from '../financeiro/caixa';
import {
  FinanceiroService,
  ItemDeAtencao,
  PainelDoFinanceiro,
  itensDeAtencao,
  podeVerOFinanceiro,
} from '../financeiro/financeiro';
import { ManutencaoService, OrdemDeServico } from '../manutencao/manutencao';
import { MotoristaDaLista, MotoristasService } from '../motoristas/motorista';
import { SessaoService } from '../nucleo/sessao';
import { ResumoDaViagem, ViagensService } from '../viagens/viagem';
import { FOTO_DO_INICIO } from './foto-do-inicio';
import {
  Bloco,
  InicioService,
  ItemPrecisaDeVoce,
  Numero,
  PainelDoInicio,
  Severidade,
  comMaiuscula,
  linhaDaData,
  rotaDoLink,
  saudacao,
  textoDoNumero,
  valorDoNumero,
} from './inicio-api';
import {
  osEmAberto,
  resumoDaReceita,
  resumoDasViagens,
  resumoDoCaixa,
  resumoDosAlertas,
  resumoDosMotoristas,
  rotaDoDestino,
} from './painel-da-home';

/** De quanto em quanto tempo o Início se atualiza sozinho (polimento do Início, ADR-027). */
export const ATUALIZACAO_AUTOMATICA_MS = 60_000;

/** Quantos itens aparecem em "Últimos alertas" e em "O que precisa de atenção". */
export const ULTIMOS_ALERTAS = 5;
export const ITENS_DO_FINANCEIRO = 3;

/** O selo de "Últimos alertas": Crítico (vermelho), Atenção (laranja) ou Info (azul). */
const SELOS: Record<Severidade, { texto: string; cor: 'critico' | 'atencao' | 'info' }> = {
  BLOQUEANTE: { texto: 'Crítico', cor: 'critico' },
  CRITICO: { texto: 'Crítico', cor: 'critico' },
  ATENCAO: { texto: 'Atenção', cor: 'atencao' },
  NEUTRO: { texto: 'Info', cor: 'info' },
  POSITIVO: { texto: 'Info', cor: 'info' },
  INFORMATIVO: { texto: 'Info', cor: 'info' },
};

/** A resposta de um módulo, ou nula se o perfil não o vê ou se a leitura falhou: o quadro some. */
function ouNada<T>(leitura: Observable<T>): Observable<T | null> {
  return leitura.pipe(catchError(() => of(null)));
}

/**
 * Início no layout de painel (out/2026): a saudação com a faixa da marca, os 4 cartões (Alertas,
 * Manutenções, Viagens e Escalas), "Últimos alertas", "Viagens de hoje", Frota, Motoristas, "Alertas e
 * ocorrências" e, para quem vê o Financeiro, a receita, o que precisa de atenção, o fluxo de caixa e a
 * composição por cliente. `GET /api/inicio` desenha a página; os outros quadros leem a API do próprio
 * módulo e somem sem ela. A tela se atualiza sozinha a cada minuto, só com a aba visível.
 */
@Component({
  selector: 'mv-inicio',
  imports: [RouterLink, SemPermissao],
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
  private readonly alertasService = inject(AlertasService);
  private readonly viagensService = inject(ViagensService);
  private readonly manutencaoService = inject(ManutencaoService);
  private readonly motoristasService = inject(MotoristasService);
  private readonly financeiroService = inject(FinanceiroService);

  protected readonly foto = inject(FOTO_DO_INICIO);
  /** A foto não carregou: a faixa fica só com o fundo escuro. */
  protected readonly fotoFalhou = signal(false);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'sem-permissao'>(
    'carregando',
  );
  protected readonly painel = signal<PainelDoInicio | null>(null);
  protected readonly esqueletos = [1, 2, 3, 4];

  // Os quadros de cada módulo: nulos até chegar a resposta, ou sem ela.
  private readonly viagensDeHoje = signal<ResumoDaViagem[] | null>(null);
  private readonly ordens = signal<OrdemDeServico[] | null>(null);
  private readonly motoristas = signal<MotoristaDaLista[] | null>(null);
  private readonly alertas = signal<PainelDeAlertas | null>(null);
  private readonly financeiro = signal<PainelDoFinanceiro | null>(null);
  private readonly caixa = signal<Caixa | null>(null);

  private readonly perfil = computed(() => this.sessaoService.sessao()?.perfil?.codigo ?? '');
  protected readonly veFinanceiro = computed(() => podeVerOFinanceiro(this.perfil()));

  /** "Bom dia, Sr. Lessa" ou, sem nome, "Bom dia". */
  protected readonly titulo = computed(() => {
    const nome = this.sessaoService.sessao()?.usuario.nome;
    const hora = saudacao(this.painel()?.atualizadoEm ?? this.relogio.agora().toISOString());
    return nome ? `${hora}, ${nome}` : hora;
  });
  /** "Quinta-feira, 22 de outubro de 2026 · 10:32". */
  protected readonly data = computed(() => {
    const p = this.painel();
    return p ? linhaDaData(p.atualizadoEm) : '';
  });

  private readonly precisa = computed(() =>
    this.painel()?.cartoes.find((c) => c.chave === 'precisa-de-voce'),
  );
  protected readonly itens = computed<ItemPrecisaDeVoce[]>(() => this.precisa()?.itens ?? []);
  protected readonly ultimosAlertas = computed(() => this.itens().slice(0, ULTIMOS_ALERTAS));
  /** Quem abre a Escala recebe o link dela no cartão (015a, RN-8); a manutenção não. */
  protected readonly veEscala = computed(() => this.precisa()?.link?.rota === '/escala');

  protected readonly viagens = computed(() => this.bloco('viagens'));
  protected readonly frota = computed(() => this.bloco('frota'));
  /** Os em viagem agora (bloco "em-viagem" de "Agora na operação"). */
  protected readonly emViagem = computed(() => this.bloco('em-viagem')?.principal ?? null);
  /** O quarto cartão de quem não abre a Escala (a manutenção). */
  protected readonly vencimentos = computed(() => this.bloco('vencimentos'));
  /** As trocas de ônibus ou motorista registradas hoje no Diário; sem o Diário, nenhuma. */
  protected readonly alteracoesNaEscala = computed(
    () => this.bloco('diario')?.diario?.filter((l) => l.tipo === 'TROCA').length ?? 0,
  );
  /** "15 de 18 prontos" vira 83 (%), para a barra da Frota. */
  protected readonly prontosDaFrota = computed(() => {
    const p = this.frota()?.principal;
    const total = Number(/de (\d+)/.exec(p?.rotulo ?? '')?.[1] ?? 0);
    return p && total ? Math.round((p.valor / total) * 100) : 0;
  });

  protected readonly osAbertas = computed(() => {
    const os = this.ordens();
    return os ? osEmAberto(os) : null;
  });
  protected readonly resumoDeViagens = computed(() => {
    const v = this.viagensDeHoje();
    return v ? resumoDasViagens(v) : null;
  });
  protected readonly resumoDeMotoristas = computed(() => {
    const m = this.motoristas();
    return m ? resumoDosMotoristas(m) : null;
  });
  protected readonly resumoDeAlertas = computed(() => {
    const a = this.alertas();
    return a ? resumoDosAlertas(a) : null;
  });
  protected readonly receita = computed(() => {
    const f = this.financeiro();
    return f ? resumoDaReceita(f) : null;
  });
  protected readonly atencaoDoFinanceiro = computed<ItemDeAtencao[] | null>(() => {
    const f = this.financeiro();
    return f ? itensDeAtencao(f).slice(0, ITENS_DO_FINANCEIRO) : null;
  });
  protected readonly fluxoDeCaixa = computed(() => {
    const c = this.caixa();
    return c ? resumoDoCaixa(c) : null;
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
        this.carregarModulos();
      },
      error: (erro: HttpErrorResponse) =>
        this.estado.set(erro.status === 403 ? 'sem-permissao' : 'erro'),
    });
  }

  /** Os quadros de cada módulo, cada um por conta própria: o que falhar só some. */
  private carregarModulos(): void {
    ouNada(this.viagensService.listar('hoje')).subscribe((v) => this.viagensDeHoje.set(v));
    ouNada(this.manutencaoService.kanban()).subscribe((os) => this.ordens.set(os));
    ouNada(this.motoristasService.listar()).subscribe((m) => this.motoristas.set(m));
    ouNada(this.alertasService.listar()).subscribe((a) => this.alertas.set(a));
    if (this.veFinanceiro()) {
      ouNada(this.financeiroService.consultar()).subscribe((f) => this.financeiro.set(f));
      ouNada(this.financeiroService.caixa()).subscribe((c) => this.caixa.set(c));
    }
  }

  /**
   * Atualização periódica, sem esqueleto: só com a tela pronta e a aba visível. Se falhar, a tela fica
   * como estava (a hora do topo segue a da última resposta).
   */
  private atualizarSozinho(): void {
    if (this.estado() !== 'pronto' || this.documento.visibilityState === 'hidden') {
      return;
    }
    this.servico.carregar().subscribe({
      next: (p) => {
        this.painel.set(p);
        this.carregarModulos();
      },
      error: () => undefined,
    });
  }

  private bloco(chave: string): Bloco | null {
    for (const c of this.painel()?.cartoes ?? []) {
      const b = c.blocos.find((x) => x.chave === chave && !x.emBreve);
      if (b) {
        return b;
      }
    }
    return null;
  }

  protected valor(n: Numero): string {
    return valorDoNumero(n);
  }

  protected texto(n: Numero): string {
    return textoDoNumero(n);
  }

  protected rota(link: string): { caminho: string; parametros: Record<string, string> } {
    return rotaDoLink(link);
  }

  protected maiuscula(texto: string): string {
    return comMaiuscula(texto);
  }

  /**
   * Título e frase de uma linha de "Últimos alertas": o resumo e o texto; sem o resumo, o texto se parte no
   * primeiro ": " ("Ônibus 1011 está parado" e "licença de fretamento venceu em 30/09/2026.").
   */
  protected partesDoAlerta(item: ItemPrecisaDeVoce): { titulo: string; frase: string } {
    if (item.resumo) {
      return { titulo: comMaiuscula(item.resumo), frase: item.texto };
    }
    const i = item.texto.indexOf(': ');
    return i < 0
      ? { titulo: item.texto, frase: item.rotulo }
      : { titulo: item.texto.slice(0, i), frase: comMaiuscula(item.texto.slice(i + 2)) };
  }

  protected selo(item: ItemPrecisaDeVoce): { texto: string; cor: string } {
    return SELOS[item.severidade];
  }

  /** "Ver documentos: Ônibus 1011 está parado…" (RN-10). */
  protected nomeDaNotificacao(item: ItemPrecisaDeVoce): string {
    return `${item.acao}: ${item.texto}`;
  }

  protected rotaDoItem(item: ItemDeAtencao): string {
    return rotaDoDestino(item.destino);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
