import { Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { SessaoService } from '../nucleo/sessao';
import {
  Configuracoes as Dados,
  ConfiguracoesService,
  DESCRICOES,
  DescricaoDaSecao,
  EntradaDoHistorico,
  GRUPOS_DA_JORNADA,
  SECOES_DA_TELA,
  SecaoDaTela,
  CampoDaJornada,
  duracao,
  emHoras,
  errosDaJornada,
  errosDaPreventiva,
  errosDosPrazos,
  inteiro,
  milhar,
  quandoBrasileiro,
  secaoDaEntrada,
} from './configuracoes-api';
import { ConfirmarDescarte, DadosDoDescarte } from './confirmar-descarte';
import { TelaComMudancas } from './sair-das-configuracoes';

type Erros = Record<string, string | undefined>;

/** Estado de gravação de uma seção: a mensagem geral (409, sem conexão) e a de cada campo (422). */
interface Gravacao {
  salvando: boolean;
  mensagem: string | null;
  /** O 409 de versão (035): a mensagem vem com "Recarregar" (056 RN-5). */
  conflito: boolean;
  erros: Erros;
}

const LIVRE: Gravacao = { salvando: false, mensagem: null, conflito: false, erros: {} };
const SEM_CONEXAO = 'Não foi possível salvar. Verifique sua conexão e tente de novo.';

/**
 * Configurações da empresa da sessão (035, 046, 047a; redesenho da 056): à esquerda, a lista das seções (Prazos dos
 * documentos, Manutenção preventiva, Jornada dos motoristas e Histórico de alterações), cada uma com o que afeta; à
 * direita, só a seção escolhida, que fica no endereço (`?secao=`; sem ele, Prazos). Cada seção salva sozinha, com
 * versão (409) e histórico; "Descartar" e "Salvar" no pé, habilitados só com mudança. Sair com mudança não salva
 * pergunta antes (o guard da rota; ao fechar a aba, o aviso do navegador). No celular, a lista é a primeira tela e a
 * seção abre com "Voltar". Só o administrador; os outros perfis veem "Acesso não autorizado".
 */
@Component({
  selector: 'mv-configuracoes',
  imports: [ReactiveFormsModule, RouterLink, SemPermissao],
  templateUrl: './configuracoes.html',
  styleUrl: './configuracoes.scss',
  host: { '(window:beforeunload)': 'antesDeFechar($event)' },
})
export class Configuracoes implements OnInit, TelaComMudancas {
  private readonly servico = inject(ConfiguracoesService);
  private readonly sessaoService = inject(SessaoService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly dialogo = inject(Dialog);
  private readonly avisos = inject(AvisosService);

  protected readonly podeAdministrar = this.sessaoService.podeAdministrar;
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'sem-permissao'>('carregando');
  protected readonly dados = signal<Dados | null>(null);
  protected readonly nomeDaEmpresa = computed(
    () => this.dados()?.empresa.nome ?? this.sessaoService.sessao()?.empresa?.nome ?? '',
  );

  protected readonly descricoes = DESCRICOES;
  protected readonly gruposDaJornada = GRUPOS_DA_JORNADA;
  protected readonly secaoDaEntrada = secaoDaEntrada;

  private readonly consulta = toSignal(this.rota.queryParamMap, { initialValue: this.rota.snapshot.queryParamMap });
  /** A seção do endereço; nula sem `?secao=` (no celular, a lista; no computador, Prazos). */
  protected readonly secaoNoEndereco = computed<SecaoDaTela | null>(() => {
    const s = this.consulta().get('secao');
    return SECOES_DA_TELA.includes(s as SecaoDaTela) ? (s as SecaoDaTela) : null;
  });
  protected readonly secaoAtual = computed<SecaoDaTela>(() => this.secaoNoEndereco() ?? 'prazos');
  protected readonly descricaoAtual = computed(() => descricaoDe(this.secaoAtual()));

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

  /** A seção com mudança não salva (056 RN-6): sair dela pergunta antes. Só a aberta pode mudar. */
  protected readonly secaoComMudanca = computed<DescricaoDaSecao | null>(() => {
    if (this.prazosMudaram()) {
      return descricaoDe('prazos');
    }
    if (this.preventivaMudou()) {
      return descricaoDe('preventiva');
    }
    return this.jornadaMudou() ? descricaoDe('jornada') : null;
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
        this.recarregarHistorico();
      },
      error: (e: HttpErrorResponse) => this.estado.set(e.status === 403 ? 'sem-permissao' : 'erro'),
    });
  }

  /** O texto do pé da seção (056 RN-5). */
  protected textoDoEstado(mudou: boolean, g: Gravacao): string {
    if (g.salvando) {
      return 'Salvando…';
    }
    return mudou ? 'Alterações não salvas' : 'Nenhuma alteração';
  }

  /**
   * O guard da rota (056 RN-6): sem mudança, ou ficando na mesma seção, sai direto; senão pergunta "Descartar as
   * alterações de <Seção>?". "Descartar" volta aos valores salvos e segue; "Continuar editando" (ou Esc) fica.
   */
  async podeSair(destino: string): Promise<boolean> {
    const suja = this.secaoComMudanca();
    if (!suja) {
      return true;
    }
    const url = this.router.parseUrl(destino);
    const caminho = url.root.children['primary']?.segments.map((s) => s.path).join('/');
    if (caminho === 'configuracoes' && url.queryParamMap.get('secao') === suja.id) {
      return true;
    }
    const ref = this.dialogo.open<boolean, DadosDoDescarte>(ConfirmarDescarte, {
      data: { secao: suja.titulo },
      ariaLabelledBy: 'mv-titulo-descartar',
      role: 'alertdialog',
      backdropClass: 'mv-veu-modal-claro',
    });
    if (!(await firstValueFrom(ref.closed))) {
      return false;
    }
    this.descartar(suja.id);
    return true;
  }

  /** Fechar a aba com mudança não salva: o aviso do navegador (056 RN-6). */
  protected antesDeFechar(evento: BeforeUnloadEvent): void {
    if (this.secaoComMudanca()) {
      evento.preventDefault();
      // Navegadores antigos só mostram o aviso com o valor de retorno.
      evento.returnValue = '';
    }
  }

  private descartar(secao: SecaoDaTela): void {
    if (secao === 'prazos') {
      this.descartarPrazos();
    } else if (secao === 'preventiva') {
      this.descartarPreventiva();
    } else if (secao === 'jornada') {
      this.descartarJornada();
    }
  }

  private salvou(secao: SecaoDaTela): void {
    this.avisos.mostrar({ texto: `${descricaoDe(secao).titulo} salva.` });
    this.recarregarHistorico();
  }

  // --- Prazos dos documentos ---

  protected descartarPrazos(): void {
    const d = this.dados()?.prazos;
    this.prazos.setValue({ critico: `${d?.criticoDias ?? ''}`, atencao: `${d?.atencaoDias ?? ''}` });
    this.gravacaoDosPrazos.set(LIVRE);
  }

  protected salvarPrazos(): void {
    const d = this.dados();
    if (!d || !this.prazosMudaram() || this.gravacaoDosPrazos().salvando) {
      return;
    }
    const v = this.prazos.getRawValue();
    const critico = inteiro(v.critico);
    const atencao = inteiro(v.atencao);
    const erros = errosDosPrazos(critico, atencao);
    if (Object.keys(erros).length > 0) {
      this.gravacaoDosPrazos.set({ ...LIVRE, erros });
      return;
    }
    this.gravacaoDosPrazos.set({ ...LIVRE, salvando: true });
    this.servico.salvarPrazos(critico, atencao, d.prazos.versao).subscribe({
      next: (novos) => {
        this.dados.update((atual) => (atual ? { ...atual, prazos: novos.prazos } : novos));
        this.descartarPrazos();
        this.salvou('prazos');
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
    if (!d || !this.preventivaMudou() || this.gravacaoDaPreventiva().salvando) {
      return;
    }
    const v = this.preventiva.getRawValue();
    const km = inteiro(v.km);
    const dias = inteiro(v.dias);
    const erros = errosDaPreventiva(km, dias);
    if (Object.keys(erros).length > 0) {
      this.gravacaoDaPreventiva.set({ ...LIVRE, erros });
      return;
    }
    this.gravacaoDaPreventiva.set({ ...LIVRE, salvando: true });
    this.servico.salvarPreventiva(km, dias, d.preventiva.versao).subscribe({
      next: (novos) => {
        this.dados.update((atual) => (atual ? { ...atual, preventiva: novos.preventiva } : novos));
        this.descartarPreventiva();
        this.salvou('preventiva');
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
    if (!d || !this.jornadaMudou() || this.gravacaoDaJornada().salvando) {
      return;
    }
    const valores = this.lerJornada();
    const erros = errosDaJornada(valores);
    if (Object.keys(erros).length > 0) {
      this.gravacaoDaJornada.set({ ...LIVRE, erros });
      return;
    }
    this.gravacaoDaJornada.set({ ...LIVRE, salvando: true });
    this.servico.salvarJornada(valores as Record<CampoDaJornada, number>, d.jornada.versao).subscribe({
      next: (novos) => {
        this.dados.update((atual) => (atual ? { ...atual, jornada: novos.jornada } : novos));
        this.descartarJornada();
        this.salvou('jornada');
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
}

function descricaoDe(secao: SecaoDaTela): DescricaoDaSecao {
  return DESCRICOES.find((d) => d.id === secao)!;
}

function dias(n: number | null): string {
  return n === 1 ? 'dia' : 'dias';
}

/** A resposta de erro da gravação: campos (422), conflito (409) ou sem conexão; os valores ficam na tela. */
function falha(e: HttpErrorResponse): Gravacao {
  const corpo = (e.error ?? {}) as { title?: string; erros?: Erros };
  if (e.status === 422 && corpo.erros) {
    return { ...LIVRE, erros: corpo.erros };
  }
  if (e.status === 409) {
    return { ...LIVRE, mensagem: corpo.title ?? SEM_CONEXAO, conflito: true };
  }
  if (e.status === 503) {
    return { ...LIVRE, mensagem: corpo.title ?? SEM_CONEXAO };
  }
  if (e.status === 403) {
    return { ...LIVRE, mensagem: 'Seu perfil não pode mudar as configurações.' };
  }
  return { ...LIVRE, mensagem: SEM_CONEXAO };
}
