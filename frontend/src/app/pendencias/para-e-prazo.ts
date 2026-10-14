import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import {
  CodigoDoPapel,
  Escolha,
  PAPEIS_DA_ESCOLHA,
  PendenciasService,
  PessoaDaEquipe,
  ROTULO_DO_PAPEL,
  local,
} from './pendencia';
import { quemCuida } from './textos-do-aviso';

type Segmento = 'eu' | 'manutencao' | 'trafego';

/**
 * Quem cuida e o prazo dentro da linha "Abrir pendência" da solução (041, RN-7, item 5): o controle segmentado
 * "Para" (Eu · Oficina · Tráfego) com o link "Outra pessoa" da 016b, "Prazo · hoje até" com o link "Outro dia"
 * e, à direita, quem cuida. As regras são as da 016b (RN-6); o "Trocar responsável" continua com a
 * {@link EscolhaDoResponsavel}.
 */
@Component({
  selector: 'mv-para-e-prazo',
  template: `
    <div class="para-e-prazo">
      <div class="grupo">
        <span class="rotulo" id="mv-rotulo-para">Para</span>
        <div class="segmentado opcoes" role="radiogroup" aria-labelledby="mv-rotulo-para">
          @for (s of segmentos; track s.codigo) {
            <button
              type="button"
              class="opcao"
              role="radio"
              [attr.aria-checked]="segmento() === s.codigo"
              [class.marcada]="segmento() === s.codigo"
              (click)="escolher(s.codigo)"
            >
              {{ s.rotulo }}
            </button>
          }
        </div>
      </div>
      <div class="grupo prazo" [class.invalido]="erroDoPrazo()">
        <label class="rotulo" for="mv-prazo-hora">{{
          outroDia() ? 'Prazo · dia e hora' : 'Prazo · hoje até'
        }}</label>
        <div class="campos-do-prazo">
          @if (outroDia()) {
            <input
              id="mv-prazo-dia"
              type="date"
              aria-label="Dia do prazo"
              [value]="dia()"
              (input)="mudarDia(valor($event))"
            />
          }
          <input
            id="mv-prazo-hora"
            type="time"
            [value]="hora()"
            [attr.aria-invalid]="!!erroDoPrazo()"
            (input)="mudarHora(valor($event))"
          />
        </div>
      </div>
      <span class="quem-cuida" aria-live="polite">{{ texto() }}</span>
    </div>
    <div class="links">
      <button
        type="button"
        class="link-outra"
        [attr.aria-expanded]="outraAberta()"
        (click)="abrirOutra()"
      >
        Outra pessoa
      </button>
      @if (!outroDia()) {
        <button type="button" class="link-outra" (click)="outroDia.set(true)">Outro dia</button>
      }
    </div>
    @if (outraAberta()) {
      <div class="outra">
        <div class="campo">
          <label for="mv-papel">Papel</label>
          <select id="mv-papel" (change)="mudarPapel(valor($event))">
            <option value="" disabled [selected]="!papel()">Escolha o papel</option>
            @for (p of papeis; track p) {
              <option [value]="p" [selected]="p === papel() && !eu()">
                {{ rotuloDoPapel[p] }}
              </option>
            }
          </select>
        </div>
        <div class="campo" [class.invalido]="erroDaPessoa()">
          <label for="mv-pessoa">Pessoa (opcional)</label>
          <select
            id="mv-pessoa"
            [disabled]="!papel() || eu()"
            [attr.aria-invalid]="!!erroDaPessoa()"
            (change)="mudarPessoa(valor($event))"
          >
            <option value="" [selected]="!pessoaId()">Só o papel</option>
            @for (p of pessoasDoPapel(); track p.id) {
              <option [value]="p.id" [selected]="p.id === pessoaId()">{{ p.nome }}</option>
            }
          </select>
          @if (estadoDaEquipe() === 'erro') {
            <p class="erro" role="alert">Não foi possível carregar a equipe.</p>
          }
        </div>
      </div>
    }
    @if (erroDaPessoa(); as erro) {
      <p class="erro" role="alert">{{ erro }}</p>
    }
    @if (erroDoResponsavel(); as erro) {
      <p class="erro" role="alert">{{ erro }}</p>
    }
    @if (erroDoPrazo(); as erro) {
      <p class="erro erro-do-prazo" role="alert">{{ erro }}</p>
    }
  `,
  styleUrl: './para-e-prazo.scss',
})
export class ParaEPrazo implements OnInit {
  private readonly servico = inject(PendenciasService);
  private readonly relogio = inject(Relogio);
  private readonly sessao = inject(SessaoService);

  /** Como começa: "Eu", um papel ou uma pessoa com o papel, e o prazo. */
  readonly inicial = input.required<Escolha>();
  /** O nome da pessoa do começo, quando há (o Júlio do aviso do 1009). */
  readonly pessoaInicial = input<string | null>(null);
  readonly erros = input<Record<string, string>>({});
  readonly mudou = output<Escolha>();

  protected readonly segmentos: readonly { codigo: Segmento; rotulo: string }[] = [
    { codigo: 'eu', rotulo: 'Eu' },
    { codigo: 'manutencao', rotulo: 'Oficina' },
    { codigo: 'trafego', rotulo: 'Tráfego' },
  ];
  protected readonly papeis = PAPEIS_DA_ESCOLHA;
  protected readonly rotuloDoPapel = ROTULO_DO_PAPEL;

  protected readonly eu = signal(false);
  protected readonly papel = signal<CodigoDoPapel | null>(null);
  protected readonly pessoaId = signal<string | null>(null);
  private readonly pessoaNome = signal<string | null>(null);
  protected readonly outraAberta = signal(false);
  protected readonly outroDia = signal(false);
  protected readonly dia = signal('');
  protected readonly hora = signal('');
  private readonly equipe = signal<PessoaDaEquipe[]>([]);
  protected readonly estadoDaEquipe = signal<'nada' | 'carregando' | 'pronto' | 'erro'>('nada');

  protected readonly segmento = computed<Segmento | null>(() => {
    if (this.eu()) {
      return 'eu';
    }
    const p = this.papel();
    return p === 'manutencao' || p === 'trafego' ? p : null;
  });
  protected readonly pessoasDoPapel = computed(() =>
    this.equipe().filter((p) => p.perfil === this.papel()),
  );
  protected readonly texto = computed(() =>
    quemCuida(this.escolha(), this.sessao.sessao()?.usuario.nome ?? '', this.pessoaNome()),
  );
  protected readonly erroDaPessoa = computed(() => this.erros()['pessoa'] ?? null);
  protected readonly erroDoResponsavel = computed(() => this.erros()['responsavel'] ?? null);
  protected readonly erroDoPrazo = computed(() => this.erros()['prazo'] ?? null);

  ngOnInit(): void {
    const e = this.inicial();
    this.eu.set(e.eu);
    this.papel.set(e.eu ? null : e.papel);
    this.pessoaId.set(e.eu ? null : e.pessoaId);
    this.pessoaNome.set(e.pessoaId ? this.pessoaInicial() : null);
    if (!e.eu && e.papel && e.papel !== 'manutencao' && e.papel !== 'trafego') {
      this.abrirOutra();
    }
    const hoje = local(this.relogio.agora()).slice(0, 10);
    this.dia.set(e.prazo ? e.prazo.slice(0, 10) : hoje);
    this.hora.set(e.prazo ? e.prazo.slice(11, 16) : '');
    this.outroDia.set(this.dia() !== hoje);
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected escolher(s: Segmento): void {
    this.eu.set(s === 'eu');
    this.papel.set(s === 'eu' ? null : s);
    this.pessoaId.set(null);
    this.pessoaNome.set(null);
    this.outraAberta.set(false);
    this.avisar();
  }

  protected abrirOutra(): void {
    this.outraAberta.set(true);
    this.carregarEquipe();
  }

  protected mudarPapel(papel: string): void {
    this.eu.set(false);
    this.papel.set((papel || null) as CodigoDoPapel | null);
    this.pessoaId.set(null);
    this.pessoaNome.set(null);
    this.avisar();
  }

  protected mudarPessoa(id: string): void {
    this.pessoaId.set(id || null);
    this.pessoaNome.set(this.equipe().find((p) => p.id === id)?.nome ?? null);
    this.avisar();
  }

  protected mudarDia(dia: string): void {
    this.dia.set(dia);
    this.avisar();
  }

  protected mudarHora(hora: string): void {
    this.hora.set(hora);
    this.avisar();
  }

  /** A escolha como vai para a API. */
  escolha(): Escolha {
    const prazo = this.dia() && this.hora() ? `${this.dia()}T${this.hora()}` : null;
    if (this.eu()) {
      return { eu: true, papel: null, pessoaId: null, prazo };
    }
    return { eu: false, papel: this.papel(), pessoaId: this.pessoaId(), prazo };
  }

  private avisar(): void {
    this.mudou.emit(this.escolha());
  }

  private carregarEquipe(): void {
    if (this.estadoDaEquipe() === 'carregando' || this.estadoDaEquipe() === 'pronto') {
      return;
    }
    this.estadoDaEquipe.set('carregando');
    this.servico.equipe().subscribe({
      next: (equipe) => {
        this.equipe.set(equipe);
        this.estadoDaEquipe.set('pronto');
      },
      error: () => this.estadoDaEquipe.set('erro'),
    });
  }
}
