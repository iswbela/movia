import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';

import { SessaoService } from '../nucleo/sessao';
import { IconeDoAviso } from './icone-do-aviso';
import { Alvo, CodigoDaCategoria, noComeco } from './pendencia';
import { Escolhas, Solucao, ViagemAfetada } from './solucao';
import {
  fraseDaTarefa,
  mensagensAoCliente,
  mensagensAosMotoristas,
  paraOCliente,
  paraOsMotoristas,
  previaDosMotoristas,
  substitutoEmUso,
  textoDaProximaViagem,
  textoDoConsertoRapido,
  textoDoTrocar,
} from './textos-do-aviso';

/** Quem troca a escala (016c RN-17): só para eles as linhas "Trocar" e "Avisar" aparecem, mesmo apagadas. */
const TROCAM = ['administrador', 'diretor', 'trafego'];

/**
 * A "Solução sugerida" como no design (041, RN-5 a RN-8): o aviso laranja, os cartões "Viagens afetadas hoje"
 * e do substituto, e "O que fazer" com as caixas de marcar, as prévias e a linha "Abrir pendência", que recebe
 * por projeção o "Para" e o prazo. As regras e os dados são os da 016c. Quem chama guarda o que está marcado e
 * o apto escolhido: o componente só mostra e avisa a mudança.
 */
@Component({
  selector: 'mv-solucao-sugerida',
  imports: [RouterLink, IconeDoAviso],
  templateUrl: './solucao-sugerida.html',
  styleUrl: './solucao-sugerida.scss',
})
export class SolucaoSugerida {
  private readonly perfil = inject(SessaoService).sessao()?.perfil?.codigo ?? '';

  readonly estado = input.required<'carregando' | 'pronto' | 'erro'>();
  readonly solucao = input<Solucao | null>(null);
  readonly escolhas = input.required<Escolhas>();
  /** O apto do "Ou usar" (0 é a sugestão). */
  readonly apto = input(0);
  readonly categoria = input.required<CodigoDaCategoria>();
  readonly alvo = input.required<Alvo>();
  readonly impedeRodar = input(true);
  /** "A escala mudou. A solução foi atualizada.", no lugar do aviso laranja (CA-11). */
  readonly avisoNoTopo = input<string | null>(null);
  readonly mudou = output<Escolhas>();
  readonly mudouOApto = output<number>();
  readonly tentarDeNovo = output<void>();

  protected readonly trocam = TROCAM.includes(this.perfil);
  protected readonly noComeco = noComeco;

  /** Conserto rápido com "Trocar" desmarcada: o cartão mostra o ✓ verde no lugar da lista (RN-6). */
  protected readonly recolhida = computed(
    () => !!this.solucao()?.consertoRapido && !this.escolhas().trocar,
  );
  protected readonly consertoRapido = computed(() => {
    const s = this.solucao();
    return s ? textoDoConsertoRapido(this.categoria(), s.prazoSugerido) : '';
  });
  protected readonly proximaViagem = computed(() => {
    const v = this.solucao()?.afetadas[0];
    return v ? textoDaProximaViagem(this.alvo(), v) : '';
  });
  protected readonly notas = computed(() => {
    const s = this.solucao();
    return s ? [...s.emAndamento, ...(s.alertas ?? [])] : [];
  });

  /** O substituto único (com o "Ou usar") ou nulo com um por viagem. */
  protected readonly substituto = computed(() => {
    const s = this.solucao();
    return s ? substitutoEmUso(s, this.apto()) : null;
  });
  protected readonly umPorViagem = computed(() => {
    const s = this.solucao();
    return !!s && !this.substituto() && !s.semSubstituto && s.afetadas.some((v) => v.substituto);
  });
  protected readonly mostrarSubstituto = computed(
    () =>
      this.estado() === 'pronto' &&
      !this.recolhida() &&
      (this.solucao()?.afetadas.length ?? 0) > 0 &&
      (!!this.substituto() || this.umPorViagem()),
  );
  protected readonly tituloDoSubstituto = computed(() => {
    if (this.apto() > 0) {
      return 'Substituto escolhido';
    }
    return this.solucao()?.campo === 'motorista'
      ? 'Motorista substituto sugerido'
      : 'Veículo substituto sugerido';
  });
  protected readonly motivo = computed(
    () => this.substituto()?.motivo ?? this.solucao()?.motivo ?? '',
  );
  /** "Ou usar Ônibus 1010" ou, no último, "Voltar para Ônibus 1007 (sugestão)" (RN-6). */
  protected readonly ouUsar = computed(() => {
    const aptos = this.solucao()?.aptos ?? [];
    if (aptos.length < 2 || !this.substituto()) {
      return null;
    }
    const proximo = (this.apto() + 1) % aptos.length;
    const nome = noComeco(aptos[proximo].substituto.nome);
    return {
      indice: proximo,
      rotulo: proximo === 0 ? `Voltar para ${nome} (sugestão)` : `Ou usar ${nome}`,
    };
  });

  protected readonly textoDoTrocar = computed(() => {
    const s = this.solucao();
    return s ? textoDoTrocar(s, this.apto()) : '';
  });
  protected readonly aosMotoristas = computed(() => {
    const s = this.solucao();
    return s ? mensagensAosMotoristas(s, this.apto()) : [];
  });
  protected readonly aoCliente = computed(() => {
    const s = this.solucao();
    return s ? mensagensAoCliente(s, this.apto()) : [];
  });
  protected readonly paraOsMotoristas = computed(() => paraOsMotoristas(this.aosMotoristas()));
  protected readonly paraOCliente = computed(() => paraOCliente(this.aoCliente()));
  protected readonly previaDosMotoristas = computed(() =>
    previaDosMotoristas(this.aosMotoristas()),
  );
  protected readonly tarefa = computed(() =>
    fraseDaTarefa(this.categoria(), this.alvo(), this.impedeRodar()),
  );

  /** As linhas "Trocar" e "Avisar": para quem troca, apagadas quando não se aplicam (RN-7). */
  protected readonly podeTrocar = computed(() => {
    const t = this.solucao()?.trocar;
    return !!t && t.mostrar && t.disponivel;
  });
  protected readonly podeAvisarMotoristas = computed(() => {
    const o = this.solucao()?.avisarMotoristas;
    return !!o && o.mostrar && o.disponivel && this.escolhas().trocar;
  });
  protected readonly podeAvisarCliente = computed(() => {
    const o = this.solucao()?.avisarCliente;
    return !!o && o.mostrar && o.disponivel && this.escolhas().trocar;
  });

  /** "Bruno Carvalho · Ônibus 1009 · Contagem (Cidade Industrial) → Ferrovale". */
  protected quem(v: ViagemAfetada): string {
    const veiculo = v.nomeDoVeiculo ? noComeco(v.nomeDoVeiculo) : v.veiculo;
    return [v.motorista, veiculo, v.nomeDaLinha].filter((p) => !!p).join(' · ');
  }

  /** "Trocar" desmarcado leva junto os avisos, que dependem da troca (016c). */
  protected marcar(opcao: keyof Escolhas, evento: Event): void {
    const marcada = (evento.target as HTMLInputElement).checked;
    const nova = { ...this.escolhas(), [opcao]: marcada };
    if (opcao === 'trocar' && !marcada) {
      nova.avisarMotoristas = false;
      nova.avisarCliente = false;
    }
    this.mudou.emit(nova);
  }
}
