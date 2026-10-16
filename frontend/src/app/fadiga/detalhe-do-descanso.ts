import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { SessaoService } from '../nucleo/sessao';
import { IconeDoEvento } from './icone-do-evento';
import {
  DescansoDaFadiga as Descanso,
  FadigaService,
  horas,
  podeVerFadiga,
  textoDaViagem,
} from './fadiga-api';

/** Minutos desde a meia-noite de 01/01/1970 de um horário local "2026-10-06T07:25:00" (só para a régua). */
function minutos(local: string): number {
  return Date.parse(`${local.slice(0, 19)}Z`) / 60000;
}

/** "07:25" de "2026-10-06T07:25:00". */
function hora(local: string): string {
  return local.slice(11, 16);
}

/**
 * O descanso curto de um motorista num dia (demanda 045, RN-4 e CA-5): a frase, as viagens das 24 horas antes
 * da saída que definiu o valor numa régua de horas, com o descanso destacado, e o link para a Escala do dia.
 * Sem tratativa: resolve-se trocando o motorista na escala.
 */
@Component({
  selector: 'mv-detalhe-do-descanso',
  imports: [SemPermissao, IconeDoEvento, RouterLink],
  template: `
    @if (!permitido()) {
      <mv-sem-permissao (sair)="sair()" />
    } @else {
      <div class="pagina">
        <button type="button" class="voltar" (click)="voltar()">‹ Todos os eventos</button>
        @switch (estado()) {
          @case ('carregando') {
            <section
              class="cartao tabela-esqueleto"
              aria-busy="true"
              aria-label="Carregando o descanso"
            >
              <span></span><span></span>
            </section>
          }
          @case ('erro') {
            <section class="cartao estado" role="alert">
              <p>{{ mensagemDeErro() }}</p>
              <button type="button" class="botao" (click)="voltar()">Voltar</button>
            </section>
          }
          @default {
            @if (descanso(); as d) {
              <header class="cabecalho">
                <div class="titulo-do-evento">
                  <span class="icone"><mv-icone-do-evento tipo="descanso" /></span>
                  <div class="titulos">
                    <span class="subtitulo">Fadiga · Escala</span>
                    <h1>Descanso curto · {{ d.motorista }}</h1>
                  </div>
                </div>
                <div class="selos">
                  <span [class]="d.curto ? 'selo media' : 'selo tratado'">{{
                    d.curto ? 'Abaixo do mínimo' : 'Em dia'
                  }}</span>
                </div>
              </header>
              <p class="fatos">
                <span
                  >Descanso <b>{{ horas(d.minutos) }}</b></span
                >
                <span
                  >Mínimo <b>{{ horas(d.minimo) }}</b></span
                >
                <span
                  >Viagem <b>{{ textoDaViagem(d.viagem) }}</b></span
                >
              </p>
              <section class="cartao o-que-houve">
                <h2>O que houve</h2>
                <p>{{ d.frase }}</p>
              </section>
              <section class="cartao painel">
                <h3>Viagens de {{ d.motorista }} <span>horários previstos</span></h3>
                <div class="regua">
                  <div
                    class="faixa"
                    role="img"
                    [attr.aria-label]="'Descanso de ' + horas(d.minutos)"
                  >
                    <span
                      class="descanso"
                      [style.left.%]="posicao(d.de)"
                      [style.width.%]="posicao(d.ate) - posicao(d.de)"
                    ></span>
                    @for (v of d.viagens; track v.id) {
                      <span
                        class="viagem"
                        [style.left.%]="posicao(v.inicio)"
                        [style.width.%]="posicao(v.fim) - posicao(v.inicio)"
                        [attr.title]="v.numero + ' · ' + hora(v.inicio) + '–' + hora(v.fim)"
                      ></span>
                    }
                  </div>
                  <div class="marcas" aria-hidden="true">
                    @for (m of marcas(); track m.posicao) {
                      <span [style.left.%]="m.posicao">{{ m.texto }}</span>
                    }
                  </div>
                </div>
                <ul class="lista-de-viagens">
                  @for (v of d.viagens; track v.id) {
                    <li>
                      {{ v.inicio.slice(8, 10) }}/{{ v.inicio.slice(5, 7) }} {{ hora(v.inicio) }}–{{
                        hora(v.fim)
                      }}
                      · {{ textoDaViagem(v) }}
                    </li>
                  }
                </ul>
                <p class="rodape">
                  Em vermelho, o descanso que definiu o valor. Sem câmera: o sinal vem dos horários
                  da escala.
                </p>
                <a class="link" routerLink="/escala">Abrir a escala do dia</a>
              </section>
            }
          }
        }
      </div>
    }
  `,
  styleUrls: ['./fadiga.scss', './fadiga-detalhe.scss'],
})
export class DetalheDoDescanso {
  private readonly servico = inject(FadigaService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);

  protected readonly permitido = computed(() =>
    podeVerFadiga(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly descanso = signal<Descanso | null>(null);
  protected readonly mensagemDeErro = signal('');
  protected readonly horas = horas;
  protected readonly hora = hora;
  protected readonly textoDaViagem = textoDaViagem;

  /** Uma marca a cada 3 horas cheias na régua. */
  protected readonly marcas = computed(() => {
    const d = this.descanso();
    if (!d) {
      return [];
    }
    const de = minutos(d.reguaDe);
    const ate = minutos(d.reguaAte);
    const marcas: { posicao: number; texto: string }[] = [];
    for (let m = Math.ceil(de / 180) * 180; m <= ate; m += 180) {
      const h = Math.floor((m % 1440) / 60);
      marcas.push({
        posicao: ((m - de) / (ate - de)) * 100,
        texto: `${String(h).padStart(2, '0')}h`,
      });
    }
    return marcas;
  });

  constructor() {
    this.rota.paramMap.subscribe((p) => {
      const motorista = p.get('motorista');
      const dia = p.get('dia');
      if (motorista && dia && this.permitido()) {
        this.carregar(motorista, dia);
      }
    });
  }

  carregar(motorista: string, dia: string): void {
    this.estado.set('carregando');
    this.servico.descanso(motorista, dia).subscribe({
      next: (d) => {
        this.descanso.set(d);
        this.estado.set('pronto');
      },
      error: (erro: HttpErrorResponse) => {
        this.mensagemDeErro.set(
          erro.status === 404
            ? 'Não há descanso medido para este motorista no dia.'
            : 'Não foi possível carregar o descanso. Verifique sua conexão e tente de novo.',
        );
        this.estado.set('erro');
      },
    });
  }

  /** A posição na régua, em %, de um horário local. */
  protected posicao(local: string): number {
    const d = this.descanso();
    if (!d) {
      return 0;
    }
    const de = minutos(d.reguaDe);
    const ate = minutos(d.reguaAte);
    return Math.min(100, Math.max(0, ((minutos(local) - de) / (ate - de)) * 100));
  }

  protected voltar(): void {
    void this.router.navigate(['/fadiga']);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
