import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { AvisarUmProblema } from '../pendencias/avisar-um-problema';
import { podeAvisar } from '../pendencias/pendencia';
import { FOTO_DO_INICIO } from './foto-do-inicio';
import {
  Bloco,
  InicioService,
  ItemPrecisaDeVoce,
  LinhaDoDiario,
  Numero,
  PainelDoInicio,
  comMaiuscula,
  linhaDaData,
  rotaDoLink,
  rotuloDosPontos,
  saudacao,
  textoDoNumero,
  valorDoNumero,
} from './inicio-api';

/** De quanto em quanto tempo o Início se atualiza sozinho (polimento do Início, ADR-027). */
export const ATUALIZACAO_AUTOMATICA_MS = 60_000;

/** Quantas linhas do "Diário de hoje" aparecem antes de "Ver todas" (031b, RN-3; o design mostra 6). */
export const LINHAS_DO_DIARIO = 6;

/** Um atalho rápido (031, RN-13). */
interface Atalho {
  chave: 'avisar' | 'trocar' | 'abastecimento' | 'whatsapp';
  texto: string;
  /** Sem destino: esmaecido, com "Em breve". */
  emBreve: boolean;
}

/** Quem troca ônibus ou motorista na escala (015b). */
const TROCAM = ['administrador', 'diretor', 'trafego'];
/** Quem vê os motoristas (013a, RN-11): o atalho do WhatsApp manda a escala com os nomes. */
const VEEM_MOTORISTAS = ['administrador', 'diretor', 'administrativo', 'trafego'];

/**
 * Início da gestão no desenho do Home v2 (demanda 031): a foto com a saudação e a linha-resumo, os 4
 * cartões, "Agora na operação", "Diário de hoje" (031b), as Notificações e os Atalhos rápidos,
 * desenhados a partir de `GET /api/inicio`. Cada perfil vê só o que a resposta traz. A tela se atualiza
 * sozinha a cada minuto, sem o esqueleto e só com a aba visível.
 */
@Component({
  selector: 'mv-inicio',
  imports: [RouterLink, NgTemplateOutlet, SemPermissao],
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
  private readonly avisarUmProblema = inject(AvisarUmProblema);

  protected readonly foto = inject(FOTO_DO_INICIO);
  /** A foto não carregou: fica o fundo neutro do design (RN-2). */
  protected readonly fotoFalhou = signal(false);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'sem-permissao'>(
    'carregando',
  );
  protected readonly painel = signal<PainelDoInicio | null>(null);
  protected readonly esqueletos = [1, 2, 3, 4];

  private readonly perfil = computed(() => this.sessaoService.sessao()?.perfil?.codigo ?? '');

  /** "Bom dia, Sr. Lessa." ou, sem nome, "Bom dia." (RN-3). */
  protected readonly titulo = computed(() => {
    const nome = this.sessaoService.sessao()?.usuario.nome;
    const hora = saudacao(this.painel()?.atualizadoEm ?? this.relogio.agora().toISOString());
    return nome ? `${hora}, ${nome}.` : `${hora}.`;
  });
  /** "Terça-feira, 06 de outubro · 06:40". */
  protected readonly data = computed(() => {
    const p = this.painel();
    return p ? linhaDaData(p.atualizadoEm) : '';
  });

  private readonly precisa = computed(() =>
    this.painel()?.cartoes.find((c) => c.chave === 'precisa-de-voce'),
  );
  protected readonly itens = computed<ItemPrecisaDeVoce[]>(() => this.precisa()?.itens ?? []);
  protected readonly pontos = computed(() => rotuloDosPontos(this.itens().length));
  /** Os resumos, na ordem dos itens, separados por " · " (RN-5). */
  protected readonly resumos = computed(() =>
    this.itens().length === 0
      ? 'Nada precisa de atenção'
      : this.itens()
          .map((i) => i.resumo ?? i.rotulo)
          .join(' · '),
  );
  /** "/escala" ou, para a manutenção, a âncora das Notificações. */
  protected readonly destinoDaAtencao = computed(() => this.precisa()?.link?.rota ?? null);

  protected readonly viagens = computed(() => this.bloco('viagens'));
  protected readonly frota = computed(() => this.bloco('frota'));
  protected readonly vencimentos = computed(() => this.bloco('vencimentos'));
  /** "53 viagens hoje · 15 de 18 ônibus prontos", depois dos pontos (RN-4). */
  protected readonly restoDoResumo = computed(() =>
    [this.viagens()?.principal?.apoio, this.frota()?.principal?.apoio]
      .filter((n): n is Numero => !!n)
      .map((n) => textoDoNumero(n))
      .join(' · '),
  );
  protected readonly quadros = computed<Bloco[]>(
    () =>
      this.painel()
        ?.cartoes.find((c) => c.chave === 'agora-na-operacao')
        ?.blocos.filter((b) => !b.emBreve && b.principal) ?? [],
  );
  /** O bloco do "Diário de hoje"; nulo quando o perfil não o vê. */
  protected readonly diario = computed<Bloco | null>(
    () =>
      this.painel()
        ?.cartoes.find((c) => c.chave === 'diario-de-hoje')
        ?.blocos.find((b) => b.chave === 'diario') ?? null,
  );
  private readonly linhasDoDiario = computed<LinhaDoDiario[]>(() => this.diario()?.diario ?? []);
  /** "Ver todas" aberto: todas as linhas de hoje na própria lista (031b, RN-3). */
  protected readonly todasDoDiario = signal(false);
  protected readonly temMaisNoDiario = computed(
    () => this.linhasDoDiario().length > LINHAS_DO_DIARIO,
  );
  protected readonly linhasVisiveis = computed(() =>
    this.todasDoDiario() ? this.linhasDoDiario() : this.linhasDoDiario().slice(0, LINHAS_DO_DIARIO),
  );

  protected readonly atalhos = computed<Atalho[]>(() => {
    const perfil = this.perfil();
    const atalhos: Atalho[] = [];
    if (podeAvisar(perfil)) {
      atalhos.push({ chave: 'avisar', texto: 'Avisar um problema', emBreve: false });
    }
    if (TROCAM.includes(perfil)) {
      atalhos.push({ chave: 'trocar', texto: 'Trocar ônibus ou motorista', emBreve: false });
    }
    atalhos.push({ chave: 'abastecimento', texto: 'Lançar abastecimento', emBreve: true });
    if (VEEM_MOTORISTAS.includes(perfil)) {
      atalhos.push({ chave: 'whatsapp', texto: 'Mandar a escala no WhatsApp', emBreve: true });
    }
    return atalhos;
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
   * como estava (a hora do topo segue a da última resposta).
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

  private bloco(chave: string): Bloco | null {
    for (const c of this.painel()?.cartoes ?? []) {
      const b = c.blocos.find((x) => x.chave === chave && !x.emBreve);
      if (b) {
        return b;
      }
    }
    return null;
  }

  /** "4 em andamento · 2 chegaram atrasadas": os detalhes do bloco, na ordem. */
  protected descricao(b: Bloco): string {
    return b.detalhes.map((n) => textoDoNumero(n)).join(' · ');
  }

  protected valor(n: Numero): string {
    return valorDoNumero(n);
  }

  protected rota(link: string): { caminho: string; parametros: Record<string, string> } {
    return rotaDoLink(link);
  }

  protected ancora(link: string | null): boolean {
    return !!link && link.startsWith('#');
  }

  protected maiuscula(texto: string): string {
    return comMaiuscula(texto);
  }

  /** "Ver documentos: Ônibus 1011 está parado…" (RN-10). */
  protected nomeDaNotificacao(item: ItemPrecisaDeVoce): string {
    return `${item.acao}: ${item.texto}`;
  }

  /** Rola até uma seção da própria página ("#atencao", "#notificacoes"), sem sair da rota. */
  protected rolarPara(evento: Event, ancora: string): void {
    evento.preventDefault();
    const alvo = this.documento.getElementById(ancora.replace(/^#/, ''));
    alvo?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  protected alternarDiario(): void {
    this.todasDoDiario.update((todas) => !todas);
  }

  protected avisar(): void {
    void this.avisarUmProblema.abrir();
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
