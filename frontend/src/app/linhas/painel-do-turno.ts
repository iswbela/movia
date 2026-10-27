import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';

import {
  DIAS_DA_SEMANA,
  EscalaDoTurno,
  Escolha,
  FALHA_AO_SALVAR,
  HorarioEditado,
  Linha,
  LinhaGravada,
  LinhasService,
  diasDoContrato,
  minutosDaHora,
  textoDaChegada,
} from './linha';

export interface DadosDoPainelDoTurno {
  linha: Linha;
  /** Turno em edição; ausente em "Adicionar turno". */
  turno?: EscalaDoTurno;
}

type Sentido = 'ida' | 'volta';

interface HorarioDoPainel {
  ativo: boolean;
  saida: string;
  dias: number[];
}

const SENTIDOS: { sentido: Sentido; rotulo: string }[] = [
  { sentido: 'ida', rotulo: 'Ida' },
  { sentido: 'volta', rotulo: 'Volta' },
];

/**
 * Painel lateral do turno da linha (014d, RN-8 a RN-11): o turno do contrato (só ao adicionar, entre os que a
 * linha ainda não atende), o ônibus e o motorista padrão (ativos, com o impedimento de hoje como aviso, sem
 * bloquear) e no máximo um horário de ida e um de volta, com a saída, a chegada calculada e os dias. Ao
 * incluir um horário, os dias vêm pelos dias de operação do contrato.
 */
@Component({
  selector: 'mv-painel-do-turno',
  template: `
    <form class="painel" (submit)="$event.preventDefault(); salvar()" novalidate>
      <header class="cabecalho">
        <h2 id="mv-titulo-painel">{{ titulo }}</h2>
        <button type="button" class="fechar" aria-label="Fechar" (click)="dialogo.close()">
          ×
        </button>
      </header>

      <div class="corpo">
        @if (!edicao) {
          <label class="campo">
            Turno
            <select
              [attr.aria-invalid]="!!erros()['turno']"
              (change)="turnoId.set(valor($event)); limpar('turno')"
            >
              <option value="" [selected]="!turnoId()">Escolha o turno</option>
              @for (t of turnosLivres(); track t.id) {
                <option [value]="t.id" [selected]="t.id === turnoId()">
                  Turno {{ t.codigo }} · {{ t.inicio }}–{{ t.fim }}
                </option>
              }
            </select>
            @if (erros()['turno']; as erro) {
              <span class="erro" role="alert">{{ erro }}</span>
            }
          </label>
        }

        @if (falhaDasOpcoes()) {
          <p class="erro" role="alert">
            Não foi possível carregar os ônibus e motoristas.
            <button type="button" class="link-acao" (click)="carregarOpcoes()">
              Tentar de novo
            </button>
          </p>
        }

        <div class="grade">
          <label class="campo">
            Ônibus padrão
            <select
              [attr.aria-invalid]="!!erros()['veiculo']"
              (change)="veiculoId.set(valor($event)); limpar('veiculo')"
            >
              <option value="" [selected]="!veiculoId()">Sem ônibus definido</option>
              @for (v of veiculos(); track v.id) {
                <option [value]="v.id" [selected]="v.id === veiculoId()">{{ rotulo(v) }}</option>
              }
            </select>
            @if (erros()['veiculo']; as erro) {
              <span class="erro" role="alert">{{ erro }}</span>
            }
          </label>
          <label class="campo">
            Motorista padrão
            <select
              [attr.aria-invalid]="!!erros()['motorista']"
              (change)="motoristaId.set(valor($event)); limpar('motorista')"
            >
              <option value="" [selected]="!motoristaId()">Sem motorista definido</option>
              @for (m of motoristas(); track m.id) {
                <option [value]="m.id" [selected]="m.id === motoristaId()">{{ rotulo(m) }}</option>
              }
            </select>
            @if (erros()['motorista']; as erro) {
              <span class="erro" role="alert">{{ erro }}</span>
            }
          </label>
        </div>
        <p class="texto-de-ajuda">
          Documento vencido, oficina e folga não impedem a escolha: o padrão vale por meses, e o
          impedimento do dia aparece na Escala do dia.
        </p>

        @for (s of sentidos; track s.sentido) {
          <section class="horario" [attr.aria-label]="'Horário de ' + s.sentido">
            <div class="cabecalho-do-horario">
              <h3>{{ s.rotulo }}</h3>
              @if (horario(s.sentido).ativo) {
                <button type="button" class="link-acao" (click)="tirar(s.sentido)">
                  Tirar a {{ s.sentido }}
                </button>
              } @else {
                <button type="button" class="link-acao" (click)="incluir(s.sentido)">
                  Incluir horário de {{ s.sentido }}
                </button>
              }
            </div>
            @if (horario(s.sentido).ativo) {
              <div class="grade">
                <label class="campo">
                  Saída
                  <input
                    inputmode="numeric"
                    placeholder="HH:mm"
                    [value]="horario(s.sentido).saida"
                    [attr.aria-invalid]="!!erros()[s.sentido + '.saida']"
                    (input)="mudarSaida(s.sentido, valor($event))"
                  />
                  @if (erros()[s.sentido + '.saida']; as erro) {
                    <span class="erro" role="alert">{{ erro }}</span>
                  }
                </label>
                <div class="campo">
                  <span>Chegada prevista</span>
                  <span class="so-leitura-texto" [attr.aria-label]="'Chegada da ' + s.sentido">{{
                    textoDaChegada(horario(s.sentido).saida, linha.duracaoMin) ?? '—'
                  }}</span>
                </div>
              </div>
              <fieldset class="dias">
                <legend>Dias da saída</legend>
                @for (d of diasDaSemana; track d.dia) {
                  <label [class.marcado]="horario(s.sentido).dias.includes(d.dia)">
                    <input
                      type="checkbox"
                      [checked]="horario(s.sentido).dias.includes(d.dia)"
                      [attr.aria-label]="d.nome"
                      (change)="alternarDia(s.sentido, d.dia)"
                    />
                    {{ d.curto }}
                  </label>
                }
              </fieldset>
              @if (erros()[s.sentido + '.dias']; as erro) {
                <span class="erro" role="alert">{{ erro }}</span>
              }
              @if (erros()[s.sentido]; as erro) {
                <span class="erro" role="alert">{{ erro }}</span>
              }
            }
          </section>
        }
      </div>

      <footer class="rodape">
        <span class="aviso" role="status">{{ falha() }}</span>
        <button type="button" class="secundario" (click)="dialogo.close()">Cancelar</button>
        <button type="submit" class="principal" [disabled]="salvando()">Salvar turno</button>
      </footer>
    </form>
  `,
  styleUrls: ['../frota/painel-do-onibus.scss', './paineis-da-linha.scss'],
})
export class PainelDoTurno implements OnInit {
  private readonly dados = inject<DadosDoPainelDoTurno>(DIALOG_DATA);
  protected readonly dialogo = inject<DialogRef<LinhaGravada>>(DialogRef);
  private readonly servico = inject(LinhasService);

  protected readonly linha = this.dados.linha;
  protected readonly edicao = this.dados.turno;
  protected readonly titulo = this.edicao
    ? `Turno ${this.edicao.turno} da linha ${this.linha.codigo}`
    : `Adicionar turno à linha ${this.linha.codigo}`;
  protected readonly sentidos = SENTIDOS;
  protected readonly diasDaSemana = DIAS_DA_SEMANA;
  protected readonly textoDaChegada = textoDaChegada;

  protected readonly turnosLivres = computed(() => {
    const atendidos = new Set(this.linha.escalaPadrao.map((e) => e.turnoId));
    return (this.linha.turnosDoContrato ?? []).filter((t) => !atendidos.has(t.id));
  });
  protected readonly turnoId = signal(this.edicao?.turnoId ?? '');
  protected readonly veiculoId = signal(this.edicao?.veiculoId ?? '');
  protected readonly motoristaId = signal(this.edicao?.motoristaId ?? '');
  protected readonly veiculos = signal<Escolha[]>([]);
  protected readonly motoristas = signal<Escolha[]>([]);
  protected readonly falhaDasOpcoes = signal(false);
  protected readonly horarios = signal<Record<Sentido, HorarioDoPainel>>({
    ida: this.doTurno('ida'),
    volta: this.doTurno('volta'),
  });
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly falha = signal('');
  protected readonly salvando = signal(false);

  ngOnInit(): void {
    this.carregarOpcoes();
  }

  protected carregarOpcoes(): void {
    this.falhaDasOpcoes.set(false);
    this.servico.opcoes().subscribe({
      next: (o) => {
        this.veiculos.set(this.comOAtual(o.veiculos, this.edicao?.veiculoId, this.edicao?.veiculo));
        this.motoristas.set(
          this.comOAtual(o.motoristas, this.edicao?.motoristaId, this.edicao?.motorista),
        );
      },
      error: () => this.falhaDasOpcoes.set(true),
    });
  }

  /** O padrão gravado continua na lista mesmo se deixou de estar ativo, para não sumir da tela. */
  private comOAtual(
    lista: Escolha[],
    id: string | null | undefined,
    rotulo: string | null | undefined,
  ): Escolha[] {
    if (!id || lista.some((x) => x.id === id)) {
      return lista;
    }
    return [{ id, rotulo: rotulo ?? '—', aviso: null }, ...lista];
  }

  protected rotulo(e: Escolha): string {
    return e.aviso ? `${e.rotulo} — ${e.aviso}` : e.rotulo;
  }

  protected horario(s: Sentido): HorarioDoPainel {
    return this.horarios()[s];
  }

  private doTurno(s: Sentido): HorarioDoPainel {
    const h = this.edicao?.horarios?.find((x) => x.sentido === s);
    return h
      ? { ativo: true, saida: h.saida, dias: [...h.dias] }
      : { ativo: false, saida: '', dias: [] };
  }

  private mudar(s: Sentido, h: HorarioDoPainel): void {
    this.horarios.set({ ...this.horarios(), [s]: h });
    this.limpar(s);
    this.limpar(`${s}.saida`);
    this.limpar(`${s}.dias`);
  }

  /** RN-10: os dias vêm pelos dias de operação do contrato. */
  protected incluir(s: Sentido): void {
    this.mudar(s, { ativo: true, saida: '', dias: diasDoContrato(this.linha.diasDeOperacao) });
  }

  protected tirar(s: Sentido): void {
    this.mudar(s, { ativo: false, saida: '', dias: [] });
  }

  protected mudarSaida(s: Sentido, saida: string): void {
    this.mudar(s, { ...this.horario(s), saida });
  }

  protected alternarDia(s: Sentido, dia: number): void {
    const h = this.horario(s);
    const dias = h.dias.includes(dia)
      ? h.dias.filter((d) => d !== dia)
      : [...h.dias, dia].sort((a, b) => a - b);
    this.mudar(s, { ...h, dias });
  }

  protected limpar(campo: string): void {
    if (this.erros()[campo]) {
      const resto = { ...this.erros() };
      delete resto[campo];
      this.erros.set(resto);
    }
    this.falha.set('');
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected salvar(): void {
    const erros: Record<string, string> = {};
    const turno = this.turnoId();
    if (!turno) {
      erros['turno'] = 'Escolha um turno do contrato.';
    }
    const horarios: HorarioEditado[] = [];
    for (const { sentido } of SENTIDOS) {
      const h = this.horario(sentido);
      if (!h.ativo) {
        continue;
      }
      if (minutosDaHora(h.saida) == null) {
        erros[`${sentido}.saida`] = 'Informe a saída em HH:mm.';
      }
      if (h.dias.length === 0) {
        erros[`${sentido}.dias`] = 'Marque pelo menos um dia.';
      }
      horarios.push({ sentido, saida: h.saida.trim(), dias: h.dias });
    }
    this.erros.set(erros);
    if (Object.keys(erros).length > 0) {
      this.falha.set('Corrija os campos marcados para continuar.');
      return;
    }
    this.salvando.set(true);
    this.servico
      .salvarTurno(this.linha.id, turno, {
        versao: this.linha.versao ?? 0,
        veiculoId: this.veiculoId() || null,
        motoristaId: this.motoristaId() || null,
        horarios,
      })
      .subscribe({
        next: (g) => this.dialogo.close(g),
        error: (e: HttpErrorResponse) => {
          this.salvando.set(false);
          const corpo = e.error as { title?: string; campo?: string } | null;
          if (e.status === 422 && corpo?.title && corpo.campo && corpo.campo !== 'horarios') {
            this.erros.set({ ...this.erros(), [corpo.campo]: corpo.title });
            this.falha.set('Corrija os campos marcados para continuar.');
            return;
          }
          this.falha.set(
            e.status >= 400 && e.status < 500 && corpo?.title ? corpo.title : FALHA_AO_SALVAR,
          );
        },
      });
  }
}
