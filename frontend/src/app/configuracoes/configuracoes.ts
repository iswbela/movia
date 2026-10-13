import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  Injector,
  OnDestroy,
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
import { mascararTelefone, textoDoTelefone } from '../motoristas/motorista';
import { SessaoService } from '../nucleo/sessao';
import {
  AcaoDoLogo,
  Configuracoes as Dados,
  ConfiguracoesService,
  EntradaDoHistorico,
  MENSAGENS,
  SECOES,
  Secao,
  enderecoDoLogo,
  errosDaEmpresa,
  errosDaPreventiva,
  errosDosPrazos,
  inteiro,
  milhar,
  quandoBrasileiro,
  tipoDoLogo,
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
 * Configurações da empresa da sessão (demanda 035): três seções, cada uma com o próprio "Salvar"
 * (habilitado só com mudança) e "Descartar" — Dados da empresa (nome, telefone e logo), Prazos dos
 * documentos e Manutenção preventiva — e o "Histórico de alterações". Só o administrador; os outros
 * perfis veem "Acesso não autorizado". `?secao=` rola até a seção.
 */
@Component({
  selector: 'mv-configuracoes',
  imports: [ReactiveFormsModule, SemPermissao],
  templateUrl: './configuracoes.html',
  styleUrl: './configuracoes.scss',
})
export class Configuracoes implements OnInit, OnDestroy {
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

  protected readonly empresa = this.fb.group({ nome: '', telefone: '' });
  protected readonly prazos = this.fb.group({ critico: '', atencao: '' });
  protected readonly preventiva = this.fb.group({ km: '', dias: '' });
  private readonly valorDaEmpresa = toSignal(this.empresa.valueChanges, { initialValue: this.empresa.value });
  private readonly valorDosPrazos = toSignal(this.prazos.valueChanges, { initialValue: this.prazos.value });
  private readonly valorDaPreventiva = toSignal(this.preventiva.valueChanges, {
    initialValue: this.preventiva.value,
  });

  /** Logo: manter o atual, trocar pelo escolhido (com prévia) ou remover (com confirmação). */
  protected readonly acaoDoLogo = signal<AcaoDoLogo>('manter');
  protected readonly arquivoDoLogo = signal<File | null>(null);
  protected readonly previaDoLogo = signal<string | null>(null);
  protected readonly confirmandoRemocao = signal(false);

  protected readonly gravacaoDaEmpresa = signal<Gravacao>(LIVRE);
  protected readonly gravacaoDosPrazos = signal<Gravacao>(LIVRE);
  protected readonly gravacaoDaPreventiva = signal<Gravacao>(LIVRE);

  protected readonly historico = signal<EntradaDoHistorico[]>([]);
  protected readonly estadoDoHistorico = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly temMaisHistorico = signal(false);
  private paginaDoHistorico = 0;

  protected readonly quandoBrasileiro = quandoBrasileiro;
  protected readonly enderecoDoLogo = enderecoDoLogo;

  protected readonly empresaMudou = computed(() => {
    const d = this.dados()?.empresa;
    const v = this.valorDaEmpresa();
    if (!d) {
      return false;
    }
    return (
      (v.nome ?? '') !== d.nome ||
      (v.telefone ?? '').replace(/\D/g, '') !== (d.telefone ?? '') ||
      this.acaoDoLogo() !== 'manter'
    );
  });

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

  ngOnDestroy(): void {
    this.trocarPrevia(null);
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.ler().subscribe({
      next: (d) => {
        this.dados.set(d);
        this.descartarEmpresa();
        this.descartarPrazos();
        this.descartarPreventiva();
        this.estado.set('pronto');
        this.rolarAte(this.rota.snapshot.queryParamMap.get('secao'));
        this.carregarHistorico();
      },
      error: (e: HttpErrorResponse) => this.estado.set(e.status === 403 ? 'sem-permissao' : 'erro'),
    });
  }

  // --- Dados da empresa ---

  protected mascarar(evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    this.empresa.controls.telefone.setValue(mascararTelefone(campo.value));
  }

  protected async escolherLogo(evento: Event): Promise<void> {
    const campo = evento.target as HTMLInputElement;
    const arquivo = campo.files?.[0] ?? null;
    campo.value = '';
    if (!arquivo) {
      return;
    }
    this.confirmandoRemocao.set(false);
    const tipo = await tipoDoLogo(arquivo);
    if (!tipo) {
      this.gravacaoDaEmpresa.update((g) => ({ ...g, erros: { ...g.erros, logo: MENSAGENS.logo } }));
      return;
    }
    this.gravacaoDaEmpresa.update((g) => ({ ...g, erros: { ...g.erros, logo: undefined } }));
    this.arquivoDoLogo.set(arquivo);
    this.trocarPrevia(URL.createObjectURL(arquivo));
    this.acaoDoLogo.set('trocar');
  }

  protected confirmarRemocao(): void {
    this.confirmandoRemocao.set(false);
    this.arquivoDoLogo.set(null);
    this.trocarPrevia(null);
    this.acaoDoLogo.set('remover');
  }

  /** O logo que a seção mostra: o escolhido (prévia), o atual, ou nenhum (selo com o código). */
  protected readonly logoNaTela = computed(() => {
    if (this.acaoDoLogo() === 'remover') {
      return null;
    }
    const previa = this.previaDoLogo();
    if (previa) {
      return previa;
    }
    const atual = this.dados()?.empresa.logo;
    return atual ? enderecoDoLogo(atual) : null;
  });

  protected descartarEmpresa(): void {
    const d = this.dados()?.empresa;
    this.empresa.setValue({ nome: d?.nome ?? '', telefone: d?.telefone ? textoDoTelefone(d.telefone) : '' });
    this.acaoDoLogo.set('manter');
    this.arquivoDoLogo.set(null);
    this.trocarPrevia(null);
    this.confirmandoRemocao.set(false);
    this.gravacaoDaEmpresa.set(LIVRE);
  }

  protected salvarEmpresa(): void {
    const d = this.dados();
    if (!d || !this.empresaMudou()) {
      return;
    }
    const v = this.empresa.getRawValue();
    const erros = errosDaEmpresa(v.nome, v.telefone);
    if (Object.keys(erros).length > 0) {
      this.gravacaoDaEmpresa.set({ salvando: false, mensagem: null, erros });
      return;
    }
    this.gravacaoDaEmpresa.set({ ...LIVRE, salvando: true });
    this.servico
      .salvarEmpresa(
        { nome: v.nome, telefone: v.telefone, logo: this.acaoDoLogo(), versao: d.empresa.versao },
        this.arquivoDoLogo(),
      )
      .subscribe({
        next: (novos) => {
          this.dados.update((atual) => (atual ? { ...atual, empresa: novos.empresa } : novos));
          this.sessaoService.atualizarEmpresa(novos.empresa.nome, novos.empresa.logo);
          this.descartarEmpresa();
          this.recarregarHistorico();
        },
        error: (e: HttpErrorResponse) => this.gravacaoDaEmpresa.set(falha(e)),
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

  private trocarPrevia(endereco: string | null): void {
    const anterior = this.previaDoLogo();
    if (anterior) {
      URL.revokeObjectURL(anterior);
    }
    this.previaDoLogo.set(endereco);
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
