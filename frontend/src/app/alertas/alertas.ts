import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { AcoesDaOs } from '../manutencao/acoes-da-os';
import { podeMexerNaOs } from '../manutencao/manutencao';
import { SessaoService } from '../nucleo/sessao';
import {
  Alerta,
  AlertasService,
  ConferenciaDePrazos,
  NAO_CONFERIU,
  PainelDeAlertas,
  SEVERIDADES,
  SeveridadeDoAlerta,
  dataBrasileira,
  diaEHoraDeBrasilia,
  horaDeBrasilia,
  idDoAviso,
  rotaDoDono,
} from './alertas-api';

const ROTULOS: Record<SeveridadeDoAlerta, string> = {
  vencido: 'Vencido',
  critico: 'Crítico',
  atencao: 'Atenção',
  planejamento: 'Planejamento',
};

/**
 * Categorias do design. "documento" (016a), "problema" (016c, logo depois de documento) e "preventiva"
 * (017a) existem; as outras ficam "Em breve" (004, RN-2).
 */
const CATEGORIAS = [
  { valor: 'todas', rotulo: 'Todas', disponivel: true },
  { valor: 'documento', rotulo: 'documento', disponivel: true },
  { valor: 'problema', rotulo: 'problema', disponivel: true },
  { valor: 'preventiva', rotulo: 'preventiva', disponivel: true },
  { valor: 'jornada', rotulo: 'jornada', disponivel: false },
  { valor: 'contrato', rotulo: 'contrato', disponivel: false },
  { valor: 'frota', rotulo: 'frota', disponivel: false },
  { valor: 'consumo', rotulo: 'consumo', disponivel: false },
  { valor: 'multa', rotulo: 'multa', disponivel: false },
] as const;

/**
 * Vencimentos e alertas (demandas 016a e 017a, design Alertas): resumo por severidade, filtro de
 * categoria, grupos e o quadro "Como funciona". Documentos e preventivas, tudo calculado na hora pelo
 * backend. Na linha de preventiva, o atalho é "Ver OS-<nº>" (OS aberta ligada ao item), "Gerar OS"
 * (quem abre OS, 024c RN-11) ou "Ver plano" (017a, RN-5).
 *
 * 017b: a linha com pendência de prazo aberta ganha o chip "aberta · Escritório" ou "em andamento · <pessoa>",
 * que abre o painel. A situação da conferência de prazos de hoje vem à parte: com "falhou" ou "atrasada", um
 * aviso amarelo no alto (com "Conferir agora" para o administrador e o diretor); "em dia", uma linha no quadro
 * "Como funciona". Se a situação demora ou falha, as linhas aparecem normalmente e não há aviso.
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
  private readonly acoes = inject(AcoesDaOs);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'sem-permissao'>('carregando');
  protected readonly painel = signal<PainelDeAlertas | null>(null);
  protected readonly severidade = signal<SeveridadeDoAlerta | null>(null);
  protected readonly categoria = signal<string>('todas');
  protected readonly categorias = CATEGORIAS;
  protected readonly dataBrasileira = dataBrasileira;
  protected readonly rotaDoDono = rotaDoDono;
  protected readonly idDoAviso = idDoAviso;
  /** "Configurar avisos" no cabeçalho: só o administrador, que muda os prazos (035, RN-8). */
  protected readonly podeConfigurar = computed(() => this.sessaoService.podeAdministrar());
  /** Administrador, diretor e manutenção abrem OS: "Gerar OS" na preventiva sem OS (024c RN-11). */
  protected readonly podeAbrirOs = computed(() =>
    podeMexerNaOs(this.sessaoService.sessao()?.perfil?.codigo),
  );

  /** A conferência de prazos de hoje (017b); nula enquanto carrega ou se a consulta falhar. */
  protected readonly conferencia = signal<ConferenciaDePrazos | null>(null);
  protected readonly conferindo = signal(false);
  /** O fim do "Conferir agora": a mensagem e se deu certo. */
  protected readonly resultadoDaConferencia = signal<{ texto: string; erro: boolean } | null>(null);

  /** O aviso amarelo (RN-16): a conferência de hoje falhou ou está atrasada. */
  protected readonly avisoDaConferencia = computed(() => {
    const c = this.conferencia();
    if (!c || (c.situacao !== 'falhou' && c.situacao !== 'atrasada')) {
      return null;
    }
    return {
      ultima: c.ultimaConcluida
        ? `Última conferência concluída: ${diaEHoraDeBrasilia(c.ultimaConcluida)}.`
        : 'Nenhuma conferência concluída ainda.',
      podeConferir: c.podeConferir,
    };
  });

  /** "Prazos conferidos hoje às 04:30." no quadro "Como funciona" (RN-16). */
  protected readonly conferidaHoje = computed(() => {
    const c = this.conferencia();
    return c?.situacao === 'em_dia' && c.concluidaHoje
      ? `Prazos conferidos hoje às ${horaDeBrasilia(c.concluidaHoje)}.`
      : null;
  });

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
    this.carregarConferencia();
  }

  /** A situação da conferência (017b): à parte, sem atrasar as linhas; na falha, nada aparece. */
  protected carregarConferencia(): void {
    this.servico.conferencia().subscribe({
      next: (c) => this.conferencia.set(c),
      error: () => this.conferencia.set(null),
    });
  }

  /**
   * "Conferir agora" (RN-17): "Conferindo…" e desabilitado enquanto roda; no fim, a mensagem e a tela
   * recarrega. Na falha (inclusive sem rede), a mensagem para tentar de novo.
   */
  protected conferirAgora(): void {
    if (this.conferindo()) {
      return;
    }
    this.conferindo.set(true);
    this.resultadoDaConferencia.set(null);
    this.servico.conferirAgora().subscribe({
      next: (r) => {
        this.conferindo.set(false);
        this.resultadoDaConferencia.set({ texto: r.mensagem, erro: false });
        this.carregar();
        this.carregarConferencia();
      },
      error: () => {
        this.conferindo.set(false);
        this.resultadoDaConferencia.set({ texto: NAO_CONFERIU, erro: true });
      },
    });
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

  /**
   * "Gerar OS" na linha de preventiva: o painel da 024c já preenchido com o ônibus e o item. Com a OS
   * aberta, as linhas dos itens dela passam a "Ver OS-<nº>" sem recarregar (017a, RN-5).
   */
  protected async gerarOs(a: Alerta): Promise<void> {
    if (!a.detalhe) {
      return;
    }
    const os = await this.acoes.abrirNova({ item: a.detalhe });
    if (!os) {
      return;
    }
    const itens = new Set(os.itensDoPlano?.map((p) => p.id) ?? [a.detalhe.id]);
    this.painel.update((p) =>
      p
        ? {
            ...p,
            alertas: p.alertas.map((x) =>
              x.detalhe && itens.has(x.detalhe.id)
                ? { ...x, detalhe: { ...x.detalhe, osAberta: { id: os.id, numero: os.numero } } }
                : x,
            ),
          }
        : p,
    );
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
