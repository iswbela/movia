import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { SessaoService } from '../nucleo/sessao';
import {
  Alerta,
  AlertasService,
  PainelDeAlertas,
  SEVERIDADES,
  SeveridadeDoAlerta,
  dataBrasileira,
  rotaDoDono,
} from './alertas-api';

const ROTULOS: Record<SeveridadeDoAlerta, string> = {
  vencido: 'Vencido',
  critico: 'Crítico',
  atencao: 'Atenção',
  planejamento: 'Planejamento',
};

/** Categorias do design. Só "documento" existe; as outras ficam "Em breve" (004, RN-2). */
const CATEGORIAS = [
  { valor: 'todas', rotulo: 'Todas', disponivel: true },
  { valor: 'documento', rotulo: 'documento', disponivel: true },
  { valor: 'preventiva', rotulo: 'preventiva', disponivel: false },
  { valor: 'jornada', rotulo: 'jornada', disponivel: false },
  { valor: 'contrato', rotulo: 'contrato', disponivel: false },
  { valor: 'frota', rotulo: 'frota', disponivel: false },
  { valor: 'consumo', rotulo: 'consumo', disponivel: false },
  { valor: 'multa', rotulo: 'multa', disponivel: false },
] as const;

/**
 * Vencimentos e alertas, só para ver (demanda 016a, design Alertas): resumo por severidade, filtro
 * de categoria, grupos e o quadro "Como funciona". Tudo calculado na hora pelo backend.
 */
@Component({
  selector: 'mv-alertas',
  imports: [RouterLink, SemPermissao],
  templateUrl: './alertas.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './alertas.scss'],
})
export class Alertas implements OnInit {
  private readonly servico = inject(AlertasService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);
  private readonly destruir = inject(DestroyRef);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'sem-permissao'>('carregando');
  protected readonly painel = signal<PainelDeAlertas | null>(null);
  protected readonly severidade = signal<SeveridadeDoAlerta | null>(null);
  protected readonly categoria = signal<string>('todas');
  protected readonly categorias = CATEGORIAS;
  protected readonly dataBrasileira = dataBrasileira;
  protected readonly rotaDoDono = rotaDoDono;

  private readonly alertas = computed(() => this.painel()?.alertas ?? []);

  protected readonly resumo = computed(() => {
    const p = this.painel();
    const subtitulos: Record<SeveridadeDoAlerta, string> = {
      vencido: 'bloqueia nova viagem',
      critico: `até ${p?.criticoDias ?? ''} dias`,
      atencao: `até ${p?.atencaoDias ?? ''} dias`,
      planejamento: `mais de ${p?.atencaoDias ?? ''} dias ou sem data`,
    };
    return SEVERIDADES.map((s) => ({
      severidade: s,
      rotulo: ROTULOS[s],
      numero: this.alertas().filter((a) => a.severidade === s).length,
      subtitulo: subtitulos[s],
    }));
  });

  protected readonly grupos = computed(() =>
    SEVERIDADES.filter((s) => !this.severidade() || this.severidade() === s)
      .map((s) => {
        const itens = this.alertas().filter(
          (a) => a.severidade === s && (this.categoria() === 'todas' || a.categoria === this.categoria()),
        );
        return {
          severidade: s,
          rotulo: ROTULOS[s],
          contagem: `${itens.length} ${itens.length === 1 ? 'alerta' : 'alertas'}`,
          itens,
        };
      })
      .filter((g) => g.itens.length > 0),
  );

  protected readonly semAlertas = computed(() => this.alertas().length === 0);

  ngOnInit(): void {
    const filtro = this.rota.queryParamMap.subscribe((q) => {
      const s = q.get('severidade');
      this.severidade.set(SEVERIDADES.includes(s as SeveridadeDoAlerta) ? (s as SeveridadeDoAlerta) : null);
    });
    this.destruir.onDestroy(() => filtro.unsubscribe());
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.listar().subscribe({
      next: (p) => {
        this.painel.set(p);
        this.estado.set('pronto');
      },
      error: (e: HttpErrorResponse) => this.estado.set(e.status === 403 ? 'sem-permissao' : 'erro'),
    });
  }

  /** Clicar no cartão filtra a severidade; clicar de novo tira o filtro. O filtro vai para o endereço. */
  protected filtrar(s: SeveridadeDoAlerta): void {
    this.irPara(this.severidade() === s ? null : s);
  }

  protected escolherCategoria(valor: string): void {
    this.categoria.set(valor);
  }

  protected limparFiltros(): void {
    this.categoria.set('todas');
    this.irPara(null);
  }

  protected textoDoLink(a: Alerta): string {
    return a.donoTipo === 'veiculo' ? 'Ver veículo' : 'Ver motorista';
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private irPara(severidade: SeveridadeDoAlerta | null): void {
    void this.router.navigate([], {
      relativeTo: this.rota,
      queryParams: { severidade },
      replaceUrl: true,
    });
  }
}
