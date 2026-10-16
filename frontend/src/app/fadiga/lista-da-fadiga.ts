import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { distinctUntilChanged, map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import {
  EVIDENCIAS,
  FadigaService,
  GRAVIDADES,
  ItemDaFadiga,
  ListaDeEventos,
  Periodo,
  SITUACOES,
  TIPOS,
  TipoDeEvento,
  podeVerFadiga,
  rotuloDoTipo,
  textoDaViagem,
  textoDoQuando,
} from './fadiga-api';
import { IconeDoEvento } from './icone-do-evento';

const PERIODOS: { chave: Periodo; rotulo: string }[] = [
  { chave: 'hoje', rotulo: 'Hoje' },
  { chave: '7', rotulo: '7 dias' },
  { chave: '30', rotulo: '30 dias' },
];

/**
 * Fadiga, a lista (demanda 045, RN-6): o período e o tipo no endereço, um cartão por tipo com a quantidade e a
 * fonte, e a tabela do mais recente para o mais antigo. Clicar na linha abre o detalhe do evento, ou o do
 * descanso curto.
 */
@Component({
  selector: 'mv-lista-da-fadiga',
  imports: [SemPermissao, IconeDoEvento],
  templateUrl: './lista-da-fadiga.html',
  styleUrl: './fadiga.scss',
})
export class ListaDaFadiga implements OnInit {
  private readonly servico = inject(FadigaService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly relogio = inject(Relogio);

  protected readonly permitido = computed(() =>
    podeVerFadiga(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly lista = signal<ListaDeEventos | null>(null);

  private readonly parametros = toSignal(this.rota.queryParamMap, {
    initialValue: this.rota.snapshot.queryParamMap,
  });
  protected readonly periodo = computed<Periodo>(() => {
    const p = this.parametros().get('periodo');
    return p === '7' || p === '30' ? p : 'hoje';
  });
  protected readonly tipo = computed<TipoDeEvento | null>(() => {
    const t = this.parametros().get('tipo');
    return TIPOS.some((x) => x.chave === t) ? (t as TipoDeEvento) : null;
  });
  protected readonly itens = computed(() => {
    const tipo = this.tipo();
    return (this.lista()?.itens ?? []).filter((i) => !tipo || i.tipo === tipo);
  });

  protected readonly periodos = PERIODOS;
  protected readonly tipos = TIPOS;
  protected readonly gravidades = GRAVIDADES;
  protected readonly situacoes = SITUACOES;
  protected readonly evidencias = EVIDENCIAS;
  protected readonly rotuloDoTipo = rotuloDoTipo;
  protected readonly textoDaViagem = textoDaViagem;

  constructor() {
    this.rota.queryParamMap
      .pipe(
        map((p) => p.get('periodo')),
        distinctUntilChanged(),
      )
      .subscribe(() => {
        if (this.permitido()) {
          this.carregar();
        }
      });
  }

  ngOnInit(): void {
    if (!this.permitido()) {
      this.estado.set('pronto');
    }
  }

  carregar(): void {
    this.estado.set('carregando');
    this.servico.lista(this.periodo()).subscribe({
      next: (l) => {
        this.lista.set(l);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected quando(item: ItemDaFadiga): string {
    return textoDoQuando(item.quando, this.relogio.agora());
  }

  protected escolherPeriodo(periodo: Periodo): void {
    void this.router.navigate([], {
      relativeTo: this.rota,
      queryParams: { periodo: periodo === 'hoje' ? null : periodo },
      queryParamsHandling: 'merge',
    });
  }

  protected escolherTipo(tipo: TipoDeEvento): void {
    void this.router.navigate([], {
      relativeTo: this.rota,
      queryParams: { tipo: this.tipo() === tipo ? null : tipo },
      queryParamsHandling: 'merge',
    });
  }

  protected abrir(item: ItemDaFadiga): void {
    if (item.tipo === 'descanso') {
      void this.router.navigate(['/fadiga/descanso', item.motoristaId, item.dia]);
    } else {
      void this.router.navigate(['/fadiga', item.id]);
    }
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
