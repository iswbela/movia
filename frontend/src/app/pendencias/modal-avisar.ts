import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { normalizar } from '../compartilhado/texto';
import { SessaoService } from '../nucleo/sessao';
import { EscolhaDoResponsavel } from './escolha-do-responsavel';
import {
  Alvo,
  CATEGORIAS,
  Categoria,
  Escolha,
  FALHA_AO_AVISAR,
  OpcaoDeAlvo,
  PendenciasService,
  Repetido,
  aceita,
  noComeco,
  problemaDaApi,
  responsavelPadrao,
  resumoDoAviso,
} from './pendencia';
import {
  Aplicada,
  Escolhas,
  NADA_MARCADO,
  Solucao,
  SolucaoService,
  escolhasIniciais,
  falhaAoAplicar,
  temOpcao,
  viagensDoPedido,
} from './solucao';
import { SolucaoAplicada } from './solucao-aplicada';
import { SolucaoSugerida } from './solucao-sugerida';

/** De onde o modal foi aberto: do topo (sem alvo) ou da ficha, com o ônibus ou o motorista. */
export interface DadosDoAviso {
  alvo?: Alvo;
}

/**
 * Como o modal fecha com o aviso gravado: o id e a mensagem ("Aviso registrado." ou "Feito: …").
 * `mostrado`: a mensagem já apareceu no modal (o fim do "Resolver agora").
 */
export interface FimDoAviso {
  id: string;
  mensagem: string;
  mostrado?: boolean;
}

type Passo = 'categoria' | 'alvo' | 'roda' | 'fechamento' | 'feito';

/**
 * "Avisar um problema" (016b, RN-3 a RN-8): o que aconteceu, com qual ônibus ou motorista (pulado
 * quando vem da ficha), se dá para rodar e o fechamento "Quem cuida?", com o prazo e o aviso repetido.
 * "Voltar" mantém o que já foi escolhido. Fecha com o aviso gravado.
 *
 * 016c: o fechamento vira a "Solução sugerida" (RN-1), com "Quem cuida?" e o prazo embaixo, "Só
 * registrar" (o aviso como na 016b) e "Resolver agora" (tudo numa transação, RN-6). Enquanto a solução
 * carrega ou se ela falha, "Só registrar" continua funcionando (CA-17).
 */
@Component({
  selector: 'mv-modal-avisar',
  imports: [EscolhaDoResponsavel, SolucaoSugerida, SolucaoAplicada],
  templateUrl: './modal-avisar.html',
  styleUrl: './modal-avisar.scss',
})
export class ModalAvisar {
  protected readonly dados = inject<DadosDoAviso>(DIALOG_DATA, { optional: true }) ?? {};
  protected readonly dialogo = inject<DialogRef<FimDoAviso>>(DialogRef);
  private readonly servico = inject(PendenciasService);
  private readonly solucoes = inject(SolucaoService);
  private readonly router = inject(Router);
  private readonly perfil = inject(SessaoService).sessao()?.perfil?.codigo;

  /** O alvo que já vem da ficha (RN-6: o passo 2 é pulado). */
  protected readonly alvoFixo = this.dados.alvo ?? null;

  protected readonly passo = signal<Passo>('categoria');
  protected readonly categoria = signal<Categoria | null>(null);
  protected readonly alvo = signal<Alvo | null>(this.alvoFixo);
  protected readonly impedeRodar = signal<boolean | null>(null);
  protected readonly observacao = signal('');
  protected readonly escolha = signal<Escolha | null>(null);

  protected readonly opcoes = signal<OpcaoDeAlvo[]>([]);
  protected readonly estadoDasOpcoes = signal<'nada' | 'carregando' | 'pronto' | 'erro'>('nada');
  protected readonly busca = signal('');

  protected readonly repetido = signal<Repetido | null>(null);
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly falha = signal<string | null>(null);
  protected readonly enviando = signal(false);

  // 016c: a solução sugerida.
  protected readonly estadoDaSolucao = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly solucao = signal<Solucao | null>(null);
  protected readonly escolhas = signal<Escolhas>(NADA_MARCADO);
  /** Recria o "Quem cuida?" quando a solução preenche o prazo (RN-3). */
  protected readonly versaoDaEscolha = signal(0);
  protected readonly aplicada = signal<Aplicada | null>(null);
  /** "Resolver agora" aparece quando a solução tem alguma opção que o perfil pode marcar (RN-17). */
  protected readonly podeResolver = computed(() => {
    const s = this.solucao();
    return this.estadoDaSolucao() === 'pronto' && !!s && temOpcao(s);
  });
  protected readonly algoMarcado = computed(() => {
    const e = this.escolhas();
    return e.trocar || e.abrirConserto;
  });

  /** Passo 1: sem "Motorista faltou" para a manutenção (RN-15); da ficha, só o que aceita o alvo (CA-3). */
  protected readonly categorias = computed(() =>
    CATEGORIAS.filter((c) => {
      if (this.alvoFixo) {
        return aceita(c, this.alvoFixo.tipo);
      }
      return this.perfil !== 'manutencao' || c.aceita !== 'motorista';
    }),
  );

  /** Passo 2: os que a categoria aceita e que batem com a busca, em grupos quando aceita os dois. */
  protected readonly grupos = computed(() => {
    const c = this.categoria();
    const busca = normalizar(this.busca());
    const filtradas = this.opcoes().filter(
      (o) => (!c || aceita(c, o.tipo)) && (!busca || normalizar(o.rotulo).includes(busca)),
    );
    const onibus = filtradas.filter((o) => o.tipo === 'veiculo');
    const motoristas = filtradas.filter((o) => o.tipo === 'motorista');
    const ambos = c?.aceita === 'ambos';
    return [
      { titulo: ambos ? 'Ônibus' : null, opcoes: onibus },
      { titulo: ambos ? 'Motoristas' : null, opcoes: motoristas },
    ].filter((g) => g.opcoes.length > 0);
  });

  /** "Dá para rodar?" ou, para o motorista, "Ele pode dirigir hoje?" (RN-5). */
  protected readonly pergunta = computed(() =>
    this.alvo()?.tipo === 'motorista' ? 'Ele pode dirigir hoje?' : 'Dá para rodar?',
  );

  protected readonly resumo = computed(() => {
    const c = this.categoria();
    const a = this.alvo();
    return c && a ? resumoDoAviso(a, c, !!this.impedeRodar()) : '';
  });

  protected readonly titulo = computed(() => {
    switch (this.passo()) {
      case 'categoria':
        return 'O que aconteceu?';
      case 'alvo':
        return 'Com qual ônibus ou motorista?';
      case 'roda':
        return this.pergunta();
      case 'feito':
        return 'Solução aplicada';
      default:
        return 'Solução sugerida';
    }
  });

  protected readonly noComeco = noComeco;
  protected readonly maximo = 500;

  protected escolherCategoria(c: Categoria): void {
    if (this.categoria()?.codigo !== c.codigo) {
      this.escolha.set(null);
      this.repetido.set(null);
    }
    this.categoria.set(c);
    const a = this.alvo();
    if (a && !this.alvoFixo && !aceita(c, a.tipo)) {
      this.alvo.set(null);
    }
    if (this.alvoFixo) {
      this.depoisDoAlvo();
    } else {
      this.irParaOsAlvos();
    }
  }

  protected escolherAlvo(a: OpcaoDeAlvo): void {
    if (this.alvo()?.id !== a.id) {
      this.repetido.set(null);
      if (this.alvo()?.tipo !== a.tipo) {
        this.escolha.set(null);
      }
    }
    this.alvo.set({ tipo: a.tipo, id: a.id, rotulo: a.rotulo });
    this.depoisDoAlvo();
  }

  protected responder(impede: boolean): void {
    this.impedeRodar.set(impede);
    this.abrirFechamento();
  }

  protected voltar(): void {
    switch (this.passo()) {
      case 'alvo':
        this.passo.set('categoria');
        break;
      case 'roda':
        this.passo.set(this.alvoFixo ? 'categoria' : 'alvo');
        break;
      case 'fechamento':
        if (this.categoria()?.codigo === 'motorista_faltou') {
          this.passo.set(this.alvoFixo ? 'categoria' : 'alvo');
        } else {
          this.passo.set('roda');
        }
        break;
    }
    this.falha.set(null);
  }

  protected carregarOpcoes(): void {
    this.estadoDasOpcoes.set('carregando');
    this.servico.alvos().subscribe({
      next: (opcoes) => {
        this.opcoes.set(opcoes);
        this.estadoDasOpcoes.set('pronto');
      },
      error: () => this.estadoDasOpcoes.set('erro'),
    });
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  /** "Ver o aviso" do aviso repetido (RN-8): fecha o modal e abre o painel do que já existe. */
  protected verOAviso(id: string): void {
    this.dialogo.close();
    void this.router.navigate(['/pendencias', id]);
  }

  protected mudouAEscolha(e: Escolha): void {
    this.escolha.set(e);
  }

  protected mudouAsEscolhas(e: Escolhas): void {
    this.escolhas.set(e);
  }

  /** A solução do aviso ainda não gravado (RN-1 a RN-5). */
  protected carregarSolucao(): void {
    const c = this.categoria();
    const a = this.alvo();
    if (!c || !a) {
      return;
    }
    this.estadoDaSolucao.set('carregando');
    this.solucoes.doRascunho(c.codigo, a, !!this.impedeRodar()).subscribe({
      next: (s) => {
        this.solucao.set(s);
        this.escolhas.set(escolhasIniciais(s));
        const escolha = this.escolha();
        if (s.prazoSugerido && escolha && !escolha.prazo) {
          this.escolha.set({ ...escolha, prazo: s.prazoSugerido });
          this.versaoDaEscolha.update((v) => v + 1);
        }
        this.estadoDaSolucao.set('pronto');
      },
      error: () => {
        this.solucao.set(null);
        this.escolhas.set(NADA_MARCADO);
        this.estadoDaSolucao.set('erro');
      },
    });
  }

  /**
   * "Resolver agora" (RN-6): grava o aviso e faz o que está marcado, numa transação. Um envio por vez:
   * dois cliques fazem as trocas uma vez só (CA-3). Escala mudada: a solução é recalculada (RN-7).
   */
  protected resolverAgora(): void {
    const c = this.categoria();
    const a = this.alvo();
    const escolha = this.escolha();
    const s = this.solucao();
    if (!c || !a || !escolha || !s || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    this.erros.set({});
    const observacao = this.observacao().trim();
    const escolhas = this.escolhas();
    this.solucoes
      .aplicar({
        aviso: {
          categoria: c.codigo,
          veiculoId: a.tipo === 'veiculo' ? a.id : null,
          motoristaId: a.tipo === 'motorista' ? a.id : null,
          impedeRodar: this.impedeRodar(),
          observacao: observacao || null,
          ...escolha,
        },
        ...escolhas,
        viagens: escolhas.trocar ? viagensDoPedido(s) : [],
      })
      .subscribe({
        next: (r) => {
          this.enviando.set(false);
          if (r.motoristas.length + r.clientes.length > 0) {
            this.aplicada.set(r);
            this.passo.set('feito');
          } else {
            this.dialogo.close({ id: r.pendencia, mensagem: r.mensagem });
          }
        },
        error: (e: HttpErrorResponse) => {
          this.enviando.set(false);
          const problema = problemaDaApi(e);
          if (e.status === 422 && problema.erros) {
            this.erros.set(problema.erros);
          }
          this.falha.set(falhaAoAplicar(e));
          if (e.status === 409) {
            this.carregarSolucao();
          }
        },
      });
  }

  /** O fim do "Resolver agora": "Ver o aviso" ou "Fechar". */
  protected terminar(verOAviso: boolean): void {
    const r = this.aplicada();
    if (!r) {
      return;
    }
    this.dialogo.close({ id: r.pendencia, mensagem: r.mensagem, mostrado: true });
    if (verOAviso) {
      void this.router.navigate(['/pendencias', r.pendencia]);
    }
  }

  /** "Só registrar" (o "Avisar" da 016b): um envio por vez, para dois cliques gravarem um aviso só (CA-1). */
  protected avisar(): void {
    const c = this.categoria();
    const a = this.alvo();
    const escolha = this.escolha();
    if (!c || !a || !escolha || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    this.erros.set({});
    const observacao = this.observacao().trim();
    this.servico
      .avisar({
        categoria: c.codigo,
        veiculoId: a.tipo === 'veiculo' ? a.id : null,
        motoristaId: a.tipo === 'motorista' ? a.id : null,
        impedeRodar: this.impedeRodar(),
        observacao: observacao || null,
        ...escolha,
      })
      .subscribe({
        next: (p) => this.dialogo.close({ id: p.id, mensagem: 'Aviso registrado.' }),
        error: (e: HttpErrorResponse) => {
          this.enviando.set(false);
          const problema = problemaDaApi(e);
          if (e.status === 422 && problema.erros) {
            this.erros.set(problema.erros);
            const doFechamento = ['responsavel', 'pessoa', 'prazo'];
            const outros = Object.entries(problema.erros).filter(
              ([k]) => !doFechamento.includes(k),
            );
            this.falha.set(outros.length ? outros[0][1] : null);
          } else if ((e.status === 404 || e.status === 403) && problema.title) {
            this.falha.set(problema.title);
          } else {
            this.falha.set(FALHA_AO_AVISAR);
          }
        },
      });
  }

  private irParaOsAlvos(): void {
    this.passo.set('alvo');
    if (this.estadoDasOpcoes() === 'nada' || this.estadoDasOpcoes() === 'erro') {
      this.carregarOpcoes();
    }
  }

  private depoisDoAlvo(): void {
    if (this.categoria()?.codigo === 'motorista_faltou') {
      // Não pergunta: ele não dirige (RN-5).
      this.impedeRodar.set(true);
      this.abrirFechamento();
    } else {
      this.passo.set('roda');
    }
  }

  private abrirFechamento(): void {
    const c = this.categoria()!;
    const a = this.alvo()!;
    if (!this.escolha()) {
      const padrao = responsavelPadrao(c.codigo, a.tipo);
      this.escolha.set(
        padrao === 'eu'
          ? { eu: true, papel: null, pessoaId: null, prazo: null }
          : { eu: false, papel: padrao, pessoaId: null, prazo: null },
      );
    }
    this.passo.set('fechamento');
    this.carregarSolucao();
    this.servico.repetido(c.codigo, a).subscribe({
      next: (r) => this.repetido.set(r),
      error: () => this.repetido.set(null),
    });
  }
}
