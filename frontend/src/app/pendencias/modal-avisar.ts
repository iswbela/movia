import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { SessaoService } from '../nucleo/sessao';
import { FocoAoAparecer } from './foco-ao-aparecer';
import { IconeDoAviso } from './icone-do-aviso';
import { ParaEPrazo } from './para-e-prazo';
import {
  Alvo,
  CATEGORIAS,
  Categoria,
  CodigoDaCategoria,
  Escolha,
  FALHA_AO_AVISAR,
  OpcaoDeAlvo,
  PendenciasService,
  Repetido,
  aceita,
  local,
  noComeco,
  problemaDaApi,
  responsavelPadrao,
} from './pendencia';
import {
  Aplicada,
  Escolhas,
  NADA_MARCADO,
  Solucao,
  SolucaoService,
  escolhasIniciais,
  falhaAoAplicar,
  temOpcao,
  viagensDoPedido,
} from './solucao';
import { SolucaoAplicada } from './solucao-aplicada';
import { SolucaoSugerida } from './solucao-sugerida';
import {
  ESCALA_MUDOU,
  LINHAS_COM_BUSCA,
  LINHAS_SEM_BUSCA,
  PROBLEMA_REGISTRADO,
  bateComABusca,
  linhaDoAlvo,
  mensagemFinal,
  porHorario,
  substitutoEmUso,
  tituloDaLista,
} from './textos-do-aviso';

/** De onde o modal foi aberto: do topo (sem alvo) ou da ficha, com o ônibus ou o motorista. */
export interface DadosDoAviso {
  alvo?: Alvo;
}

/** Como o modal fecha com o aviso gravado: o id e a mensagem final (041, RN-10). */
export interface FimDoAviso {
  id: string;
  mensagem: string;
}

type Passo = 'categoria' | 'alvo' | 'roda' | 'solucao' | 'feito';

/** A cor do quadrado de cada categoria (041, RN-2). */
export const COR_DA_CATEGORIA: Record<CodigoDaCategoria, string> = {
  pneu_furado: 'laranja',
  quebrou: 'vermelho',
  ar_condicionado: 'azul',
  motorista_faltou: 'roxo',
  acidente: 'vermelho',
  abastecer: 'verde',
  outro: 'cinza',
};

/** Quanto o botão mostra "Cruzando com a escala…" antes de abrir a solução ainda carregando (CA-11). */
export const ESPERA_DA_SOLUCAO = 800;

/**
 * "Avisar um problema" (016b) com a "Solução sugerida" (016c), como no design (041): três passos com a barra
 * de progresso, um toque escolhe e avança nos passos 1 e 2, "Ver solução sugerida" no passo 3 e a solução com
 * "Só registrar" e "Resolver agora". Da ficha, o passo 2 é pulado (016b RN-6). As regras, os dados e o que é
 * gravado continuam os da 016b e da 016c. Fecha com o aviso gravado e a mensagem final.
 */
@Component({
  selector: 'mv-modal-avisar',
  imports: [FocoAoAparecer, IconeDoAviso, ParaEPrazo, SolucaoSugerida, SolucaoAplicada],
  templateUrl: './modal-avisar.html',
  styleUrls: ['./moldura-do-aviso.scss', './passos-do-aviso.scss'],
})
export class ModalAvisar implements OnDestroy {
  protected readonly dados = inject<DadosDoAviso>(DIALOG_DATA, { optional: true }) ?? {};
  protected readonly dialogo = inject<DialogRef<FimDoAviso>>(DialogRef);
  private readonly servico = inject(PendenciasService);
  private readonly solucoes = inject(SolucaoService);
  private readonly router = inject(Router);
  private readonly relogio = inject(Relogio);
  /** Quem não vê operadores (a manutenção) só avisa problema de ônibus (016b, RN-15; 050a). */
  private readonly veOperadores = inject(SessaoService).pode('acessar_operadores');

  /** O alvo que já vem da ficha (016b RN-6: o passo 2 é pulado). */
  protected readonly alvoFixo = this.dados.alvo ?? null;

  protected readonly passo = signal<Passo>('categoria');
  protected readonly categoria = signal<Categoria | null>(null);
  protected readonly alvo = signal<Alvo | null>(this.alvoFixo);
  protected readonly impedeRodar = signal<boolean | null>(null);
  protected readonly observacao = signal('');
  protected readonly escolha = signal<Escolha | null>(null);

  protected readonly opcoes = signal<OpcaoDeAlvo[]>([]);
  protected readonly estadoDasOpcoes = signal<'nada' | 'carregando' | 'pronto' | 'erro'>('nada');
  protected readonly busca = signal('');

  protected readonly repetido = signal<Repetido | null>(null);
  protected readonly erros = signal<Record<string, string>>({});
  protected readonly falha = signal<string | null>(null);
  protected readonly enviando = signal(false);

  // A solução sugerida (016c).
  protected readonly estadoDaSolucao = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly solucao = signal<Solucao | null>(null);
  protected readonly escolhas = signal<Escolhas>(NADA_MARCADO);
  protected readonly apto = signal(0);
  /** "Cruzando com a escala…" no botão enquanto a solução não chega (RN-1). */
  protected readonly cruzando = signal(false);
  private espera: ReturnType<typeof setTimeout> | undefined;
  protected readonly aplicada = signal<Aplicada | null>(null);

  protected readonly noComeco = noComeco;
  protected readonly maximo = 500;
  protected readonly cor = COR_DA_CATEGORIA;

  /** "Resolver agora" aparece quando a solução tem alguma opção que o perfil pode marcar (016c RN-17). */
  protected readonly podeResolver = computed(() => {
    const s = this.solucao();
    return this.estadoDaSolucao() === 'pronto' && !!s && temOpcao(s);
  });
  protected readonly algoMarcado = computed(() => {
    const e = this.escolhas();
    return e.trocar || e.abrirConserto;
  });

  /** Passo 1: sem "Motorista faltou" para a manutenção (016b RN-15); da ficha, só o que aceita o alvo. */
  protected readonly categorias = computed(() =>
    CATEGORIAS.filter((c) => {
      if (this.alvoFixo) {
        return aceita(c, this.alvoFixo.tipo);
      }
      return this.veOperadores || c.aceita !== 'motorista';
    }),
  );

  /** O número do passo no topo; da ficha, o passo 2 é pulado e o topo vai de 1 para 3 (RN-1). */
  protected readonly numeroDoPasso = computed(() => {
    switch (this.passo()) {
      case 'categoria':
        return 1;
      case 'alvo':
        return 2;
      default:
        return 3;
    }
  });

  /** Passo 2: os que a categoria aceita e batem com a busca, por horário, até 8 (ou 10 com busca). */
  protected readonly lista = computed(() => {
    const c = this.categoria();
    const busca = this.busca();
    const filtradas = this.opcoes().filter(
      (o) => (!c || aceita(c, o.tipo)) && bateComABusca(o, busca),
    );
    return porHorario(filtradas)
      .slice(0, busca.trim() ? LINHAS_COM_BUSCA : LINHAS_SEM_BUSCA)
      .map((o) => ({ opcao: o, linha: linhaDoAlvo(o) }));
  });
  protected readonly tituloDaLista = computed(() => tituloDaLista(this.categoria(), this.busca()));

  protected readonly ehMotoristaFaltou = computed(
    () => this.categoria()?.codigo === 'motorista_faltou',
  );
  /** "Dá para rodar?" ou, para o motorista, "Ele pode dirigir hoje?" (016b RN-5). */
  protected readonly pergunta = computed(() =>
    this.alvo()?.tipo === 'motorista' ? 'Ele pode dirigir hoje?' : 'Dá para rodar?',
  );
  protected readonly respostas = computed(() =>
    this.alvo()?.tipo === 'motorista'
      ? { sim: 'pode dirigir', nao: 'não vai dirigir' }
      : { sim: 'dá para rodar', nao: 'precisa parar' },
  );

  protected readonly podeContinuar = computed(() => {
    switch (this.passo()) {
      case 'categoria':
        return !!this.categoria();
      case 'alvo':
        return !!this.alvo();
      case 'roda':
        return (this.ehMotoristaFaltou() || this.impedeRodar() !== null) && !this.cruzando();
      default:
        return false;
    }
  });

  /** "cruzado com a escala de hoje às 06:40" (RN-5). */
  protected readonly horaDoCalculo = computed(
    () => this.solucao()?.calculadaAs ?? local(this.relogio.agora()).slice(11, 16),
  );
  /** "linha 202 · Laticínios Vertente" ou "sem viagem hoje" (RN-5). */
  protected readonly referencia = computed(() => {
    const s = this.solucao();
    if (!s) {
      return '';
    }
    const r = s.referencia;
    return r?.linha ? `linha ${r.linha}${r.cliente ? ` · ${r.cliente}` : ''}` : 'sem viagem hoje';
  });
  protected readonly avisoNoTopo = computed(() =>
    this.falha() === ESCALA_MUDOU ? ESCALA_MUDOU : null,
  );
  protected readonly falhaNoRodape = computed(() => {
    const f = this.falha();
    return f && f !== ESCALA_MUDOU ? f : null;
  });

  ngOnDestroy(): void {
    clearTimeout(this.espera);
  }

  /** Passo 1: um toque escolhe e avança (RN-2). */
  protected escolherCategoria(c: Categoria): void {
    if (this.categoria()?.codigo !== c.codigo) {
      this.escolha.set(null);
      this.repetido.set(null);
      this.impedeRodar.set(null);
    }
    this.categoria.set(c);
    const a = this.alvo();
    if (a && !this.alvoFixo && !aceita(c, a.tipo)) {
      this.alvo.set(null);
    }
    this.continuar();
  }

  /** Passo 2: um toque escolhe e avança (RN-3). */
  protected escolherAlvo(a: OpcaoDeAlvo): void {
    if (this.alvo()?.id !== a.id) {
      this.repetido.set(null);
      this.escolha.set(null);
      this.impedeRodar.set(null);
    }
    this.alvo.set({ tipo: a.tipo, id: a.id, rotulo: a.rotulo });
    this.passo.set('roda');
  }

  protected responder(impede: boolean): void {
    this.impedeRodar.set(impede);
  }

  /** Os chips voltam ao passo 1 (categoria) e ao 2 (alvo, menos o da ficha). */
  protected irPara(passo: 'categoria' | 'alvo'): void {
    this.falha.set(null);
    if (passo === 'alvo') {
      if (!this.alvoFixo) {
        this.irParaOsAlvos();
      }
    } else {
      this.passo.set('categoria');
    }
  }

  /** "Cancelar" (passo 1) ou "Voltar" (RN-1); "← Voltar" da solução volta ao passo 3 (RN-5). */
  protected voltar(): void {
    switch (this.passo()) {
      case 'categoria':
        this.dialogo.close();
        break;
      case 'alvo':
        this.passo.set('categoria');
        break;
      case 'roda':
        clearTimeout(this.espera);
        this.cruzando.set(false);
        if (this.alvoFixo) {
          this.passo.set('categoria');
        } else {
          this.irParaOsAlvos();
        }
        break;
      case 'solucao':
        this.passo.set('roda');
        break;
    }
    this.falha.set(null);
  }

  /** "Continuar" nos passos 1 e 2 e "Ver solução sugerida" no passo 3 (RN-1). */
  protected continuar(): void {
    if (!this.podeContinuar()) {
      return;
    }
    switch (this.passo()) {
      case 'categoria':
        if (this.alvoFixo) {
          this.passo.set('roda');
        } else {
          this.irParaOsAlvos();
        }
        break;
      case 'alvo':
        this.passo.set('roda');
        break;
      case 'roda':
        this.abrirSolucao();
        break;
    }
  }

  protected carregarOpcoes(): void {
    this.estadoDasOpcoes.set('carregando');
    this.servico.alvos().subscribe({
      next: (opcoes) => {
        this.opcoes.set(opcoes);
        this.estadoDasOpcoes.set('pronto');
      },
      error: () => this.estadoDasOpcoes.set('erro'),
    });
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  /** "Ver o aviso" do aviso repetido (016b RN-8): fecha o modal e abre o painel do que já existe. */
  protected verOAviso(id: string): void {
    this.dialogo.close();
    void this.router.navigate(['/pendencias', id]);
  }

  /** A solução do aviso ainda não gravado (016c RN-1 a RN-5). */
  protected carregarSolucao(): void {
    const c = this.categoria();
    const a = this.alvo();
    if (!c || !a) {
      return;
    }
    this.estadoDaSolucao.set('carregando');
    this.solucoes.doRascunho(c.codigo, a, this.impedeRodar() ?? true).subscribe({
      next: (s) => {
        this.solucao.set(s);
        this.escolhas.set(escolhasIniciais(s));
        this.apto.set(0);
        const escolha = this.escolha();
        if (s.prazoSugerido && escolha && !escolha.prazo) {
          this.escolha.set({ ...escolha, prazo: s.prazoSugerido });
        }
        this.estadoDaSolucao.set('pronto');
        this.mostrarSolucao();
      },
      error: () => {
        this.solucao.set(null);
        this.escolhas.set(NADA_MARCADO);
        this.estadoDaSolucao.set('erro');
        this.mostrarSolucao();
      },
    });
  }

  /**
   * "Resolver agora" (016c RN-6): grava o aviso e faz o que está marcado, numa transação. Um envio por vez:
   * dois cliques fazem as trocas uma vez só. Escala mudada: a solução é recalculada (016c RN-7).
   */
  protected resolverAgora(): void {
    const c = this.categoria();
    const a = this.alvo();
    const escolha = this.escolha();
    const s = this.solucao();
    if (!c || !a || !escolha || !s || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    this.erros.set({});
    const observacao = this.observacao().trim();
    const escolhas = this.escolhas();
    const apto = this.apto();
    this.solucoes
      .aplicar({
        aviso: {
          categoria: c.codigo,
          veiculoId: a.tipo === 'veiculo' ? a.id : null,
          motoristaId: a.tipo === 'motorista' ? a.id : null,
          impedeRodar: this.impedeRodar(),
          observacao: observacao || null,
          ...escolha,
        },
        ...escolhas,
        viagens: escolhas.trocar ? viagensDoPedido(s, apto) : [],
      })
      .subscribe({
        next: (r) => {
          this.enviando.set(false);
          const mensagem = mensagemFinal({
            campo: s.campo,
            substituto: escolhas.trocar ? substitutoEmUso(s, apto) : null,
            trocadas: escolhas.trocar ? s.afetadas : [],
            mensagens: r.motoristas.length + r.clientes.length,
            os: r.os?.numero ?? null,
            quemCuida: escolha,
            agora: this.relogio.agora(),
          });
          if (r.motoristas.length + r.clientes.length > 0) {
            this.aplicada.set({ ...r, mensagem });
            this.passo.set('feito');
          } else {
            this.dialogo.close({ id: r.pendencia, mensagem });
          }
        },
        error: (e: HttpErrorResponse) => {
          this.enviando.set(false);
          const problema = problemaDaApi(e);
          if (e.status === 422 && problema.erros) {
            this.erros.set(problema.erros);
          }
          this.falha.set(falhaAoAplicar(e));
          if (e.status === 409) {
            this.carregarSolucao();
          }
        },
      });
  }

  /** O fim do "Resolver agora" com mensagens: "Fechar" ou "Ver o aviso". */
  protected terminar(verOAviso: boolean): void {
    const r = this.aplicada();
    if (!r) {
      return;
    }
    this.dialogo.close({ id: r.pendencia, mensagem: r.mensagem });
    if (verOAviso) {
      void this.router.navigate(['/pendencias', r.pendencia]);
    }
  }

  /** "Só registrar" (o "Avisar" da 016b): um envio por vez, para dois cliques gravarem um aviso só. */
  protected avisar(): void {
    const c = this.categoria();
    const a = this.alvo();
    const escolha = this.escolha();
    if (!c || !a || !escolha || this.enviando()) {
      return;
    }
    this.enviando.set(true);
    this.falha.set(null);
    this.erros.set({});
    const observacao = this.observacao().trim();
    this.servico
      .avisar({
        categoria: c.codigo,
        veiculoId: a.tipo === 'veiculo' ? a.id : null,
        motoristaId: a.tipo === 'motorista' ? a.id : null,
        impedeRodar: this.impedeRodar(),
        observacao: observacao || null,
        ...escolha,
      })
      .subscribe({
        next: (p) => this.dialogo.close({ id: p.id, mensagem: PROBLEMA_REGISTRADO }),
        error: (e: HttpErrorResponse) => {
          this.enviando.set(false);
          const problema = problemaDaApi(e);
          if (e.status === 422 && problema.erros) {
            this.erros.set(problema.erros);
            const doFechamento = ['responsavel', 'pessoa', 'prazo'];
            const outros = Object.entries(problema.erros).filter(
              ([k]) => !doFechamento.includes(k),
            );
            this.falha.set(outros.length ? outros[0][1] : null);
          } else if ((e.status === 404 || e.status === 403) && problema.title) {
            this.falha.set(problema.title);
          } else {
            this.falha.set(FALHA_AO_AVISAR);
          }
        },
      });
  }

  private irParaOsAlvos(): void {
    this.passo.set('alvo');
    if (this.estadoDasOpcoes() === 'nada' || this.estadoDasOpcoes() === 'erro') {
      this.carregarOpcoes();
    }
  }

  /**
   * "Ver solução sugerida": o botão mostra "Cruzando com a escala…" e a solução abre quando chega; se demorar,
   * abre antes, com os esqueletos, e "Só registrar" já funciona (CA-11).
   */
  private abrirSolucao(): void {
    const c = this.categoria()!;
    const a = this.alvo()!;
    if (this.ehMotoristaFaltou()) {
      // Não pergunta: ele não dirige (016b RN-5).
      this.impedeRodar.set(true);
    }
    if (!this.escolha()) {
      const padrao = responsavelPadrao(c.codigo);
      this.escolha.set(
        padrao === 'eu'
          ? { eu: true, papel: null, pessoaId: null, prazo: null }
          : { eu: false, papel: padrao, pessoaId: null, prazo: null },
      );
    }
    this.falha.set(null);
    this.erros.set({});
    this.cruzando.set(true);
    clearTimeout(this.espera);
    this.espera = setTimeout(() => this.mostrarSolucao(), ESPERA_DA_SOLUCAO);
    this.carregarSolucao();
    this.servico.repetido(c.codigo, a).subscribe({
      next: (r) => this.repetido.set(r),
      error: () => this.repetido.set(null),
    });
  }

  private mostrarSolucao(): void {
    clearTimeout(this.espera);
    if (this.cruzando()) {
      this.cruzando.set(false);
      this.passo.set('solucao');
    }
  }
}
