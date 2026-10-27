import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { normalizar } from '../compartilhado/texto';
import { AbasDeClientes } from '../contratos/abas-de-clientes';
import { podeVerContratos } from '../contratos/contrato';
import { AvisosService } from '../compartilhado/avisos';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDaLinha } from './acoes-da-linha';
import {
  LinhasService,
  ResumoDaLinha,
  SituacaoDaLinha,
  podeEditarLinhas,
  textoDaDuracao,
  textoDoKm,
} from './linha';

const ROTULOS: Record<SituacaoDaLinha, string> = {
  ativa: 'Ativa',
  sem_horarios: 'Sem horários',
  desativada: 'Desativada',
};

/**
 * Clientes e linhas › Linhas (demanda 014b), no padrão da lista de ônibus. Busca por código, nome ou
 * cliente. Os mesmos perfis de Clientes e contratos. Com a 014d: "Nova linha" para quem edita (RN-1 e
 * RN-19), a coluna Situação e as desativadas só com "Mostrar desativadas" (RN-15 e RN-17).
 */
@Component({
  selector: 'mv-lista-de-linhas',
  imports: [SemPermissao, AbasDeClientes],
  templateUrl: './lista-de-linhas.html',
  styleUrls: ['../frota/lista-de-onibus.scss', '../contratos/contratos.scss'],
})
export class ListaDeLinhas implements OnInit {
  private readonly servico = inject(LinhasService);
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);
  private readonly acoes = inject(AcoesDaLinha);
  private readonly avisos = inject(AvisosService);

  protected readonly podeCriar = computed(() =>
    podeEditarLinhas(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly mostrarDesativadas = signal(false);
  protected readonly permitido = computed(() =>
    podeVerContratos(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly linhas = signal<ResumoDaLinha[]>([]);
  protected readonly busca = signal('');
  protected readonly textoDoKm = textoDoKm;
  protected readonly textoDaDuracao = textoDaDuracao;

  /** As que entram na tela: as desativadas só com "Mostrar desativadas" (RN-15). */
  private readonly visiveis = computed(() =>
    this.mostrarDesativadas() ? this.linhas() : this.linhas().filter((l) => l.ativa !== false),
  );

  protected readonly filtradas = computed(() => {
    const termo = normalizar(this.busca());
    if (!termo) {
      return this.visiveis();
    }
    return this.visiveis().filter((l) =>
      [l.codigo, l.nome, l.cliente, l.contrato].some((v) => normalizar(v).includes(termo)),
    );
  });

  protected readonly rotuloDoTotal = computed(() => {
    const n = this.filtradas().length;
    const total = `${n} ${n === 1 ? 'linha' : 'linhas'}`;
    return this.busca().trim() ? `${total} de ${this.visiveis().length}` : total;
  });

  protected situacao(l: ResumoDaLinha): SituacaoDaLinha {
    return l.situacao ?? 'ativa';
  }

  protected rotuloDaSituacao(l: ResumoDaLinha): string {
    return ROTULOS[this.situacao(l)];
  }

  /** "Nova linha" (RN-1): ao salvar, abre a ficha da linha criada. */
  protected async nova(): Promise<void> {
    const g = await this.acoes.nova();
    if (g) {
      this.avisos.mostrar({ texto: 'A linha foi cadastrada.' });
      void this.router.navigate(['/linhas', g.id]);
    }
  }

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.listar().subscribe({
      next: (lista) => {
        this.linhas.set(lista);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
  }

  protected abrir(linha: ResumoDaLinha): void {
    void this.router.navigate(['/linhas', linha.id]);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
