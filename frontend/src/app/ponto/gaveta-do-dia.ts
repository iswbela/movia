import { HttpErrorResponse } from '@angular/common/http';
import {
  AfterViewInit,
  OnInit,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

import {
  DiaDetalhado,
  LIMITE_DO_MOTIVO,
  LancamentoNaTela,
  MOTIVOS_DO_AJUSTE,
  PedidoDeAjuste,
  PontoService,
  TipoDeAjuste,
  ajusteValido,
  diaEMes,
  horas,
  quandoCurto,
} from './ponto-api';

/** O formulário aberto na gaveta: incluir, corrigir, desconsiderar ou desfazer. */
interface Formulario {
  tipo: TipoDeAjuste;
  /** A linha de onde saiu (correção, desconsideração e desfazer). */
  linha: LancamentoNaTela | null;
}

const SEMANA = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const SEM_CONEXAO = 'Não foi possível salvar o ajuste. Verifique sua conexão e tente de novo.';

/**
 * A gaveta do dia do espelho (demanda 047b): os avisos, as batidas com a origem (Relógio + NSR, "Ajuste · quem ·
 * motivo", riscada com "Corrigida para" ou "Desconsiderada"), os ajustes com motivo (RN-2) e a confirmação do que
 * mudou, as viagens realizadas e o histórico. O diretor vê tudo, sem os botões (CA-6). Fecha com Esc ou no véu.
 * 047c: um aviso vermelho por infração, com a frase e os números, e as horas da viagem fora do ponto.
 */
@Component({
  selector: 'mv-gaveta-do-dia',
  templateUrl: './gaveta-do-dia.html',
  styleUrl: './ponto.scss',
})
export class GavetaDoDia implements OnInit, AfterViewInit {
  private readonly servico = inject(PontoService);

  readonly motorista = input.required<string>();
  readonly data = input.required<string>();
  /** Administrador e administrativo; o diretor só vê. */
  readonly podeEditar = input(false);

  readonly fechar = output<void>();
  /** Um ajuste foi salvo: quem abriu recarrega o espelho (totais do dia e do mês). */
  readonly ajustou = output<void>();

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'nao-encontrado'>(
    'carregando',
  );
  protected readonly detalhe = signal<DiaDetalhado | null>(null);

  protected readonly formulario = signal<Formulario | null>(null);
  protected readonly hora = signal('');
  protected readonly diaSeguinteEscolhido = signal<boolean | null>(null);
  protected readonly motivo = signal('');
  protected readonly texto = signal('');
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly salvo = signal(false);

  protected readonly motivos = MOTIVOS_DO_AJUSTE;
  protected readonly limite = LIMITE_DO_MOTIVO;
  protected readonly horas = horas;
  protected readonly quandoCurto = quandoCurto;
  protected readonly diaEMes = diaEMes;

  private readonly titulo = viewChild<ElementRef<HTMLElement>>('titulo');

  /** As viagens fora do ponto, cada uma com as horas da viagem e da batida (047c). */
  protected readonly viagensFora = computed(() => this.detalhe()?.dia.viagens.filter((v) => v.fora) ?? []);

  protected readonly tituloDoDia = computed(() => {
    const d = this.data();
    const semana = SEMANA[new Date(`${d}T12:00:00Z`).getUTCDay()];
    return `${semana.charAt(0).toUpperCase()}${semana.slice(1)}, ${diaEMes(d)}/${d.slice(0, 4)}`;
  });

  protected readonly diaSeguinteData = computed(() => {
    const d = new Date(`${this.data()}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return diaEMes(d.toISOString().slice(0, 10));
  });

  /** Só faz sentido perguntar pela madrugada seguinte com hora antes do meio-dia (RN-5). */
  protected readonly perguntaDiaSeguinte = computed(() => {
    const f = this.formulario();
    return (
      !!f &&
      (f.tipo === 'inclusao' || f.tipo === 'correcao') &&
      /^\d{2}:\d{2}$/.test(this.hora()) &&
      this.hora() < '12:00'
    );
  });

  /**
   * A hora digitada é da madrugada seguinte? Na correção, a da batida original; na inclusão, quando a jornada do
   * dia começa à tarde ou à noite e a hora vem antes da primeira batida. A pessoa pode trocar.
   */
  protected readonly diaSeguinte = computed(() => {
    if (!this.perguntaDiaSeguinte()) {
      return false;
    }
    const escolhido = this.diaSeguinteEscolhido();
    if (escolhido !== null) {
      return escolhido;
    }
    const f = this.formulario();
    if (f?.tipo === 'correcao' && f.linha) {
      return f.linha.minuto >= 1440;
    }
    const primeira = this.detalhe()?.dia.batidas[0];
    return !!primeira && primeira.minuto >= 720 && this.hora() < primeira.hora;
  });

  protected readonly valido = computed(() => {
    const f = this.formulario();
    return !!f && ajusteValido(f.tipo, this.motivo(), this.texto(), this.hora());
  });

  protected readonly tituloDoFormulario = computed(() => {
    const f = this.formulario();
    if (!f) {
      return '';
    }
    const h = f.linha?.hora ?? '';
    switch (f.tipo) {
      case 'inclusao':
        return 'Incluir batida';
      case 'correcao':
        return `Corrigir a batida das ${h}`;
      case 'desconsideracao':
        return `Desconsiderar a batida das ${h}`;
      default:
        return `Desfazer o ajuste das ${h}`;
    }
  });

  ngOnInit(): void {
    this.carregar();
  }

  ngAfterViewInit(): void {
    this.titulo()?.nativeElement.focus();
  }

  carregar(): void {
    this.estado.set('carregando');
    this.servico.dia(this.motorista(), this.data()).subscribe({
      next: (d) => {
        this.detalhe.set(d);
        this.estado.set('pronto');
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 ? 'nao-encontrado' : 'erro'),
    });
  }

  /** "Entrada" nas batidas válidas de posição par, como no design. */
  protected entrada(l: LancamentoNaTela): boolean {
    const validas = this.detalhe()?.lancamentos.filter((x) => x.situacao === 'valida') ?? [];
    return validas.indexOf(l) % 2 === 0;
  }

  /** A origem da linha (RN-3). */
  protected origem(l: LancamentoNaTela): string {
    switch (l.situacao) {
      case 'corrigida':
        return `Corrigida para ${l.corrigidaPara} · ${l.riscadaPor} · ${l.motivoDoRisco}`;
      case 'desconsiderada':
        return `Desconsiderada · ${l.riscadaPor} · ${l.motivoDoRisco}`;
      case 'desfeita':
        return `Ajuste desfeito · ${l.riscadaPor} · ${l.motivoDoRisco}`;
      default:
        return l.origem === 'ajuste'
          ? `Ajuste · ${l.autor} · ${l.motivo}`
          : `Relógio · NSR ${l.nsr}`;
    }
  }

  protected abrir(tipo: TipoDeAjuste, linha: LancamentoNaTela | null = null): void {
    this.formulario.set({ tipo, linha });
    this.hora.set(tipo === 'correcao' && linha ? linha.hora : '');
    this.diaSeguinteEscolhido.set(null);
    this.motivo.set('');
    this.texto.set('');
    this.erro.set(null);
    this.salvo.set(false);
  }

  protected cancelar(): void {
    this.formulario.set(null);
    this.erro.set(null);
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected salvar(): void {
    const f = this.formulario();
    if (!f || !this.valido() || this.salvando()) {
      return;
    }
    const pedido: PedidoDeAjuste = { tipo: f.tipo, motivo: this.motivo() };
    if (this.motivo() === 'Outro') {
      pedido.texto = this.texto().trim();
    }
    if (f.tipo === 'desfazer') {
      pedido.ajuste = f.linha?.desfazer ?? undefined;
    } else {
      pedido.dia = this.data();
    }
    if (f.tipo === 'correcao' || f.tipo === 'desconsideracao') {
      pedido.alvo = f.linha?.chave;
    }
    if (f.tipo === 'inclusao' || f.tipo === 'correcao') {
      pedido.hora = this.hora();
      pedido.diaSeguinte = this.diaSeguinte();
    }
    this.salvando.set(true);
    this.erro.set(null);
    this.servico.ajustar(this.motorista(), pedido).subscribe({
      next: (d) => {
        this.detalhe.set(d);
        this.salvando.set(false);
        this.formulario.set(null);
        this.salvo.set(true);
        this.ajustou.emit();
      },
      error: (e: HttpErrorResponse) => {
        this.salvando.set(false);
        const titulo = (e.error as { title?: string } | null)?.title;
        this.erro.set(e.status === 0 || !titulo ? SEM_CONEXAO : titulo);
      },
    });
  }
}
