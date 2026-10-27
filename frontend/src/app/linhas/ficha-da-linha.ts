import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDropList,
  moveItemInArray,
} from '@angular/cdk/drag-drop';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { podeVerContratos } from '../contratos/contrato';
import { SessaoService } from '../nucleo/sessao';
import { PassageirosDaLinha } from '../passageiros/passageiros-da-linha';
import { AcoesDaLinha } from './acoes-da-linha';
import {
  EntradaDoHistoricoDaLinha,
  EscalaDoTurno,
  FALHA_AO_SALVAR,
  HorarioDoTurno,
  Linha,
  LinhaGravada,
  LinhasService,
  linhasDaEntradaDaLinha,
  podeEditarLinhas,
  quemEQuandoNaLinha,
  textoDaDataDaLinha,
  textoDaDuracao,
  textoDaVigencia,
  textoDoDiaDoInstante,
  textoDoKm,
  textoDosDias,
} from './linha';

type Aba = 'resumo' | 'passageiros';

const ABAS: { chave: Aba; rotulo: string }[] = [
  { chave: 'resumo', rotulo: 'Resumo' },
  { chave: 'passageiros', rotulo: 'Passageiros' },
];

/** Um ponto na lista em edição (RN-4): os números ficam como texto até salvar. */
interface PontoNaEdicao {
  chave: number;
  id: string | null;
  nome: string;
  minutos: string;
  latitude: string;
  longitude: string;
}

/**
 * Ficha da linha (014b): contrato, pontos de embarque na ordem do trajeto e a escala padrão de cada
 * turno. A aba Passageiros veio na 022 ({@code ?aba=passageiros}). Com a 014d: editar a linha, editar
 * os pontos (incluir, remover, reordenar arrastando ou por "Subir"/"Descer", tudo ou nada), os turnos
 * com o ônibus e o motorista padrão e os horários, desativar e reativar, e o histórico. O administrativo
 * só vê (RN-19); a linha desativada não se edita (RN-15).
 */
@Component({
  selector: 'mv-ficha-da-linha',
  imports: [SemPermissao, PassageirosDaLinha, RouterLink, CdkDropList, CdkDrag, CdkDragHandle],
  templateUrl: './ficha-da-linha.html',
  styleUrls: ['../frota/ficha-do-onibus.scss', '../contratos/contratos.scss', './linhas.scss'],
})
export class FichaDaLinha implements OnInit {
  /** Vem da rota (withComponentInputBinding). */
  readonly id = input.required<string>();
  readonly aba = input<string | undefined>();

  private readonly servico = inject(LinhasService);
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);
  private readonly acoes = inject(AcoesDaLinha);
  private readonly avisos = inject(AvisosService);

  protected readonly permitido = computed(() =>
    podeVerContratos(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly podeEditar = computed(() =>
    podeEditarLinhas(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'nao-encontrado' | 'erro'>(
    'carregando',
  );
  protected readonly linha = signal<Linha | null>(null);
  /** A linha ativa pode ser editada por quem edita (RN-15 e RN-19). */
  protected readonly editavel = computed(() => this.podeEditar() && this.linha()?.ativa !== false);
  protected readonly textoDoKm = textoDoKm;
  protected readonly textoDaDuracao = textoDaDuracao;
  protected readonly textoDaVigencia = textoDaVigencia;
  protected readonly textoDaDataDaLinha = textoDaDataDaLinha;
  protected readonly textoDoDiaDoInstante = textoDoDiaDoInstante;
  protected readonly textoDosDias = textoDosDias;
  protected readonly quemEQuando = quemEQuandoNaLinha;
  protected readonly linhasDaEntrada = linhasDaEntradaDaLinha;
  protected readonly abas = ABAS;
  protected readonly sentidos = ['ida', 'volta'] as const;
  protected readonly abaAtual = computed<Aba>(
    () => ABAS.find((a) => a.chave === this.aba())?.chave ?? 'resumo',
  );
  /** "As 8 viagens já marcadas desta linha (até 13/10/2026) não mudam. ..." depois de salvar (RN-13). */
  protected readonly avisoDasMarcadas = signal<string | null>(null);
  protected readonly turnosLivres = computed(() => {
    const l = this.linha();
    if (!l) {
      return [];
    }
    const atendidos = new Set(l.escalaPadrao.map((e) => e.turnoId));
    return (l.turnosDoContrato ?? []).filter((t) => !atendidos.has(t.id));
  });

  // --- pontos em edição (RN-4 e RN-5) ---
  protected readonly editandoPontos = signal(false);
  protected readonly pontosNaEdicao = signal<PontoNaEdicao[]>([]);
  protected readonly errosDosPontos = signal<Record<string, string>>({});
  protected readonly falhaDosPontos = signal('');
  protected readonly salvandoPontos = signal(false);
  private proximaChave = 1;

  // --- histórico (RN-18) ---
  protected readonly historico = signal<EntradaDoHistoricoDaLinha[]>([]);
  protected readonly estadoDoHistorico = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly temMaisHistorico = signal(false);
  private paginaDoHistorico = 0;

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.buscar(this.id()).subscribe({
      next: (l) => {
        this.linha.set(l);
        this.estado.set('pronto');
        this.recarregarHistorico();
      },
      error: (e: HttpErrorResponse) =>
        this.estado.set(e.status === 404 ? 'nao-encontrado' : 'erro'),
    });
  }

  /** Recarrega a ficha depois de gravar, sem o esqueleto, e mostra o aviso das marcadas (RN-13). */
  private gravou(g: LinhaGravada | undefined, aviso: string): void {
    if (!g) {
      return;
    }
    this.avisoDasMarcadas.set(g.aviso);
    if (g.mudou) {
      this.avisos.mostrar({ texto: aviso });
    } else {
      this.avisos.mostrar({ texto: 'Nada mudou na linha.' });
    }
    this.servico.buscar(this.id()).subscribe({
      next: (l) => {
        this.linha.set(l);
        this.recarregarHistorico();
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected async editar(): Promise<void> {
    const l = this.linha();
    if (l) {
      this.gravou(
        await this.acoes.editar(l),
        `Alterações da linha ${l.codigo} salvas e registradas no histórico.`,
      );
    }
  }

  protected async turno(e?: EscalaDoTurno): Promise<void> {
    const l = this.linha();
    if (l) {
      this.gravou(await this.acoes.turno(l, e), `Turno salvo na linha ${l.codigo}.`);
    }
  }

  protected async removerTurno(e: EscalaDoTurno): Promise<void> {
    const l = this.linha();
    if (!l) {
      return;
    }
    const ok = await this.acoes.confirmar({
      titulo: `Remover o turno ${e.turno} da linha ${l.codigo}?`,
      texto:
        'O turno sai da linha com os horários dele e deixa de gerar viagens. As viagens já marcadas não mudam.',
      botao: 'Remover turno',
    });
    if (!ok) {
      return;
    }
    this.servico.removerTurno(l.id, e.turnoId, l.versao ?? 0).subscribe({
      next: (g) => this.gravou(g, `O turno ${e.turno} saiu da linha ${l.codigo}.`),
      error: (erro: HttpErrorResponse) => this.avisos.mostrar({ texto: mensagem(erro) }),
    });
  }

  protected async desativar(): Promise<void> {
    const l = this.linha();
    if (l) {
      this.gravou(await this.acoes.desativar(l), `A linha ${l.codigo} foi desativada.`);
    }
  }

  protected async reativar(): Promise<void> {
    const l = this.linha();
    if (!l) {
      return;
    }
    const ok = await this.acoes.confirmar({
      titulo: `Reativar a linha ${l.codigo}?`,
      texto: 'A linha volta a gerar viagens nos dias ainda não gerados, dentro da vigência.',
      botao: 'Reativar linha',
    });
    if (!ok) {
      return;
    }
    this.servico.reativar(l.id, l.versao ?? 0).subscribe({
      next: (g) => this.gravou(g, `A linha ${l.codigo} foi reativada.`),
      error: (erro: HttpErrorResponse) => this.avisos.mostrar({ texto: mensagem(erro) }),
    });
  }

  // --- pontos ---

  protected editarPontos(): void {
    const l = this.linha();
    if (!l) {
      return;
    }
    this.pontosNaEdicao.set(
      l.pontos.map((p) => ({
        chave: this.proximaChave++,
        id: p.id ?? null,
        nome: p.nome,
        minutos: String(p.minutosAntesDaChegada),
        latitude: p.latitude == null ? '' : String(p.latitude).replace('.', ','),
        longitude: p.longitude == null ? '' : String(p.longitude).replace('.', ','),
      })),
    );
    this.errosDosPontos.set({});
    this.falhaDosPontos.set('');
    this.editandoPontos.set(true);
  }

  protected cancelarPontos(): void {
    this.editandoPontos.set(false);
  }

  /** "Adicionar ponto" entra antes do destino (RN-4). */
  protected adicionarPonto(): void {
    const lista = [...this.pontosNaEdicao()];
    const novo: PontoNaEdicao = {
      chave: this.proximaChave++,
      id: null,
      nome: '',
      minutos: '',
      latitude: '',
      longitude: '',
    };
    lista.splice(Math.max(lista.length - 1, 0), 0, novo);
    this.pontosNaEdicao.set(lista);
  }

  protected removerPonto(i: number): void {
    this.pontosNaEdicao.set(this.pontosNaEdicao().filter((_, j) => j !== i));
    this.errosDosPontos.set({});
  }

  protected mover(i: number, para: number): void {
    const lista = [...this.pontosNaEdicao()];
    if (para < 0 || para >= lista.length) {
      return;
    }
    moveItemInArray(lista, i, para);
    this.pontosNaEdicao.set(lista);
    this.errosDosPontos.set({});
  }

  protected soltou(evento: CdkDragDrop<PontoNaEdicao[]>): void {
    this.mover(evento.previousIndex, evento.currentIndex);
  }

  protected mudarPonto(
    i: number,
    campo: 'nome' | 'minutos' | 'latitude' | 'longitude',
    evento: Event,
  ): void {
    const valor = (evento.target as HTMLInputElement).value;
    this.pontosNaEdicao.set(
      this.pontosNaEdicao().map((p, j) => (j === i ? { ...p, [campo]: valor } : p)),
    );
    const chave = `${i}.${campo === 'minutos' ? 'minutosAntesDaChegada' : campo}`;
    if (this.errosDosPontos()[chave]) {
      const resto = { ...this.errosDosPontos() };
      delete resto[chave];
      this.errosDosPontos.set(resto);
    }
    this.falhaDosPontos.set('');
  }

  protected erroDoPonto(i: number, campo: string): string | undefined {
    return this.errosDosPontos()[`${i}.${campo}`];
  }

  protected salvarPontos(): void {
    const l = this.linha();
    if (!l) {
      return;
    }
    const lista = this.pontosNaEdicao();
    const erros: Record<string, string> = {};
    let geral = '';
    if (lista.length < 2) {
      geral = 'A linha precisa de pelo menos 2 pontos: o primeiro embarque e o destino.';
    }
    const nomes = new Set<string>();
    const pontos = lista.map((p, i) => {
      const n = i + 1;
      const destino = i === lista.length - 1;
      const nome = p.nome.trim();
      if (!nome) {
        erros[`${i}.nome`] = `Informe o nome do ponto ${n}.`;
      } else if (nomes.has(nome.toLowerCase())) {
        erros[`${i}.nome`] = `Já existe o ponto ${nome} nesta linha.`;
      }
      nomes.add(nome.toLowerCase());
      const minutos = destino ? 0 : /^\d+$/.test(p.minutos.trim()) ? Number(p.minutos) : null;
      if (minutos == null || minutos > 600) {
        erros[`${i}.minutosAntesDaChegada`] =
          `Informe os minutos antes da chegada do ponto ${n}, de 0 a 600.`;
      } else if (l.duracaoMin != null && minutos > l.duracaoMin) {
        erros[`${i}.minutosAntesDaChegada`] =
          `O ponto ${n} tem ${minutos} min, mais que a duração da linha (${l.duracaoMin} min).`;
      }
      const latitude = coordenada(p.latitude);
      const longitude = coordenada(p.longitude);
      if (Number.isNaN(latitude) || (latitude != null && Math.abs(latitude) > 90)) {
        erros[`${i}.latitude`] = 'A latitude vai de -90 a 90.';
      } else if (Number.isNaN(longitude) || (longitude != null && Math.abs(longitude) > 180)) {
        erros[`${i}.longitude`] = 'A longitude vai de -180 a 180.';
      } else if ((latitude == null) !== (longitude == null)) {
        erros[`${i}.${latitude == null ? 'latitude' : 'longitude'}`] =
          `Preencha a latitude e a longitude do ponto ${n}, ou deixe as duas vazias.`;
      }
      return {
        id: p.id,
        nome,
        minutosAntesDaChegada: minutos,
        latitude: Number.isNaN(latitude) ? null : latitude,
        longitude: Number.isNaN(longitude) ? null : longitude,
      };
    });
    for (let i = 1; i < pontos.length; i++) {
      const antes = pontos[i - 1].minutosAntesDaChegada;
      const agora = pontos[i].minutosAntesDaChegada;
      if (antes != null && agora != null && agora > antes && !erros[`${i}.minutosAntesDaChegada`]) {
        erros[`${i}.minutosAntesDaChegada`] =
          `O ponto ${i + 1} não pode ter mais minutos que o ponto ${i}.`;
      }
    }
    this.errosDosPontos.set(erros);
    if (geral || Object.keys(erros).length > 0) {
      this.falhaDosPontos.set(geral || 'Corrija os pontos marcados para continuar.');
      return;
    }
    this.salvandoPontos.set(true);
    this.servico.salvarPontos(l.id, l.versao ?? 0, pontos).subscribe({
      next: (g) => {
        this.salvandoPontos.set(false);
        this.editandoPontos.set(false);
        this.gravou(g, `Pontos da linha ${l.codigo} salvos e registrados no histórico.`);
      },
      error: (e: HttpErrorResponse) => {
        this.salvandoPontos.set(false);
        const corpo = e.error as { title?: string; campo?: string } | null;
        const campo = /^pontos\[(\d+)\]\.(\w+)$/.exec(corpo?.campo ?? '');
        if (e.status === 422 && corpo?.title && campo) {
          this.errosDosPontos.set({ [`${campo[1]}.${campo[2]}`]: corpo.title });
          this.falhaDosPontos.set('Corrija os pontos marcados para continuar.');
          return;
        }
        this.falhaDosPontos.set(mensagem(e));
      },
    });
  }

  // --- turnos ---

  protected horarioDe(e: EscalaDoTurno, sentido: 'ida' | 'volta'): HorarioDoTurno | undefined {
    return e.horarios?.find((h) => h.sentido === sentido);
  }

  protected textoDoHorario(h: HorarioDoTurno): string {
    const chegada = h.chegada ? ` → ${h.chegada}${h.chegaNoDiaSeguinte ? ' (+1)' : ''}` : '';
    return `${h.saida}${chegada} · ${textoDosDias(h.dias)}`;
  }

  // --- histórico ---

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

  // --- navegação ---

  protected irPara(aba: Aba): void {
    void this.router.navigate(['/linhas', this.id()], {
      queryParams: aba === 'resumo' ? {} : { aba },
    });
  }

  protected abrirContrato(contratoId: string): void {
    void this.router.navigate(['/clientes', contratoId], {
      queryParams: { aba: 'linhas' },
    });
  }

  protected voltar(): void {
    void this.router.navigate(['/linhas']);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}

/** "-19,942" ou "-19.942" vira -19.942; vazio, nulo; inválido, NaN. */
function coordenada(texto: string): number | null {
  const limpo = texto.trim().replace(',', '.');
  if (!limpo) {
    return null;
  }
  return /^-?\d+(\.\d+)?$/.test(limpo) ? Number(limpo) : Number.NaN;
}

/** A frase da recusa (403, 404, 409, 422) ou a de falha (rede ou 500, CA-14). */
function mensagem(e: HttpErrorResponse): string {
  const corpo = e.error as { title?: string } | null;
  return e.status >= 400 && e.status < 500 && corpo?.title ? corpo.title : FALHA_AO_SALVAR;
}
