import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  Injector,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { SessaoService } from '../nucleo/sessao';
import {
  Configuracoes as Dados,
  ConfiguracoesService,
  EntradaDoHistorico,
  SECOES,
  Secao,
  CampoDaJornada,
  duracao,
  emHoras,
  errosDaJornada,
  errosDaPreventiva,
  errosDosPrazos,
  inteiro,
  milhar,
  quandoBrasileiro,
} from './configuracoes-api';

type Erros = Record<string, string | undefined>;

/** Estado de gravação de uma seção: a mensagem geral (409, sem conexão) e a de cada campo (422). */
interface Gravacao {
  salvando: boolean;
  mensagem: string | null;
  erros: Erros;
}

const LIVRE: Gravacao = { salvando: false, mensagem: null, erros: {} };
const SEM_CONEXAO = 'Não foi possível salvar. Verifique sua conexão e tente de novo.';

/**
 * Configurações da empresa da sessão (demanda 035): duas seções lado a lado, cada uma com o próprio "Salvar"
 * (habilitado só com mudança) e "Descartar" — Prazos dos documentos e Manutenção preventiva — mais a "Jornada dos motoristas" (047a), e o "Histórico de
 * alterações". Os dados da empresa (nome, sigla, telefone e logo) foram para o cadastro do cliente, do admin do
 * sistema (046). Só o administrador; os outros perfis veem "Acesso não autorizado". `?secao=` rola até a seção.
 */
@Component({
  selector: 'mv-configuracoes',
  imports: [ReactiveFormsModule, SemPermissao],
  templateUrl: './configuracoes.html',
  styleUrl: './configuracoes.scss',
})
export class Configuracoes implements OnInit {
  private readonly servico = inject(ConfiguracoesService);
  private readonly sessaoService = inject(SessaoService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destruir = inject(DestroyRef);
  private readonly injetor = inject(Injector);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly podeAdministrar = this.sessaoService.podeAdministrar;
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'sem-permissao'>('carregando');
  protected readonly dados = signal<Dados | null>(null);
  protected readonly nomeDaEmpresa = computed(
    () => this.dados()?.empresa.nome ?? this.sessaoService.sessao()?.empresa?.nome ?? '',
  );

  protected readonly prazos = this.fb.group({ critico: '', atencao: '' });
  protected readonly preventiva = this.fb.group({ km: '', dias: '' });
  protected readonly jornada = this.fb.group({
    jornadaDiaria: '',
    jornadaSemanal: '',
    extraUtil: '',
    extraDomingo: '',
    noturnoInicio: '',
    noturnoFim: '',
    horaNoturna: '',
    adicionalNoturno: '',
    direcaoContinua: '',
    pausaDaDirecao: '',
    intervaloMinimo: '',
    jornadaComIntervalo: '',
    extraMaxima: '',
  });
  private readonly valorDosPrazos = toSignal(this.prazos.valueChanges, { initialValue: this.prazos.value });
  private readonly valorDaPreventiva = toSignal(this.preventiva.valueChanges, {
    initialValue: this.preventiva.value,
  });

  private readonly valorDaJornada = toSignal(this.jornada.valueChanges, { initialValue: this.jornada.value });
  protected readonly gravacaoDaJornada = signal<Gravacao>(LIVRE);
  protected readonly gravacaoDosPrazos = signal<Gravacao>(LIVRE);
  protected readonly gravacaoDaPreventiva = signal<Gravacao>(LIVRE);

  protected readonly historico = signal<EntradaDoHistorico[]>([]);
  protected readonly estadoDoHistorico = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly temMaisHistorico = signal(false);
  private paginaDoHistorico = 0;

  protected readonly quandoBrasileiro = quandoBrasileiro;

  protected readonly prazosMudaram = computed(() => {
    const d = this.dados()?.prazos;
    const v = this.valorDosPrazos();
    return !!d && (inteiro(v.critico ?? '') !== d.criticoDias || inteiro(v.atencao ?? '') !== d.atencaoDias);
  });

  protected readonly preventivaMudou = computed(() => {
    const d = this.dados()?.preventiva;
    const v = this.valorDaPreventiva();
    return !!d && (inteiro(v.km ?? '') !== d.km || inteiro(v.dias ?? '') !== d.dias);
  });

  /** Alguma regra da jornada mudou em relação ao gravado (047a). */
  protected readonly jornadaMudou = computed(() => {
    const d = this.dados()?.jornada;
    this.valorDaJornada();
    if (!d) {
      return false;
    }
    const v = this.lerJornada();
    return (Object.keys(v) as CampoDaJornada[]).some((c) => v[c] !== d[c]);
  });

  /** A explicação das faixas com os valores digitados (RN-7). */
  protected readonly faixas = computed(() => {
    const v = this.valorDosPrazos();
    const critico = inteiro(v.critico ?? '');
    const atencao = inteiro(v.atencao ?? '');
    const c = critico === null ? '…' : `${critico}`;
    const a = atencao === null ? '…' : `${atencao}`;
    return [
      { severidade: 'vencido', rotulo: 'Vencido', texto: 'depois da validade.' },
      { severidade: 'critico', rotulo: 'Crítico', texto: `vence em até ${c} ${dias(critico)}.` },
      { severidade: 'atencao', rotulo: 'Atenção', texto: `vence em até ${a} ${dias(atencao)}.` },
      { severidade: 'planejamento', rotulo: 'Planejamento', texto: `mais de ${a} ${dias(atencao)} ou sem data.` },
    ];
  });

  /** A explicação da preventiva com os valores digitados (RN-9). */
  protected readonly regraDaPreventiva = computed(() => {
    const v = this.valorDaPreventiva();
    const km = inteiro(v.km ?? '');
    const d = inteiro(v.dias ?? '');
    return `faltam até ${km === null ? '…' : milhar(km)} km ou ${d === null ? '…' : d} ${dias(d)}.`;
  });

  ngOnInit(): void {
    if (!this.podeAdministrar()) {
      return;
    }
    const secao = this.rota.queryParamMap.subscribe((q) => this.rolarAte(q.get('secao')));
    this.destruir.onDestroy(() => secao.unsubscribe());
    this.carregar();
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.ler().subscribe({
      next: (d) => {
        this.dados.set(d);
        this.descartarPrazos();
        this.descartarPreventiva();
        this.descartarJornada();
        this.estado.set('pronto');
        this.rolarAte(this.rota.snapshot.queryParamMap.get('secao'));
        this.carregarHistorico();
      },
      error: (e: HttpErrorResponse) => this.estado.set(e.status === 403 ? 'sem-permissao' : 'erro'),
    });
  }

  // --- Prazos dos documentos ---

  protected descartarPrazos(): void {
    const d = this.dados()?.prazos;
    this.prazos.setValue({ critico: `${d?.criticoDias ?? ''}`, atencao: `${d?.atencaoDias ?? ''}` });
    this.gravacaoDosPrazos.set(LIVRE);
  }

  protected salvarPrazos(): void {
    const d = this.dados();
    if (!d || !this.prazosMudaram()) {
      return;
    }
    const v = this.prazos.getRawValue();
    const critico = inteiro(v.critico);
    const atencao = inteiro(v.atencao);
    const erros = errosDosPrazos(critico, atencao);
    if (Object.keys(erros).length > 0) {
      this.gravacaoDosPrazos.set({ salvando: false, mensagem: null, erros });
      return;
    }
    this.gravacaoDosPrazos.set({ ...LIVRE, salvando: true });
    this.servico.salvarPrazos(critico, atencao, d.prazos.versao).subscribe({
      next: (novos) => {
        this.dados.update((atual) => (atual ? { ...atual, prazos: novos.prazos } : novos));
        this.descartarPrazos();
        this.recarregarHistorico();
      },
      error: (e: HttpErrorResponse) => this.gravacaoDosPrazos.set(falha(e)),
    });
  }

  // --- Manutenção preventiva ---

  protected descartarPreventiva(): void {
    const d = this.dados()?.preventiva;
    this.preventiva.setValue({ km: d ? milhar(d.km) : '', dias: `${d?.dias ?? ''}` });
    this.gravacaoDaPreventiva.set(LIVRE);
  }

  protected salvarPreventiva(): void {
    const d = this.dados();
    if (!d || !this.preventivaMudou()) {
      return;
    }
    const v = this.preventiva.getRawValue();
    const km = inteiro(v.km);
    const dias = inteiro(v.dias);
    const erros = errosDaPreventiva(km, dias);
    if (Object.keys(erros).length > 0) {
      this.gravacaoDaPreventiva.set({ salvando: false, mensagem: null, erros });
      return;
    }
    this.gravacaoDaPreventiva.set({ ...LIVRE, salvando: true });
    this.servico.salvarPreventiva(km, dias, d.preventiva.versao).subscribe({
      next: (novos) => {
        this.dados.update((atual) => (atual ? { ...atual, preventiva: novos.preventiva } : novos));
        this.descartarPreventiva();
        this.recarregarHistorico();
      },
      error: (e: HttpErrorResponse) => this.gravacaoDaPreventiva.set(falha(e)),
    });
  }

  // --- Jornada dos motoristas (047a, RN-5; os limites das infrações, 047c) ---

  protected descartarJornada(): void {
    const d = this.dados()?.jornada;
    this.jornada.setValue({
      jornadaDiaria: d ? emHoras(d.jornadaDiaria) : '',
      jornadaSemanal: d ? emHoras(d.jornadaSemanal) : '',
      extraUtil: d ? `${d.extraUtil}` : '',
      extraDomingo: d ? `${d.extraDomingo}` : '',
      noturnoInicio: d ? emHoras(d.noturnoInicio) : '',
      noturnoFim: d ? emHoras(d.noturnoFim) : '',
      horaNoturna: d ? emHoras(d.horaNoturna) : '',
      adicionalNoturno: d ? `${d.adicionalNoturno}` : '',
      direcaoContinua: d ? emHoras(d.direcaoContinua) : '',
      pausaDaDirecao: d ? emHoras(d.pausaDaDirecao) : '',
      intervaloMinimo: d ? emHoras(d.intervaloMinimo) : '',
      jornadaComIntervalo: d ? emHoras(d.jornadaComIntervalo) : '',
      extraMaxima: d ? emHoras(d.extraMaxima) : '',
    });
    this.gravacaoDaJornada.set(LIVRE);
  }

  private lerJornada(): Record<CampoDaJornada, number | null> {
    const v = this.jornada.getRawValue();
    return {
      jornadaDiaria: duracao(v.jornadaDiaria),
      jornadaSemanal: duracao(v.jornadaSemanal),
      extraUtil: inteiro(v.extraUtil.replace('%', '')),
      extraDomingo: inteiro(v.extraDomingo.replace('%', '')),
      noturnoInicio: duracao(v.noturnoInicio),
      noturnoFim: duracao(v.noturnoFim),
      horaNoturna: duracao(v.horaNoturna),
      adicionalNoturno: inteiro(v.adicionalNoturno.replace('%', '')),
      direcaoContinua: duracao(v.direcaoContinua),
      pausaDaDirecao: duracao(v.pausaDaDirecao),
      intervaloMinimo: duracao(v.intervaloMinimo),
      jornadaComIntervalo: duracao(v.jornadaComIntervalo),
      extraMaxima: duracao(v.extraMaxima),
    };
  }

  protected salvarJornada(): void {
    const d = this.dados();
    if (!d || !this.jornadaMudou()) {
      return;
    }
    const valores = this.lerJornada();
    const erros = errosDaJornada(valores);
    if (Object.keys(erros).length > 0) {
      this.gravacaoDaJornada.set({ salvando: false, mensagem: null, erros });
      return;
    }
    this.gravacaoDaJornada.set({ ...LIVRE, salvando: true });
    this.servico.salvarJornada(valores as Record<CampoDaJornada, number>, d.jornada.versao).subscribe({
      next: (novos) => {
        this.dados.update((atual) => (atual ? { ...atual, jornada: novos.jornada } : novos));
        this.descartarJornada();
        this.recarregarHistorico();
      },
      error: (e: HttpErrorResponse) => this.gravacaoDaJornada.set(falha(e)),
    });
  }

  // --- Histórico ---

  protected verMaisAntigas(): void {
    this.paginaDoHistorico++;
    this.carregarHistorico();
  }

  protected recarregarHistorico(): void {
    this.paginaDoHistorico = 0;
    this.carregarHistorico();
  }

  private carregarHistorico(): void {
    const pagina = this.paginaDoHistorico;
    this.estadoDoHistorico.set('carregando');
    this.servico.historico(pagina).subscribe({
      next: (p) => {
        this.historico.update((atual) => (pagina === 0 ? p.itens : [...atual, ...p.itens]));
        this.temMaisHistorico.set(p.temMais);
        this.estadoDoHistorico.set('pronto');
      },
      error: () => this.estadoDoHistorico.set('erro'),
    });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }

  private rolarAte(secao: string | null): void {
    if (!SECOES.includes(secao as Secao) || this.estado() !== 'pronto') {
      return;
    }
    afterNextRender(
      () => document.getElementById(`secao-${secao}`)?.scrollIntoView({ block: 'start' }),
      { injector: this.injetor },
    );
  }
}

function dias(n: number | null): string {
  return n === 1 ? 'dia' : 'dias';
}

/** A resposta de erro da gravação: campos (422), conflito (409) ou sem conexão; os valores ficam na tela. */
function falha(e: HttpErrorResponse): Gravacao {
  const corpo = (e.error ?? {}) as { title?: string; erros?: Erros };
  if (e.status === 422 && corpo.erros) {
    return { salvando: false, mensagem: null, erros: corpo.erros };
  }
  if (e.status === 409 || e.status === 503) {
    return { salvando: false, mensagem: corpo.title ?? SEM_CONEXAO, erros: {} };
  }
  if (e.status === 403) {
    return { salvando: false, mensagem: 'Seu perfil não pode mudar as configurações.', erros: {} };
  }
  return { salvando: false, mensagem: SEM_CONEXAO, erros: {} };
}
