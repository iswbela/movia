import { Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { Relogio } from '../compartilhado/relogio';
import { hojeEmSaoPaulo } from '../documentos/aba-documentos';
import {
  DocumentoRegistrado,
  LinhaDeDocumento,
  SituacaoDoDocumento,
  donoMotorista,
  donoOnibus,
} from '../documentos/documento';
import { DadosDoModal, ModalDoDocumento } from '../documentos/modal-do-documento';
import { podeTrocarEscala } from '../escala/escala-api';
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
  documentoDoAlerta,
  horaDeBrasilia,
  idDoAviso,
  infracaoDoAlerta,
  rotaDoDono,
} from './alertas-api';
import {
  AfastamentoFeito,
  AfastarService,
  NAO_DA_PARA_DESFAZER,
  SituacaoNoAlerta,
  linhasDeAfastar,
} from './afastar-api';
import { DadosDoAfastamento, ModalDoAfastamento } from './modal-do-afastamento';

const ROTULOS: Record<SeveridadeDoAlerta, string> = {
  vencido: 'Vencido',
  critico: 'Crítico',
  atencao: 'Atenção',
  planejamento: 'Planejamento',
};

/**
 * Categorias, na ordem do design (033a, RN-4). "problema" (016c), "documento" (016a), "preventiva"
 * (017a) e "jornada" (047c, as infrações do ponto) existem; as outras ficam "Em breve" (004, RN-2).
 */
const CATEGORIAS = [
  { valor: 'todas', rotulo: 'Todas', disponivel: true },
  { valor: 'problema', rotulo: 'problema', disponivel: true },
  { valor: 'documento', rotulo: 'documento', disponivel: true },
  { valor: 'preventiva', rotulo: 'preventiva', disponivel: true },
  { valor: 'jornada', rotulo: 'jornada', disponivel: true },
  { valor: 'contrato', rotulo: 'contrato', disponivel: false },
  { valor: 'frota', rotulo: 'frota', disponivel: false },
  { valor: 'consumo', rotulo: 'consumo', disponivel: false },
  { valor: 'multa', rotulo: 'multa', disponivel: false },
] as const;

/** Situação da linha do modal (011a) a partir do grupo do alerta. */
const SITUACAO_DO_GRUPO: Record<SeveridadeDoAlerta, SituacaoDoDocumento> = {
  vencido: 'VENCIDO',
  critico: 'CRITICO',
  atencao: 'ATENCAO',
  planejamento: 'SEM_DATA',
};

/**
 * Vencimentos e alertas (demandas 016a, 017a e 033a, design Alertas versão 1a): resumo por severidade,
 * filtro de categoria, grupos e o quadro "Como funciona". Documentos e preventivas, tudo calculado na
 * hora pelo backend. Na linha de preventiva, o atalho é "Ver OS-<nº>" (OS aberta ligada ao item),
 * "Gerar OS" (quem abre OS, 024c RN-11) ou "Ver plano" (017a, RN-5). Na linha de documento, o
 * administrador tem "Anexar", que abre o modal da 011a (033a, RN-8). Na linha de infração da jornada (047c), sem
 * tratativa, "Ver espelho" abre o espelho do motorista no dia.
 *
 * 044: na linha de documento obrigatório vencido de motorista, a situação de hoje dele vem da Escala numa segunda
 * chamada (o módulo de documentos não depende da Escala): o contexto ("Dirigindo agora na linha 103, chega às 06:50
 * · escalado de novo às 21:05"), o selo "Afastado após a chegada" e, para quem troca a escala, "Afastar" no lugar
 * de "Anexar", que abre o modal e, confirmado, mostra o aviso do rodapé com "Desfazer". Se a situação demora ou
 * falha, a linha fica como na 033a.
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
  styleUrls: ['../frota/lista-de-onibus.scss', './alertas.scss', './alertas-afastar.scss'],
})
export class Alertas implements OnInit {
  private readonly servico = inject(AlertasService);
  private readonly rota = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);
  private readonly destruir = inject(DestroyRef);
  private readonly acoes = inject(AcoesDaOs);
  private readonly dialogo = inject(Dialog);
  private readonly avisos = inject(AvisosService);
  private readonly relogio = inject(Relogio);
  private readonly afastamentos = inject(AfastarService);

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro' | 'sem-permissao'>('carregando');
  protected readonly painel = signal<PainelDeAlertas | null>(null);
  protected readonly severidade = signal<SeveridadeDoAlerta | null>(null);
  protected readonly categoria = signal<string>('todas');
  protected readonly categorias = CATEGORIAS;
  protected readonly dataBrasileira = dataBrasileira;
  protected readonly rotaDoDono = rotaDoDono;
  protected readonly idDoAviso = idDoAviso;
  protected readonly infracaoDoAlerta = infracaoDoAlerta;
  protected readonly documentoDoAlerta = documentoDoAlerta;
  /**
   * "Anexar" (033a, RN-8): quem edita o dono do documento renova (011a RN-28; 011b): `editar_onibus` ou
   * `editar_operadores` (050a; antes, só o administrador).
   */
  protected podeAnexar(a: Alerta): boolean {
    return this.sessaoService.pode(a.donoTipo === 'veiculo' ? 'editar_onibus' : 'editar_operadores');
  }
  /** Administrador, diretor e tráfego afastam pelo alerta (044, RN-3 e RN-12; 015b RN-13). */
  protected readonly podeAfastar = computed(() =>
    podeTrocarEscala(this.sessaoService.sessao()?.permissoes),
  );
  /** A situação de hoje dos motoristas das linhas de documento vencido (044), pelo id do motorista. */
  protected readonly situacoes = signal<ReadonlyMap<string, SituacaoNoAlerta>>(new Map());
  /** "Configurar avisos" no cabeçalho: só o administrador, que muda os prazos (035, RN-8). */
  protected readonly podeConfigurar = computed(() => this.sessaoService.podeAdministrar());
  /** Administrador, diretor e manutenção abrem OS: "Gerar OS" na preventiva sem OS (024c RN-11). */
  protected readonly podeAbrirOs = computed(() =>
    podeMexerNaOs(this.sessaoService.sessao()?.permissoes),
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
  /** RN-1: a primeira linha de documento obrigatório vencido de cada motorista. */
  private readonly linhasDeAfastar = computed(() => linhasDeAfastar(this.alertas()));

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
        this.carregarSituacoes();
      },
      error: (e: HttpErrorResponse) => this.estado.set(e.status === 403 ? 'sem-permissao' : 'erro'),
    });
  }

  /** 044: a segunda chamada, só com os motoristas das linhas de documento vencido; na falha, nada muda na linha. */
  private carregarSituacoes(): void {
    const motoristas = [...this.linhasDeAfastar().keys()];
    if (motoristas.length === 0) {
      this.situacoes.set(new Map());
      return;
    }
    this.afastamentos.situacoes(motoristas).subscribe({
      next: (lista) => this.situacoes.set(new Map(lista.map((s) => [s.motoristaId, s]))),
      error: () => this.situacoes.set(new Map()),
    });
  }

  /** A situação da linha (044): só na primeira linha de documento vencido do motorista (RN-1). */
  protected situacaoDe(a: Alerta): SituacaoNoAlerta | null {
    if (this.linhasDeAfastar().get(a.donoId) !== a) {
      return null;
    }
    return this.situacoes().get(a.donoId) ?? null;
  }

  /** A linha mostra "Afastar" no lugar de "Anexar" (044, RN-3). */
  protected mostraAfastar(a: Alerta): boolean {
    return this.podeAfastar() && !!this.situacaoDe(a)?.afastar;
  }

  /**
   * "Afastar" (044, RN-4 a RN-9): o modal e, confirmado, a linha muda sem recarregar e o aviso do rodapé traz o
   * "Desfazer" por 10 segundos. Cancelar, "×" e Esc não gravam, e o foco volta ao botão da linha.
   */
  protected async afastar(a: Alerta): Promise<void> {
    const nome = documentoDoAlerta(a)?.dono ?? '';
    const ref = this.dialogo.open<AfastamentoFeito, DadosDoAfastamento>(ModalDoAfastamento, {
      data: { motorista: a.donoId, nome },
      ariaLabelledBy: 'mv-titulo-afastar',
      backdropClass: 'mv-veu-modal-claro',
    });
    const feito = await firstValueFrom(ref.closed);
    if (!feito) {
      return;
    }
    this.mudarSituacao(feito.situacao);
    this.avisos.mostrar({
      texto: feito.aviso,
      acao: { rotulo: 'Desfazer', forte: true, executar: () => this.desfazer(a.donoId, feito.acoes) },
    });
  }

  /** RN-10: tudo volta numa transação só; se uma parte não pode voltar, nada volta. */
  private desfazer(motorista: string, acoes: string[]): void {
    this.afastamentos.desfazer(motorista, acoes).subscribe({
      next: (s) => {
        this.mudarSituacao(s);
        this.avisos.mostrar({ texto: 'Desfeito.', duracaoMs: 3_000 });
      },
      error: (e: HttpErrorResponse) => {
        if (e.status === 409) {
          this.avisos.mostrar({
            texto: NAO_DA_PARA_DESFAZER,
            acao: { rotulo: 'Abrir a Escala', rota: ['/escala'] },
          });
          this.carregarSituacoes();
        } else {
          this.avisos.mostrar({
            texto: 'Não foi possível desfazer agora. Verifique sua conexão e tente de novo.',
            acao: { rotulo: 'Tentar de novo', executar: () => this.desfazer(motorista, acoes) },
          });
        }
      },
    });
  }

  private mudarSituacao(s: SituacaoNoAlerta): void {
    this.situacoes.update((atual) => new Map(atual).set(s.motoristaId, s));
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

  /**
   * "Anexar" na linha de documento (033a, RN-8): o modal da 011a com o texto da linha. Ao salvar, a
   * lista, o resumo, o sino e o número do menu se atualizam sem recarregar a página, e o aviso do
   * rodapé diz se o alerta foi encerrado. Cancelar não grava, e o foco volta ao botão da linha.
   */
  protected async anexar(a: Alerta): Promise<void> {
    const doc = documentoDoAlerta(a);
    if (!doc) {
      return;
    }
    const dono =
      a.donoTipo === 'veiculo'
        ? donoOnibus(a.donoId, doc.dono.split(' ').pop() ?? doc.dono)
        : donoMotorista(a.donoId, doc.dono);
    const linha: LinhaDeDocumento = {
      tipoId: doc.tipoId,
      tipo: doc.tipo,
      obrigatorio: doc.obrigatorio,
      aberturaRegistrada: false,
      documentoId: doc.documentoId,
      validade: a.validade,
      situacao: SITUACAO_DO_GRUPO[a.severidade],
      diasParaVencer: null,
      temArquivo: false,
      arquivoNome: null,
    };
    const ref = this.dialogo.open<DocumentoRegistrado, DadosDoModal>(ModalDoDocumento, {
      data: { dono, linha, hoje: hojeEmSaoPaulo(this.relogio.agora()), textoDoAlerta: a.texto },
      ariaLabelledBy: 'mv-titulo-documento',
      backdropClass: 'mv-veu-modal-claro',
    });
    const registrado = await firstValueFrom(ref.closed);
    if (!registrado) {
      return;
    }
    this.servico.listar().subscribe({
      next: (p) => {
        this.painel.set(p);
        this.carregarSituacoes();
        this.servico.totalNoTopo.set(p.alertas.length);
        const continua = p.alertas.some(
          (x) => x.donoId === a.donoId && documentoDoAlerta(x)?.tipoId === doc.tipoId,
        );
        this.avisos.mostrar({
          texto: continua
            ? '✓ Documento anexado e validade atualizada.'
            : '✓ Documento anexado e validade atualizada. Alerta encerrado.',
        });
      },
      // O documento foi salvo; sem a lista nova, a tela pede para carregar de novo.
      error: () => {
        this.avisos.mostrar({ texto: '✓ Documento anexado e validade atualizada.' });
        this.estado.set('erro');
      },
    });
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
