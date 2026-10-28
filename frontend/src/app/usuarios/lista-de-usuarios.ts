import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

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
  CodigoDoPerfil,
  DICA_SO_PELO_SUPORTE,
  PessoaDaEmpresa,
  ROTULO_DO_PERFIL,
  UsuariosService,
  rotuloDosPerfis,
} from './usuarios';

const POR_PAGINA = 12;

type Coluna = 'nome' | 'email' | 'perfil' | 'situacao';

/**
 * Cadastros › Usuários: quem acessa a empresa da sessão, com busca, filtros de perfil e situação,
 * ordenação e paginação nas peças da lista de ônibus (demanda 008). Só para o perfil administrador
 * (RN-1). Sem o filtro Situação, os acessos desativados ficam de fora (010, RN-3).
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
  private readonly sessaoService = inject(SessaoService);
  protected readonly podeAdministrar = this.sessaoService.podeAdministrar;

  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly pessoas = signal<PessoaDaEmpresa[]>([]);
  protected readonly busca = signal('');
  protected readonly filtrosAbertos = signal(false);
  protected readonly selecao = signal<Selecao>({});
  protected readonly ordem = signal<{ coluna: Coluna; direcao: Direcao }>({
    coluna: 'nome',
    direcao: 'asc',
  });
  private readonly indiceDaPagina = signal(0);

  protected readonly rotuloDoPerfil = ROTULO_DO_PERFIL;
  /** "Tráfego · Manutenção" (050b, RN-12). */
  protected rotulosDe(p: PessoaDaEmpresa): string {
    return rotuloDosPerfis(perfisDe(p).join(','));
  }
  protected readonly dicaSoPeloSuporte = DICA_SO_PELO_SUPORTE;
  protected readonly colunas: { chave: Coluna; rotulo: string }[] = [
    { chave: 'nome', rotulo: 'Nome' },
    { chave: 'email', rotulo: 'E-mail' },
    { chave: 'perfil', rotulo: 'Perfis' },
    { chave: 'situacao', rotulo: 'Situação' },
  ];

  protected readonly filtros: DefinicaoDeFiltro<PessoaDaEmpresa>[] = [
    {
      chave: 'perfil',
      rotulo: 'Perfil',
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
  ];

  /** Sem o filtro Situação, os desativados ficam de fora da tabela e do total (010, RN-3). */
  private readonly selecaoEfetiva = computed<Selecao>(() => {
    const s = this.selecao();
    return (s['situacao'] ?? []).length ? s : { ...s, situacao: ['ativo'] };
  });
  private readonly ativas = computed(() => this.pessoas().filter((p) => p.ativo).length);

  /** Nome ou e-mail por trecho, sem diferenciar maiúsculas, minúsculas e acentos (RN-6). */
  private readonly buscadas = computed(() =>
    buscar(this.pessoas(), this.busca(), (p) => [p.nome, p.email]),
  );
  protected readonly filtradas = computed(() =>
    filtrar(this.buscadas(), this.filtros, this.selecaoEfetiva()),
  );
  protected readonly ninguem = computed(() => this.pessoas().length === 0);

  protected readonly chips = computed(() =>
    this.filtros.map((f) => ({
      chave: f.chave,
      rotulo: f.rotulo,
      selecionados: this.selecao()[f.chave] ?? [],
      opcoes: f.opcoes.map((o): OpcaoComContagem => ({
        ...o,
        quantidade: contarOpcao(
          this.buscadas(),
          this.filtros,
          this.selecaoEfetiva(),
          f.chave,
          o.valor,
        ),
      })),
    })),
  );

  protected readonly filtrosAtivos = computed(() =>
    this.filtros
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
    () => this.busca().trim() !== '' || this.quantosFiltros() > 0,
  );

  protected readonly rotuloDoTotal = computed(() => {
    const n = this.filtradas().length;
    const texto = `${n} ${n === 1 ? 'usuário' : 'usuários'}`;
    return this.temBuscaOuFiltro() ? `${texto} de ${this.ativas()}` : texto;
  });

  /** Perfil ordena pelo rótulo; no empate, vale o nome crescente (RN-6). */
  protected readonly pagina = computed(() => {
    const { coluna, direcao } = this.ordem();
    const ordenadas = ordenar(
      this.filtradas(),
      (p) => valorDaColuna(p, coluna),
      direcao,
      (p) => p.nome,
    );
    return paginar(ordenadas, this.indiceDaPagina(), POR_PAGINA);
  });

  ngOnInit(): void {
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
  }

  protected buscar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
    this.indiceDaPagina.set(0);
  }

  protected marcar(chave: string, valores: string[]): void {
    this.selecao.set({ ...this.selecao(), [chave]: valores });
    this.indiceDaPagina.set(0);
  }

  protected limparTudo(): void {
    this.busca.set('');
    this.selecao.set({});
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

  /** Clicar na linha de uma pessoa ativa abre "Editar" (010, RN-4). */
  protected abrir(pessoa: PessoaDaEmpresa): void {
    if (pessoa.ativo) {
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

function valorDaColuna(p: PessoaDaEmpresa, coluna: Coluna): string {
  switch (coluna) {
    case 'nome':
      return p.nome;
    case 'email':
      return p.email;
    case 'perfil':
      // Ordena pelo primeiro rótulo (050b, RN-12).
      return ROTULO_DO_PERFIL[perfisDe(p)[0] as CodigoDoPerfil] ?? perfisDe(p)[0];
    case 'situacao':
      // Ativo antes de Desativado (010, RN-2).
      return p.ativo ? '0' : '1';
  }
}

/** Os perfis da pessoa na empresa da sessão (050b); as respostas de antes só traziam um. */
function perfisDe(p: PessoaDaEmpresa): string[] {
  return p.perfis?.length ? p.perfis : [p.perfil];
}
