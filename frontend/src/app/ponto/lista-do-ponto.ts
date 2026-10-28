import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { distinctUntilChanged, map } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { ModalDeImportacaoDoPonto } from './modal-de-importacao';
import { AcaoDoMes, ModalDoMes } from './modal-do-mes';
import { PainelDeLancamento } from './painel-de-lancamento';
import {
  Lancado,
  MesDoPonto,
  NaoReconhecido,
  PontoService,
  TotaisDoMotorista,
  horas,
  infracoes,
  iniciaisDe,
  mesDe,
  mesValido,
  milhar,
  nomeDoMes,
  outroMes,
  podeFecharPonto,
  podeImportarPonto,
  podeReabrirPonto,
  podeVerPonto,
  quandoCurto,
  diaEMes,
  seloDoFechamento,
  tituloDoMes,
} from './ponto-api';

type Filtro = 'todos' | 'pendencia' | 'infracao';

/**
 * Ponto dos motoristas, a lista do mês (demanda 047a, CA-3): os cartões de resumo, a barra do mês com a última
 * importação e os CPFs não reconhecidos, a busca por nome, o filtro "Só com pendência" e uma linha por motorista.
 * O mês fica no endereço (`?mes=2026-09`). Ver: administrador, administrativo e diretor; importar: os dois primeiros.
 * 047c: o cartão "Infrações" (que filtra), o filtro "Só com infração" e o selo "N infrações" na linha.
 * 047d: o selo "Aberto para ajustes" ou "Fechado em 05/10 por …" na barra do mês, "Fechar o mês" (administrador e
 * administrativo), "Reabrir mês" (só o administrador), "Exportar planilha" (os três) e a importação desligada no
 * mês fechado.
 */
@Component({
  selector: 'mv-lista-do-ponto',
  imports: [SemPermissao, RouterLink, ModalDeImportacaoDoPonto, ModalDoMes, PainelDeLancamento],
  templateUrl: './lista-do-ponto.html',
  styleUrl: './ponto.scss',
})
export class ListaDoPonto {
  private readonly servico = inject(PontoService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly relogio = inject(Relogio);
  private readonly avisos = inject(AvisosService);

  private readonly perfil = computed(() => this.sessaoService.sessao()?.perfil?.codigo);
  protected readonly permitido = computed(() => podeVerPonto(this.perfil()));
  protected readonly podeImportar = computed(() => podeImportarPonto(this.perfil()));
  protected readonly podeFechar = computed(() => podeFecharPonto(this.perfil()));
  protected readonly podeReabrir = computed(() => podeReabrirPonto(this.perfil()));
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'sem-permissao'>('carregando');
  protected readonly dados = signal<MesDoPonto | null>(null);
  protected readonly busca = signal('');
  protected readonly filtro = signal<Filtro>('todos');
  protected readonly modal = signal<'importar' | 'lancar' | 'nao-reconhecidos' | AcaoDoMes | null>(null);
  /** Hoje em São Paulo ("2026-10-06"): o dia padrão e o limite do "Lançar ponto" (052, RN-2). */
  protected readonly hoje = computed(() =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(this.relogio.agora()),
  );
  /** O mês fechado (047d): sem importar nem ajustar, e o selo no topo. */
  protected readonly fechado = computed(() => this.dados()?.situacao?.fechado ?? false);
  protected readonly selo = computed(() => {
    const s = this.dados()?.situacao;
    return s?.fechado ? seloDoFechamento(s) : 'Aberto para ajustes';
  });

  private readonly parametros = toSignal(this.rota.queryParamMap, {
    initialValue: this.rota.snapshot.queryParamMap,
  });
  protected readonly mes = computed(
    () => mesValido(this.parametros().get('mes')) ?? mesDe(this.relogio.agora()),
  );
  protected readonly titulo = computed(() => tituloDoMes(this.mes()));
  protected readonly nomeDoMes = computed(() => nomeDoMes(this.mes()));

  protected readonly motoristas = computed(() => this.dados()?.motoristas ?? []);
  protected readonly regras = computed(() => this.dados()?.regras ?? null);

  protected readonly totais = computed(() =>
    this.motoristas().reduce(
      (t, m) => ({
        extraUtil: t.extraUtil + m.extraUtil,
        extraDomingo: t.extraDomingo + m.extraDomingo,
        noturno: t.noturno + m.noturno,
        incompletos: t.incompletos + m.incompletos,
        foraDoPonto: t.foraDoPonto + m.foraDoPonto,
        infracoes: t.infracoes + m.infracoes,
      }),
      { extraUtil: 0, extraDomingo: 0, noturno: 0, incompletos: 0, foraDoPonto: 0, infracoes: 0 },
    ),
  );

  protected readonly filtrados = computed(() => {
    const termo = normalizar(this.busca());
    const filtro = this.filtro();
    return this.motoristas().filter(
      (m) =>
        (filtro !== 'pendencia' || comPendencia(m)) &&
        (filtro !== 'infracao' || m.infracoes > 0) &&
        (!termo || normalizar(m.nome).includes(termo)),
    );
  });

  protected readonly naoReconhecidos = computed<NaoReconhecido[]>(
    () => this.dados()?.ultimaImportacao?.naoReconhecidos ?? [],
  );

  protected readonly horas = horas;
  protected readonly iniciais = iniciaisDe;
  protected readonly milhar = milhar;
  protected readonly quandoCurto = quandoCurto;
  protected readonly comPendencia = comPendencia;
  protected readonly textoDasInfracoes = infracoes;

  constructor() {
    this.rota.queryParamMap
      .pipe(
        map((p) => p.get('mes')),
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
    this.estado.set('carregando');
    this.servico.mes(this.mes()).subscribe({
      next: (d) => {
        this.dados.set(d);
        this.estado.set('pronto');
      },
      error: (e: HttpErrorResponse) => this.estado.set(e.status === 403 ? 'sem-permissao' : 'erro'),
    });
  }

  protected mudarMes(passo: number): void {
    void this.router.navigate([], {
      relativeTo: this.rota,
      queryParams: { mes: outroMes(this.mes(), passo) },
      queryParamsHandling: 'merge',
    });
  }

  protected escolherFiltro(filtro: Filtro): void {
    this.filtro.set(this.filtro() === filtro ? 'todos' : filtro);
  }

  protected abrir(m: TotaisDoMotorista): void {
    void this.router.navigate(['/ponto', m.id], { queryParams: { mes: this.mes() } });
  }

  protected importou(): void {
    this.carregar();
  }

  /** "Ponto lançado: 4 batidas de Caio Barros em 05/09." com "Ver espelho" (052, RN-5). */
  protected lancou(r: Lancado): void {
    this.modal.set(null);
    this.carregar();
    const batidas = r.batidas === 1 ? '1 batida' : `${r.batidas} batidas`;
    this.avisos.mostrar({
      texto: `Ponto lançado: ${batidas} de ${r.nome} em ${diaEMes(r.dia)}.`,
      acao: {
        rotulo: 'Ver espelho',
        rota: ['/ponto', r.motoristaId],
        parametros: { mes: r.dia.slice(0, 7) },
      },
    });
  }

  /** Fechou ou reabriu (047d): a barra, os botões e a importação seguem a situação nova. */
  protected mudouASituacao(): void {
    this.carregar();
  }

  protected abrirModal(acao: AcaoDoMes): void {
    this.modal.set(acao);
  }

  protected textoDosNaoReconhecidos(lista: NaoReconhecido[]): string {
    return lista.length === 1 ? '1 CPF não reconhecido' : `${lista.length} CPFs não reconhecidos`;
  }

  protected batidasDosNaoReconhecidos(lista: NaoReconhecido[]): number {
    return lista.reduce((t, n) => t + n.batidas, 0);
  }

  protected plural(n: number, um: string, varios: string): string {
    return `${n} ${n === 1 ? um : varios}`;
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}

function comPendencia(m: TotaisDoMotorista): boolean {
  return m.incompletos > 0 || m.foraDoPonto > 0;
}

function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
