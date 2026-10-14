import {
  Component,
  OnInit,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';
import { AcoesDaOs } from './acoes-da-os';

import {
  ManutencaoDoOnibus,
  ItemDoPlano,
  ManutencaoService,
  OrdemDeServico,
  km,
  plural,
  podeGerarOs,
  podeMexerNaOs,
  reais,
  textoDoFaltam,
  textoDoIntervalo,
} from './manutencao';

const DIA_E_MES = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
});
const HORA = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** "06/10 05:40", no horário de Brasília. */
export function diaMesEHora(instante: string): string {
  const quando = new Date(instante);
  return `${DIA_E_MES.format(quando)} ${HORA.format(quando)}`;
}

/** "06/10", no horário de Brasília. */
export function diaEMes(instante: string): string {
  return DIA_E_MES.format(new Date(instante));
}

/** "a cada 15.000 km" ou "a cada 180 dias": a medida que decide a barra (037c, RN-5). */
export function textoDoACada(p: ItemDoPlano): string {
  if (p.medida === 'km' && p.intervaloKm != null) {
    return `a cada ${km(p.intervaloKm)}`;
  }
  if (p.medida === 'dias' && p.intervaloDias != null) {
    return `a cada ${plural(p.intervaloDias, 'dia', 'dias')}`;
  }
  const intervalo = textoDoIntervalo(p);
  return intervalo === '—' ? '—' : `a cada ${intervalo}`;
}

/** Peças + mão de obra, como no detalhe da OS (024c CA-10); "—" sem nenhum dos dois (037c, RN-7). */
export function custoTotal(os: Pick<OrdemDeServico, 'custoPecas' | 'custoMaoObra'>): string {
  if (os.custoPecas == null && os.custoMaoObra == null) {
    return '—';
  }
  return reais((os.custoPecas ?? 0) + (os.custoMaoObra ?? 0));
}

/**
 * Aba Manutenção da ficha do ônibus (024, `?aba=manutencao`), no desenho do design (037c, RN-5 a RN-7):
 * "Plano preventivo" com as barras, "Consertos abertos" em cartões e "Histórico de consertos" com o custo.
 * Cada OS abre o detalhe. Quem mexe na OS (024c RN-11) tem "Abrir conserto" (o painel "Nova OS", com o
 * ônibus já escolhido) e "Gerar OS" nas linhas vencidas ou próximas do plano; a aba recarrega quando uma
 * OS do ônibus muda ou é aberta.
 */
@Component({
  selector: 'mv-aba-manutencao',
  imports: [RouterLink],
  templateUrl: './aba-manutencao.html',
  styleUrl: './aba-manutencao.scss',
})
export class AbaManutencao implements OnInit {
  readonly onibus = input.required<string>();
  /** Prefixo, para o ônibus já escolhido no painel "Nova OS". */
  readonly prefixo = input('');
  /** Uma OS do ônibus mudou ou foi aberta: a ficha atualiza o "Na oficina" (024 RN-3). */
  readonly mudou = output<void>();

  private readonly servico = inject(ManutencaoService);
  private readonly router = inject(Router);
  private readonly acoes = inject(AcoesDaOs);
  private readonly sessaoService = inject(SessaoService);

  protected readonly podeMexer = computed(() =>
    podeMexerNaOs(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly podeGerarOs = podeGerarOs;

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly dados = signal<ManutencaoDoOnibus | null>(null);
  protected readonly textoDoFaltam = textoDoFaltam;
  protected readonly textoDoACada = textoDoACada;
  protected readonly diaMesEHora = diaMesEHora;

  /** Não concluídas nem canceladas, da abertura mais recente para a mais antiga (RN-6). */
  protected readonly abertas = computed(() =>
    (this.dados()?.os ?? []).filter((o) => o.status !== 'concluida' && o.status !== 'cancelada'),
  );

  /** Concluídas, da conclusão mais recente para a mais antiga, com o custo (RN-7). */
  protected readonly historico = computed(() =>
    (this.dados()?.os ?? [])
      .filter((o) => o.status === 'concluida')
      .sort((a, b) => (b.conclusao ?? '').localeCompare(a.conclusao ?? ''))
      .map((o) => ({ os: o, dia: o.conclusao ? diaEMes(o.conclusao) : '—', custo: custoTotal(o) })),
  );

  /** "Própria · Edson Pires" (RN-6). */
  protected oficinaEResponsavel(os: OrdemDeServico): string {
    return os.responsavel ? `${os.oficina} · ${os.responsavel}` : os.oficina;
  }

  /** A barra cheia na vencida (RN-5). */
  protected largura(p: ItemDoPlano): number {
    return p.situacao === 'vencida' ? 100 : Math.max(2, Math.min(100, p.progresso));
  }

  constructor() {
    // Só as mudanças depois de a aba abrir, e só as do ônibus dela.
    let anterior = this.acoes.mudou();
    effect(() => {
      const mudou = this.acoes.mudou();
      if (mudou && mudou !== anterior) {
        anterior = mudou;
        if (mudou.veiculoId === untracked(() => this.onibus())) {
          untracked(() => {
            this.recarregar();
            this.mudou.emit();
          });
        }
      }
    });
  }

  ngOnInit(): void {
    this.carregar();
  }

  /** "Nova OS" com o ônibus da ficha já escolhido (024c RN-1, CA-4). */
  protected novaOs(): void {
    void this.acoes.abrirNova({ onibus: { id: this.onibus(), prefixo: this.prefixo() } });
  }

  /** "Gerar OS" na linha do plano (024c RN-4). */
  protected gerarOs(item: ItemDoPlano): void {
    void this.acoes.abrirNova({ item });
  }

  /** Sem o esqueleto: a aba continua na tela enquanto recarrega. */
  private recarregar(): void {
    this.servico.doOnibus(this.onibus()).subscribe({
      next: (d) => this.dados.set(d),
      error: () => this.estado.set('erro'),
    });
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.doOnibus(this.onibus()).subscribe({
      next: (d) => {
        this.dados.set(d);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  /** Abre o painel da OS sobre a ficha; ao fechar, volta para a aba Manutenção da ficha. */
  protected abrir(os: OrdemDeServico): void {
    void this.router.navigate(['/cadastros/onibus', this.onibus(), 'os', os.id], {
      queryParams: { aba: 'manutencao' },
    });
  }
}
