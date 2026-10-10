import { Dialog } from '@angular/cdk/dialog';
import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { ehCelular } from '../compartilhado/celular';
import { SessaoService } from '../nucleo/sessao';
import {
  BlocoDaEscala,
  CampoDaTroca,
  ConflitoDaEscala,
  EscalaDoDia,
  EscalaService,
  FileiraDaEscala,
  LARGURA_DA_FAIXA,
  MARCOS,
  descricaoDoVeiculo,
  geometria,
  plural,
  podeTrocarEscala,
  podeVerEscala,
  posicao,
  rotuloDoBloco,
  seloDoBloco,
  textoDoDia,
  textoDoStatus,
  viagensPorHorario,
} from './escala-api';
import { DadosDaTroca, ModalDaTroca, ResultadoDaTroca } from './modal-da-troca';
import { ViagemDaTroca } from './troca';

/** A viagem clicada no quadro, com a linha dela. */
interface Selecionada {
  bloco: BlocoDaEscala;
  linha: FileiraDaEscala;
}

/**
 * Escala do dia (demandas 015a e 015b, design Escala): o quadro por cliente e linha das 04h à 01h, a
 * viagem selecionada com "Trocar motorista" e "Trocar veículo", os conflitos calculados ("Alertas de
 * hoje") com a sugestão do sistema, "Aplicar sugestão" e "Afastar após a chegada", e "Livres agora".
 * Quem troca: administrador, diretor e tráfego; o administrativo vê sem os botões (RN-13). Enviar as
 * alterações aos motoristas é da 015c.
 * No celular (A2), os conflitos vêm no topo e as viagens, agrupadas por horário, no lugar do quadro.
 */
@Component({
  selector: 'mv-escala',
  imports: [SemPermissao, RouterLink, NgTemplateOutlet],
  templateUrl: './escala.html',
  styleUrls: [
    '../frota/lista-de-onibus.scss',
    './escala.scss',
    './escala-trocas.scss',
    './escala-celular.scss',
  ],
})
export class Escala implements OnInit {
  private readonly servico = inject(EscalaService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly dialogo = inject(Dialog);
  private readonly avisos = inject(AvisosService);

  protected readonly permitido = computed(() =>
    podeVerEscala(this.sessaoService.sessao()?.perfil?.codigo),
  );
  /** Trocar, aplicar a sugestão e afastar (015b, RN-13). */
  protected readonly podeTrocar = computed(() =>
    podeTrocarEscala(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  protected readonly escala = signal<EscalaDoDia | null>(null);
  protected readonly selecionada = signal<Selecionada | null>(null);

  protected readonly marcos = MARCOS;
  protected readonly largura = LARGURA_DA_FAIXA;
  protected readonly geometria = geometria;
  protected readonly seloDoBloco = seloDoBloco;
  protected readonly rotuloDoBloco = rotuloDoBloco;
  protected readonly descricaoDoVeiculo = descricaoDoVeiculo;
  protected readonly textoDoStatus = textoDoStatus;
  protected readonly celular = ehCelular();
  protected readonly porHorario = computed(() => viagensPorHorario(this.escala()?.grupos ?? []));

  protected readonly dia = computed(() => {
    const e = this.escala();
    return e ? textoDoDia(e.dia) : '';
  });
  protected readonly agora = computed(() => {
    const e = this.escala();
    return e ? { hora: e.agora, esquerda: posicao(e.agora) } : null;
  });
  protected readonly chips = computed(() => {
    const r = this.escala()?.resumo;
    if (!r) {
      return null;
    }
    return {
      viagens: plural(r.viagens, 'viagem', 'viagens'),
      concluidas: plural(r.concluidas, 'concluída', 'concluídas'),
      emAndamento: `${r.emAndamento.toLocaleString('pt-BR')} em andamento`,
      programadas: plural(r.programadas, 'programada', 'programadas'),
      bloqueantes: plural(r.bloqueantes, 'bloqueante', 'bloqueantes'),
      temBloqueante: r.bloqueantes > 0,
    };
  });
  protected readonly semViagens = computed(() => this.escala()?.resumo.viagens === 0);
  /** "11 veículos · 24 motoristas", sem os que não podem (RN-12). */
  protected readonly contagemDosLivres = computed(() => {
    const l = this.escala()?.livres;
    return l
      ? `${plural(l.veiculosLivres, 'veículo', 'veículos')} · ${plural(l.motoristasLivres, 'motorista', 'motoristas')}`
      : '';
  });
  /** "3 alterações ainda não enviadas aos motoristas" (RN-9); nulo sem nenhuma. */
  protected readonly naoEnviadas = computed(() => {
    const n = this.escala()?.naoEnviadas ?? 0;
    if (n === 0) {
      return null;
    }
    return n === 1
      ? '1 alteração ainda não enviada aos motoristas'
      : `${n.toLocaleString('pt-BR')} alterações ainda não enviadas aos motoristas`;
  });
  /** "Livres agora" em três partes: o dia todo, entre viagens (recolhidos) e os que não podem. */
  protected readonly livresAgora = computed(() => {
    const l = this.escala()?.livres;
    const veiculos = l?.veiculos ?? [];
    const motoristas = l?.motoristas ?? [];
    return {
      veiculos: {
        diaTodo: veiculos.filter((v) => v.quando === 'DIA_TODO'),
        entre: veiculos.filter((v) => v.quando === 'ENTRE_VIAGENS'),
        naoPodem: veiculos.filter((v) => v.quando === 'NAO_PODE'),
      },
      motoristas: {
        diaTodo: motoristas.filter((m) => m.quando === 'DIA_TODO'),
        entre: motoristas.filter((m) => m.quando === 'ENTRE_VIAGENS'),
        naoPodem: motoristas.filter((m) => m.quando === 'NAO_PODE'),
      },
    };
  });
  protected readonly veiculosEntreAbertos = signal(false);
  protected readonly motoristasEntreAbertos = signal(false);
  /** Só a viagem programada troca motorista ou veículo (RN-1). */
  protected readonly trocaNaSelecionada = computed(
    () => this.podeTrocar() && this.selecionada()?.bloco.status === 'programada',
  );
  /** Os conflitos da viagem selecionada, para o painel. */
  protected readonly conflitosDaSelecionada = computed(() => {
    const s = this.selecionada();
    const e = this.escala();
    return s && e ? e.conflitos.filter((c) => s.bloco.conflitos.includes(c.id)) : [];
  });

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  /** Com {@code silencioso}, atualiza sem o esqueleto (depois de trocar ou quando a API recusa). */
  protected carregar(silencioso = false): void {
    if (!silencioso) {
      this.estado.set('carregando');
    }
    this.servico.hoje().subscribe({
      next: (escala) => {
        this.escala.set(escala);
        this.estado.set('pronto');
        this.reselecionar();
      },
      error: () => {
        if (!silencioso) {
          this.estado.set('erro');
        }
      },
    });
  }

  /** Depois de recarregar, a viagem selecionada mostra o que está gravado agora. */
  private reselecionar(): void {
    const id = this.selecionada()?.bloco.id;
    this.selecionada.set(id ? this.viagem(id) : null);
  }

  private viagem(id: string): ViagemDaTroca | null {
    for (const g of this.escala()?.grupos ?? []) {
      for (const linha of g.linhas) {
        const bloco = linha.viagens.find((v) => v.id === id);
        if (bloco) {
          return { bloco, linha };
        }
      }
    }
    return null;
  }

  /** "Trocar motorista" e "Trocar veículo" da viagem selecionada (RN-5). */
  protected trocar(campo: CampoDaTroca): void {
    const s = this.selecionada();
    if (s) {
      void this.abrirModal({
        modo: 'lista',
        campo,
        viagem: s,
        recarregar: () => this.carregar(true),
      });
    }
  }

  /** "Aplicar sugestão" (RN-6), direto na confirmação. */
  protected aplicarSugestao(c: ConflitoDaEscala): void {
    const s = c.sugestao;
    if (!s?.botao) {
      return;
    }
    const viagens = s.viagens.map((id) => this.viagem(id)).filter((v): v is ViagemDaTroca => !!v);
    void this.abrirModal({
      modo: 'confirmar',
      troca: {
        viagens,
        veiculo: s.veiculo,
        motorista: s.motorista,
        conflito: c.tipo,
        naoAtende: null,
      },
      recarregar: () => this.carregar(true),
    });
  }

  /** "Afastar após a chegada" (RN-8). */
  protected afastar(c: ConflitoDaEscala): void {
    if (c.afastar) {
      void this.abrirModal({
        modo: 'afastar',
        afastar: c.afastar,
        recarregar: () => this.carregar(true),
      });
    }
  }

  private async abrirModal(dados: DadosDaTroca): Promise<void> {
    const ref = this.dialogo.open<ResultadoDaTroca, DadosDaTroca>(ModalDaTroca, {
      data: dados,
      ariaLabelledBy: 'mv-titulo-troca',
      backdropClass: 'mv-veu-modal-claro',
    });
    const resultado = await firstValueFrom(ref.closed);
    if (resultado) {
      this.avisos.mostrar({ texto: resultado.aviso });
      this.carregar(true);
    }
  }

  protected selecionar(bloco: BlocoDaEscala, linha: FileiraDaEscala): void {
    this.selecionada.set({ bloco, linha });
  }

  /** No celular, tocar de novo na viagem aberta fecha os detalhes. */
  protected alternar(bloco: BlocoDaEscala, linha: FileiraDaEscala): void {
    if (this.selecionada()?.bloco.id === bloco.id) {
      this.fechar();
    } else {
      this.selecionar(bloco, linha);
    }
  }

  /**
   * O número da viagem num cartão de "Alertas de hoje": seleciona o bloco, rola o quadro até ele e
   * põe o foco nele. No celular, faz o mesmo na lista por horário.
   */
  protected mostrarNoQuadro(id: string): void {
    for (const g of this.escala()?.grupos ?? []) {
      for (const linha of g.linhas) {
        const bloco = linha.viagens.find((v) => v.id === id);
        if (bloco) {
          this.selecionar(bloco, linha);
          const botao = this.elemento.nativeElement.querySelector<HTMLElement>(
            `.bloco[data-id="${id}"], .viagem-celular[data-id="${id}"]`,
          );
          botao?.scrollIntoView?.({
            behavior: 'smooth',
            block: this.celular() ? 'start' : 'nearest',
            inline: 'center',
          });
          botao?.focus({ preventScroll: true });
          return;
        }
      }
    }
  }

  protected fechar(): void {
    this.selecionada.set(null);
  }

  /** "Viagem 012, linha 103, 06:05 às 06:50, em andamento, com conflito bloqueante, 1003, Rogério Campos". */
  protected descricao(b: BlocoDaEscala, linha: FileiraDaEscala): string {
    const partes = [
      `Viagem ${b.numero}`,
      b.tipo === 'extra' ? 'extra' : null,
      `linha ${linha.codigo}`,
      b.chegada ? `${b.saida} às ${b.chegada}` : b.saida,
      seloDoBloco(b).texto,
      b.atrasoMin > 0 ? `atraso de ${b.atrasoMin} min` : null,
      b.veiculo,
      b.motorista,
      b.alterada ? 'alterado, não enviado' : null,
    ];
    return partes.filter((p): p is string => !!p).join(', ');
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
