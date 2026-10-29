import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { SemPermissao } from '../casca/sem-permissao';
import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
  Direcao,
  Selecao,
  buscar,
  contarOpcao,
  filtrar,
  ordenar,
  paginar,
  quantosFiltrosAtivos,
} from '../compartilhado/lista/lista';
import { Paginacao } from '../compartilhado/lista/paginacao';
import { data } from '../frota/onibus';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDeUsuarios } from './acoes-de-usuarios';
import {
  ADMIN_MOVIA,
  CodigoDoPerfil,
  DICA_SO_PELO_SUPORTE,
  PessoaDaEmpresa,
  ROTULO_DO_PERFIL,
  UsuariosService,
  chaveDaLinha,
  linhaDeAdminMovia,
  rotuloDosPerfis,
} from './usuarios';

const POR_PAGINA = 12;

/** O chip rápido "Admins Movia" vem ligado com `/usuarios?filtro=admins-movia` (050c, RN-9). */
export const FILTRO_ADMINS_MOVIA = 'admins-movia';

/** Cliente da linha de admin Movia (050c, RN-4). */
export const TODOS_OS_CLIENTES = 'Todos os clientes';

type Coluna = 'nome' | 'email' | 'cliente' | 'perfil' | 'situacao';

/** Um cliente do chip Cliente (050c, RN-5). */
interface ClienteDoFiltro {
  id: string;
  codigo: string;
  nome: string;
}

/**
 * Cadastros › Usuários: uma linha por acesso, com busca, filtros, ordenação e paginação nas peças da lista de
 * ônibus (demandas 008 e 050c). Só para o perfil Administrador e o admin Movia (RN-1). O Administrador vê as
 * pessoas do próprio cliente; o admin Movia vê os acessos de todos os clientes, com a coluna e o chip Cliente, e
 * as linhas de admin Movia, com o chip rápido "Admins Movia" (RN-3 a RN-5). Sem o filtro Situação, os acessos
 * desativados ficam de fora (010, RN-3).
 */
@Component({
  selector: 'mv-lista-de-usuarios',
  imports: [ChipDeFiltro, Paginacao, SemPermissao, CdkMenuTrigger, CdkMenu, CdkMenuItem],
  templateUrl: './lista-de-usuarios.html',
  // Mesmos estilos da lista de ônibus (padrão de listas, ADR-008), mais os desta tela.
  styleUrls: ['../frota/lista-de-onibus.scss', './lista-de-usuarios.scss'],
})
export class ListaDeUsuarios implements OnInit {
  private readonly servico = inject(UsuariosService);
  private readonly acoes = inject(AcoesDeUsuarios);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute);
  private readonly sessaoService = inject(SessaoService);
  protected readonly podeAdministrar = this.sessaoService.podeAdministrar;
  /** Admin Movia: coluna e chip Cliente, linhas e chip "Admins Movia" (050c, RN-3 a RN-5). */
  protected readonly adminMovia = this.sessaoService.adminDoSistema;

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly pessoas = signal<PessoaDaEmpresa[]>([]);
  /** Os clientes ativos que o admin Movia pode filtrar, mesmo sem ninguém (050c, RN-5 e RN-10). */
  private readonly clientesAtivos = signal<ClienteDoFiltro[]>([]);
  protected readonly busca = signal('');
  protected readonly filtrosAbertos = signal(false);
  protected readonly selecao = signal<Selecao>({});
  /** O chip rápido "Admins Movia" (050c, RN-5). */
  protected readonly soAdminsMovia = signal(false);
  protected readonly ordem = signal<{ coluna: Coluna; direcao: Direcao }>({
    coluna: 'nome',
    direcao: 'asc',
  });
  private readonly indiceDaPagina = signal(0);

  protected readonly rotuloDoPerfil = ROTULO_DO_PERFIL;
  protected readonly rotuloAdminMovia = ADMIN_MOVIA;
  protected readonly todosOsClientes = TODOS_OS_CLIENTES;
  protected readonly linhaDeAdminMovia = linhaDeAdminMovia;
  protected readonly chaveDaLinha = chaveDaLinha;
  /** "Tráfego · Manutenção" (050b, RN-12). */
  protected rotulosDe(p: PessoaDaEmpresa): string {
    return rotuloDosPerfis(perfisDe(p).join(','));
  }
  protected readonly dicaSoPeloSuporte = DICA_SO_PELO_SUPORTE;

  /** A coluna Cliente só para o admin Movia (050c, RN-3). */
  protected readonly colunas = computed<{ chave: Coluna; rotulo: string }[]>(() => [
    { chave: 'nome', rotulo: 'Nome' },
    { chave: 'email', rotulo: 'E-mail' },
    ...(this.adminMovia() ? [{ chave: 'cliente' as const, rotulo: 'Cliente' }] : []),
    { chave: 'perfil', rotulo: 'Perfis' },
    { chave: 'situacao', rotulo: 'Situação' },
  ]);

  /** Os clientes do chip: os ativos e os que aparecem nas linhas (inativos), por nome. */
  private readonly clientes = computed<ClienteDoFiltro[]>(() => {
    const porId = new Map<string, ClienteDoFiltro>();
    for (const c of this.clientesAtivos()) {
      porId.set(c.id, c);
    }
    for (const p of this.pessoas()) {
      if (p.cliente && !porId.has(p.cliente.id)) {
        porId.set(p.cliente.id, p.cliente);
      }
    }
    return [...porId.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  });

  protected readonly filtros = computed<DefinicaoDeFiltro<PessoaDaEmpresa>[]>(() => [
    ...(this.adminMovia()
      ? [
          {
            chave: 'cliente',
            rotulo: 'Cliente',
            opcoes: this.clientes().map((c) => ({
              valor: c.id,
              rotulo: `${c.codigo} · ${c.nome}`,
            })),
            // A linha de admin Movia é de todos os clientes, sem vínculo: não entra no filtro.
            valoresDo: (p: PessoaDaEmpresa) => (p.cliente ? [p.cliente.id] : []),
          },
        ]
      : []),
    {
      chave: 'perfil',
      rotulo: 'Perfis',
      opcoes: (Object.keys(ROTULO_DO_PERFIL) as CodigoDoPerfil[]).map((valor) => ({
        valor,
        rotulo: ROTULO_DO_PERFIL[valor],
      })),
      // A pessoa aparece em cada perfil que tem (050b, RN-12).
      valoresDo: (p) => perfisDe(p),
    },
    {
      chave: 'situacao',
      rotulo: 'Situação',
      opcoes: [
        { valor: 'ativo', rotulo: 'Ativos' },
        { valor: 'desativado', rotulo: 'Desativados' },
      ],
      valoresDo: (p) => [p.ativo ? 'ativo' : 'desativado'],
    },
  ]);

  /** Sem o filtro Situação, os desativados ficam de fora da tabela e do total (010, RN-3). */
  private readonly selecaoEfetiva = computed<Selecao>(() => {
    const s = this.selecao();
    return (s['situacao'] ?? []).length ? s : { ...s, situacao: ['ativo'] };
  });
  private readonly ativas = computed(() => this.pessoas().filter((p) => p.ativo).length);

  /** Com o chip "Admins Movia", só as linhas de admin Movia (050c, RN-5). */
  private readonly doChipRapido = computed(() =>
    this.soAdminsMovia() ? this.pessoas().filter(linhaDeAdminMovia) : this.pessoas(),
  );

  /** Nome ou e-mail por trecho, sem diferenciar maiúsculas, minúsculas e acentos (RN-6). */
  private readonly buscadas = computed(() =>
    buscar(this.doChipRapido(), this.busca(), (p) => [p.nome, p.email]),
  );
  protected readonly filtradas = computed(() =>
    filtrar(this.buscadas(), this.filtros(), this.selecaoEfetiva()),
  );
  protected readonly ninguem = computed(() => this.pessoas().length === 0);

  /**
   * O filtro Cliente traz só clientes sem ninguém, nem com acesso desativado (050c, RN-10): "Ninguém tem acesso a
   * este cliente ainda.".
   */
  protected readonly clienteSemNinguem = computed(() => {
    const marcados = this.selecao()['cliente'] ?? [];
    return (
      marcados.length > 0 &&
      !this.pessoas().some((p) => !!p.cliente && marcados.includes(p.cliente.id))
    );
  });

  protected readonly chips = computed(() =>
    this.filtros().map((f) => ({
      chave: f.chave,
      rotulo: f.rotulo,
      selecionados: this.selecao()[f.chave] ?? [],
      opcoes: f.opcoes.map((o): OpcaoComContagem => ({
        ...o,
        quantidade: contarOpcao(
          this.buscadas(),
          this.filtros(),
          this.selecaoEfetiva(),
          f.chave,
          o.valor,
        ),
      })),
    })),
  );

  protected readonly filtrosAtivos = computed(() =>
    this.filtros()
      .filter((f) => (this.selecao()[f.chave] ?? []).length > 0)
      .map((f) => ({
        chave: f.chave,
        texto: `${f.rotulo}: ${f.opcoes
          .filter((o) => this.selecao()[f.chave].includes(o.valor))
          .map((o) => o.rotulo)
          .join(', ')}`,
      })),
  );
  protected readonly quantosFiltros = computed(() => quantosFiltrosAtivos(this.selecao()));
  protected readonly temBuscaOuFiltro = computed(
    () => this.busca().trim() !== '' || this.quantosFiltros() > 0 || this.soAdminsMovia(),
  );

  /** "N acessos" ou "N acessos de T" (050c, RN-5). */
  protected readonly rotuloDoTotal = computed(() => {
    const n = this.filtradas().length;
    const texto = `${n} ${n === 1 ? 'acesso' : 'acessos'}`;
    return this.temBuscaOuFiltro() ? `${texto} de ${this.ativas()}` : texto;
  });

  /** Padrão: Nome e depois Cliente (050c, RN-5); no empate de outra coluna, o nome e o cliente. */
  protected readonly pagina = computed(() => {
    const { coluna, direcao } = this.ordem();
    const ordenadas = ordenar(
      this.filtradas(),
      (p) => valorDaColuna(p, coluna),
      direcao,
      (p) => `${p.nome}\u0000${rotuloDoCliente(p)}`,
    );
    return paginar(ordenadas, this.indiceDaPagina(), POR_PAGINA);
  });

  ngOnInit(): void {
    if (
      this.adminMovia() &&
      this.rota.snapshot.queryParamMap.get('filtro') === FILTRO_ADMINS_MOVIA
    ) {
      this.soAdminsMovia.set(true);
    }
    if (this.podeAdministrar()) {
      this.carregar();
    }
  }

  protected carregar(): void {
    this.estado.set('carregando');
    this.servico.listar().subscribe({
      next: (lista) => {
        this.pessoas.set(lista);
        this.estado.set('pronto');
      },
      error: () => this.estado.set('erro'),
    });
    if (this.adminMovia()) {
      // Só para as opções do chip Cliente; sem elas, o chip mostra os clientes das linhas.
      this.servico.empresas().subscribe({
        next: ({ empresas }) => this.clientesAtivos.set(empresas),
        error: () => this.clientesAtivos.set([]),
      });
    }
  }

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
    this.indiceDaPagina.set(0);
  }

  protected marcar(chave: string, valores: string[]): void {
    this.selecao.set({ ...this.selecao(), [chave]: valores });
    this.indiceDaPagina.set(0);
  }

  protected alternarAdminsMovia(): void {
    this.soAdminsMovia.set(!this.soAdminsMovia());
    this.indiceDaPagina.set(0);
  }

  protected limparTudo(): void {
    this.busca.set('');
    this.selecao.set({});
    this.soAdminsMovia.set(false);
    this.indiceDaPagina.set(0);
  }

  protected ordenarPor(coluna: Coluna): void {
    const atual = this.ordem();
    this.ordem.set({
      coluna,
      direcao: atual.coluna === coluna && atual.direcao === 'asc' ? 'desc' : 'asc',
    });
    this.indiceDaPagina.set(0);
  }

  protected setaDa(coluna: Coluna): string {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? '↕' : direcao === 'asc' ? '↑' : '↓';
  }

  protected ariaSortDa(coluna: Coluna): 'ascending' | 'descending' | 'none' {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? 'none' : direcao === 'asc' ? 'ascending' : 'descending';
  }

  protected irParaPagina(indice: number): void {
    this.indiceDaPagina.set(indice);
  }

  /** As ações de acesso valem num cliente ativo (050c, RN-4 e RN-8). */
  protected acessoEditavel(p: PessoaDaEmpresa): boolean {
    return (
      !linhaDeAdminMovia(p) &&
      p.cliente?.ativo !== false &&
      !this.pessoas().some((outra) => outra.id === p.id && linhaDeAdminMovia(outra))
    );
  }

  /** O "⋯" só aparece se a linha tem alguma ação (050c, RN-7). */
  protected temAcoes(p: PessoaDaEmpresa): boolean {
    if (linhaDeAdminMovia(p)) {
      return !!p.retirarAdminMovia;
    }
    return this.acessoEditavel(p) || !!p.tornarAdminMovia;
  }

  protected async novo(): Promise<void> {
    if (await this.acoes.novo()) {
      this.recarregar();
    }
  }

  /** "Gerar nova senha provisória" (009): ao gerar, a linha ganha o selo (RN-10). */
  protected async gerarSenha(pessoa: PessoaDaEmpresa): Promise<void> {
    if (pessoa.gerarSenha !== 'liberado') {
      return;
    }
    if (await this.acoes.gerarSenha(pessoa)) {
      this.recarregar();
    }
  }

  /** Clicar na linha de um acesso ativo abre "Editar" (010, RN-4), no cliente da linha (050c, RN-8). */
  protected abrir(pessoa: PessoaDaEmpresa): void {
    if (pessoa.ativo && this.acessoEditavel(pessoa)) {
      void this.editar(pessoa);
    }
  }

  protected async editar(pessoa: PessoaDaEmpresa): Promise<void> {
    if (await this.acoes.editar(pessoa)) {
      this.recarregar();
    }
  }

  protected async desativar(pessoa: PessoaDaEmpresa): Promise<void> {
    if (await this.acoes.desativar(pessoa)) {
      this.recarregar();
    }
  }

  protected async reativar(pessoa: PessoaDaEmpresa): Promise<void> {
    if (await this.acoes.reativar(pessoa)) {
      this.recarregar();
    }
  }

  protected async tornarAdminMovia(pessoa: PessoaDaEmpresa): Promise<void> {
    if (await this.acoes.tornarAdminMovia(pessoa)) {
      this.recarregar();
    }
  }

  protected async retirarAdminMovia(pessoa: PessoaDaEmpresa): Promise<void> {
    if (await this.acoes.retirarAdminMovia(pessoa)) {
      this.recarregar();
    }
  }

  /** "desde 08/10/2026" (010, RN-2). */
  protected desde(pessoa: PessoaDaEmpresa): string | null {
    return pessoa.desativadoEm ? `desde ${data(pessoa.desativadoEm)}` : null;
  }

  /** Depois do cadastro: atualiza a lista sem voltar ao esqueleto (RN-17). */
  private recarregar(): void {
    this.servico.listar().subscribe({
      next: (lista) => this.pessoas.set(lista),
      error: () => this.estado.set('erro'),
    });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}

function rotuloDoCliente(p: PessoaDaEmpresa): string {
  return linhaDeAdminMovia(p) ? TODOS_OS_CLIENTES : (p.cliente?.nome ?? '');
}

function valorDaColuna(p: PessoaDaEmpresa, coluna: Coluna): string {
  switch (coluna) {
    case 'nome':
      return p.nome;
    case 'email':
      return p.email;
    case 'cliente':
      return rotuloDoCliente(p);
    case 'perfil':
      // Ordena pelo primeiro rótulo (050b, RN-12); a linha de admin Movia, pelo rótulo dela.
      if (linhaDeAdminMovia(p)) {
        return ADMIN_MOVIA;
      }
      return ROTULO_DO_PERFIL[perfisDe(p)[0] as CodigoDoPerfil] ?? perfisDe(p)[0];
    case 'situacao':
      // Ativo antes de Desativado (010, RN-2).
      return p.ativo ? '0' : '1';
  }
}

/** Os perfis da pessoa no cliente da linha (050b); as respostas de antes só traziam um. */
function perfisDe(p: PessoaDaEmpresa): string[] {
  if (linhaDeAdminMovia(p)) {
    return [];
  }
  return p.perfis?.length ? p.perfis : p.perfil ? [p.perfil] : [];
}
