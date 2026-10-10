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
  Pendencia,
  PendenciasService,
  Repetido,
  aceita,
  noComeco,
  problemaDaApi,
  responsavelPadrao,
  resumoDoAviso,
} from './pendencia';

/** De onde o modal foi aberto: do topo (sem alvo) ou da ficha, com o ônibus ou o motorista. */
export interface DadosDoAviso {
  alvo?: Alvo;
}

type Passo = 'categoria' | 'alvo' | 'roda' | 'fechamento';

/**
 * "Avisar um problema" (016b, RN-3 a RN-8): o que aconteceu, com qual ônibus ou motorista (pulado
 * quando vem da ficha), se dá para rodar e o fechamento "Quem cuida?", com o prazo e o aviso repetido.
 * "Voltar" mantém o que já foi escolhido. Fecha com a pendência gravada.
 */
@Component({
  selector: 'mv-modal-avisar',
  imports: [EscolhaDoResponsavel],
  templateUrl: './modal-avisar.html',
  styleUrl: './modal-avisar.scss',
})
export class ModalAvisar {
  protected readonly dados = inject<DadosDoAviso>(DIALOG_DATA, { optional: true }) ?? {};
  protected readonly dialogo = inject<DialogRef<Pendencia>>(DialogRef);
  private readonly servico = inject(PendenciasService);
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
      default:
        return 'Quem cuida?';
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

  /** "Avisar": um envio por vez, para dois cliques gravarem uma pendência só (CA-1). */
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
        next: (p) => this.dialogo.close(p),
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
    this.servico.repetido(c.codigo, a).subscribe({
      next: (r) => this.repetido.set(r),
      error: () => this.repetido.set(null),
    });
  }
}
