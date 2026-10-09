import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { reais } from '../contratos/contrato';
import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import { DefinicaoDeFiltro, Selecao, contarOpcao, filtrar } from '../compartilhado/lista/lista';
import { SessaoService } from '../nucleo/sessao';
import {
  RespostaDaLista,
  MedicoesService,
  ResumoDaMedicao,
  STATUS,
  inteiro,
  percentual,
  podeVerMedicoes,
  rotuloDaCompetencia,
  seloDoStatus,
  totais,
} from './medicao';

function lerSelecao(p: ParamMap): Selecao {
  const status = p.get('status');
  return status ? { status: status.split(',') } : {};
}

/**
 * Medições só para ver (demanda 026; PROMPT-DESIGN A10): as medições de uma competência por contrato,
 * com o filtro Status e a competência no endereço (`?competencia=2026-09&status=faturada`) e a linha de
 * total. Sem competência no endereço, a API devolve a do mês anterior. O detalhe abre em página própria.
 */
@Component({
  selector: 'mv-lista-de-medicoes',
  imports: [ChipDeFiltro, SemPermissao],
  templateUrl: './lista-de-medicoes.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './medicoes.scss'],
})
export class ListaDeMedicoes implements OnInit {
  private readonly servico = inject(MedicoesService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);

  protected readonly permitido = computed(() =>
    podeVerMedicoes(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly resposta = signal<RespostaDaLista | null>(null);
  private readonly medicoes = computed(() => this.resposta()?.medicoes ?? []);

  private readonly parametros = toSignal(this.rota.queryParamMap, {
    initialValue: this.rota.snapshot.queryParamMap,
  });
  protected readonly selecao = toSignal(this.rota.queryParamMap.pipe(map(lerSelecao)), {
    initialValue: lerSelecao(this.rota.snapshot.queryParamMap),
  });
  private readonly competenciaPedida = computed(() => this.parametros().get('competencia'));

  protected readonly competencia = computed(() => this.resposta()?.competencia ?? null);
  /** Só os meses que têm medição; o mês aberto entra mesmo sem medição. */
  protected readonly competencias = computed(() => {
    const r = this.resposta();
    if (!r) {
      return [];
    }
    return r.competencias.includes(r.competencia)
      ? r.competencias
      : [r.competencia, ...r.competencias].sort().reverse();
  });

  protected readonly seloDoStatus = seloDoStatus;
  protected readonly rotuloDaCompetencia = rotuloDaCompetencia;
  protected readonly inteiro = inteiro;
  protected readonly percentual = percentual;
  protected readonly reais = reais;

  private readonly definicoes: DefinicaoDeFiltro<ResumoDaMedicao>[] = [
    { chave: 'status', rotulo: 'Status', opcoes: STATUS, valoresDo: (m) => [m.status] },
  ];

  protected readonly filtradas = computed(() =>
    filtrar(this.medicoes(), this.definicoes, this.selecao()),
  );
  protected readonly total = computed(() => totais(this.filtradas()));

  protected readonly chips = computed(() =>
    this.definicoes.map((d) => ({
      chave: d.chave,
      rotulo: d.rotulo,
      selecionados: this.selecao()[d.chave] ?? [],
      opcoes: d.opcoes.map((o): OpcaoComContagem => ({
        ...o,
        quantidade: contarOpcao(this.medicoes(), this.definicoes, this.selecao(), d.chave, o.valor),
      })),
    })),
  );

  /** "Status: Faturada ×". */
  protected readonly filtrosAtivos = computed(() => {
    const s = this.selecao();
    return this.definicoes
      .filter((d) => (s[d.chave] ?? []).length > 0)
      .map((d) => ({
        chave: d.chave,
        texto: `${d.rotulo}: ${d.opcoes
          .filter((o) => s[d.chave].includes(o.valor))
          .map((o) => o.rotulo)
          .join(', ')}`,
      }));
  });

  /** "5 medições · 1 faturada"; com filtro, "1 medição de 5 · 1 faturada". */
  protected readonly contador = computed(() => {
    const l = this.filtradas();
    const total = `${l.length} ${l.length === 1 ? 'medição' : 'medições'}`;
    const de = this.filtrosAtivos().length > 0 ? ` de ${this.medicoes().length}` : '';
    const faturadas = l.filter((m) => m.status === 'faturada').length;
    return `${total}${de} · ${faturadas} ${faturadas === 1 ? 'faturada' : 'faturadas'}`;
  });

  constructor() {
    // Trocar a competência no endereço carrega a lista de novo.
    effect(() => {
      const pedida = this.competenciaPedida();
      untracked(() => {
        const atual = this.resposta()?.competencia;
        if (this.permitido() && this.estado() !== 'carregando' && pedida && pedida !== atual) {
          this.carregar();
        }
      });
    });
  }

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.listar(this.competenciaPedida()).subscribe({
      next: (r) => {
        this.resposta.set(r);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected escolherCompetencia(competencia: string): void {
    this.mudarEndereco({ competencia });
  }

  protected marcar(chave: string, valores: string[]): void {
    this.mudarEndereco({ [chave]: valores.length ? valores.join(',') : null });
  }

  protected remover(chave: string): void {
    this.mudarEndereco({ [chave]: null });
  }

  protected limparTudo(): void {
    this.mudarEndereco({ status: null });
  }

  protected abrir(m: ResumoDaMedicao): void {
    void this.router.navigate(['/financeiro/medicoes', m.id]);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private mudarEndereco(parametros: Record<string, string | null>): void {
    void this.router.navigate(['/financeiro/medicoes'], {
      queryParams: parametros,
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }
}
