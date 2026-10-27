import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { normalizar } from '../compartilhado/texto';
import { SessaoService } from '../nucleo/sessao';
import { AbasDeClientes } from './abas-de-clientes';
import { AcoesDosContratos } from './acoes-dos-contratos';
import {
  Cliente,
  ContratosService,
  ROTULO_DO_MODELO,
  ResumoDoContrato,
  dataBr,
  podeAlterarContratos,
  podeVerContratos,
  situacaoNaTela,
  textoDosTurnos,
} from './contrato';

/** Os valores do filtro Situação, como vão no endereço (`?situacao=`, 014c RN-1). */
export type FiltroDaSituacao = 'vigente' | 'a_iniciar' | 'encerrado' | 'sem_contrato' | 'cliente_desativado';

const FILTROS: { valor: FiltroDaSituacao; rotulo: string }[] = [
  { valor: 'vigente', rotulo: 'Vigente' },
  { valor: 'a_iniciar', rotulo: 'A iniciar' },
  { valor: 'encerrado', rotulo: 'Encerrado' },
  { valor: 'sem_contrato', rotulo: 'Sem contrato' },
  { valor: 'cliente_desativado', rotulo: 'Cliente desativado' },
];

/** Uma linha da lista: um contrato, ou um cliente sem nenhum contrato (014c RN-1). */
export interface LinhaDaLista {
  chave: string;
  contrato: ResumoDoContrato | null;
  cliente: Cliente;
  situacao: FiltroDaSituacao;
  texto: string;
  tom: string;
}

/**
 * Clientes e linhas › Contratos: uma linha por contrato e uma por cliente sem contrato, no padrão da lista
 * de ônibus (014a e 014c). Busca por contrato, cliente ou cidade e filtro Situação no endereço. Quem pode
 * alterar (RN-20) vê "Novo cliente", "Novo contrato" e o "⋯" de cada linha.
 */
@Component({
  selector: 'mv-lista-de-contratos',
  imports: [SemPermissao, AbasDeClientes, CdkMenuTrigger, CdkMenu, CdkMenuItem],
  templateUrl: './lista-de-contratos.html',
  // Mesmos estilos da lista de ônibus (padrão de listas, ADR-008), mais os desta tela.
  styleUrls: ['../frota/lista-de-onibus.scss', './contratos.scss'],
})
export class ListaDeContratos implements OnInit {
  private readonly servico = inject(ContratosService);
  private readonly acoes = inject(AcoesDosContratos);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute, { optional: true });
  private readonly sessaoService = inject(SessaoService);

  protected readonly sessao = this.sessaoService.sessao;
  protected readonly permitido = computed(() => podeVerContratos(this.sessao()?.perfil?.codigo));
  protected readonly podeAlterar = computed(() => podeAlterarContratos(this.sessao()?.perfil?.codigo));
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly contratos = signal<ResumoDoContrato[]>([]);
  private readonly clientes = signal<Cliente[]>([]);
  protected readonly busca = signal('');
  protected readonly filtro = signal<FiltroDaSituacao | null>(null);

  protected readonly filtros = FILTROS;
  protected readonly rotuloDoModelo = ROTULO_DO_MODELO;
  protected readonly textoDosTurnos = textoDosTurnos;
  protected readonly dataBr = dataBr;

  protected readonly linhas = computed<LinhaDaLista[]>(() => {
    const porId = new Map(this.clientes().map((c) => [c.id, c]));
    const linhas: LinhaDaLista[] = this.contratos().map((c) => {
      const cliente = porId.get(c.clienteId) ?? semDados(c);
      const desativado = cliente.ativo === false;
      const tela = situacaoNaTela(c);
      return {
        chave: c.id,
        contrato: c,
        cliente,
        situacao: desativado ? 'cliente_desativado' : (c.situacao.toLowerCase() as FiltroDaSituacao),
        texto: desativado ? 'Cliente desativado' : tela.texto,
        tom: desativado ? 'cliente_desativado' : tela.tom,
      };
    });
    const comContrato = new Set(this.contratos().map((c) => c.clienteId));
    for (const cliente of this.clientes()) {
      if (comContrato.has(cliente.id)) {
        continue;
      }
      const desativado = cliente.ativo === false;
      linhas.push({
        chave: `cliente:${cliente.id}`,
        contrato: null,
        cliente,
        situacao: desativado ? 'cliente_desativado' : 'sem_contrato',
        texto: desativado ? 'Cliente desativado' : 'Sem contrato',
        tom: desativado ? 'cliente_desativado' : 'sem_contrato',
      });
    }
    return linhas;
  });

  protected readonly filtrados = computed(() => {
    const termo = normalizar(this.busca());
    const filtro = this.filtro();
    return this.linhas().filter(
      (l) =>
        (!filtro || l.situacao === filtro) &&
        (!termo ||
          [l.contrato?.numero, l.cliente.nome, l.cliente.cidade].some(
            (v) => v != null && normalizar(v).includes(termo),
          )),
    );
  });

  protected readonly rotuloDoTotal = computed(() => {
    const linhas = this.filtrados();
    const n = linhas.filter((l) => l.contrato).length;
    const semContrato = linhas.filter((l) => l.situacao === 'sem_contrato').length;
    let total = `${n} ${n === 1 ? 'contrato' : 'contratos'}`;
    if (this.busca().trim() || this.filtro()) {
      total += ` de ${this.contratos().length}`;
    }
    if (semContrato > 0) {
      total += ` · ${semContrato} ${semContrato === 1 ? 'cliente sem contrato' : 'clientes sem contrato'}`;
    }
    return total;
  });

  protected readonly vazia = computed(() => this.linhas().length === 0);

  ngOnInit(): void {
    const situacao = this.rota?.snapshot.queryParamMap.get('situacao');
    if (situacao && FILTROS.some((f) => f.valor === situacao)) {
      this.filtro.set(situacao as FiltroDaSituacao);
    }
    if (this.permitido()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    forkJoin({ contratos: this.servico.listar(), clientes: this.servico.clientes() }).subscribe({
      next: ({ contratos, clientes }) => {
        this.contratos.set(contratos);
        this.clientes.set(clientes);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
  }

  /** Um chip por vez; clicar de novo tira o filtro. Vai para o endereço (RN-1). */
  protected filtrar(valor: FiltroDaSituacao | null): void {
    const novo = this.filtro() === valor ? null : valor;
    this.filtro.set(novo);
    void this.router.navigate([], {
      relativeTo: this.rota ?? undefined,
      queryParams: { situacao: novo },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected abrir(linha: LinhaDaLista): void {
    if (linha.contrato) {
      void this.router.navigate(['/clientes', linha.contrato.id]);
    }
  }

  /** O cliente não tem contrato Vigente nem A iniciar (RN-6): só então "Desativar" aparece. */
  protected podeDesativar(cliente: Cliente): boolean {
    return (
      cliente.ativo !== false &&
      !this.contratos().some(
        (c) => c.clienteId === cliente.id && (c.situacao === 'VIGENTE' || c.situacao === 'A_INICIAR'),
      )
    );
  }

  protected async novoCliente(): Promise<void> {
    const r = await this.acoes.novoCliente(this.clientes(), this.contratos());
    this.depois(r.mudou);
  }

  protected async novoContrato(cliente?: Cliente): Promise<void> {
    const r = await this.acoes.novoContrato(this.clientes(), this.contratos(), cliente?.id);
    this.depois(r.mudou);
  }

  protected async editarCliente(cliente: Cliente): Promise<void> {
    this.depois(await this.acoes.editarCliente(cliente, this.clientes(), this.podeDesativar(cliente)));
  }

  protected async desativarCliente(cliente: Cliente): Promise<void> {
    this.depois(await this.acoes.desativarCliente(cliente));
  }

  protected async reativarCliente(cliente: Cliente): Promise<void> {
    this.depois(await this.acoes.reativarCliente(cliente));
  }

  private depois(mudou: boolean): void {
    if (mudou) {
      this.carregar();
    }
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}

/** Contrato cujo cliente não veio na lista (não acontece com o RLS e a chave estrangeira). */
function semDados(c: ResumoDoContrato): Cliente {
  return {
    id: c.clienteId,
    nome: c.cliente,
    cnpj: null,
    cidade: c.cidade,
    contatoNome: null,
    contatoCargo: null,
    contatoTelefone: null,
    contatoEmail: null,
    ativo: c.clienteAtivo ?? true,
  };
}
