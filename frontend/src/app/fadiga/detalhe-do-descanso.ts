import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { IconeDoEvento } from './icone-do-evento';
import {
  DescansoDaFadiga as Descanso,
  FadigaService,
  ItemDaFadiga,
  SITUACOES,
  ViagemNaRegua,
  horas,
  nomeDaViagem,
  podeVerFadiga,
  rotuloDoTipo,
  textoDoQuando,
} from './fadiga-api';

/** Minutos desde a meia-noite de 01/01/1970 de um horário local "2026-10-06T07:25:00" (só para a régua). */
function minutos(local: string): number {
  return Date.parse(`${local.slice(0, 19)}Z`) / 60000;
}

/** "07:25" de "2026-10-06T07:25:00". */
function hora(local: string): string {
  return local.slice(11, 16);
}

/** "Volta 046 · linha 101 B". */
function nomeComLinha(
  v: Pick<ViagemNaRegua, 'numero' | 'sentido' | 'tipo' | 'linha' | 'turno'>,
): string {
  const nome = nomeDaViagem({ id: '', ...v });
  const linha = [v.linha, v.turno].filter(Boolean).join(' ');
  return `${nome.charAt(0).toUpperCase()}${nome.slice(1)}${linha ? ` · linha ${linha}` : ''}`;
}

interface LinhaDaRegua {
  chave: string;
  dia: string;
  nome: string;
  apoio: string;
  horario: string;
  classe: '' | 'maior-descanso' | 'afetada';
}

/**
 * O descanso curto de um motorista num dia (demandas 045, RN-4, e 045c, RN-15): a frase e quanto faltou, a régua
 * das 24 horas antes da saída com as viagens e o maior descanso, e a lateral com "Como resolver", a regra e os
 * outros sinais do motorista. Sem tratativa: resolve-se trocando o motorista na escala.
 */
@Component({
  selector: 'mv-detalhe-do-descanso',
  imports: [SemPermissao, IconeDoEvento, RouterLink],
  template: `
    @if (!permitido()) {
      <mv-sem-permissao (sair)="sair()" />
    } @else {
      <div class="pagina">
        <nav class="topo-do-detalhe" aria-label="Navegação dos eventos">
          <a class="voltar" routerLink="/fadiga">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
            Todos os eventos
          </a>
        </nav>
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
              <a class="botao" routerLink="/fadiga">Voltar</a>
            </section>
          }
          @default {
            @if (descanso(); as d) {
              <header class="cabecalho-do-evento">
                <span class="quadro-do-tipo grande escala"
                  ><mv-icone-do-evento tipo="descanso"
                /></span>
                <div class="titulos">
                  <span class="subtitulo">Fadiga · Calculado pela escala</span>
                  <h1>Descanso curto · {{ d.motorista }}</h1>
                </div>
                <div class="selos">
                  @if (d.curto) {
                    <span class="selo media">Média</span>
                    <span class="selo escala">{{ naEscala() }}</span>
                  } @else {
                    <span class="selo tratado">Em dia</span>
                  }
                </div>
              </header>

              <section class="cartao o-que-houve" aria-labelledby="titulo-o-que-houve">
                <div class="frase-e-destaque">
                  <div class="frase">
                    <h2 id="titulo-o-que-houve">O que houve</h2>
                    <p class="principal">{{ d.frase }}</p>
                  </div>
                  @if (d.curto) {
                    <div class="faltou">
                      <span
                        >Faltou <b>{{ horas(d.minimo - d.minutos) }}</b> de descanso</span
                      >
                      <div class="barras">
                        <span class="nome">Descansou</span>
                        <span class="barra"
                          ><span class="descansou" [style.width.%]="barra(d.minutos)"></span
                          ><b>{{ horas(d.minutos) }}</b></span
                        >
                        <span class="nome">Mínimo</span>
                        <span class="barra"
                          ><span class="minimo" [style.width.%]="barra(d.minimo)"></span
                          ><b>{{ horas(d.minimo) }}</b></span
                        >
                      </div>
                    </div>
                  }
                </div>
                <dl class="fatos">
                  <div>
                    <dt>Quando</dt>
                    <dd>{{ quando() }}</dd>
                  </div>
                  <div>
                    <dt>Viagem afetada</dt>
                    <dd>{{ viagemAfetada() }}</dd>
                  </div>
                  <div>
                    <dt>Janela olhada</dt>
                    <dd>{{ janela() }}</dd>
                  </div>
                  <div>
                    <dt>Regra</dt>
                    <dd>{{ horas(d.minimo) }} em 24 horas</dd>
                  </div>
                </dl>
              </section>

              <div class="grade">
                <section class="cartao player as-24-horas" aria-labelledby="titulo-regua">
                  <div class="titulo-da-regua">
                    <h2 id="titulo-regua">
                      As 24 horas antes da {{ viagemAfetada().toLowerCase() }}
                    </h2>
                    <span class="legenda"><span class="viagem"></span>viagem</span>
                    <span class="legenda"><span class="descanso"></span>maior descanso</span>
                  </div>
                  <div class="regua">
                    <div class="rotulos" aria-hidden="true">
                      <span [style.left.%]="0">{{ rotuloDoInicio() }}</span>
                      @if (meiaNoite(); as m) {
                        <span [style.left.%]="m">Hoje</span>
                      }
                      <span class="etiqueta" [style.left.%]="(posicao(d.de) + posicao(d.ate)) / 2"
                        >{{ horas(d.minutos) }} de descanso
                        @if (d.curto) {
                          · faltou {{ horas(d.minimo - d.minutos) }}
                        }
                      </span>
                    </div>
                    <div class="faixa" role="img" [attr.aria-label]="descricaoDaRegua()">
                      @if (meiaNoite(); as m) {
                        <span class="meia-noite" [style.left.%]="m"></span>
                      }
                      @for (v of d.viagens; track v.id) {
                        <span
                          class="viagem"
                          [style.left.%]="posicao(v.inicio)"
                          [style.width.%]="posicao(v.fim) - posicao(v.inicio)"
                          [attr.title]="v.numero + ' · ' + hora(v.inicio) + '–' + hora(v.fim)"
                        ></span>
                      }
                      <span
                        class="descanso"
                        [style.left.%]="posicao(d.de)"
                        [style.width.%]="posicao(d.ate) - posicao(d.de)"
                      ></span>
                      <span class="saida" [style.left.%]="posicao(saida())"></span>
                    </div>
                    <div class="marcas" aria-hidden="true">
                      @for (m of marcas(); track m.posicao) {
                        <span [style.left.%]="m.posicao">{{ m.texto }}</span>
                      }
                    </div>
                  </div>
                  <ol class="viagens-da-regua">
                    @for (l of linhas(); track l.chave) {
                      <li [class]="l.classe">
                        <b>{{ l.dia }}</b>
                        <span class="nome"
                          ><b>{{ l.nome }}</b
                          ><small>{{ l.apoio }}</small></span
                        >
                        <b>{{ l.horario }}</b>
                      </li>
                    }
                  </ol>
                </section>

                <aside class="lateral">
                  <section class="cartao painel" aria-labelledby="titulo-resolver">
                    <h2 id="titulo-resolver">Como resolver</h2>
                    <p class="texto-simples">
                      O descanso curto não tem tratativa. Troque o motorista da
                      {{ viagemAfetada().toLowerCase() }} na escala do dia: o alerta sai da lista
                      quando outro motorista assume.
                    </p>
                    <a class="botao principal largo" routerLink="/escala">Abrir a escala do dia</a>
                  </section>
                  <section class="cartao painel cresce" aria-labelledby="titulo-calculo">
                    <h2 id="titulo-calculo">Como o Movia calcula</h2>
                    <ul class="regras">
                      <li>
                        A lei pede {{ horas(d.minimo) }} de descanso dentro de 24 horas (CTB 67-C
                        §3º).
                      </li>
                      <li>
                        O Movia olha as 24 horas antes de cada saída e pega o maior intervalo sem
                        viagem.
                      </li>
                      <li>
                        Na dupla pegada, o intervalo longo do meio do dia conta como descanso.
                      </li>
                      <li>
                        Contam as viagens programadas, em andamento e concluídas, pelos horários
                        previstos.
                      </li>
                    </ul>
                  </section>
                  @if (outrosSinais().length > 0) {
                    <section class="cartao painel" aria-labelledby="titulo-outros">
                      <h2 id="titulo-outros">Outros sinais de {{ primeiroNome() }}</h2>
                      <ul class="outros-sinais">
                        @for (i of outrosSinais(); track i.chave) {
                          <li>
                            <a [routerLink]="['/fadiga', i.id]">
                              <span [class]="'quadro-do-tipo pequeno ' + i.gravidade"
                                ><mv-icone-do-evento [tipo]="i.tipo"
                              /></span>
                              <span class="texto">
                                <b>{{ rotuloDoTipo(i.tipo) }} · {{ situacoes[i.situacao] }}</b>
                                <small>{{ apoioDoSinal(i) }}</small>
                              </span>
                              <svg class="seta" viewBox="0 0 24 24" aria-hidden="true">
                                <path d="m9 6 6 6-6 6" />
                              </svg>
                            </a>
                          </li>
                        }
                      </ul>
                    </section>
                  }
                </aside>
              </div>
            }
          }
        }
      </div>
    }
  `,
  styleUrls: ['./fadiga.scss', './fadiga-detalhe.scss', './fadiga-descanso.scss'],
})
export class DetalheDoDescanso {
  private readonly servico = inject(FadigaService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly relogio = inject(Relogio);

  protected readonly permitido = computed(() =>
    podeVerFadiga(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly descanso = signal<Descanso | null>(null);
  protected readonly mensagemDeErro = signal('');
  private readonly semana = signal<ItemDaFadiga[]>([]);
  protected readonly horas = horas;
  protected readonly hora = hora;
  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly situacoes = SITUACOES;

  private readonly hoje = computed(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
      this.relogio.agora(),
    ),
  );

  /** A saída da viagem que definiu o valor, no horário local. */
  protected readonly saida = computed(() => {
    const d = this.descanso();
    return d?.viagens.find((v) => v.id === d.viagem.id)?.inicio ?? d?.reguaAte ?? '';
  });

  protected readonly viagemAfetada = computed(() => {
    const d = this.descanso();
    return d ? nomeComLinha({ ...d.viagem }).split(' · ')[0] : '';
  });

  /** "Hoje", "Ontem" ou "05/10" de um dia local. */
  private rotuloDoDiaLocal(local: string): string {
    const dia = local.slice(0, 10);
    if (dia === this.hoje()) {
      return 'Hoje';
    }
    const ontem = new Date(Date.parse(`${this.hoje()}T12:00:00Z`) - 24 * 3600 * 1000)
      .toISOString()
      .slice(0, 10);
    return dia === ontem ? 'Ontem' : `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
  }

  protected readonly naEscala = computed(() => {
    const d = this.descanso();
    if (!d) {
      return '';
    }
    const dia = this.rotuloDoDiaLocal(d.dia);
    return dia === 'Hoje' ? 'Na escala de hoje' : `Na escala de ${dia.toLowerCase()}`;
  });

  protected readonly quando = computed(() => {
    const s = this.saida();
    return s ? `${this.rotuloDoDiaLocal(s)}, saída às ${hora(s)}` : '';
  });

  protected readonly janela = computed(() => {
    const d = this.descanso();
    const s = this.saida();
    if (!d || !s) {
      return '';
    }
    return `${this.rotuloDoDiaLocal(d.reguaDe)} ${hora(d.reguaDe)} → ${this.rotuloDoDiaLocal(s).toLowerCase()} ${hora(s)}`;
  });

  protected readonly rotuloDoInicio = computed(() => {
    const d = this.descanso();
    return d ? this.rotuloDoDiaLocal(d.reguaDe) : '';
  });

  /** A posição da meia-noite na régua, se ela atravessar o dia. */
  protected readonly meiaNoite = computed(() => {
    const d = this.descanso();
    if (!d) {
      return null;
    }
    const de = minutos(d.reguaDe);
    const ate = minutos(d.reguaAte);
    const meia = Math.ceil(de / 1440) * 1440;
    return meia > de && meia < ate ? ((meia - de) / (ate - de)) * 100 : null;
  });

  /** Uma marca a cada 2 horas cheias na régua. */
  protected readonly marcas = computed(() => {
    const d = this.descanso();
    if (!d) {
      return [];
    }
    const de = minutos(d.reguaDe);
    const ate = minutos(d.reguaAte);
    const marcas: { posicao: number; texto: string }[] = [];
    for (let m = Math.ceil(de / 120) * 120; m <= ate - 30; m += 120) {
      const h = Math.floor((m % 1440) / 60);
      marcas.push({
        posicao: ((m - de) / (ate - de)) * 100,
        texto: `${String(h).padStart(2, '0')}:00`,
      });
    }
    return marcas;
  });

  protected readonly descricaoDaRegua = computed(() => {
    const d = this.descanso();
    if (!d) {
      return '';
    }
    const viagens = d.viagens.map((v) => `${v.numero} das ${hora(v.inicio)} às ${hora(v.fim)}`);
    return `Viagens: ${viagens.join(', ')}. Maior descanso das ${hora(d.de)} às ${hora(d.ate)}.`;
  });

  /** As viagens da régua e, no lugar dele, o maior descanso (RN-15). */
  protected readonly linhas = computed<LinhaDaRegua[]>(() => {
    const d = this.descanso();
    if (!d) {
      return [];
    }
    const linhas: LinhaDaRegua[] = d.viagens.map((v) => ({
      chave: v.id,
      dia: this.rotuloDoDiaLocal(v.inicio),
      nome: nomeComLinha(v),
      apoio:
        v.id === d.viagem.id
          ? 'A viagem que dispara o alerta'
          : v.tipo === 'extra'
            ? 'Viagem extra'
            : 'Horário previsto',
      horario:
        v.id === d.viagem.id ? `Saída ${hora(v.inicio)}` : `${hora(v.inicio)} – ${hora(v.fim)}`,
      classe: v.id === d.viagem.id ? 'afetada' : '',
    }));
    const antes = d.viagens.filter((v) => v.inicio < d.ate).length;
    linhas.splice(antes, 0, {
      chave: 'descanso',
      dia: 'Descanso',
      nome: 'Maior intervalo sem viagem',
      apoio: 'É o valor que entra na conta',
      horario: `${hora(d.de)} – ${hora(d.ate)} · ${horas(d.minutos)}`,
      classe: 'maior-descanso',
    });
    return linhas;
  });

  protected readonly outrosSinais = computed(() => {
    const d = this.descanso();
    return d
      ? this.semana()
          .filter((i) => i.motoristaId === d.motoristaId && i.tipo !== 'descanso')
          .slice(0, 3)
      : [];
  });
  protected readonly primeiroNome = computed(
    () => (this.descanso()?.motorista ?? '').split(' ')[0],
  );

  constructor() {
    this.rota.paramMap.subscribe((p) => {
      const motorista = p.get('motorista');
      const dia = p.get('dia');
      if (motorista && dia && this.permitido()) {
        this.carregar(motorista, dia);
        this.servico.lista('7').subscribe({
          next: (l) => this.semana.set(l.itens),
          error: () => this.semana.set([]),
        });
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
    if (!d || !local) {
      return 0;
    }
    const de = minutos(d.reguaDe);
    const ate = minutos(d.reguaAte);
    return Math.min(100, Math.max(0, ((minutos(local) - de) / (ate - de)) * 100));
  }

  /** A largura, em %, de uma barra de "Faltou" numa escala de 0 a 12 horas. */
  protected barra(minutosDaBarra: number): number {
    return Math.min(100, (minutosDaBarra / 720) * 100);
  }

  protected apoioDoSinal(i: ItemDaFadiga): string {
    return `${textoDoQuando(i.quando, this.relogio.agora())}, ${nomeDaViagem(i.viagem)}`;
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
