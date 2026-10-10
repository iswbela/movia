import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { ehCelular } from '../compartilhado/celular';
import { SessaoService } from '../nucleo/sessao';
import {
  BlocoDaEscala,
  EscalaDoDia,
  EscalaService,
  FileiraDaEscala,
  LARGURA_DA_FAIXA,
  MARCOS,
  descricaoDoVeiculo,
  geometria,
  plural,
  podeVerEscala,
  posicao,
  rotuloDoBloco,
  seloDoBloco,
  textoDoDia,
  textoDoStatus,
  viagensPorHorario,
} from './escala-api';

/** A viagem clicada no quadro, com a linha dela. */
interface Selecionada {
  bloco: BlocoDaEscala;
  linha: FileiraDaEscala;
}

/**
 * Escala do dia só para ver (demanda 015a, design Escala): o quadro por cliente e linha das 04h à 01h,
 * a viagem selecionada, os conflitos calculados ("Alertas de hoje") e quem está livre. Nada é
 * alterado: trocar motorista ou veículo, publicar e enviar vêm na 015b.
 * No celular (A2), os conflitos vêm no topo e as viagens, agrupadas por horário, no lugar do quadro.
 */
@Component({
  selector: 'mv-escala',
  imports: [SemPermissao, RouterLink, NgTemplateOutlet],
  templateUrl: './escala.html',
  styleUrls: ['../frota/lista-de-onibus.scss', './escala.scss', './escala-celular.scss'],
})
export class Escala implements OnInit {
  private readonly servico = inject(EscalaService);
  private readonly sessaoService = inject(SessaoService);
  private readonly router = inject(Router);
  private readonly elemento = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly permitido = computed(() =>
    podeVerEscala(this.sessaoService.sessao()?.perfil?.codigo),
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
  protected readonly contagemDosLivres = computed(() => {
    const l = this.escala()?.livres;
    return l
      ? `${plural(l.veiculos.length, 'veículo', 'veículos')} · ${plural(l.motoristas.length, 'motorista', 'motoristas')}`
      : '';
  });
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

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.hoje().subscribe({
      next: (escala) => {
        this.escala.set(escala);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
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
    ];
    return partes.filter((p): p is string => !!p).join(', ');
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
