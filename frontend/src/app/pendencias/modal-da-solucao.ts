import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';

import { Relogio } from '../compartilhado/relogio';
import { ParaEPrazo } from './para-e-prazo';
import {
  Alvo,
  CodigoDaCategoria,
  Escolha,
  FALHA_AO_SALVAR,
  Pendencia,
  PendenciasService,
  local,
  noComeco,
  problemaDaApi,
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
import {
  ESCALA_MUDOU,
  PROBLEMA_REGISTRADO,
  mensagemFinal,
  substitutoEmUso,
} from './textos-do-aviso';

/** Como o modal fecha: a mensagem final (041, RN-10) e se o aviso mudou (o painel recarrega). */
export interface FimDaSolucao {
  mensagem: string;
  mudou: boolean;
}

/**
 * "Ver solução sugerida" no painel de um aviso aberto (016c, RN-1), com a moldura do design e sem "← Voltar"
 * (041, RN-5): a mesma solução do "Avisar um problema", com o "Para" e o prazo do aviso. "Resolver agora" troca
 * quem cuida se mudou, com a versão que o painel mostrava, e faz o que está marcado, numa transação. "Só
 * registrar" deixa o aviso como está (com quem cuida trocado, se mudou, pelo "Trocar responsável" da 016b).
 */
@Component({
  selector: 'mv-modal-da-solucao',
  imports: [ParaEPrazo, SolucaoSugerida, SolucaoAplicada],
  template: `
    <div class="moldura larga" role="document">
      <header class="topo">
        <div class="linha-do-topo">
          <span class="rotulo-do-modal">{{
            aplicada()
              ? 'Reportar um problema'
              : 'Reportar um problema · cruzado com a escala de hoje às ' + horaDoCalculo()
          }}</span>
          <button type="button" class="fechar" aria-label="Fechar" (click)="fechar()">×</button>
        </div>
        <h2 id="mv-titulo-da-solucao-do-aviso" class="titulo-da-solucao">
          {{ aplicada() ? 'Solução aplicada' : 'Solução sugerida' }}
        </h2>
        @if (!aplicada()) {
          <p class="linha-do-alvo">
            <b>{{ pendencia.nomeDaCategoria }}</b> · {{ noComeco(pendencia.alvo.rotulo)
            }}{{ referencia() ? ' · ' + referencia() : '' }}
          </p>
        }
      </header>

      <div class="corpo corpo-da-solucao">
        @if (aplicada(); as r) {
          <mv-solucao-aplicada [aplicada]="r" />
        } @else {
          <mv-solucao-sugerida
            [estado]="estado()"
            [solucao]="solucao()"
            [escolhas]="escolhas()"
            [apto]="apto()"
            [categoria]="categoria"
            [alvo]="alvo"
            [impedeRodar]="pendencia.impedeRodar"
            [avisoNoTopo]="avisoNoTopo()"
            (mudou)="escolhas.set($event)"
            (mudouOApto)="apto.set($event)"
            (tentarDeNovo)="carregar()"
          >
            @if (estado() !== 'carregando') {
              <mv-para-e-prazo
                [inicial]="escolha()"
                [pessoaInicial]="pendencia.responsavel.pessoa"
                [erros]="erros()"
                (mudou)="escolha.set($event)"
              />
            }
          </mv-solucao-sugerida>
        }
      </div>

      @if (falhaNoRodape(); as mensagem) {
        <p class="falha" role="alert">{{ mensagem }}</p>
      }
      <footer class="rodape">
        @if (aplicada()) {
          <button type="button" class="botao-escuro" (click)="fechar()">Fechar</button>
        } @else {
          <button type="button" class="botao-cinza" [disabled]="enviando()" (click)="soRegistrar()">
            Só registrar
          </button>
          @if (podeResolver()) {
            <button
              type="button"
              class="botao-escuro"
              [disabled]="enviando() || !algoMarcado()"
              (click)="resolverAgora()"
            >
              {{ enviando() ? 'Aplicando…' : 'Resolver agora' }}
            </button>
          }
        }
      </footer>
    </div>
  `,
  styleUrl: './moldura-do-aviso.scss',
})
export class ModalDaSolucao implements OnInit {
  protected readonly pendencia = inject<Pendencia>(DIALOG_DATA);
  private readonly dialogo = inject<DialogRef<FimDaSolucao>>(DialogRef);
  private readonly servico = inject(SolucaoService);
  private readonly pendencias = inject(PendenciasService);
  private readonly relogio = inject(Relogio);

  protected readonly noComeco = noComeco;
  /** O modal só abre no aviso de problema: o painel esconde "Ver solução sugerida" no prazo (017b). */
  protected readonly categoria = this.pendencia.categoria as CodigoDaCategoria;
  protected readonly alvo: Alvo = {
    tipo: this.pendencia.alvo.tipo,
    id: this.pendencia.alvo.id,
    rotulo: this.pendencia.alvo.rotulo,
  };
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly solucao = signal<Solucao | null>(null);
  protected readonly escolhas = signal<Escolhas>(NADA_MARCADO);
  protected readonly apto = signal(0);
  protected readonly escolha = signal<Escolha>(this.escolhaAtual());
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly falha = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly aplicada = signal<Aplicada | null>(null);

  protected readonly podeResolver = computed(() => {
    const s = this.solucao();
    return !this.aplicada() && this.estado() === 'pronto' && !!s && temOpcao(s);
  });
  protected readonly algoMarcado = computed(
    () => this.escolhas().trocar || this.escolhas().abrirConserto,
  );
  protected readonly horaDoCalculo = computed(
    () => this.solucao()?.calculadaAs ?? local(this.relogio.agora()).slice(11, 16),
  );
  protected readonly referencia = computed(() => {
    const s = this.solucao();
    if (!s) {
      return '';
    }
    const r = s.referencia;
    return r?.linha ? `linha ${r.linha}${r.cliente ? ` · ${r.cliente}` : ''}` : 'sem viagem hoje';
  });
  protected readonly avisoNoTopo = computed(() =>
    this.falha() === ESCALA_MUDOU ? ESCALA_MUDOU : null,
  );
  protected readonly falhaNoRodape = computed(() => {
    const f = this.falha();
    return f && f !== ESCALA_MUDOU ? f : null;
  });

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.doAviso(this.pendencia.id).subscribe({
      next: (s) => {
        this.solucao.set(s);
        this.escolhas.set(escolhasIniciais(s));
        this.apto.set(0);
        if (s.prazoSugerido && !this.escolha().prazo) {
          this.escolha.set({ ...this.escolha(), prazo: s.prazoSugerido });
        }
        this.estado.set('pronto');
      },
      error: (e: HttpErrorResponse) => {
        this.solucao.set(null);
        this.escolhas.set(NADA_MARCADO);
        this.estado.set('erro');
        if (e.status === 409) {
          this.falha.set(problemaDaApi(e).title ?? null);
        }
      },
    });
  }

  protected resolverAgora(): void {
    const s = this.solucao();
    if (!s || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    this.erros.set({});
    const escolhas = this.escolhas();
    const escolha = this.escolha();
    const apto = this.apto();
    this.servico
      .aplicar({
        pendenciaId: this.pendencia.id,
        quemCuida: this.mudouQuemCuida() ? { versao: this.pendencia.versao, ...escolha } : null,
        ...escolhas,
        viagens: escolhas.trocar ? viagensDoPedido(s, apto) : [],
      })
      .subscribe({
        next: (r) => {
          this.enviando.set(false);
          const mensagem = mensagemFinal({
            campo: s.campo,
            substituto: escolhas.trocar ? substitutoEmUso(s, apto) : null,
            trocadas: escolhas.trocar ? s.afetadas : [],
            mensagens: r.motoristas.length + r.clientes.length,
            os: r.os?.numero ?? null,
            quemCuida: escolha,
            agora: this.relogio.agora(),
          });
          if (r.motoristas.length + r.clientes.length === 0) {
            this.dialogo.close({ mensagem, mudou: true });
          } else {
            this.aplicada.set({ ...r, mensagem });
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
            this.carregar();
          }
        },
      });
  }

  /** "Só registrar" (041, RN-5): o aviso fica como está; quem cuida trocado vai pelo "Trocar responsável". */
  protected soRegistrar(): void {
    if (this.enviando()) {
      return;
    }
    if (!this.mudouQuemCuida()) {
      this.dialogo.close({ mensagem: PROBLEMA_REGISTRADO, mudou: false });
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    this.erros.set({});
    this.pendencias.trocar(this.pendencia, this.escolha()).subscribe({
      next: () => this.dialogo.close({ mensagem: PROBLEMA_REGISTRADO, mudou: true }),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const problema = problemaDaApi(e);
        if (e.status === 422 && problema.erros) {
          this.erros.set(problema.erros);
        } else {
          this.falha.set(
            problema.title && e.status >= 400 && e.status < 500 ? problema.title : FALHA_AO_SALVAR,
          );
        }
      },
    });
  }

  protected fechar(): void {
    const r = this.aplicada();
    this.dialogo.close(r ? { mensagem: r.mensagem, mudou: true } : undefined);
  }

  private mudouQuemCuida(): boolean {
    return JSON.stringify(this.escolha()) !== JSON.stringify(this.escolhaAtual());
  }

  /** Quem cuida hoje, como a escolha da tela. */
  private escolhaAtual(): Escolha {
    const p = this.pendencia;
    return {
      eu: false,
      papel: p.responsavel.papel,
      pessoaId: p.responsavel.pessoaId,
      prazo: p.prazo ? local(new Date(p.prazo)) : null,
    };
  }
}
