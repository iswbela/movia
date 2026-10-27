import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { combineLatest, distinctUntilChanged, map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { GavetaDoDia } from './gaveta-do-dia';
import {
  DiaDoEspelho,
  Espelho,
  PontoService,
  diaDaSemana,
  diaEMes,
  diaValido,
  domingo,
  faixasNoturnas,
  horas,
  iniciaisDe,
  mesDe,
  mesValido,
  podeImportarPonto,
  podeVerPonto,
  regua,
  seloDoFechamento,
  tituloDoMes,
} from './ponto-api';

/**
 * O espelho do mês de um motorista (demanda 047a, CA-4 a CA-6): os totais, e cada dia com as batidas, a régua de
 * 24 h (trabalhado, intervalo, horário noturno e as viagens realizadas), o total, a extra e a situação (incompleto,
 * viagem fora do ponto). O mês fica no endereço (`?mes=2026-09`). Clicar num dia abre a gaveta do dia, com os
 * ajustes de batida (047b). 047c: o contador "Infrações", os selos vermelhos de cada dia, e `?dia=` abre a
 * gaveta do dia.
 */
@Component({
  selector: 'mv-espelho-do-ponto',
  imports: [SemPermissao, RouterLink, GavetaDoDia],
  templateUrl: './espelho-do-ponto.html',
  styleUrl: './ponto.scss',
})
export class EspelhoDoPonto {
  private readonly servico = inject(PontoService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly relogio = inject(Relogio);

  protected readonly permitido = computed(() =>
    podeVerPonto(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<
    'carregando' | 'pronto' | 'erro' | 'sem-permissao' | 'nao-encontrado'
  >('carregando');
  protected readonly espelho = signal<Espelho | null>(null);
  /** O dia aberto na gaveta (047b). */
  protected readonly diaAberto = signal<string | null>(null);
  protected readonly podeAjustar = computed(() =>
    podeImportarPonto(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly motoristaId = computed(() => this.espelho()?.totais.id ?? '');

  private readonly parametros = toSignal(this.rota.queryParamMap, {
    initialValue: this.rota.snapshot.queryParamMap,
  });
  protected readonly mes = computed(
    () => mesValido(this.parametros().get('mes')) ?? mesDe(this.relogio.agora()),
  );
  protected readonly titulo = computed(() => tituloDoMes(this.mes()).toLowerCase());

  protected readonly noturnas = computed(() => {
    const e = this.espelho();
    return e ? faixasNoturnas(e.regras) : [];
  });

  protected readonly horas = horas;
  protected readonly iniciais = iniciaisDe;
  protected readonly diaDaSemana = diaDaSemana;
  protected readonly diaEMes = diaEMes;
  protected readonly seloDoFechamento = seloDoFechamento;
  protected readonly domingo = domingo;
  protected readonly regua = regua;
  protected readonly marcas = [6, 12, 18].map((h) => (h / 24) * 100);

  constructor() {
    combineLatest([this.rota.paramMap, this.rota.queryParamMap])
      .pipe(
        map(([p, q]) => `${p.get('motorista')}|${q.get('mes')}`),
        distinctUntilChanged(),
      )
      .subscribe(() => {
        if (this.permitido()) {
          this.carregar();
        } else {
          this.estado.set('sem-permissao');
        }
      });
  }

  carregar(): void {
    const motorista = this.rota.snapshot.paramMap.get('motorista') ?? '';
    this.estado.set('carregando');
    this.servico.espelho(motorista, this.mes()).subscribe({
      next: (e) => {
        this.espelho.set(e);
        this.estado.set('pronto');
        // 047c: o link dos Alertas abre o espelho no dia da infração (`?dia=2026-09-30`), com a gaveta aberta.
        const dia = diaValido(this.rota.snapshot.queryParamMap.get('dia'), this.mes());
        if (dia && e.dias.some((d) => d.data === dia)) {
          this.diaAberto.set(dia);
        }
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(
          e.status === 403
            ? 'sem-permissao'
            : e.status === 404 || e.status === 400
              ? 'nao-encontrado'
              : 'erro',
        ),
    });
  }

  /** Depois de um ajuste: os totais do dia e do mês, sem tirar a tela do lugar. */
  protected recarregar(): void {
    const motorista = this.rota.snapshot.paramMap.get('motorista') ?? '';
    this.servico.espelho(motorista, this.mes()).subscribe({ next: (e) => this.espelho.set(e) });
  }

  protected abrirDia(d: DiaDoEspelho, evento?: Event): void {
    evento?.preventDefault();
    this.diaAberto.set(d.data);
  }

  protected extra(d: DiaDoEspelho): number {
    return d.extraUtil + d.extraDomingo;
  }

  /** A frase do dia para leitor de tela: os pares e as viagens. */
  protected descricao(d: DiaDoEspelho): string {
    const viagens = d.viagens.map(
      (v) => `viagem ${v.numero} das ${v.saida} às ${v.chegada}${v.fora ? ', fora do ponto' : ''}`,
    );
    return viagens.length ? `Viagens: ${viagens.join('; ')}.` : 'Sem viagens.';
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
