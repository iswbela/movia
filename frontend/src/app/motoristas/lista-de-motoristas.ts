import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin } from 'rxjs';

import { SemPermissao } from '../casca/sem-permissao';
import { ChipDeFiltro, OpcaoComContagem } from '../compartilhado/lista/chip-de-filtro';
import {
  DefinicaoDeFiltro,
  Selecao,
  comparar,
  contarOpcao,
  filtrar,
  paginar,
  quantosFiltrosAtivos,
} from '../compartilhado/lista/lista';
import { Paginacao } from '../compartilhado/lista/paginacao';
import { normalizar } from '../compartilhado/texto';
import { notaDoParado } from '../documentos/documento';
import { diaEMes } from '../frota/onibus';
import { SessaoService } from '../nucleo/sessao';
import { AcoesDoMotorista } from './acoes-do-motorista';
import { ColunaDosMotoristas, EstadoDaListaDeMotoristas } from './estado-da-lista';
import {
  CargoDaLista,
  CategoriaDaCnh,
  ehMotorista,
  MotoristaDaLista,
  MotoristasService,
  podeVerMotoristas,
  quantosOperadores,
  textoDaData,
  textoDoTelefone,
} from './motorista';

const POR_PAGINA = 12;

/**
 * Operadores (antes Motoristas): lista com busca, filtros de cargo, CNH e situação, ordenação e
 * paginação, no padrão da lista de ônibus (demandas 013a, 013b e 051a), com "Novo operador", "Cargos" e o
 * "⋯" de cada linha conforme o perfil, e "Pode dirigir" / "Não pode dirigir" pelos documentos (011b). Sem
 * CPF nem CNH na lista; sem situação da escala, que entra com a escala.
 */
@Component({
  selector: 'mv-lista-de-motoristas',
  imports: [ChipDeFiltro, Paginacao, CdkMenuTrigger, CdkMenu, CdkMenuItem, SemPermissao],
  templateUrl: './lista-de-motoristas.html',
  // Mesmos estilos da lista de ônibus (padrão de listas, ADR-008), mais os desta tela.
  styleUrls: ['../frota/lista-de-onibus.scss', './lista-de-motoristas.scss'],
})
export class ListaDeMotoristas implements OnInit {
  private readonly servico = inject(MotoristasService);
  private readonly router = inject(Router);
  private readonly rota = inject(ActivatedRoute, { optional: true });
  private readonly sessaoService = inject(SessaoService);
  private readonly lista = inject(EstadoDaListaDeMotoristas);
  private readonly acoes = inject(AcoesDoMotorista);
  /** Novo, editar, desativar e importar: quem tem `editar_operadores` (050a; antes, só o administrador). */
  protected readonly podeAdministrar = computed(() => this.sessaoService.pode('editar_operadores'));

  protected readonly sessao = this.sessaoService.sessao;
  protected readonly permitido = computed(() => podeVerMotoristas(this.sessao()?.permissoes));
  protected readonly estado = signal<'carregando' | 'pronto' | 'erro'>('carregando');
  private readonly motoristas = signal<MotoristaDaLista[]>([]);
  /** Os cargos do cliente (051a), para o chip Cargo: os padrão primeiro, depois os do cliente. */
  private readonly cargos = signal<CargoDaLista[]>([]);
  protected readonly busca = this.lista.busca;
  protected readonly filtrosAbertos = this.lista.filtrosAbertos;
  protected readonly selecao = this.lista.selecao;
  protected readonly ordem = this.lista.ordem;
  private readonly indiceDaPagina = this.lista.pagina;

  protected readonly textoDoTelefone = textoDoTelefone;
  protected readonly textoDaData = textoDaData;
  protected readonly diaEMes = diaEMes;
  protected readonly notaDoParado = notaDoParado;
  protected readonly ehMotorista = ehMotorista;
  protected readonly colunas: { chave: ColunaDosMotoristas | null; rotulo: string }[] = [
    { chave: 'nome', rotulo: 'Nome' },
    { chave: 'cargo', rotulo: 'Cargo' },
    { chave: null, rotulo: 'Telefone' },
    { chave: 'cnh', rotulo: 'CNH' },
    { chave: 'admissao', rotulo: 'Admissão' },
    { chave: 'situacao', rotulo: 'Situação' },
  ];

  /** CNH e Situação têm as opções fixas; o chip Cargo, as dos cargos do cliente (051a, RN-7). */
  protected readonly filtros = computed<DefinicaoDeFiltro<MotoristaDaLista>[]>(() => [
    {
      chave: 'cnh',
      rotulo: 'CNH',
      opcoes: [
        { valor: 'D', rotulo: 'D' },
        { valor: 'E', rotulo: 'E' },
      ],
      valoresDo: (m) => (m.cnhCategoria ? [m.cnhCategoria] : []),
    },
    {
      chave: 'situacao',
      rotulo: 'Situação',
      opcoes: [
        { valor: 'pode', rotulo: 'Pode dirigir' },
        { valor: 'nao-pode', rotulo: 'Não pode dirigir' },
        { valor: 'outro-cargo', rotulo: 'Ativos de outros cargos' },
        { valor: 'desativado', rotulo: 'Desativados' },
      ],
      valoresDo: (m) => [situacaoDoOperador(m)],
    },
    {
      chave: 'cargo',
      rotulo: 'Cargo',
      opcoes: this.cargos().map((c) => ({ valor: c.id, rotulo: c.nome })),
      valoresDo: (m) => (m.cargo ? [m.cargo.id] : []),
    },
  ]);

  /** Sem o filtro Situação, os desativados ficam de fora (013b, RN-2; 011b, RN-4). */
  private readonly selecaoEfetiva = computed<Selecao>(() => {
    const s = this.selecao();
    return (s['situacao'] ?? []).length
      ? s
      : { ...s, situacao: ['pode', 'nao-pode', 'outro-cargo'] };
  });
  private readonly ativos = computed(() => this.motoristas().filter((m) => m.ativo));

  /** Nome por trecho, sem acentos; telefone só pelos dígitos (RN-14). */
  private readonly buscados = computed(() => {
    const termo = normalizar(this.busca());
    const digitos = this.busca().replace(/\D/g, '');
    if (!termo) {
      return this.motoristas();
    }
    return this.motoristas().filter(
      (m) => normalizar(m.nome).includes(termo) || (digitos !== '' && m.telefone.includes(digitos)),
    );
  });
  protected readonly filtrados = computed(() =>
    filtrar(this.buscados(), this.filtros(), this.selecaoEfetiva()),
  );
  protected readonly semMotoristas = computed(() => this.motoristas().length === 0);

  protected readonly contadores = computed(() => {
    const itens = this.filtrados();
    const marcados = this.selecao()['cnh'] ?? [];
    return (['D', 'E'] as const).map((categoria) => ({
      categoria,
      texto: `${itens.filter((m) => m.cnhCategoria === categoria).length} com CNH ${categoria}`,
      ativo: marcados.length === 1 && marcados[0] === categoria,
    }));
  });

  /** "1 não pode dirigir", depois da busca e dos filtros; com contorno quando é o filtro (011b, RN-4). */
  protected readonly contadorDeBloqueados = computed(() => {
    const n = this.filtrados().filter(naoPodeDirigir).length;
    const marcados = this.selecao()['situacao'] ?? [];
    return {
      quantidade: n,
      texto: `${n} ${n === 1 ? 'não pode' : 'não podem'} dirigir`,
      ativo: marcados.length === 1 && marcados[0] === 'nao-pode',
    };
  });

  protected readonly chips = computed(() =>
    this.filtros().map((f) => ({
      chave: f.chave,
      rotulo: f.rotulo,
      selecionados: this.selecao()[f.chave] ?? [],
      opcoes: f.opcoes.map(
        (o): OpcaoComContagem => ({
          ...o,
          quantidade: contarOpcao(
            this.buscados(),
            this.filtros(),
            this.selecaoEfetiva(),
            f.chave,
            o.valor,
          ),
        }),
      ),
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
    () => this.busca().trim() !== '' || this.quantosFiltros() > 0,
  );

  protected readonly rotuloDoTotal = computed(() => {
    const n = this.filtrados().length;
    const texto = quantosOperadores(n);
    // "de T": os ativos; com "Desativados" no filtro, todos.
    const comDesativados = (this.selecao()['situacao'] ?? []).includes('desativado');
    const total = comDesativados ? this.motoristas().length : this.ativos().length;
    return this.temBuscaOuFiltro() ? `${texto} de ${total}` : texto;
  });
  protected readonly rotuloDosMotoristas = computed(() =>
    quantosOperadores(this.filtrados().length),
  );

  protected readonly pagina = computed(() => {
    const { coluna, direcao } = this.ordem();
    const sinal = direcao === 'asc' ? 1 : -1;
    // Admissão vazia fica sempre no fim; no empate, vale o nome crescente (RN-17).
    const ordenados = [...this.filtrados()].sort((x, y) => {
      const a = valorDaColuna(x, coluna);
      const b = valorDaColuna(y, coluna);
      const vazioA = a == null;
      const vazioB = b == null;
      if (vazioA !== vazioB) {
        return vazioA ? 1 : -1;
      }
      return (vazioA ? 0 : sinal * comparar(a, b)) || comparar(x.nome, y.nome);
    });
    return paginar(ordenados, this.indiceDaPagina(), POR_PAGINA);
  });

  ngOnInit(): void {
    if (this.permitido()) {
      this.aplicarSituacaoDaUrl();
      this.carregar();
    }
  }

  /**
   * `?situacao=` vindo do Início (019a, RN-7): substitui o filtro guardado, limpa a busca e volta
   * para a página 1. Valor fora das opções do filtro Situação é ignorado.
   */
  private aplicarSituacaoDaUrl(): void {
    const valor = this.rota?.snapshot.queryParamMap.get('situacao');
    const opcoes = this.filtros().find((f) => f.chave === 'situacao')?.opcoes ?? [];
    if (valor && opcoes.some((o) => o.valor === valor)) {
      this.busca.set('');
      this.selecao.set({ situacao: [valor] });
      this.indiceDaPagina.set(0);
    }
  }

  /** Os operadores e os cargos juntos: sem os cargos, o chip Cargo não teria opções. */
  protected carregar(): void {
    this.estado.set('carregando');
    forkJoin([this.servico.listar(), this.servico.cargos()]).subscribe({
      next: ([lista, cargos]) => {
        this.motoristas.set(lista);
        this.cargos.set(cargos);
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

  /** Clicar numa categoria filtra só ela; clicar de novo, ou em "operadores", tira o filtro. */
  protected clicarNoContador(categoria: CategoriaDaCnh | null): void {
    if (categoria === null && this.contadorDeBloqueados().ativo) {
      this.marcar('situacao', []);
    }
    const ativo =
      categoria !== null && this.contadores().find((c) => c.categoria === categoria)?.ativo;
    this.marcar('cnh', categoria === null || ativo ? [] : [categoria]);
  }

  /** Clicar em "N não podem dirigir" filtra só eles; clicar de novo tira o filtro. */
  protected clicarNosBloqueados(): void {
    this.marcar('situacao', this.contadorDeBloqueados().ativo ? [] : ['nao-pode']);
  }

  protected limparTudo(): void {
    this.busca.set('');
    this.selecao.set({});
    this.indiceDaPagina.set(0);
  }

  protected ordenarPor(coluna: ColunaDosMotoristas): void {
    const atual = this.ordem();
    this.ordem.set({
      coluna,
      direcao: atual.coluna === coluna && atual.direcao === 'asc' ? 'desc' : 'asc',
    });
    this.indiceDaPagina.set(0);
  }

  protected setaDa(coluna: ColunaDosMotoristas): string {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? '↕' : direcao === 'asc' ? '↑' : '↓';
  }

  protected ariaSortDa(coluna: ColunaDosMotoristas): 'ascending' | 'descending' | 'none' {
    const { coluna: atual, direcao } = this.ordem();
    return atual !== coluna ? 'none' : direcao === 'asc' ? 'ascending' : 'descending';
  }

  protected irParaPagina(indice: number): void {
    this.indiceDaPagina.set(indice);
  }

  protected abrir(motorista: MotoristaDaLista): void {
    void this.router.navigate(['/operadores', motorista.id]);
  }

  /** "Importar planilha" (demanda 012b): a lista recarrega depois de cada importação. */
  protected importar(): void {
    void this.acoes.importar(() => this.recarregar());
  }

  /** Modal "Cargos" (051a, RN-4): a lista e o chip recarregam se algum cargo mudou. */
  protected async abrirCargos(): Promise<void> {
    if (await this.acoes.cargos()) {
      this.recarregar();
    }
  }

  protected async novo(): Promise<void> {
    if (await this.acoes.novo()) {
      this.recarregar();
    }
  }

  protected async editar(motorista: MotoristaDaLista): Promise<void> {
    if (await this.acoes.editar(motorista)) {
      this.recarregar();
    }
  }

  protected async desativar(motorista: MotoristaDaLista): Promise<void> {
    if (await this.acoes.desativar(motorista)) {
      this.recarregar();
    }
  }

  protected async reativar(motorista: MotoristaDaLista): Promise<void> {
    if (await this.acoes.reativar(motorista)) {
      this.recarregar();
    }
  }

  /** Depois de uma ação: atualiza a lista e os cargos sem voltar ao esqueleto. */
  private recarregar(): void {
    forkJoin([this.servico.listar(), this.servico.cargos()]).subscribe({
      next: ([lista, cargos]) => {
        this.motoristas.set(lista);
        this.cargos.set(cargos);
      },
      error: () => this.estado.set('erro'),
    });
  }

  protected sair(): void {
    this.sessaoService.sair().subscribe(() => void this.router.navigate(['/entrar']));
  }
}

function valorDaColuna(m: MotoristaDaLista, coluna: ColunaDosMotoristas): string | null {
  switch (coluna) {
    case 'nome':
      return m.nome;
    case 'cargo':
      return m.cargo?.nome ?? null;
    case 'cnh':
      return m.cnhCategoria;
    case 'admissao':
      return m.admissao;
    case 'situacao':
      return { 'nao-pode': 'a', pode: 'b', 'outro-cargo': 'c', desativado: 'd' }[situacaoDoOperador(m)];
  }
}

/** Ativo do cargo Motorista com documento obrigatório vencido (011b, RN-2; 051b, RN-3). */
function naoPodeDirigir(m: MotoristaDaLista): boolean {
  return m.ativo && ehMotorista(m) && !!m.situacaoDocumental?.indisponivel;
}

/** Fora do cargo Motorista não há "pode dirigir": o ativo fica "Ativo" (051b, RN-3). */
function situacaoDoOperador(m: MotoristaDaLista): 'pode' | 'nao-pode' | 'outro-cargo' | 'desativado' {
  if (!m.ativo) {
    return 'desativado';
  }
  if (!ehMotorista(m)) {
    return 'outro-cargo';
  }
  return naoPodeDirigir(m) ? 'nao-pode' : 'pode';
}
