import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';

import { Relogio } from '../compartilhado/relogio';
import { AbaDocumentos } from '../documentos/aba-documentos';
import { AbaManutencao } from '../manutencao/aba-manutencao';
import { textoDaOficina } from '../manutencao/manutencao';
import { AbaDeDocumentos, DocumentosService, donoOnibus, pendentes, quadroDoOnibus } from '../documentos/documento';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDoOnibus } from './acoes-do-onibus';
import {
  EntradaDoHistorico,
  Onibus,
  OnibusService,
  ROTULO_DO_TIPO,
  data,
  dataEHora,
  idade,
  linhasDaEntrada,
  ROTULO_DO_TIPO_NA_FRASE,
  textoDaIdade,
  textoDoKm,
  textoDoProblema,
} from './onibus';
import { AvisarUmProblema } from '../pendencias/avisar-um-problema';
import { podeAvisar } from '../pendencias/pendencia';

interface Revelado {
  valor: string | null;
  carregando: boolean;
  erro: boolean;
}

const OCULTO: Revelado = { valor: null, carregando: false, erro: false };

/**
 * Ficha do ônibus (demanda 006): dados, situação, ações conforme o perfil e o "Histórico de
 * alterações". A demanda 011a traz as abas Resumo e Documentos (cada uma com endereço próprio,
 * `?aba=documentos`) e a situação "Parado (documento)". A 024 traz a aba Manutenção
 * (`?aba=manutencao`) e a situação "Na oficina". Sem fotos nesta fase.
 */
@Component({
  selector: 'mv-ficha-do-onibus',
  imports: [CdkMenuTrigger, CdkMenu, CdkMenuItem, AbaDocumentos, AbaManutencao, RouterOutlet, RouterLink],
  templateUrl: './ficha-do-onibus.html',
  styleUrl: './ficha-do-onibus.scss',
})
export class FichaDoOnibus implements OnInit {
  /** Vem da rota (withComponentInputBinding). */
  readonly id = input.required<string>();
  /** Parâmetro `aba` do endereço (RN-13 da 011a). */
  readonly aba = input<string | undefined>();

  private readonly servico = inject(OnibusService);
  private readonly documentos = inject(DocumentosService);
  private readonly acoes = inject(AcoesDoOnibus);
  private readonly router = inject(Router);
  private readonly anoAtual = inject(Relogio).anoAtual();
  private readonly sessao = inject(SessaoService);
  protected readonly podeAdministrar = this.sessao.podeAdministrar;
  private readonly avisarUmProblema = inject(AvisarUmProblema);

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

  protected readonly abaDeDocumentos = signal<AbaDeDocumentos | null>(null);
  protected readonly estadoDosDocumentos = signal<'carregando' | 'pronto' | 'erro'>('carregando');

  protected readonly donoDosDocumentos = computed(() => {
    const o = this.onibus();
    return o ? donoOnibus(o.id, o.prefixo) : null;
  });

  protected readonly abaAtual = computed(() =>
    this.aba() === 'documentos' || this.aba() === 'manutencao' ? this.aba()! : 'resumo',
  );

  /** Documentos fora de "em dia"; vermelho se algum venceu, sem selo quando é zero (RN-13). */
  protected readonly selo = computed(() => {
    const a = this.abaDeDocumentos();
    return a ? pendentes(a.linhas) : { quantidade: 0, vencido: false };
  });

  /** A situação vem da aba quando ela já carregou, para o selo e o quadro concordarem (RN-16). */
  private readonly situacaoDocumental = computed(
    () => this.abaDeDocumentos()?.situacao ?? this.onibus()?.situacaoDocumental ?? null,
  );
  protected readonly parado = computed(
    () => !!this.onibus()?.ativo && !!this.situacaoDocumental()?.indisponivel,
  );
  /**
   * "Na oficina pela OS-0241 (...)" quando a manutenção prende o ônibus (024, RN-3) e "Não roda: pneu
   * furado, …" quando um problema avisado o impede de rodar (016b, RN-13); com os dois, o quadro cita os
   * dois.
   */
  private readonly textoDaOficina = computed(() => {
    const o = this.onibus();
    if (!o?.ativo) {
      return null;
    }
    const partes = [
      o.oficina ? textoDaOficina(o.oficina) : null,
      o.problema ? textoDoProblema(o.problema) : null,
    ].filter((p): p is string => !!p);
    return partes.length ? partes.join(' ') : null;
  });
  /** O aviso que o deixa sem rodar, para "Ver o aviso" (016b, RN-13). */
  protected readonly problema = computed(() => {
    const o = this.onibus();
    return o?.ativo ? (o.problema ?? null) : null;
  });
  protected readonly podeAvisar = computed(() =>
    podeAvisar(this.sessao.sessao()?.perfil?.codigo),
  );
  /** O chip mostra "Parado (documento)" quando o ônibus também está na oficina (RN-3 da 024). */
  protected readonly naOficina = computed(() => !this.parado() && !!this.textoDaOficina());

  protected readonly dataEHora = dataEHora;
  protected readonly iconeDoQuadro = { parado: '■', aviso: '!', neutro: '●', desativado: '–' };
  protected readonly linhasDaEntrada = linhasDaEntrada;

  protected readonly resumo = computed(() => {
    const o = this.onibus();
    if (!o) {
      return null;
    }
    const anos = textoDaIdade(idade(o.ano, this.anoAtual));
    const partes = [`${o.ano} (${anos})`, `${o.lugares} lugares`];
    if (o.kmAtual != null) {
      partes.push(`${textoDoKm(o.kmAtual)} km`);
    }
    return {
      tipo: `${ROTULO_DO_TIPO[o.tipo]} · ${o.modelo}${o.carroceria ? ' / ' + o.carroceria : ''}`,
      linha: partes.join(' · '),
      quadro: o.ativo
        ? quadroDoOnibus(this.situacaoDocumental() ?? o.situacaoDocumental, this.textoDaOficina())
        : {
            tom: 'desativado' as const,
            texto: `Desativado em ${o.desativadoEm ? data(o.desativadoEm) : '—'} — ${o.motivoDesativacao ?? ''}. Saiu da escala; a ficha e o histórico continuam aqui.`,
          },
      dados: [
        { rotulo: 'Tipo', valor: ROTULO_DO_TIPO[o.tipo] },
        { rotulo: 'Modelo', valor: o.modelo },
        { rotulo: 'Carroceria', valor: o.carroceria || '—' },
        { rotulo: 'Ano', valor: `${o.ano} · ${anos}` },
        { rotulo: 'Lugares', valor: String(o.lugares) },
        { rotulo: 'Ar-condicionado', valor: o.arCondicionado ? 'Com' : 'Sem' },
        { rotulo: 'Acessibilidade', valor: o.acessibilidade ? 'Com elevador' : 'Sem elevador' },
        { rotulo: 'Km atual', valor: o.kmAtual != null ? `${textoDoKm(o.kmAtual)} km` : '—' },
      ],
    };
  });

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

  protected irPara(aba: 'resumo' | 'documentos' | 'manutencao'): void {
    void this.router.navigate(['/cadastros/onibus', this.id()], {
      queryParams: aba === 'resumo' ? {} : { aba },
    });
  }

  /** Depois de informar ou renovar: ficha, histórico e documentos de novo (RN-22). */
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
    void this.router.navigate(['/cadastros/onibus']);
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

  /** "Avisar um problema" com o ônibus já escolhido (016b, RN-6 e RN-18). */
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
