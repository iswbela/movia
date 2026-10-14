import { Dialog } from '@angular/cdk/dialog';
import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { AvisosService } from '../compartilhado/avisos';
import { ehCelular } from '../compartilhado/celular';
import { SessaoService } from '../nucleo/sessao';
import {
  AcaoPendente,
  BlocoDaEscala,
  CampoDaTroca,
  ConflitoDaEscala,
  EnvioMarcado,
  EscalaDoDia,
  EscalaService,
  FileiraDaEscala,
  LARGURA_DA_FAIXA,
  MARCOS,
  balaoDoBloco,
  geometria,
  linhaDoAusente,
  linhaDoMotorista,
  linhaDoVeiculo,
  plural,
  podeTrocarEscala,
  podeVerEscala,
  posicao,
  rotuloDoBloco,
  seloDoBloco,
  textoDoDia,
  textoDoStatus,
  trechosDoAlerta,
  viagensPorHorario,
} from './escala-api';
import { NADA_A_ENVIAR, avisoDoEnvio, rotuloDoEnvio, situacaoDoEnvio } from './envio';
import { DadosDaTroca, ModalDaTroca, ResultadoDaTroca } from './modal-da-troca';
import { DadosDoEnvio, ModalDoEnvio } from './modal-do-envio';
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
 * alterações aos motoristas (015c): "Enviar alterações (N)" com a prévia da mensagem, a situação do envio
 * à direita dos chips e "✓ Resolvido — … Desfazer" no topo de "Alertas de hoje"; o administrativo vê a
 * situação e os cartões, sem enviar nem desfazer (RN-9).
 * No celular (A2), os conflitos vêm no topo e as viagens, agrupadas por horário, no lugar do quadro.
 * A apresentação segue o design atual (036): cabeçalho, chips, quadro, legenda, viagem selecionada,
 * cartões de alerta, "Livres agora" e diálogos com as medidas, os textos e as cores do `Escala.dc.html`.
 */
@Component({
  selector: 'mv-escala',
  imports: [SemPermissao, RouterLink, NgTemplateOutlet],
  templateUrl: './escala.html',
  styleUrls: [
    './escala.scss',
    './escala-cabecalho.scss',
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
  protected readonly textoDoStatus = textoDoStatus;
  protected readonly trechosDoAlerta = trechosDoAlerta;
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
      // "N alertas", sempre laranja, também com 0 (036, RN-4).
      alertas: plural(r.bloqueantes, 'alerta', 'alertas'),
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
  /**
   * "3 alterações ainda não enviadas aos motoristas" ou "3 alterações enviadas hoje · tudo enviado"
   * (015c, RN-2; 036, RN-4); nulo sem nenhuma alteração hoje.
   */
  protected readonly situacaoDoEnvio = computed(() => {
    const e = this.escala();
    return e ? situacaoDoEnvio(e.naoEnviadas, e.enviadasHoje ?? 0) : null;
  });
  /** "Enviar alterações (3)" (015c, RN-1). */
  protected readonly rotuloDoEnvio = computed(() => rotuloDoEnvio(this.escala()?.naoEnviadas ?? 0));
  protected readonly temAEnviar = computed(() => (this.escala()?.naoEnviadas ?? 0) > 0);
  protected readonly nadaAEnviar = NADA_A_ENVIAR;
  /** O "Desfazer" em andamento, para não pedir duas vezes. */
  protected readonly desfazendo = signal<string | null>(null);
  /**
   * "Livres agora" numa lista só, na ordem do design (036, RN-13): veículos e motoristas livres o dia
   * todo; os entre viagens, recolhidos atrás de "Ver os N entre viagens" (um link para os veículos e
   * outro para os motoristas); e, esmaecidos, os veículos e os motoristas que não podem. "Fora hoje" vem
   * à parte, no mesmo formato.
   */
  protected readonly livresAgora = computed(() => {
    const l = this.escala()?.livres;
    const veiculos = l?.veiculos ?? [];
    const motoristas = l?.motoristas ?? [];
    const de = <T extends { quando: string }>(lista: T[], quando: string) =>
      lista.filter((x) => x.quando === quando);
    return {
      veiculos: de(veiculos, 'DIA_TODO').map(linhaDoVeiculo),
      veiculosEntre: de(veiculos, 'ENTRE_VIAGENS').map(linhaDoVeiculo),
      motoristas: de(motoristas, 'DIA_TODO').map(linhaDoMotorista),
      motoristasEntre: de(motoristas, 'ENTRE_VIAGENS').map(linhaDoMotorista),
      naoPodem: [
        ...de(veiculos, 'NAO_PODE').map(linhaDoVeiculo),
        ...de(motoristas, 'NAO_PODE').map(linhaDoMotorista),
      ],
      fora: (l?.foraHoje ?? []).map(linhaDoAusente),
      vazio: veiculos.length === 0 && motoristas.length === 0,
    };
  });
  protected readonly veiculosEntreAbertos = signal(false);
  protected readonly motoristasEntreAbertos = signal(false);
  /** Só a viagem programada troca motorista ou veículo (RN-1). */
  protected readonly trocaNaSelecionada = computed(
    () => this.podeTrocar() && this.selecionada()?.bloco.status === 'programada',
  );
  /** O fim da legenda: quem não troca só vê os detalhes (036, RN-9) [HIPÓTESE no texto]. */
  protected readonly dicaDaLegenda = computed(
    () =>
      'E = viagem extra · role para o lado para ver a noite · clique numa viagem para ver detalhes' +
      (this.podeTrocar() ? ' e trocar' : ''),
  );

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

  /** "Enviar alterações" (015c, RN-5): a prévia num diálogo; só "Marcar como enviadas" marca. */
  protected async enviar(): Promise<void> {
    if (!this.podeTrocar() || !this.temAEnviar()) {
      return;
    }
    const ref = this.dialogo.open<EnvioMarcado, DadosDoEnvio>(ModalDoEnvio, {
      data: { recarregar: () => this.carregar(true) },
      ariaLabelledBy: 'mv-titulo-envio',
      backdropClass: 'mv-veu-modal-claro',
    });
    const enviado = await firstValueFrom(ref.closed);
    if (enviado) {
      // Fluxo 1: o aviso leva de volta ao Início.
      this.avisos.mostrar({
        texto: avisoDoEnvio(enviado),
        acao: { rotulo: 'Voltar ao início →', rota: ['/inicio'] },
      });
      this.carregar(true);
    }
  }

  /** "Desfazer" uma ação ainda não enviada (015c, RN-7). */
  protected desfazer(acao: AcaoPendente): void {
    if (this.desfazendo()) {
      return;
    }
    this.desfazendo.set(acao.id);
    this.servico.desfazer(acao.id).subscribe({
      next: () => {
        this.desfazendo.set(null);
        this.avisos.mostrar({ texto: `Desfeito: ${acao.texto}.` });
        this.carregar(true);
      },
      error: (e: HttpErrorResponse) => {
        this.desfazendo.set(null);
        const titulo = (e.error as { title?: string } | null)?.title;
        this.avisos.mostrar({
          texto:
            [403, 404, 409, 422].includes(e.status) && titulo
              ? titulo
              : 'Não foi possível desfazer. Nada foi alterado. Verifique sua conexão e tente de novo.',
        });
        this.carregar(true);
      },
    });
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

  /** O balão do bloco, em linhas (036, RN-8). */
  protected balao(b: BlocoDaEscala, linha: FileiraDaEscala): string {
    return balaoDoBloco(b, linha, this.escala()?.conflitos ?? []);
  }

  /**
   * O cartão laranja, com a sugestão na caixa branca e o botão, é para quem troca quando a sugestão tem
   * botão; os outros ficam cinza, com a sugestão no rodapé (036, RN-12).
   */
  protected comAcao(c: ConflitoDaEscala): boolean {
    return this.podeTrocar() && !!c.sugestao?.botao;
  }

  /** "Viagem 012, linha 103, 06:05 às 06:50, em andamento, com conflito bloqueante, 1003, Rogério Campos". */
  protected descricao(b: BlocoDaEscala, linha: FileiraDaEscala): string {
    const partes = [
      `Viagem ${b.numero}`,
      b.tipo === 'extra' ? 'extra' : null,
      `linha ${linha.codigo}`,
      b.chegada ? `${b.saida} às ${b.chegada}` : b.saida,
      seloDoBloco({ status: b.status, conflitos: b.conflitos }).texto,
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
