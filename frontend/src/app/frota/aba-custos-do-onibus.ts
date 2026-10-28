import { Component, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { ManutencaoDoOnibus } from '../manutencao/manutencao';
import { graficosDosCustos } from './graficos-dos-custos';
import { custosDaOficina } from './problemas-e-consertos';

/**
 * A aba Custos da ficha do ônibus (demanda 042, RN-17): só a oficina, com o mês anterior (fechado) e o ano
 * até ele, a partir da manutenção do ônibus que a ficha já carrega (sem rota nova). Diesel e custo por km
 * entram quando o sistema registrar o abastecimento.
 *
 * 055: os gráficos dos 12 meses até o atual: "Gasto por mês" (peças e mão de obra, com o detalhe ao passar o
 * mouse ou focar a barra), "Para onde foi" (corretiva e preventiva; própria e terceirizada) e os 5 consertos mais
 * caros, cada um abrindo a OS sobre a ficha. Cada gráfico tem título e um resumo em texto para leitor de tela.
 */
@Component({
  selector: 'mv-aba-custos-do-onibus',
  imports: [RouterLink],
  template: `
    @switch (estado()) {
      @case ('carregando') {
        <div class="esqueleto" aria-busy="true" aria-label="Carregando os custos">
          <span class="barra curta"></span>
          <span class="barra"></span>
          <span class="barra grafico-esqueleto"></span>
        </div>
      }
      @case ('erro') {
        <div class="erro" role="alert">
          <p>Não foi possível carregar. Verifique sua conexão e tente de novo.</p>
          <button type="button" class="tentar" (click)="tentarDeNovo.emit()">Tentar de novo</button>
        </div>
      }
      @default {
        @if (custos(); as c) {
          <div class="titulo-da-aba">
            <h2>{{ c.titulo }}</h2>
            <span class="subtitulo">{{ c.subtitulo }}</span>
          </div>
          <div class="quadros">
            <div class="quadro">
              <span class="rotulo">Oficina no mês</span>
              <span class="valor">{{ c.noMes }}</span>
              <span class="apoio">{{ c.apoioDoMes }}</span>
            </div>
            <div class="quadro">
              <span class="rotulo">Oficina no ano</span>
              <span class="valor">{{ c.noAno }}</span>
              <span class="apoio">{{ c.apoioDoAno }}</span>
            </div>
          </div>
          <span class="nota">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8h.01M11 12h1v5h1" />
            </svg>
            Diesel e custo por km entram quando o sistema registrar o abastecimento.
          </span>
          @if (graficos(); as g) {
            <!-- 055: os 12 meses até o atual (parcial), com o total e a média por mês fechado (RN-2). -->
            <div class="resumo-dos-12-meses">
              <span><span class="rotulo">Últimos 12 meses</span> <b>{{ g.total }}</b></span>
              <span><span class="rotulo">Média por mês fechado</span> <b>{{ g.media }}</b></span>
              @if (g.semCusto; as nota) {
                <span class="sem-custo">{{ nota }}</span>
              }
            </div>
            @if (g.vazio) {
              <p class="vazio" role="status">Nenhum conserto com custo nos últimos 12 meses.</p>
            } @else {
              <div class="graficos">
                <section class="grafico" aria-labelledby="titulo-gasto-por-mes">
                  <h3 id="titulo-gasto-por-mes">Gasto por mês</h3>
                  <p class="mv-somente-leitor">{{ g.resumoDoMes }}</p>
                  <div class="legenda" aria-hidden="true">
                    <span><span class="marca pecas"></span>Peças</span>
                    <span><span class="marca mao-de-obra"></span>Mão de obra</span>
                  </div>
                  <div class="barras" (mouseleave)="mesEmFoco.set(null)">
                    @for (m of g.meses; track m.chave; let i = $index) {
                      <div
                        class="coluna"
                        tabindex="0"
                        role="img"
                        [class.parcial]="m.parcial"
                        [attr.aria-label]="m.detalhe + (m.parcial ? ' (parcial)' : '')"
                        (mouseenter)="mesEmFoco.set(i)"
                        (focus)="mesEmFoco.set(i)"
                        (blur)="mesEmFoco.set(null)"
                      >
                        <div class="pilha" [style.height.%]="m.altura">
                          <div class="parte mao-de-obra" [style.flex-grow]="m.maoDeObra"></div>
                          <div class="parte pecas" [style.flex-grow]="m.pecas"></div>
                        </div>
                        @if (mesEmFoco() === i) {
                          <div class="dica" role="tooltip">{{ m.detalhe }}</div>
                        }
                      </div>
                    }
                  </div>
                  <div class="meses" aria-hidden="true">
                    @for (m of g.meses; track m.chave) {
                      <span [class.parcial]="m.parcial">
                        {{ m.curto }}
                        @if (m.ano) {
                          <small>{{ m.ano }}</small>
                        }
                        @if (m.parcial) {
                          <small>parcial</small>
                        }
                      </span>
                    }
                  </div>
                </section>

                <section class="grafico" aria-labelledby="titulo-para-onde-foi">
                  <h3 id="titulo-para-onde-foi">Para onde foi</h3>
                  <p class="mv-somente-leitor">{{ g.resumoDaDivisao }}</p>
                  @for (divisao of [g.porTipo, g.porOficina]; track $index) {
                    <div class="divisao">
                      <div class="barra-100" aria-hidden="true">
                        @for (f of divisao; track f.rotulo; let j = $index) {
                          <span [class]="'fatia fatia-' + j" [style.width.%]="f.largura"></span>
                        }
                      </div>
                      <ul class="fatias">
                        @for (f of divisao; track f.rotulo; let j = $index) {
                          <li>
                            <span [class]="'marca fatia-' + j" aria-hidden="true"></span>
                            <span class="nome-da-fatia">{{ f.rotulo }}</span>
                            <b>{{ f.texto }}</b>
                            <span class="porcentagem">{{ f.porcentagem }}</span>
                          </li>
                        }
                      </ul>
                    </div>
                  }
                </section>
              </div>

              <section class="caros" aria-labelledby="titulo-mais-caros">
                <h3 id="titulo-mais-caros">Os consertos mais caros</h3>
                <ul>
                  @for (c of g.caros; track c.id) {
                    <li>
                      <a [routerLink]="['/onibus', onibus(), 'os', c.id]">
                        <b>{{ c.numero }}</b>
                        <span class="data">{{ c.conclusao }}</span>
                        <span class="tipo">{{ c.tipo }}</span>
                        <span class="descricao">{{ c.descricao }}</span>
                        <b class="valor">{{ c.valor }}</b>
                      </a>
                    </li>
                  }
                </ul>
              </section>
            }
          }
        }
      }
    }
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 16px;
      font: 400 14px/1.5 var(--mv-fonte);
      color: var(--mv-texto);
    }

    .titulo-da-aba {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }

    h2 {
      margin: 0;
      font: 600 18px/1.3 var(--mv-fonte);
    }

    .subtitulo,
    .apoio,
    .nota {
      font-size: 13px;
      color: var(--mv-texto-apoio);
    }

    .quadros {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 16px;
    }

    .quadro {
      display: flex;
      flex-direction: column;
      gap: 6px;
      padding: 18px 20px;
      border: 1px solid var(--mv-pc-quadro-borda);
      border-radius: 16px;
    }

    .rotulo {
      font-weight: 500;
      color: var(--mv-texto-apoio);
    }

    .valor {
      font-size: 28px;
      font-weight: 600;
      line-height: 1.1;
      font-variant-numeric: tabular-nums;
    }

    .nota {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .esqueleto {
      display: flex;
      flex-direction: column;
      gap: 10px;

      .barra {
        display: block;
        height: 96px;
        border-radius: 16px;
        background: var(--mv-lista-esqueleto);

        &.curta {
          width: 40%;
          height: 24px;
        }

        &.grafico-esqueleto {
          height: 220px;
        }
      }
    }

    /* 055: os gráficos, no padrão de Relatórios (039). */
    .resumo-dos-12-meses {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 8px 24px;

      .rotulo {
        color: var(--mv-texto-apoio);
      }

      b {
        font-size: 16px;
        font-variant-numeric: tabular-nums;
      }
    }

    .sem-custo,
    .vazio {
      color: var(--mv-texto-apoio);
    }

    .vazio {
      margin: 0;
      padding: 18px 20px;
      border: 1px dashed var(--mv-pc-quadro-borda);
      border-radius: 16px;
    }

    .graficos {
      display: grid;
      grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
      align-items: stretch;
      gap: 16px;
    }

    .grafico,
    .caros {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 18px 20px;
      border: 1px solid var(--mv-pc-quadro-borda);
      border-radius: 16px;
    }

    h3 {
      margin: 0;
      font: 600 16px/1.3 var(--mv-fonte);
    }

    .legenda {
      display: flex;
      gap: 16px;

      span {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
    }

    .marca {
      display: inline-block;
      width: 12px;
      height: 12px;
      border-radius: 3px;
    }

    /* Peças em grafite cheio e mão de obra em listras: a cor não é a única diferença (RN-7). */
    .pecas {
      background: var(--mv-lista-grafite);
    }

    .mao-de-obra {
      background: repeating-linear-gradient(45deg, var(--mv-cor-marca) 0 3px, var(--mv-cor-marca-desabilitada) 3px 6px);
    }

    .barras {
      position: relative;
      display: flex;
      align-items: flex-end;
      gap: 6px;
      height: 200px;
      border-bottom: 1px solid var(--mv-pc-quadro-borda);
    }

    .coluna {
      position: relative;
      flex: 1;
      height: 100%;
      display: flex;
      justify-content: center;
      align-items: flex-end;

      &:focus-visible {
        outline: 2px solid var(--mv-cor-marca);
        outline-offset: 2px;
        border-radius: 4px;
      }

      &.parcial .pilha {
        opacity: 0.6;
      }
    }

    .pilha {
      width: 100%;
      max-width: 28px;
      display: flex;
      flex-direction: column;
      border-radius: 5px 5px 2px 2px;
      overflow: hidden;

      .parte {
        flex-basis: 0;
        min-height: 0;
      }
    }

    .dica {
      position: absolute;
      bottom: calc(100% + 8px);
      left: 50%;
      z-index: 5;
      width: max-content;
      max-width: 260px;
      padding: 8px 12px;
      border-radius: 10px;
      background: var(--mv-lista-grafite);
      color: var(--mv-cor-branco);
      font-size: 14px;
      transform: translateX(-50%);
      pointer-events: none;
    }

    .coluna:first-child .dica {
      left: 0;
      transform: none;
    }

    .coluna:last-child .dica {
      left: auto;
      right: 0;
      transform: none;
    }

    .meses {
      display: flex;
      gap: 6px;

      span {
        flex: 1;
        display: flex;
        flex-direction: column;
        align-items: center;
        min-width: 0;
        color: var(--mv-texto-apoio);
        font-size: 14px;
      }

      small {
        font-size: 14px;
        font-weight: 600;
      }
    }

    .divisao {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .barra-100 {
      display: flex;
      height: 14px;
      overflow: hidden;
      border-radius: 999px;
      background: var(--mv-lista-esqueleto);
    }

    .fatia-0 {
      background: var(--mv-lista-grafite);
    }

    .fatia-1 {
      background: repeating-linear-gradient(45deg, var(--mv-cor-marca) 0 3px, var(--mv-cor-marca-desabilitada) 3px 6px);
    }

    .fatias {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;

      li {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .nome-da-fatia {
        flex: 1;
      }

      .porcentagem {
        min-width: 56px;
        text-align: right;
        color: var(--mv-texto-apoio);
        font-variant-numeric: tabular-nums;
      }
    }

    .caros ul {
      display: flex;
      flex-direction: column;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .caros a {
      display: grid;
      grid-template-columns: 90px 100px 100px minmax(0, 1fr) auto;
      align-items: center;
      gap: 12px;
      padding: 10px 0;
      border-top: 1px solid var(--mv-lista-divisor);
      color: inherit;
      text-decoration: none;

      &:hover .descricao {
        text-decoration: underline;
      }

      &:focus-visible {
        outline: 2px solid var(--mv-cor-marca);
        outline-offset: 2px;
      }
    }

    .caros li:first-child a {
      border-top: 0;
    }

    .descricao {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .data,
    .tipo {
      color: var(--mv-texto-apoio);
    }

    .valor {
      font-variant-numeric: tabular-nums;
    }

    @media (max-width: 900px) {
      .graficos {
        grid-template-columns: minmax(0, 1fr);
      }

      .caros a {
        grid-template-columns: auto minmax(0, 1fr) auto;

        .data,
        .tipo {
          display: none;
        }
      }
    }

    .erro {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;

      p {
        margin: 0;
        color: var(--mv-texto-secundario);
      }
    }

    .tentar {
      height: 40px;
      padding: 0 14px;
      border: 1px solid var(--mv-borda);
      border-radius: 10px;
      background: var(--mv-cor-branco);
      font: 500 14px/1 var(--mv-fonte);
      color: var(--mv-texto);
      cursor: pointer;
    }
  `,
})
export class AbaCustosDoOnibus {
  readonly estado = input.required<'carregando' | 'pronto' | 'erro'>();
  readonly manutencao = input<ManutencaoDoOnibus | null>(null);
  /** O id do ônibus, para abrir a OS sobre a ficha (055, RN-5). */
  readonly onibus = input('');
  readonly tentarDeNovo = output<void>();

  private readonly relogio = inject(Relogio);

  protected readonly custos = computed(() => {
    const m = this.manutencao();
    return m ? custosDaOficina(m, this.relogio.agora()) : null;
  });

  /** Os gráficos dos 12 meses (055). */
  protected readonly graficos = computed(() => {
    const m = this.manutencao();
    return m ? graficosDosCustos(m, this.relogio.agora()) : null;
  });

  /** A barra com o detalhe aberto (RN-3). */
  protected readonly mesEmFoco = signal<number | null>(null);
}
