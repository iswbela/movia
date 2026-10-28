import { Dialog } from '@angular/cdk/dialog';
import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';

import { diaEmSaoPaulo } from '../compartilhado/lista/periodo';
import { Relogio } from '../compartilhado/relogio';
import { AbaDocumentos } from '../documentos/aba-documentos';
import { AbaDeDocumentos, DocumentosService, donoOnibus, pendentes } from '../documentos/documento';
import { podeVerEscala } from '../escala/escala-api';
import { AcoesDaOs } from '../manutencao/acoes-da-os';
import { ManutencaoDoOnibus, ManutencaoService, podeMexerNaOs } from '../manutencao/manutencao';
import { SessaoService } from '../nucleo/sessao';
import { AvisarUmProblema } from '../pendencias/avisar-um-problema';
import { podeAvisar } from '../pendencias/pendencia';
import { AbaCustosDoOnibus } from './aba-custos-do-onibus';
import { AbaProblemasEConsertos } from './aba-problemas-e-consertos';
import { AbaViagensDoOnibus } from './aba-viagens-do-onibus';
import { AcoesDoOnibus } from './acoes-do-onibus';
import { POSICOES_DAS_FOTOS, PosicaoDaFoto, enderecoDaFoto, tituloDaFoto } from './fotos-do-onibus';
import { DadosDaFoto, ModalDaFoto } from './modal-da-foto';
import {
  ICONE_DO_QUADRO,
  exigenciasDaFicha,
  idadeNoLimite,
  linhaDoResumo,
  quadroDaFicha,
  situacaoDaFicha,
} from './ficha';
import {
  EntradaDoHistorico,
  Onibus,
  OnibusService,
  ROTULO_DO_TIPO,
  ROTULO_DO_TIPO_NA_FRASE,
  dataEHora,
  idade,
  linhasDaEntrada,
  textoDaIdade,
  textoDoKm,
} from './onibus';
import { ProblemaDoOnibus, ProblemasDoOnibusService } from './problemas-do-onibus';
import { seloDaAba } from './problemas-e-consertos';
import { SITUACOES_DO_DIA, celulaDaPreventiva, celulaDoVencimento } from './situacao-do-dia';

interface Revelado {
  valor: string | null;
  carregando: boolean;
  erro: boolean;
}

const OCULTO: Revelado = { valor: null, carregando: false, erro: false };

type Aba = 'resumo' | 'documentos' | 'problemas' | 'viagens' | 'custos';

/**
 * Ficha do ônibus no desenho do design atual (demanda 037b), sobre a ficha da 006: dados, ações conforme
 * o perfil e o "Histórico de alterações". Abas com endereço próprio (`?aba=`): Resumo, Documentos (011a),
 * "Problemas e consertos" (042, que juntou a Manutenção e os Problemas da 037c), Viagens (037b, fora para
 * a manutenção) e Custos (042). A situação do dia vem da API, calculada no mesmo lugar da lista (037a).
 * A galeria mostra as fotos de frente, lateral e interior (054).
 */
@Component({
  selector: 'mv-ficha-do-onibus',
  imports: [
    CdkMenuTrigger,
    CdkMenu,
    CdkMenuItem,
    AbaDocumentos,
    AbaProblemasEConsertos,
    AbaCustosDoOnibus,
    AbaViagensDoOnibus,
    RouterOutlet,
    RouterLink,
  ],
  templateUrl: './ficha-do-onibus.html',
  styleUrl: './ficha-do-onibus.scss',
})
export class FichaDoOnibus implements OnInit {
  /** Vem da rota (withComponentInputBinding). */
  readonly id = input.required<string>();
  /** Parâmetro `aba` do endereço (RN-13 da 011a; RN-3 da 037b). */
  readonly aba = input<string | undefined>();

  private readonly servico = inject(OnibusService);
  private readonly documentos = inject(DocumentosService);
  private readonly servicoDeProblemas = inject(ProblemasDoOnibusService);
  private readonly acoes = inject(AcoesDoOnibus);
  private readonly router = inject(Router);
  private readonly relogio = inject(Relogio);
  private readonly anoAtual = this.relogio.anoAtual();
  private readonly sessao = inject(SessaoService);
  /** Editar, "⋯" e os documentos do ônibus: quem tem `editar_onibus` (050a; antes, só o administrador). */
  protected readonly podeAdministrar = computed(() => this.sessao.pode('editar_onibus'));
  private readonly avisarUmProblema = inject(AvisarUmProblema);
  private readonly manutencaoService = inject(ManutencaoService);
  private readonly acoesDaOs = inject(AcoesDaOs);
  private readonly dialogo = inject(Dialog);

  /**
   * A galeria do Resumo (037b; 054 RN-6): a foto de cada posição, recortada para o quadro; sem foto, ou se ela não
   * carrega, "Sem foto". Enquanto a imagem chega, o quadro mostra o esqueleto.
   */
  protected readonly galeria = computed(() => {
    const o = this.onibus();
    const fotos = o?.ficha?.fotos ?? null;
    return POSICOES_DAS_FOTOS.map((p) => {
      const foto = fotos?.[p.posicao] ?? null;
      return {
        ...p,
        foto,
        url: o && foto && !this.fotosQueFalharam().has(foto.id) ? enderecoDaFoto(o.id, foto) : null,
        carregada: !!foto && this.fotosCarregadas().has(foto.id),
      };
    });
  });
  private readonly fotosQueFalharam = signal<ReadonlySet<string>>(new Set());
  private readonly fotosCarregadas = signal<ReadonlySet<string>>(new Set());

  private readonly perfil = computed(() => this.sessao.sessao()?.permissoes);
  /**
   * Quem não vê viagens (a manutenção) não vê linhas, contratos nem viagens (014b RN-3; 018a RN-6; 037a RN-18;
   * 050a).
   */
  protected readonly veLinhas = computed(() => this.sessao.pode('acessar_viagens'));
  /** "Abrir conserto" e "Gerar OS" só para quem abre OS (024c RN-11; 042 RN-9 e RN-18). */
  protected readonly podeMexerNaOs = computed(() => podeMexerNaOs(this.perfil()));

  protected readonly estado = signal<'carregando' | 'pronto' | 'nao-encontrado' | 'erro'>('carregando');
  protected readonly onibus = signal<Onibus | null>(null);
  protected readonly historico = signal<EntradaDoHistorico[]>([]);
  protected readonly estadoDoHistorico = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly temMaisHistorico = signal(false);
  private paginaDoHistorico = 0;
  /** RENAVAM e chassi revelados pelo "Mostrar" (cada um é uma leitura registrada, 011c RN-4). */
  protected readonly revelados = signal<Record<'renavam' | 'chassi', Revelado>>({ renavam: OCULTO, chassi: OCULTO });

  protected readonly sensiveis = computed(() => {
    const o = this.onibus();
    if (!o) {
      return [];
    }
    const r = this.revelados();
    return [
      { campo: 'renavam' as const, rotulo: 'RENAVAM', mascarado: o.renavamMascarado ?? null, ...r.renavam },
      { campo: 'chassi' as const, rotulo: 'Chassi', mascarado: o.chassiMascarado ?? null, ...r.chassi },
    ];
  });

  protected fotoCarregou(id: string): void {
    this.fotosCarregadas.set(new Set([...this.fotosCarregadas(), id]));
  }

  /** A foto que não carrega volta a "Sem foto", sem quebrar a ficha (054, CA-8). */
  protected fotoFalhou(id: string): void {
    this.fotosQueFalharam.set(new Set([...this.fotosQueFalharam(), id]));
  }

  /** A foto inteira no modal "Foto · Frente · ônibus 1005", com quem enviou e quando (054, RN-6). */
  protected ampliar(posicao: PosicaoDaFoto): void {
    const o = this.onibus();
    const foto = o?.ficha?.fotos?.[posicao];
    if (!o || !foto) {
      return;
    }
    const titulo = tituloDaFoto(posicao, o.prefixo);
    this.dialogo.open<void, DadosDaFoto>(ModalDaFoto, {
      data: {
        titulo,
        url: enderecoDaFoto(o.id, foto),
        legenda: `Enviada por ${foto.enviadaPor} em ${diaEmSaoPaulo(new Date(foto.enviadaEm)).split('-').reverse().join('/')}`,
      },
      ariaLabelledBy: 'mv-titulo-da-foto',
      backdropClass: 'mv-veu-modal-claro',
    });
  }

  protected readonly abaDeDocumentos = signal<AbaDeDocumentos | null>(null);
  protected readonly estadoDosDocumentos = signal<'carregando' | 'pronto' | 'erro'>('carregando');

  /**
   * "Problemas e consertos" e Custos (042): as duas rotas carregam com a ficha, para o selo; o erro de cada
   * uma fica só na seção que depende dela (RN-16).
   */
  protected readonly problemas = signal<ProblemaDoOnibus[] | null>(null);
  protected readonly estadoDosProblemas = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly manutencao = signal<ManutencaoDoOnibus | null>(null);
  protected readonly estadoDaManutencao = signal<'carregando' | 'pronto' | 'erro'>('carregando');

  protected readonly donoDosDocumentos = computed(() => {
    const o = this.onibus();
    return o ? donoOnibus(o.id, o.prefixo) : null;
  });

  /**
   * `?aba=manutencao` e `?aba=problemas` abrem "Problemas e consertos" (042, RN-7); `?aba=viagens` abre o
   * Resumo para a manutenção (037b, RN-3); parâmetro desconhecido, o Resumo.
   */
  protected readonly abaAtual = computed<Aba>(() => {
    const a = this.aba();
    if (a === 'manutencao' || a === 'problemas') {
      return 'problemas';
    }
    if (a === 'documentos' || a === 'custos') {
      return a;
    }
    return a === 'viagens' && this.veLinhas() ? 'viagens' : 'resumo';
  });

  /** Documentos fora de "em dia"; vermelho se algum venceu, sem selo quando é zero (011a, RN-13). */
  protected readonly selo = computed(() => {
    const a = this.abaDeDocumentos();
    return a ? pendentes(a.linhas) : { quantidade: 0, vencido: false };
  });

  /** As abas na ordem do design (042, RN-7), com os selos de Documentos e de "Problemas e consertos". */
  protected readonly abas = computed(() => {
    const abas: { aba: Aba; rotulo: string; selo: number; vencido: boolean; leitor: string }[] = [
      { aba: 'resumo', rotulo: 'Resumo', selo: 0, vencido: false, leitor: '' },
      {
        aba: 'documentos',
        rotulo: 'Documentos',
        selo: this.selo().quantidade,
        vencido: this.selo().vencido,
        leitor: ' fora de em dia',
      },
      {
        aba: 'problemas',
        rotulo: 'Problemas e consertos',
        selo: seloDaAba(this.problemas(), this.manutencao()),
        vencido: false,
        leitor: ' em aberto ou perto de vencer',
      },
    ];
    if (this.veLinhas()) {
      abas.push({ aba: 'viagens', rotulo: 'Viagens', selo: 0, vencido: false, leitor: '' });
    }
    abas.push({ aba: 'custos', rotulo: 'Custos', selo: 0, vencido: false, leitor: '' });
    return abas;
  });

  /** O aviso que o deixa sem rodar, para "Ver o aviso" (016b, RN-13). */
  protected readonly problema = computed(() => {
    const o = this.onibus();
    return o?.ativo ? (o.problema ?? null) : null;
  });
  protected readonly podeAvisar = computed(() => podeAvisar(this.perfil()));

  protected readonly dataEHora = dataEHora;
  protected readonly iconeDoQuadro = ICONE_DO_QUADRO;
  protected readonly linhasDaEntrada = linhasDaEntrada;

  protected readonly resumo = computed(() => {
    const o = this.onibus();
    if (!o) {
      return null;
    }
    const situacao = situacaoDaFicha(o);
    const veLinhas = this.veLinhas();
    const anos = textoDaIdade(idade(o.ano, this.anoAtual));
    const vencimento = celulaDoVencimento(o.proximoVencimento);
    const preventiva = celulaDaPreventiva(o.proximaPreventiva, o.ativo);
    const dados: { rotulo: string; valor: string }[] = [
      { rotulo: 'Tipo', valor: ROTULO_DO_TIPO[o.tipo] },
      { rotulo: 'Modelo', valor: o.modelo },
      { rotulo: 'Carroceria', valor: o.carroceria || '—' },
      { rotulo: 'Ano', valor: `${o.ano} · ${anos}` },
      { rotulo: 'Lugares', valor: String(o.lugares) },
      { rotulo: 'Ar-condicionado', valor: o.arCondicionado ? 'Com' : 'Sem' },
      { rotulo: 'Acessibilidade', valor: o.acessibilidade ? 'Com elevador' : 'Sem elevador' },
      { rotulo: 'Km atual', valor: o.kmAtual != null ? `${textoDoKm(o.kmAtual)} km` : '—' },
    ];
    // "Linha padrão" depois de RENAVAM e chassi, como no design (RN-7); a manutenção não vê.
    const linhaPadrao = !veLinhas
      ? null
      : o.linhaPadrao
        ? { valor: `${o.linhaPadrao.codigo} — ${o.linhaPadrao.cliente}`, apoio: o.linhaPadrao.nome ?? '' }
        : { valor: 'Reserva', apoio: 'cobre qualquer linha da frota' };
    return {
      chip: SITUACOES_DO_DIA[situacao],
      situacao,
      tipo: `${ROTULO_DO_TIPO[o.tipo]} · ${o.modelo}${o.carroceria ? ' / ' + o.carroceria : ''}`,
      linha: linhaDoResumo(o, this.anoAtual, veLinhas),
      idadeNoLimite: veLinhas && idadeNoLimite(o, this.anoAtual),
      quadro: quadroDaFicha(o, diaEmSaoPaulo(this.relogio.agora()), veLinhas, podeVerEscala(this.perfil())),
      rapidos: [
        { rotulo: 'Km atual', valor: textoDoKm(o.kmAtual), apoio: 'km rodados', tom: 'normal' },
        { rotulo: 'Próximo vencimento', valor: vencimento.texto, apoio: vencimento.rotulo, tom: vencimento.tom },
        { rotulo: 'Próxima preventiva', valor: preventiva.texto, apoio: preventiva.rotulo, tom: preventiva.tom },
      ],
      dados,
      linhaPadrao,
      exigencias: veLinhas ? exigenciasDaFicha(o, this.anoAtual) : null,
    };
  });

  constructor() {
    // `?aba=manutencao` vira `?aba=problemas` no endereço, sem entrada a mais no "Voltar" (042, RN-7).
    effect(() => {
      if (this.aba() === 'manutencao') {
        untracked(
          () =>
            void this.router.navigate([], {
              queryParams: { aba: 'problemas' },
              queryParamsHandling: 'merge',
              replaceUrl: true,
            }),
        );
      }
    });
    // Uma OS deste ônibus aberta ou mudada (pelo painel sobre a ficha, "Abrir conserto" ou "Gerar OS"): a
    // ficha, o "Na oficina" e a aba atualizam (024 RN-3). Só as mudanças depois de a ficha abrir.
    let anterior = this.acoesDaOs.mudou();
    effect(() => {
      const mudou = this.acoesDaOs.mudou();
      if (mudou && mudou !== anterior) {
        anterior = mudou;
        if (mudou.veiculoId === untracked(() => this.id())) {
          untracked(() => this.carregar());
        }
      }
    });
  }

  ngOnInit(): void {
    this.carregar();
  }

  protected carregar(): void {
    if (!this.onibus()) {
      this.estado.set('carregando');
    }
    this.servico.buscar(this.id()).subscribe({
      next: (o) => {
        this.onibus.set(o);
        // Depois de editar, o valor mostrado pode não ser mais o atual: volta à máscara.
        this.revelados.set({ renavam: OCULTO, chassi: OCULTO });
        this.estado.set('pronto');
        this.recarregarHistorico();
        this.carregarDocumentos();
        this.carregarProblemas();
        this.carregarManutencao();
      },
      error: (e: HttpErrorResponse) => this.estado.set(e.status === 404 ? 'nao-encontrado' : 'erro'),
    });
  }

  /** "Mostrar" pede o valor ao servidor (nova leitura registrada); "Ocultar" só esconde. */
  protected alternar(campo: 'renavam' | 'chassi'): void {
    const atual = this.revelados()[campo];
    if (atual.carregando) {
      return;
    }
    if (atual.valor) {
      this.revelados.set({ ...this.revelados(), [campo]: OCULTO });
      return;
    }
    this.revelados.set({ ...this.revelados(), [campo]: { valor: null, carregando: true, erro: false } });
    this.servico.mostrar(this.id(), campo).subscribe({
      next: (valor) =>
        this.revelados.set({ ...this.revelados(), [campo]: { valor, carregando: false, erro: false } }),
      error: () => this.revelados.set({ ...this.revelados(), [campo]: { valor: null, carregando: false, erro: true } }),
    });
  }

  protected carregarDocumentos(): void {
    if (!this.abaDeDocumentos()) {
      this.estadoDosDocumentos.set('carregando');
    }
    this.documentos.listar(donoOnibus(this.id(), this.onibus()?.prefixo ?? '')).subscribe({
      next: (a) => {
        this.abaDeDocumentos.set(a);
        this.estadoDosDocumentos.set('pronto');
      },
      error: () => this.estadoDosDocumentos.set('erro'),
    });
  }

  protected carregarProblemas(): void {
    if (!this.problemas()) {
      this.estadoDosProblemas.set('carregando');
    }
    this.servicoDeProblemas.listar(this.id()).subscribe({
      next: (p) => {
        this.problemas.set(p);
        this.estadoDosProblemas.set('pronto');
      },
      error: () => {
        this.problemas.set(null);
        this.estadoDosProblemas.set('erro');
      },
    });
  }

  protected carregarManutencao(): void {
    if (!this.manutencao()) {
      this.estadoDaManutencao.set('carregando');
    }
    this.manutencaoService.doOnibus(this.id()).subscribe({
      next: (m) => {
        this.manutencao.set(m);
        this.estadoDaManutencao.set('pronto');
      },
      error: () => {
        this.manutencao.set(null);
        this.estadoDaManutencao.set('erro');
      },
    });
  }

  /** "Abrir conserto" no topo: o painel "Nova OS" com o ônibus já escolhido (024c RN-1; 042 RN-9). */
  protected abrirConserto(): void {
    const o = this.onibus();
    if (o) {
      void this.acoesDaOs.abrirNova({ onibus: { id: o.id, prefixo: o.prefixo } });
    }
  }

  protected irPara(aba: Aba): void {
    void this.router.navigate(['/onibus', this.id()], {
      queryParams: aba === 'resumo' ? {} : { aba },
    });
  }

  /** Depois de informar ou renovar: ficha, histórico e documentos de novo (011a, RN-22). */
  protected aoRegistrar(): void {
    this.carregar();
  }

  protected recarregarHistorico(): void {
    this.paginaDoHistorico = 0;
    this.historico.set([]);
    this.carregarHistorico();
  }

  protected verMaisAntigas(): void {
    this.paginaDoHistorico++;
    this.carregarHistorico();
  }

  private carregarHistorico(): void {
    this.estadoDoHistorico.set('carregando');
    this.servico.historico(this.id(), this.paginaDoHistorico).subscribe({
      next: (p) => {
        this.historico.set([...this.historico(), ...p.itens]);
        this.temMaisHistorico.set(p.temMais);
        this.estadoDoHistorico.set('pronto');
      },
      error: () => this.estadoDoHistorico.set('erro'),
    });
  }

  protected voltar(): void {
    void this.router.navigate(['/onibus']);
  }

  protected async editar(): Promise<void> {
    const o = this.onibus();
    if (!o) {
      return;
    }
    const frota = await new Promise<Onibus[]>((resolve) =>
      this.servico.listar().subscribe({ next: resolve, error: () => resolve([o]) }),
    );
    if (await this.acoes.editar(o, frota)) {
      this.carregar();
    }
  }

  /** "Reportar um problema" (058) com o ônibus já escolhido (016b, RN-6 e RN-18). */
  protected async avisar(): Promise<void> {
    const o = this.onibus();
    if (!o) {
      return;
    }
    const pendencia = await this.avisarUmProblema.abrir({
      tipo: 'veiculo',
      id: o.id,
      rotulo: `${ROTULO_DO_TIPO_NA_FRASE[o.tipo]} ${o.prefixo}`,
    });
    if (pendencia) {
      this.carregar();
    }
  }

  protected async desativar(): Promise<void> {
    const o = this.onibus();
    if (o && (await this.acoes.desativar(o))) {
      this.carregar();
    }
  }

  protected async reativar(): Promise<void> {
    const o = this.onibus();
    if (o && (await this.acoes.reativar(o))) {
      this.carregar();
    }
  }
}
