import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';

import { Relogio } from '../compartilhado/relogio';
import {
  CodigoDoPapel,
  Escolha,
  PAPEIS_DA_ESCOLHA,
  PendenciasService,
  PessoaDaEquipe,
  ROTULO_DO_PAPEL,
  local,
} from './pendencia';

type Modo = 'eu' | 'manutencao' | 'trafego' | 'outra';

/**
 * "Quem cuida?" (016b, RN-6): Eu · Oficina · Tráfego e o link "Outra pessoa", que abre a escolha do
 * papel e, se quiser, da pessoa (usuários ativos da empresa com aquele perfil, sem a equipe Movia), e o
 * prazo opcional (dia, hoje por padrão, e hora). Usada no fechamento do "Avisar um problema" e no
 * "Trocar responsável".
 */
@Component({
  selector: 'mv-escolha-do-responsavel',
  template: `
    <fieldset class="quem-cuida">
      <legend>Quem cuida?</legend>
      <div class="opcoes" role="radiogroup" aria-label="Quem cuida">
        @for (o of opcoes; track o.modo) {
          <button
            type="button"
            class="opcao"
            role="radio"
            [attr.aria-checked]="modo() === o.modo"
            [class.marcada]="modo() === o.modo"
            (click)="escolher(o.modo)"
          >
            {{ o.rotulo }}
          </button>
        }
        <button
          type="button"
          class="link-outra"
          [attr.aria-expanded]="modo() === 'outra'"
          (click)="escolher('outra')"
        >
          Outra pessoa
        </button>
      </div>
      @if (modo() === 'outra') {
        <div class="outra">
          <div class="campo">
            <label for="mv-papel">Papel</label>
            <select id="mv-papel" (change)="mudarPapel(valor($event))">
              <option value="" disabled [selected]="!papel()">Escolha o papel</option>
              @for (p of papeis; track p) {
                <option [value]="p" [selected]="p === papel()">{{ rotuloDoPapel[p] }}</option>
              }
            </select>
          </div>
          <div class="campo" [class.invalido]="erroDaPessoa()">
            <label for="mv-pessoa">Pessoa (opcional)</label>
            <select
              id="mv-pessoa"
              [disabled]="!papel()"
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
            @if (erroDaPessoa(); as erro) {
              <p class="erro" role="alert">{{ erro }}</p>
            }
          </div>
        </div>
      }
      @if (erroDoResponsavel(); as erro) {
        <p class="erro" role="alert">{{ erro }}</p>
      }
    </fieldset>

    <fieldset class="prazo">
      <legend>Prazo (opcional)</legend>
      <div class="campos-do-prazo">
        <div class="campo">
          <label for="mv-prazo-dia">Dia</label>
          <input id="mv-prazo-dia" type="date" [value]="dia()" (input)="mudarDia(valor($event))" />
        </div>
        <div class="campo" [class.invalido]="erroDoPrazo()">
          <label for="mv-prazo-hora">Hora</label>
          <input
            id="mv-prazo-hora"
            type="time"
            [value]="hora()"
            [attr.aria-invalid]="!!erroDoPrazo()"
            (input)="mudarHora(valor($event))"
          />
        </div>
      </div>
      @if (erroDoPrazo(); as erro) {
        <p class="erro" role="alert">{{ erro }}</p>
      }
    </fieldset>
  `,
  styleUrl: './modal-avisar.scss',
})
export class EscolhaDoResponsavel implements OnInit {
  private readonly servico = inject(PendenciasService);
  private readonly relogio = inject(Relogio);

  /** Como começa: "Eu", um papel ou uma pessoa com o papel, e o prazo. */
  readonly inicial = input.required<Escolha>();
  readonly erros = input<Record<string, string>>({});
  readonly mudou = output<Escolha>();

  protected readonly opcoes: readonly { modo: Modo; rotulo: string }[] = [
    { modo: 'eu', rotulo: 'Eu' },
    { modo: 'manutencao', rotulo: 'Oficina' },
    { modo: 'trafego', rotulo: 'Tráfego' },
  ];
  protected readonly papeis = PAPEIS_DA_ESCOLHA;
  protected readonly rotuloDoPapel = ROTULO_DO_PAPEL;

  protected readonly modo = signal<Modo>('eu');
  protected readonly papel = signal<CodigoDoPapel | null>(null);
  protected readonly pessoaId = signal<string | null>(null);
  protected readonly dia = signal('');
  protected readonly hora = signal('');
  private readonly equipe = signal<PessoaDaEquipe[]>([]);
  protected readonly estadoDaEquipe = signal<'nada' | 'carregando' | 'pronto' | 'erro'>('nada');

  protected readonly pessoasDoPapel = computed(() =>
    this.equipe().filter((p) => p.perfil === this.papel()),
  );
  protected readonly erroDaPessoa = computed(() => this.erros()['pessoa'] ?? null);
  protected readonly erroDoResponsavel = computed(() => this.erros()['responsavel'] ?? null);
  protected readonly erroDoPrazo = computed(() => this.erros()['prazo'] ?? null);

  ngOnInit(): void {
    const e = this.inicial();
    if (e.eu) {
      this.modo.set('eu');
    } else if (e.pessoaId || (e.papel !== 'manutencao' && e.papel !== 'trafego')) {
      this.modo.set('outra');
      this.papel.set(e.papel);
      this.pessoaId.set(e.pessoaId);
      this.carregarEquipe();
    } else {
      this.modo.set(e.papel);
    }
    const hoje = local(this.relogio.agora()).slice(0, 10);
    this.dia.set(e.prazo ? e.prazo.slice(0, 10) : hoje);
    this.hora.set(e.prazo ? e.prazo.slice(11, 16) : '');
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected escolher(modo: Modo): void {
    this.modo.set(modo);
    if (modo === 'outra') {
      this.carregarEquipe();
    } else {
      this.papel.set(null);
      this.pessoaId.set(null);
    }
    this.avisar();
  }

  protected mudarPapel(papel: string): void {
    this.papel.set((papel || null) as CodigoDoPapel | null);
    this.pessoaId.set(null);
    this.avisar();
  }

  protected mudarPessoa(id: string): void {
    this.pessoaId.set(id || null);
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
    const modo = this.modo();
    if (modo === 'eu') {
      return { eu: true, papel: null, pessoaId: null, prazo };
    }
    if (modo === 'outra') {
      return { eu: false, papel: this.papel(), pessoaId: this.pessoaId(), prazo };
    }
    return { eu: false, papel: modo, pessoaId: null, prazo };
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
