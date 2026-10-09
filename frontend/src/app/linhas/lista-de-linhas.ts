import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { normalizar } from '../compartilhado/texto';
import { AbasDeClientes } from '../contratos/abas-de-clientes';
import { podeVerContratos } from '../contratos/contrato';
import { SessaoService } from '../nucleo/sessao';
import { LinhasService, ResumoDaLinha, textoDaDuracao, textoDoKm } from './linha';

/**
 * Cadastros › Clientes e linhas › Linhas, só para ver (demanda 014b), no padrão da lista de ônibus.
 * Busca por código, nome ou cliente. Os mesmos perfis de Clientes e contratos.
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

  protected readonly permitido = computed(() =>
    podeVerContratos(this.sessaoService.sessao()?.perfil?.codigo),
  );
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly linhas = signal<ResumoDaLinha[]>([]);
  protected readonly busca = signal('');
  protected readonly textoDoKm = textoDoKm;
  protected readonly textoDaDuracao = textoDaDuracao;

  protected readonly filtradas = computed(() => {
    const termo = normalizar(this.busca());
    if (!termo) {
      return this.linhas();
    }
    return this.linhas().filter((l) =>
      [l.codigo, l.nome, l.cliente, l.contrato].some((v) => normalizar(v).includes(termo)),
    );
  });

  protected readonly rotuloDoTotal = computed(() => {
    const n = this.filtradas().length;
    const total = `${n} ${n === 1 ? 'linha' : 'linhas'}`;
    return this.busca().trim() ? `${total} de ${this.linhas().length}` : total;
  });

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
    void this.router.navigate(['/cadastros/linhas', linha.id]);
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}
