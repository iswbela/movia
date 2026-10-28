import { HttpErrorResponse } from '@angular/common/http';
import {
  AfterViewInit,
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime, switchMap } from 'rxjs';

import {
  LIMITE_DO_MOTIVO,
  LancamentoNaTela,
  Lancado,
  MOTIVOS_DO_AJUSTE,
  MotoristaParaLancar,
  PontoService,
} from './ponto-api';

/** Uma linha de horário do painel: o HH:MM e a madrugada do dia seguinte (047b, RN-5). */
interface LinhaDeHorario {
  chave: number;
  hora: string;
  diaSeguinte: boolean;
}

const LINHAS_INICIAIS = 4;
const MAXIMO_DE_LINHAS = 8;
const SEM_CONEXAO = 'Não foi possível lançar agora. Verifique sua conexão e tente de novo.';

/**
 * Painel "Lançar ponto" (demanda 052, RN-2 a RN-5), no padrão da gaveta do dia (047b): o motorista (só os ativos com o
 * cargo Motorista, 051b), o dia, de 1 a 8 horários e o motivo. Com motorista e dia escolhidos, mostra as batidas
 * válidas do dia, que não podem se repetir. Confere na tela com as mesmas mensagens do servidor, que confere de novo e
 * grava tudo ou nada. Fecha com Esc ou no véu; em falha, continua aberto com o que foi digitado.
 */
@Component({
  selector: 'mv-painel-de-lancamento',
  templateUrl: './painel-de-lancamento.html',
  styleUrl: './ponto.scss',
})
export class PainelDeLancamento implements OnInit, AfterViewInit {
  private readonly servico = inject(PontoService);
  private readonly destruir = inject(DestroyRef);

  /** O mês mostrado na lista ("2026-09"): o dia padrão é hoje no mês atual, senão o dia 1 (RN-2). */
  readonly mes = input.required<string>();
  /** Hoje, "2026-10-06". */
  readonly hoje = input.required<string>();

  readonly fechar = output<void>();
  readonly lancou = output<Lancado>();

  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  /** A busca do campo Motorista, no servidor: por nome ou pelos números do CPF, sem mostrar o CPF inteiro. */
  protected readonly estadoDaBusca = signal<'nada' | 'carregando' | 'pronto' | 'erro'>('nada');
  protected readonly sugestoes = signal<MotoristaParaLancar[]>([]);
  private readonly buscas = new Subject<string>();
  protected readonly busca = signal('');
  protected readonly escolhido = signal<MotoristaParaLancar | null>(null);
  protected readonly dia = signal('');
  protected readonly linhas = signal<LinhaDeHorario[]>(
    Array.from({ length: LINHAS_INICIAIS }, (_, i) => ({ chave: i, hora: '', diaSeguinte: false })),
  );
  private proximaChave = LINHAS_INICIAIS;
  protected readonly motivo = signal('');
  protected readonly texto = signal('');
  protected readonly tentou = signal(false);
  protected readonly salvando = signal(false);
  protected readonly falha = signal<string | null>(null);
  protected readonly errosDoServidor = signal<Record<string, string>>({});

  /** As batidas válidas do dia escolhido, só leitura (RN-3). */
  protected readonly doDia = signal<LancamentoNaTela[] | null>(null);
  protected readonly estadoDoDia = signal<'nada' | 'carregando' | 'pronto' | 'erro'>('nada');

  protected readonly motivos = MOTIVOS_DO_AJUSTE;
  protected readonly limite = LIMITE_DO_MOTIVO;
  protected readonly maximo = MAXIMO_DE_LINHAS;

  /** "dd/mm/aaaa" vira "aaaa-mm-dd"; nulo se não é uma data. */
  protected readonly diaIso = computed(() => dataDigitada(this.dia()));
  protected readonly preenchidas = computed(() => this.linhas().filter((l) => l.hora.trim() !== ''));
  protected readonly rotuloDoBotao = computed(() => {
    const n = this.preenchidas().length;
    return n === 1 ? 'Lançar 1 batida' : `Lançar ${n} batidas`;
  });

  /** Os erros de cada campo, com as mesmas mensagens do servidor (CA-4). */
  protected readonly erros = computed<Record<string, string>>(() => {
    const erros: Record<string, string> = {};
    if (!this.escolhido()) {
      erros['motorista'] = 'Escolha o motorista.';
    }
    const iso = this.diaIso();
    if (!this.dia().trim()) {
      erros['dia'] = 'Informe o dia.';
    } else if (!iso) {
      erros['dia'] = 'Informe uma data válida (dd/mm/aaaa).';
    } else if (iso > this.hoje()) {
      erros['dia'] = 'Não dá para lançar ponto de um dia que ainda não chegou.';
    }
    const vistos = new Map<string, number>();
    const doDia = new Set((this.doDia() ?? []).map((b) => `${b.minuto}`));
    this.linhas().forEach((l, i) => {
      const hora = l.hora.trim();
      if (!hora) {
        return;
      }
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) {
        erros[`batidas.${i}`] = 'Informe o horário (HH:MM).';
        return;
      }
      if (l.diaSeguinte && hora >= '12:00') {
        erros[`batidas.${i}`] = 'O horário precisa ficar no dia ou até 12:00 do dia seguinte.';
        return;
      }
      const minuto = minutos(hora) + (l.diaSeguinte ? 1440 : 0);
      if (vistos.has(`${minuto}`)) {
        erros[`batidas.${i}`] = 'Este horário já está no lançamento.';
        return;
      }
      vistos.set(`${minuto}`, i);
      if (doDia.has(`${minuto}`)) {
        erros[`batidas.${i}`] = `Já há uma batida às ${hora} neste dia.`;
      }
    });
    if (this.preenchidas().length === 0) {
      erros['batidas'] = 'Informe pelo menos um horário.';
    }
    if (!this.motivo()) {
      erros['motivo'] = 'Escolha o motivo.';
    } else if (this.motivo() === 'Outro' && !this.texto().trim()) {
      erros['texto'] = 'Descreva o motivo.';
    }
    return erros;
  });

  ngOnInit(): void {
    this.dia.set(textoDaData(diaPadrao(this.mes(), this.hoje())));
    // Só a última busca vale: as respostas de buscas antigas são descartadas.
    this.buscas
      .pipe(
        debounceTime(200),
        switchMap((termo) => this.servico.motoristasParaLancar(termo)),
        takeUntilDestroyed(this.destruir),
      )
      .subscribe({
        next: (lista) => {
          this.sugestoes.set(lista);
          this.estadoDaBusca.set('pronto');
        },
        error: () => this.estadoDaBusca.set('erro'),
      });
  }

  ngAfterViewInit(): void {
    this.titulo()?.nativeElement.focus();
  }

  /** Busca de novo o mesmo termo (depois de uma falha). */
  protected buscarDeNovo(): void {
    this.estadoDaBusca.set('carregando');
    this.buscas.next(this.busca().trim());
  }

  protected erroDe(campo: string): string | null {
    const servidor = this.errosDoServidor()[campo];
    if (servidor) {
      return servidor;
    }
    return this.tentou() ? (this.erros()[campo] ?? null) : null;
  }

  /** O erro da linha aparece assim que o horário é digitado (RN-3), e os de campo vazio só depois de tentar. */
  protected erroDaLinha(i: number): string | null {
    return this.errosDoServidor()[`batidas.${i}`] ?? this.erros()[`batidas.${i}`] ?? null;
  }

  protected buscar(evento: Event): void {
    this.busca.set(valor(evento));
    this.escolhido.set(null);
    const termo = this.busca().trim();
    if (termo) {
      this.estadoDaBusca.set('carregando');
      this.buscas.next(termo);
    } else {
      this.sugestoes.set([]);
      this.estadoDaBusca.set('nada');
    }
    this.limparServidor('motorista');
    this.doDia.set(null);
    this.estadoDoDia.set('nada');
  }

  protected escolher(m: MotoristaParaLancar): void {
    this.escolhido.set(m);
    this.busca.set(m.nome);
    this.sugestoes.set([]);
    this.estadoDaBusca.set('nada');
    this.limparServidor('motorista');
    this.carregarDia();
  }

  protected trocarDia(evento: Event): void {
    this.dia.set(valor(evento));
    this.limparServidor('dia');
    this.carregarDia();
  }

  /** RN-3: com motorista e dia, as batidas válidas do dia, para não repetir. */
  protected carregarDia(): void {
    const m = this.escolhido();
    const iso = this.diaIso();
    if (!m || !iso || iso > this.hoje()) {
      this.doDia.set(null);
      this.estadoDoDia.set('nada');
      return;
    }
    this.estadoDoDia.set('carregando');
    this.servico.dia(m.id, iso).subscribe({
      next: (d) => {
        if (this.escolhido()?.id !== m.id || this.diaIso() !== iso) {
          return;
        }
        this.doDia.set(d.lancamentos.filter((l) => l.situacao === 'valida'));
        this.estadoDoDia.set('pronto');
      },
      error: () => this.estadoDoDia.set('erro'),
    });
  }

  protected digitarHora(i: number, evento: Event): void {
    this.mudarLinha(i, { hora: valor(evento) });
  }

  protected marcarDiaSeguinte(i: number, evento: Event): void {
    this.mudarLinha(i, { diaSeguinte: (evento.target as HTMLInputElement).checked });
  }

  protected incluirLinha(): void {
    if (this.linhas().length >= MAXIMO_DE_LINHAS) {
      return;
    }
    this.linhas.set([...this.linhas(), { chave: this.proximaChave++, hora: '', diaSeguinte: false }]);
  }

  protected removerLinha(i: number): void {
    this.linhas.set(this.linhas().filter((_, j) => j !== i));
    this.errosDoServidor.set({});
  }

  protected escolherMotivo(evento: Event): void {
    this.motivo.set(valor(evento));
    this.limparServidor('motivo');
  }

  protected digitarTexto(evento: Event): void {
    this.texto.set(valor(evento));
    this.limparServidor('texto');
  }

  protected horaComDiaSeguinte(l: LancamentoNaTela): string {
    return l.minuto >= 1440 ? `${l.hora} (dia seguinte)` : l.hora;
  }

  protected origem(l: LancamentoNaTela): string {
    return l.origem === 'ajuste' ? `Ajuste · ${l.autor} · ${l.motivo}` : `Relógio · NSR ${l.nsr}`;
  }

  /** Nada é enviado com erro na tela (CA-4); um clique só enquanto salva (RN-5). */
  protected lancar(): void {
    if (this.salvando()) {
      return;
    }
    this.tentou.set(true);
    this.falha.set(null);
    const m = this.escolhido();
    const iso = this.diaIso();
    if (Object.keys(this.erros()).length > 0 || !m || !iso) {
      return;
    }
    this.salvando.set(true);
    this.servico
      .lancar({
        motoristaId: m.id,
        dia: iso,
        batidas: this.linhas().map((l) => ({ hora: l.hora.trim(), diaSeguinte: l.diaSeguinte })),
        motivo: this.motivo(),
        texto: this.motivo() === 'Outro' ? this.texto().trim() : null,
      })
      .subscribe({
        next: (r) => {
          this.salvando.set(false);
          this.lancou.emit(r);
        },
        error: (e: HttpErrorResponse) => this.recusado(e),
      });
  }

  private recusado(e: HttpErrorResponse): void {
    this.salvando.set(false);
    const corpo = e.error as { title?: string; erros?: Record<string, string> } | null;
    if (e.status === 422 && corpo?.erros) {
      this.errosDoServidor.set(corpo.erros);
      return;
    }
    if (e.status === 409 || e.status === 403 || e.status === 404 || e.status === 422) {
      this.falha.set(corpo?.title ?? SEM_CONEXAO);
      return;
    }
    this.falha.set(SEM_CONEXAO);
  }

  private mudarLinha(i: number, mudanca: Partial<LinhaDeHorario>): void {
    this.linhas.set(this.linhas().map((l, j) => (j === i ? { ...l, ...mudanca } : l)));
    this.limparServidor(`batidas.${i}`);
    this.limparServidor('batidas');
  }

  private limparServidor(campo: string): void {
    if (this.errosDoServidor()[campo]) {
      const resto = { ...this.errosDoServidor() };
      delete resto[campo];
      this.errosDoServidor.set(resto);
    }
    this.falha.set(null);
  }
}

function valor(evento: Event): string {
  return (evento.target as HTMLInputElement).value;
}

function minutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
}

/** Hoje, se o mês mostrado é o atual; senão, o primeiro dia do mês mostrado (RN-2). */
export function diaPadrao(mes: string, hoje: string): string {
  return hoje.startsWith(mes) ? hoje : `${mes}-01`;
}

function textoDaData(iso: string): string {
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

/** "05/09/2026" vira "2026-09-05"; data inexistente ou fora do formato, nulo. */
function dataDigitada(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) {
    return null;
  }
  const [, dia, mes, ano] = m;
  const data = new Date(Date.UTC(Number(ano), Number(mes) - 1, Number(dia)));
  if (data.getUTCDate() !== Number(dia) || data.getUTCMonth() !== Number(mes) - 1) {
    return null;
  }
  return `${ano}-${mes}-${dia}`;
}
