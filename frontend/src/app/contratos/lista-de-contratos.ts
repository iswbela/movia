import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { normalizar } from '../compartilhado/texto';
import { SessaoService } from '../nucleo/sessao';
import { AbasDeClientes } from './abas-de-clientes';
import {
  ContratosService,
  ROTULO_DA_SITUACAO,
  ROTULO_DO_MODELO,
  ResumoDoContrato,
  dataBr,
  podeVerContratos,
  textoDosTurnos,
} from './contrato';

/**
 * Cadastros › Clientes e linhas: os contratos de cada cliente, só para ver (demanda 014a), no padrão
 * da lista de ônibus. Busca por contrato, cliente ou cidade. Criar e editar vêm na demanda 014c.
 */
@Component({
  selector: 'mv-lista-de-contratos',
  imports: [SemPermissao, AbasDeClientes],
  templateUrl: './lista-de-contratos.html',
  // Mesmos estilos da lista de ônibus (padrão de listas, ADR-008), mais os desta tela.
  styleUrls: ['../frota/lista-de-onibus.scss', './contratos.scss'],
})
export class ListaDeContratos implements OnInit {
  private readonly servico = inject(ContratosService);
  private readonly router = inject(Router);
  private readonly sessaoService = inject(SessaoService);

  protected readonly sessao = this.sessaoService.sessao;
  protected readonly permitido = computed(() => podeVerContratos(this.sessao()?.perfil?.codigo));
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly contratos = signal<ResumoDoContrato[]>([]);
  protected readonly busca = signal('');

  protected readonly rotuloDaSituacao = ROTULO_DA_SITUACAO;
  protected readonly rotuloDoModelo = ROTULO_DO_MODELO;
  protected readonly textoDosTurnos = textoDosTurnos;
  protected readonly dataBr = dataBr;

  protected readonly filtrados = computed(() => {
    const termo = normalizar(this.busca());
    if (!termo) {
      return this.contratos();
    }
    return this.contratos().filter((c) =>
      [c.numero, c.cliente, c.cidade].some((v) => v != null && normalizar(v).includes(termo)),
    );
  });

  protected readonly rotuloDoTotal = computed(() => {
    const n = this.filtrados().length;
    const total = `${n} ${n === 1 ? 'contrato' : 'contratos'}`;
    return this.busca().trim() ? `${total} de ${this.contratos().length}` : total;
  });

  protected readonly semContratos = computed(() => this.contratos().length === 0);

  ngOnInit(): void {
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.listar().subscribe({
      next: (lista) => {
        this.contratos.set(lista);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
  }

  protected abrir(contrato: ResumoDoContrato): void {
    void this.router.navigate(['/cadastros/clientes', contrato.id]);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
